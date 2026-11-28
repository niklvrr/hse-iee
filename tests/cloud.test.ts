import {beforeAll,afterAll,describe,it,expect} from 'vitest';
import {sql} from 'drizzle-orm';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import type {Server} from 'node:http';
import {generateKeyPair,exportJWK,SignJWT,createLocalJWKSet} from 'jose';
import {Database} from '../apps/cloud/db';
import {Auth,verifyTelegram} from '../apps/cloud/auth';
import {createCloudApp} from '../apps/cloud/app';
import {loadConfig} from '../apps/cloud/config';
import {CloudStore} from '../apps/cloud/store';
import {digest,hash} from '../apps/cloud/utils';
import type {Objects} from '../apps/cloud/storage';
import type {AssessmentResult} from '../packages/shared/schema';

function assessment(job:any):AssessmentResult{
  const speaking=job.context.section==='speaking';
  return {schemaVersion:'1.0',jobId:job.jobId,submissionId:job.context.submissionId,contextHash:job.contextHash,section:job.context.section,status:'completed',audioAnalyzed:false,
    assessment:{overall:speaking?null:6,criteria:[...['content','coherence','lexical_range','grammar'].map(name=>({name:name as any,status:'assessed' as const,score:6,feedback:'Test fixture, not a real evaluation.'})),...speaking?['fluency','pronunciation'].map(name=>({name:name as any,status:'not_assessed' as const,score:null,feedback:'No acoustic assessment.'})):[]],strengths:['Clear position'],issues:['Develop the example'],recommendations:['Practise another answer'],improvedExample:null,confidence:null,limitations:['Synthetic integration fixture only.']},reviewer:{type:'human',model:null}};
}
class MemoryObjects implements Objects {
  map=new Map<string,{bytes:Buffer;mime:string}>();
  async upload(key:string,mime:string,bytes:number,checksum:string){return {url:'https://mock-storage.invalid',fields:{key,mime,bytes:String(bytes),checksum}};}
  async put(key:string,mime:string,bytes:Buffer){this.map.set(key,{mime,bytes});}
  async read(key:string){const r=this.map.get(key);if(!r)throw new Error('Not found');return r.bytes;}
  async inspect(key:string){const r=this.map.get(key)!;return {bytes:r.bytes.length,mime:r.mime,checksum:hash(r.bytes)};}
  async url(key:string){return 'https://mock-storage.invalid/'+key;}
  async delete(key:string){this.map.delete(key);}
}

describe('Telegram JWT validation (local trusted JWKS, not live Telegram)',()=>{
  it('checks signature, issuer, audience, nonce, expiry and required claims',async()=>{
    const {publicKey,privateKey}=await generateKeyPair('RS256');const jwk=await exportJWK(publicKey);jwk.kid='test';jwk.alg='RS256';const key=createLocalJWKSet({keys:[jwk]});
    const token=await new SignJWT({nonce:'nonce',name:'Test'}).setProtectedHeader({alg:'RS256',kid:'test'}).setIssuer('https://oauth.telegram.org').setAudience('test-client').setSubject('telegram-stable-subject').setIssuedAt().setExpirationTime('5m').sign(privateKey);
    expect((await verifyTelegram(token,'test-client','nonce',key)).sub).toBe('telegram-stable-subject');
    await expect(verifyTelegram(token,'wrong-client','nonce',key)).rejects.toThrow();
    await expect(verifyTelegram(token,'test-client','wrong-nonce',key)).rejects.toThrow();
    const expired=await new SignJWT({nonce:'nonce'}).setProtectedHeader({alg:'RS256',kid:'test'}).setIssuer('https://oauth.telegram.org').setAudience('test-client').setSubject('s').setIssuedAt(1).setExpirationTime(2).sign(privateKey);
    await expect(verifyTelegram(expired,'test-client','nonce',key)).rejects.toThrow();
    await expect(verifyTelegram(token.slice(0,-5)+'xxxxx','test-client','nonce',key)).rejects.toThrow();
  });
  it('rejects non-HTTPS public application origins',()=>{expect(()=>loadConfig({APP_URL:'http://public.example',DATABASE_URL:'unused',AUTH_SECRET:'x'.repeat(32)} as any)).toThrow(/HTTPS/);});
});

