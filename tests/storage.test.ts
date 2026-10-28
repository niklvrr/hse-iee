import {afterEach,beforeEach,describe,it,expect} from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Store,hash,digestObject} from '../apps/server/store';
import type {AssessmentResult} from '../packages/shared/schema';

let store:Store,dir:string;
beforeEach(()=>{dir=fs.mkdtempSync(path.join(os.tmpdir(),'hse-prep-test-'));store=new Store(dir);});
afterEach(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true});});
function writing(){const a=store.create('writing-ai');store.save(a.id,{revision:0,answers:{text:'University students should learn to verify AI output rather than copy it.'}});store.finish(a.id);return store.queue(a.id);}
function result(j:any):AssessmentResult{return {schemaVersion:'1.0',jobId:j.jobId,submissionId:j.context.submissionId,contextHash:j.contextHash,section:j.context.section,status:'completed',audioAnalyzed:false,assessment:{overall:6,criteria:['content','coherence','lexical_range','grammar'].map(name=>({name:name as any,status:'assessed',score:6,feedback:'Test fixture feedback, not a real assessment.'})),strengths:['A clear position'],issues:['Too short'],recommendations:['Develop examples'],improvedExample:null,confidence:0.4,limitations:['Test fixture only; not an official grade.']},reviewer:{type:'human',model:null}};}
describe('canonical storage and immutable attempts',()=>{
  it('projects answers and restores state across restart',()=>{
    const a=store.create('writing-ai');store.save(a.id,{revision:0,answers:{text:'Saved essay'}});
    expect(fs.readFileSync(path.join(dir,'submissions',a.id,'answer.md'),'utf8')).toContain('Saved essay');
    store.close();store=new Store(dir);expect(store.view(store.attempt(a.id)).answers.text).toBe('Saved essay');expect(store.integrity().ok).toBe(true);
  });
  it('rejects stale revisions and preserves revision history',()=>{
    const a=store.create('writing-ai');store.save(a.id,{revision:0,answers:{text:'One'}});
    expect(()=>store.save(a.id,{revision:0,answers:{text:'Overwritten'}})).toThrow(/Конфликт/);
    store.save(a.id,{revision:1,answers:{text:'Two'}});expect(store.all('SELECT * FROM answer_history WHERE attempt_id=?',a.id)).toHaveLength(2);
    store.finish(a.id);expect(()=>store.save(a.id,{revision:3,answers:{text:'Changed'}})).toThrow(/неизменяема/);
    const second=store.create('writing-ai');expect(second.id).not.toBe(a.id);
  });
  it('does not reveal keys until finish',()=>{
    const a=store.create('reading-libraries');expect(a.snapshot.questions[0].answers).toBeUndefined();expect(a.snapshot.questions[0].explanation).toBeUndefined();
    const ended=store.finish(a.id);expect(ended.snapshot.questions[0].answers).toEqual(['FALSE']);expect(ended.result.total).toBe(6);expect(store.state().reviews).toHaveLength(6);
  });
  it('enforces deadlines on backend and can finalize saved answers',()=>{
    const a=store.create('reading-libraries',true);store.run('UPDATE attempts SET deadline=? WHERE id=?','2000-01-01T00:00:00Z',a.id);
    expect(()=>store.save(a.id,{revision:0,answers:{r1:'FALSE'}})).toThrow(/истекло/);expect(store.finish(a.id).status).toBe('submitted');
  });
  it('finalizes expired empty writing attempts on state reload',()=>{
    const a=store.create('writing-ai',true);store.run('UPDATE attempts SET deadline=? WHERE id=?','2000-01-01T00:00:00.000Z',a.id);
    const state=store.state();expect(state.attempts[0].status).toBe('submitted');expect(state.attempts[0].result).toBeNull();
  });
  it('reconstructs broken projections from canonical data',()=>{
    const a=store.create('writing-ai');fs.unlinkSync(path.join(dir,'submissions',a.id,'manifest.json'));expect(store.integrity().ok).toBe(false);store.rebuild();expect(store.integrity().ok).toBe(true);
  });
});
describe('agent workflow',()=>{
  it('imports idempotently and versions distinct assessments',()=>{
    const j=writing(),r=result(j);expect(store.queue(j.context.submissionId).jobId).toBe(j.jobId);
    expect(store.importResult(r)).toMatchObject({version:1,duplicate:false});expect(store.importResult(r)).toMatchObject({version:1,duplicate:true});
    r.assessment.issues=['Changed report'];expect(store.importResult(r).version).toBe(2);
    expect(store.view(store.attempt(j.context.submissionId)).assessments).toHaveLength(2);
    expect(fs.existsSync(path.join(dir,'agent-jobs/pending',j.jobId+'.json'))).toBe(false);
    expect(store.integrity().ok).toBe(true);
  });
  it('rejects mismatch, unknown submission and duplicate criteria; logs errors',()=>{
    const j=writing(),r=result(j);expect(()=>store.importResult({...r,contextHash:'0'.repeat(64)})).toThrow(/id\/hash/);
    expect(()=>store.importResult({...r,submissionId:'sub-other'})).toThrow(/id\/hash/);
    r.assessment.criteria.push(r.assessment.criteria[0]);expect(()=>store.importResult(r)).toThrow();expect(store.all("SELECT * FROM import_log WHERE status='failed'")).toHaveLength(3);
  });
  it('does not score pronunciation or fluency from a transcript',()=>{
    const a=store.create('speaking-work');store.save(a.id,{revision:0,answers:{},transcript:'My example answer',transcriptSource:'manual'});store.finish(a.id);const j=store.queue(a.id),r=result(j);
    r.section='speaking';r.assessment.overall=null;r.assessment.criteria.push({name:'fluency',status:'not_assessed',score:null,feedback:'Audio not analyzed'},{name:'pronunciation',status:'not_assessed',score:null,feedback:'Audio not analyzed'});
    expect(store.importResult(r).version).toBe(1);
    r.assessment.criteria[4]={name:'fluency',status:'assessed',score:8,feedback:'Fake assessment'};expect(()=>store.importResult(r)).toThrow();
    r.audioAnalyzed=true;expect(()=>store.importResult(r)).toThrow(/Аудиозаписи нет/);
  });
  it('rejects invalid audio headers and missing writing criteria',()=>{
    const a=store.create('speaking-work');expect(()=>store.audio(a.id,Buffer.from('not audio'),'audio/webm')).toThrow(/аудиоконтейнер/);
    const r=result(writing());r.assessment.criteria.pop();expect(()=>store.importResult(r)).toThrow(/критерии/);
  });
});
describe('backup and recovery',()=>{
  it('roundtrips personal data and rebuilds projections',()=>{
    const j=writing();store.importResult(result(j));const b=store.backup().value;store.create('reading-cooling');
    store.restore(b);expect(store.all('SELECT * FROM attempts')).toHaveLength(1);expect(store.integrity()).toEqual({ok:true,errors:[]});
  });
  it('rejects corrupt and traversal archives without altering database',()=>{
    writing();const b=store.backup().value;expect(()=>store.restore({...b,checksum:'0'.repeat(64)})).toThrow(/сумма/);
    const attack=structuredClone(b);attack.files=[{path:'../../outside',sha256:hash('bad'),base64:Buffer.from('bad').toString('base64')}];const {checksum,...body}=attack;attack.checksum=digestObject(body);
    expect(()=>store.restore(attack)).toThrow(/путь/);expect(store.all('SELECT * FROM attempts')).toHaveLength(1);
  });
  it('rejects arbitrary columns even when checksum is recomputed',()=>{
    writing();const b=store.backup().value;b.tables.settings[0]['malicious) VALUES(1); --']='x';const {checksum,...body}=b;b.checksum=digestObject(body);expect(()=>store.restore(b)).toThrow(/поля/);
  });
  it('backs up and restores recorded audio with checksum validation',()=>{
    const a=store.create('speaking-work');const bytes=Buffer.concat([Buffer.from([0x1a,0x45,0xdf,0xa3]),Buffer.from('test fixture, not a playable recording')]);
    store.audio(a.id,bytes,'audio/webm');const backup=store.backup().value;
    expect(backup.files[0].sha256).toBe(hash(bytes));store.restore(backup);
    expect(fs.readFileSync(path.join(dir,store.attempt(a.id).audio_file))).toEqual(bytes);
    const corrupt=structuredClone(backup);corrupt.files[0].base64=Buffer.from('corrupt').toString('base64');const {checksum,...body}=corrupt;corrupt.checksum=digestObject(body);expect(()=>store.restore(corrupt)).toThrow(/Повреждено аудио/);
  });
});
