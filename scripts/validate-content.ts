import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Exercise } from '../packages/shared/schema';
import { exercises, hash, root } from '../apps/server/store';

export function validateContent(requireFull = true) {
  const errors:string[]=[],seen=new Set<string>();
  const sources=JSON.parse(fs.readFileSync(path.join(root,'content/sources/catalog.json'),'utf8'));
  for(const e of exercises){
    Exercise.parse(e);
    if(!sources.some((s:any)=>s.id===e.sourceId&&s.localDistributionAllowed))errors.push(`${e.id}: source rights`);
    if(e.passage){const digest=hash(e.passage);if(seen.has(digest))errors.push(`${e.id}: duplicate passage`);seen.add(digest);}
    if(/placeholder|lorem ipsum|здесь должна быть/i.test(JSON.stringify(e)))errors.push(`${e.id}: placeholder`);
    if(new Set(e.questions.map(q=>q.id)).size!==e.questions.length)errors.push(`${e.id}: duplicate questions`);
    for(const q of e.questions){
      if(q.options && q.answers.some(a=>!q.options!.includes(a)))errors.push(`${e.id}/${q.id}: key not in options`);
      if(q.options && q.answers.length!==1)errors.push(`${e.id}/${q.id}: ambiguous single-choice key`);
      if(e.passage&&!e.passage.includes(q.evidence))errors.push(`${e.id}/${q.id}: evidence missing`);
    }
    if(e.skill==='writing'&&e.chart&&!e.chartLabel)errors.push(`${e.id}: chart label missing`);
    if(e.skill==='listening'){
      if(!e.audioPath||!fs.existsSync(path.join(root,e.audioPath)))errors.push(`${e.id}: missing audio`);
      else try{const duration=Number(execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',path.join(root,e.audioPath)],{encoding:'utf8'}));if(!(duration>0))errors.push(`${e.id}: invalid duration`);}catch{errors.push(`${e.id}: audio undecodable or ffprobe unavailable`);}
    }
  }
  if(requireFull){
    const dir=path.join(root,'content/exams');const files=fs.existsSync(dir)?fs.readdirSync(dir):[];
    if(files.length!==30)errors.push(`Required 30 full exams, found ${files.length}. Practice exercises are not full exams.`);
    // Full exam publication is intentionally fail-closed until the full format validator exists.
    errors.push('Full-exam schema, 90 licensed audio recordings and format validation are not implemented. Release gate remains closed.');
  }
  return {ok:!errors.length,practiceExercises:exercises.length,completeExams:0,errors};
}
if(!process.env.VITEST){const r=validateContent(!process.argv.includes('--practice-only'));console.log(JSON.stringify(r,null,2));if(!r.ok)process.exitCode=1;}
