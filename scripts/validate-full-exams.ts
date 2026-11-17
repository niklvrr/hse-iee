import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {FullExam} from '../packages/shared/full-exam.js';

const digest=(value:string)=>createHash('sha256').update(value.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()).digest('hex');
export function validateFullExams(root:string,sources:{id:string;localDistributionAllowed:boolean}[]){
  const errors:string[]=[];
  const dir=path.join(root,'content/exams');
  const files=fs.existsSync(dir)?fs.readdirSync(dir).filter(f=>/^exam-(?:0[1-9]|[12][0-9]|30)\.json$/.test(f)):[];
  if(files.length!==30)errors.push('Required 30 full exams, found '+files.length+'. Practice exercises are not full exams.');
  const titles=new Set<string>(),passages=new Set<string>(),audioUrls=new Set<string>(),audioHashes=new Set<string>(),prompts=new Set<string>();
  let validExams=0;
  for(const file of files){
    let raw:unknown;
    try{raw=JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));}catch{errors.push(file+': invalid JSON');continue;}
    const parsed=FullExam.safeParse(raw);
    if(!parsed.success){errors.push(file+': '+parsed.error.issues.map(i=>i.path.join('.')+': '+i.message).join('; '));continue;}
    const exam=parsed.data;
    if(file!==exam.id+'.json')errors.push(file+': filename and exam ID differ');
    if(titles.has(exam.title))errors.push(file+': duplicate exam title');titles.add(exam.title);
    for(const part of exam.reading.passages){
      const hash=digest(part.text);
      if(passages.has(hash))errors.push(file+'/'+part.id+': duplicate reading passage');passages.add(hash);
      if(!sources.some(s=>s.id===part.source.sourceId&&s.localDistributionAllowed))errors.push(file+'/'+part.id+': reading source rights');
      for(const q of part.questions)if(!part.text.includes(q.evidence))errors.push(file+'/'+q.id+': reading evidence missing');
    }
    for(const part of exam.listening.parts){
      if(audioUrls.has(part.audioUrl)||audioHashes.has(part.audioSha256))errors.push(file+'/'+part.id+': duplicate recording');
      audioUrls.add(part.audioUrl);audioHashes.add(part.audioSha256);
      if(!sources.some(s=>s.id===part.source.sourceId&&s.localDistributionAllowed))errors.push(file+'/'+part.id+': audio source rights');
      for(const q of part.questions)if(!part.transcript.includes(q.evidence))errors.push(file+'/'+q.id+': listening evidence missing');
    }
    for(const prompt of [exam.writing.tasks.task1.prompt,exam.writing.tasks.task2.prompt,exam.speaking.tasks.monologue,...exam.speaking.tasks.discussion]){
      const hash=digest(prompt);
      if(prompts.has(hash))errors.push(file+': duplicate writing or speaking prompt');prompts.add(hash);
    }
    for(const task of [exam.writing.tasks.task1,exam.writing.tasks.task2])if(!sources.some(s=>s.id===task.source.sourceId&&s.localDistributionAllowed))errors.push(file+': writing source rights');
    validExams++;
  }
  if(audioUrls.size!==90)errors.push('Required 90 distinct audio recordings, found '+audioUrls.size+'.');
  errors.push('Full-exam delivery, audio decoding and live media availability are not verified yet. Release gate remains closed.');
  return {validExams,errors};
}
