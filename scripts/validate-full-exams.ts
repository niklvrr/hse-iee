import {createHash} from 'node:crypto';
import {assembleExams} from './assemble-exams.js';
import {listeningSourceExamId,uniqueListeningSections} from '../packages/shared/listening-reuse.js';

const digest=(value:string)=>createHash('sha256').update(value.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()).digest('hex');
export function validateFullExams(root:string,sources:{id:string;localDistributionAllowed:boolean}[]){
  const assembled=assembleExams(root),errors=[...assembled.errors],exams=assembled.exams;
  if(exams.length!==30)errors.push('Required 30 full exams, found '+exams.length+'. Short exercises and incomplete sections do not count.');
  const titles=new Set<string>(),passages=new Set<string>(),audioUrls=new Map<string,string>(),audioHashes=new Map<string,string>(),prompts=new Set<string>();
  for(const exam of exams){
    if(titles.has(exam.title))errors.push(exam.id+': duplicate exam title');titles.add(exam.title);
    for(const part of exam.reading.passages){
      const hash=digest(part.text);
      if(passages.has(hash))errors.push(exam.id+'/'+part.id+': duplicate reading passage');passages.add(hash);
      if(!sources.some(source=>source.id===part.source.sourceId&&source.localDistributionAllowed))errors.push(exam.id+'/'+part.id+': reading source rights');
      for(const q of part.questions)if(!part.text.includes(q.evidence))errors.push(exam.id+'/'+q.id+': reading evidence missing');
    }
    for(const part of exam.listening.parts){
      const sourceId=listeningSourceExamId(exam.id)!;
      const previousUrl=audioUrls.get(part.audioUrl),previousHash=audioHashes.get(part.audioSha256);
      if(previousUrl&&previousUrl!==sourceId||previousHash&&previousHash!==sourceId)errors.push(exam.id+'/'+part.id+': recording reused outside its paired Listening section');
      audioUrls.set(part.audioUrl,sourceId);audioHashes.set(part.audioSha256,sourceId);
      if(!sources.some(source=>source.id===part.source.sourceId&&source.localDistributionAllowed))errors.push(exam.id+'/'+part.id+': audio source rights');
      for(const q of part.questions)if(!part.transcript.includes(q.evidence))errors.push(exam.id+'/'+q.id+': listening evidence missing');
    }
    for(const prompt of [exam.writing.tasks.task1.prompt,exam.writing.tasks.task2.prompt,exam.speaking.tasks.monologue,...exam.speaking.tasks.discussion]){
      const hash=digest(prompt);
      if(prompts.has(hash))errors.push(exam.id+': duplicate writing or speaking prompt');prompts.add(hash);
    }
    for(const task of [exam.writing.tasks.task1,exam.writing.tasks.task2])if(!sources.some(source=>source.id===task.source.sourceId&&source.localDistributionAllowed))errors.push(exam.id+': writing source rights');
  }
  const requiredRecordings=uniqueListeningSections*3;
  if(audioUrls.size!==requiredRecordings)errors.push('Required '+requiredRecordings+' distinct audio recordings for 15 reusable Listening sections, found '+audioUrls.size+'.');
  return {validExams:exams.length,recordings:audioUrls.size,errors};
}