describe.skipIf(!process.env.DATABASE_TEST_URL)('Cloud with REAL PostgreSQL, mock S3/Telegram',()=>{
  let db:Database,admin:Database,server:Server,base:string,auth:Auth,objects:MemoryObjects;
  const schema='hse_test_'+randomUUID().replaceAll('-','');
  const config=loadConfig({APP_URL:'http://127.0.0.1:4331',DATABASE_URL:process.env.DATABASE_TEST_URL??'unused',AUTH_SECRET:'integration-test-secret-'.repeat(3),TELEGRAM_CLIENT_ID:'client',TELEGRAM_CLIENT_SECRET:'secret'} as any);
  beforeAll(async()=>{
    admin=new Database(process.env.DATABASE_TEST_URL!);await admin.rows(sql`CREATE SCHEMA ${sql.identifier(schema)}`);
    const url=new URL(process.env.DATABASE_TEST_URL!);url.searchParams.set('options',`-c search_path=${schema}`);db=new Database(url.toString());
    const client=await db.pool.connect();try{await client.query(fs.readFileSync(new URL('../apps/cloud/migrations/001.sql',import.meta.url),'utf8'));}finally{client.release();}
    objects=new MemoryObjects();auth=new Auth(db,config,async(_token,_client,nonce)=>({sub:'oidc-flow-test',nonce,name:'OIDC fixture',id:12345}),async()=>new Response(JSON.stringify({id_token:'mock-token'}),{status:200}) as any);
    const {app}=createCloudApp(config,db,objects,auth);server=app.listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));base=`http://127.0.0.1:${(server.address() as any).port}`;config.APP_URL=base;
  });
  afterAll(async()=>{if(server)await new Promise<void>(r=>server.close(()=>r()));if(db)await db.close();if(admin){await admin.rows(sql`DROP SCHEMA ${sql.identifier(schema)} CASCADE`);await admin.close();}});
  async function user(){
    const id=randomUUID();await db.rows(sql`INSERT INTO users(id,telegram_sub,display_name) VALUES(${id},${randomUUID()},'Test')`);await db.rows(sql`INSERT INTO user_settings VALUES(${id},${JSON.stringify({name:'Test',goal:7,dailyMinutes:150,startDate:'2026-10-28',theme:'light'})}::jsonb)`);
    const {token,csrf}=await auth.issueSession(id,{cookie:()=>{}} as any);const headers={Cookie:`hse-session=${token}`,Origin:base,'X-CSRF-Token':csrf,'X-Local-Client':'hse-prep','Content-Type':'application/json'};
    return {id,headers,store:new CloudStore(db,id,objects,config),token,csrf};
  }
  async function request(route:string,u:Awaited<ReturnType<typeof user>>,method='GET',body?:unknown,extra:Record<string,string>={}){return fetch(base+route,{method,headers:{...u.headers,'X-Operation-ID':randomUUID(),...extra},body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'});}
  async function writing(u:Awaited<ReturnType<typeof user>>){const a=await u.store.create('writing-ai',false,randomUUID());await u.store.save(a.id,{revision:0,answers:{text:'This is a real stored test answer, not production content.'}},randomUUID());await u.store.finish(a.id);return a.id;}
  it('requires auth, validates CSRF, enforces IDOR isolation and logout',async()=>{
    const a=await user(),b=await user();expect((await fetch(base+'/api/state')).status).toBe(401);
    const created=await request('/api/attempts',a,'POST',{exerciseId:'writing-ai'}).then(r=>r.json());
    expect((await request(`/api/attempts/${created.id}`,b)).status).toBe(404);
    expect((await request(`/api/attempts/${created.id}/finish`,b,'POST',{})).status).toBe(404);
    expect((await request('/api/state',b,'GET',undefined,{'X-Account-ID':a.id})).status).toBe(401);
    expect((await request('/api/settings',a,'PUT',{}, {'X-CSRF-Token':'wrong'})).status).toBe(403);
    expect((await request('/api/auth/logout',a,'POST',{})).status).toBe(200);expect((await request('/api/state',a)).status).toBe(401);
  });
  it('persists profile and task state for a single account across clients',async()=>{
    const u=await user();await u.store.task('day-1-reading',1,true);const s=await request('/api/state',u).then(r=>r.json());expect(s.tasks[0].done).toBe(true);expect(s.mode).toBe('cloud');
  });
  it('deduplicates create/save and preserves conflicting device text in committed history',async()=>{
    const u=await user(),op=randomUUID();const a=await u.store.create('writing-ai',false,op);expect((await u.store.create('writing-ai',false,op)).id).toBe(a.id);
    const key=randomUUID(),body={revision:0,answers:{text:'Device A'}};await u.store.save(a.id,body,key);await u.store.save(a.id,body,key);
    await expect(u.store.save(a.id,{revision:0,answers:{text:'Device B, do not lose this text'}},randomUUID())).rejects.toThrow(/Конфликт/);
    expect((await u.store.attempt(a.id)).answers.text).toBe('Device A');const history=await db.rows(sql`SELECT body FROM answer_history WHERE user_id=${u.id} AND conflict=true`);expect(history[0].body.answers.text).toContain('Device B');
  });
  it('preserves canonical context hashes through PostgreSQL JSONB key reordering',async()=>{
    const u=await user(),id=await writing(u),job=await u.store.queue(id),persisted=(await u.store.job(job.jobId)).body;
    expect(digest(persisted.context)).toBe(job.contextHash);
  });
  it('uploads privately, validates checksum, blocks other users and allows deletion',async()=>{
    const u=await user(),other=await user(),a=await u.store.create('speaking-work',false,randomUUID()),bytes=Buffer.concat([Buffer.from([0x1a,0x45,0xdf,0xa3]),Buffer.from('fixture')]);
    const upload=await u.store.reserveAsset({kind:'audio',attemptId:a.id,mime:'audio/webm',bytes:bytes.length,sha256:hash(bytes),durationSeconds:2});const asset=await u.store.asset(upload.id);await objects.put(asset.key,'audio/webm',bytes);await u.store.completeAsset(upload.id);await u.store.completeAsset(upload.id);
    expect((await u.store.attempt(a.id)).revision).toBe(1);
    expect((await request(`/api/assets/${upload.id}/download`,other)).status).toBe(404);expect((await request(`/api/attempts/${a.id}/audio`,u)).status).toBe(302);
    await u.store.deleteAsset(upload.id);expect((await u.store.attempt(a.id)).audio_id).toBeNull();
  });
  it('scopes revocable agent tokens, does not grant settings or all-user access',async()=>{
    const u=await user(),principal=await auth.principal({headers:{cookie:`hse-session=${u.token}`}} as any);const {token}=await auth.token(principal,'agent','Test agent');const headers={Authorization:`Bearer ${token}`};
    expect((await fetch(base+'/api/agent/export',{headers})).status).toBe(200);expect((await fetch(base+'/api/state',{headers})).status).toBe(403);
    await db.rows(sql`DELETE FROM agent_tokens WHERE token_hash=${auth.digest(token)}`);expect((await fetch(base+'/api/agent/export',{headers})).status).toBe(401);
  });
  it('deletes only the confirmed owner account and cascades progress, not another user',async()=>{
    const a=await user(),b=await user();await writing(a);const kept=await writing(b);
    expect((await request('/api/account',a,'DELETE')).status).toBe(403);
    expect((await request('/api/account',a,'DELETE',undefined,{'X-Confirm-Delete':'DELETE'})).status).toBe(200);
    expect(await db.one(sql`SELECT id FROM users WHERE id=${a.id}`)).toBeUndefined();expect((await b.store.attempt(kept)).status).toBe('submitted');
  });
  it('imports SQLite-shaped progress idempotently and rejects overwrite',async()=>{
    const u=await user(),body={sourceId:'source-test/profile',settings:{name:'Migrated',goal:6,dailyMinutes:150,startDate:'2026-10-28',theme:'light'},tasks:[{id:'day-1-reading',day:1,done:1}]};
    expect((await request('/api/migration/import',u,'POST',body)).status).toBe(200);const duplicate=await request('/api/migration/import',u,'POST',body).then(r=>r.json());expect(duplicate.duplicate).toBe(true);expect((await u.store.settings()).name).toBe('Migrated');
    expect((await request('/api/migration/import',u,'POST',{...body,tasks:[]})).status).toBe(409);
  });
  it('makes OIDC state browser-bound and single-use across callback replays',async()=>{
    const start=await fetch(base+'/api/auth/login',{redirect:'manual'});expect(start.status).toBe(302);const location=new URL(start.headers.get('location')!);expect(location.origin).toBe('https://oauth.telegram.org');expect(location.searchParams.get('code_challenge_method')).toBe('S256');
    const cookie=start.headers.get('set-cookie')!.split(';')[0],state=location.searchParams.get('state');
    expect((await fetch(base+`/api/auth/callback?code=fixture&state=${state}`,{redirect:'manual'})).status).toBe(401);
    const success=await fetch(base+`/api/auth/callback?code=fixture&state=${state}`,{headers:{Cookie:cookie},redirect:'manual'});expect(success.status).toBe(302);expect(success.headers.get('set-cookie')).toContain('HttpOnly');
    expect((await fetch(base+`/api/auth/callback?code=fixture&state=${state}`,{headers:{Cookie:cookie},redirect:'manual'})).status).toBe(401);
  });
  it('reports a Telegram OAuth error returned with HTTP 200 without accepting the login',async()=>{
    const original=auth.request;
    auth.request=async()=>new Response(JSON.stringify({error:'invalid_client'}),{status:200}) as any;
    try{
      const start=await fetch(base+'/api/auth/login',{redirect:'manual'}),location=new URL(start.headers.get('location')!);
      const cookie=start.headers.get('set-cookie')!.split(';')[0],state=location.searchParams.get('state');
      const response=await fetch(base+`/api/auth/callback?code=fixture&state=${state}`,{headers:{Cookie:cookie},redirect:'manual'});
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({code:'telegram_token_exchange_failed'});
    }finally{auth.request=original;}
  });
  it('migrates a real SQLite attempt, history, agent job and assessment without deleting the source',async()=>{
    const {Store}=await import('../apps/server/store');const os=await import('node:os');const path=await import('node:path');
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hse-cloud-migration-test-')),local=new Store(dir);
    try{
      const a=local.create('writing-ai');local.save(a.id,{revision:0,answers:{text:'A locally saved answer for migration testing.'}});local.finish(a.id);const j=local.queue(a.id);local.importResult(assessment(j));
      const u=await user(),body={sourceId:'full-source/'+a.id,attempt:local.attempt(a.id),history:local.all('SELECT * FROM answer_history WHERE attempt_id=?',a.id),jobs:local.all('SELECT * FROM agent_jobs WHERE submission_id=?',a.id),assessments:local.all('SELECT * FROM assessments WHERE submission_id=?',a.id),reviews:[]};
      const response=await request('/api/migration/import',u,'POST',body);expect(response.status).toBe(200);
      expect((await u.store.view(await u.store.attempt(a.id))).assessments).toHaveLength(1);expect((await u.store.attempt(a.id)).answers.text).toContain('locally saved');
      expect((await request('/api/migration/import',u,'POST',body).then(r=>r.json())).duplicate).toBe(true);
      expect(local.attempt(a.id).status).toBe('submitted');expect(local.integrity().ok).toBe(true);
    }finally{local.close();fs.rmSync(dir,{recursive:true,force:true});}
  });
  it('serves owner-scoped MCP tools and accepts a validated Writing assessment',async()=>{
    const u=await user(),other=await user(),id=await writing(u),job=await u.store.queue(id);
    const own=await auth.token(await auth.principal({headers:{cookie:`hse-session=${u.token}`}} as any),'agent','MCP test');
    const alien=await auth.token(await auth.principal({headers:{cookie:`hse-session=${other.token}`}} as any),'agent','Other agent');
    const rpc=(token:string,method:string,params?:unknown)=>fetch(base+'/api/mcp',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:randomUUID(),method,params})});
    expect((await fetch(base+'/api/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status).toBe(401);
    const init=await rpc(own.token,'initialize',{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'integration-test',version:'1.0'}});expect(init.status).toBe(200);
    const listed=await rpc(own.token,'tools/call',{name:'list_pending_assessments',arguments:{}}).then(r=>r.json());expect(JSON.stringify(listed)).toContain(job.jobId);
    const blocked=await rpc(alien.token,'tools/call',{name:'get_assessment_job',arguments:{jobId:job.jobId}}).then(r=>r.json());expect(JSON.stringify(blocked)).not.toContain(job.contextHash);
    const read=await rpc(own.token,'tools/call',{name:'get_assessment_job',arguments:{jobId:job.jobId}}).then(r=>r.json());expect(JSON.stringify(read)).toContain(job.contextHash);
    const bad=assessment(job);bad.contextHash='0'.repeat(64);const rejected=await rpc(own.token,'tools/call',{name:'submit_assessment',arguments:{report:bad}}).then(r=>r.json());expect(JSON.stringify(rejected)).toMatch(/error|Error|isError/);
    const submitted=await rpc(own.token,'tools/call',{name:'submit_assessment',arguments:{report:assessment(job)}}).then(r=>r.json());expect(JSON.stringify(submitted)).toContain('version');
    expect((await u.store.view(await u.store.attempt(id))).assessments).toHaveLength(1);

    const chart=await u.store.create('exam-01-writing-1',false,randomUUID());
    await u.store.save(chart.id,{revision:0,answers:{text:'Car trips fell to 32% in 2025.'}},randomUUID());
    await u.store.finish(chart.id);
    const chartJob=await u.store.queue(chart.id);
    expect(chartJob.context.task.chartData.series[1].values).toEqual([38,43,32]);
    expect(chartJob.context.answers).toEqual({text:'Car trips fell to 32% in 2025.'});

    for(const [exerciseId,section] of [['exam-01-reading','reading'],['exam-16-listening','listening'],['quiz-speaking-monologue','speaking']]){
      const attempt=await u.store.create(exerciseId,false,randomUUID());
      await u.store.finish(attempt.id);
      const pending=await u.store.queue(attempt.id);
      const listed=await rpc(own.token,'tools/call',{name:'list_pending_assessments',arguments:{}}).then(r=>r.json());
      expect(JSON.parse(listed.result.content[0].text).jobs).toContainEqual(expect.objectContaining({id:pending.jobId,section}));
      const read=await rpc(own.token,'tools/call',{name:'get_assessment_job',arguments:{jobId:pending.jobId}}).then(r=>r.json());
      const {job,prompt}=JSON.parse(read.result.content[0].text);
      expect(job.context.criteria).toEqual(['accuracy']);
      expect(job.context.task.questions).toHaveLength(exerciseId.startsWith('quiz-')?1:30);
      if(section==='listening')expect(job.context.task.transcript.length).toBeGreaterThan(2000);
      expect(prompt).toContain('provided keys');
      const report=assessment(job);
      report.assessment.overall=0;
      report.assessment.criteria=[{name:'accuracy',status:'assessed',score:0,feedback:'The fixture contains no answers.'}];
      const reply=await rpc(own.token,'tools/call',{name:'submit_assessment',arguments:{report}}).then(r=>r.json());
      expect(JSON.parse(reply.result.content[0].text)).toMatchObject({version:1});
    }
  });
});
