import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Exercise } from '../packages/shared/schema';
import {validateFullExams} from './validate-full-exams.js';
import {validateWritingSpeakingDrafts} from './validate-writing-speaking-drafts.js';
import {validateReadingDrafts} from './validate-reading-drafts.js';
import {validateListeningDrafts} from './validate-listening-drafts.js';
import {uniqueListeningSections} from '../packages/shared/listening-reuse.js';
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
  const full=requireFull?validateFullExams(root,sources):null;
  if(full)errors.push(...full.errors);
  const drafts=requireFull?validateWritingSpeakingDrafts(root):null;
  if(drafts)errors.push(...drafts.errors);
  const reading=requireFull?validateReadingDrafts(root):null;
  if(reading)errors.push(...reading.errors);
  const listening=requireFull?validateListeningDrafts(root):null;
  if(listening)errors.push(...listening.errors);
  if(listening&&listening.readySections!==uniqueListeningSections)errors.push(`Required ${uniqueListeningSections} distinct Listening sections, found ${listening.readySections}.`);
  return {ok:!errors.length,practiceExercises:exercises.length,readingDraftSections:reading?.readySections??0,listeningDraftSections:listening?.readySections??0,writingSpeakingDraftPairs:drafts?.count??0,completeExams:full?.validExams??0,errors};
}
if(!process.env.VITEST){const r=validateContent(!process.argv.includes('--practice-only'));console.log(JSON.stringify(r,null,2));if(!r.ok)process.exitCode=1;}
