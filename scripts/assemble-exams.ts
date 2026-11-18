import fs from 'node:fs';
import path from 'node:path';
import {FullExam} from '../packages/shared/full-exam.js';
import {listeningSourceExamId} from '../packages/shared/listening-reuse.js';

const originalSource={sourceId:'original-2026',sourceUrl:'https://hse-iee.vercel.app/exams',attribution:'Original HSE English Prep task; chart figures are synthetic educational data.'};
export function assembleExams(root:string){
  const errors:string[]=[],exams:FullExam[]=[];
  const drafts=path.join(root,'content/exam-drafts');
  let writing:Record<string,unknown>[];
  try{writing=JSON.parse(fs.readFileSync(path.join(drafts,'writing-speaking.json'),'utf8'));}
  catch{return {exams,errors:['Writing/Speaking catalog missing or invalid']};}
  for(const item of writing){
    const id=String(item.id??''),listeningId=listeningSourceExamId(id),reading=[],listening=[];
    if(!listeningId)continue;
    for(let index=1;index<=3;index++){
      try{reading.push(JSON.parse(fs.readFileSync(path.join(drafts,'reading',id+'-reading-'+index+'.json'),'utf8')));}
      catch{break;}
    }
    for(let index=1;index<=3;index++){
      try{
        const part=JSON.parse(fs.readFileSync(path.join(drafts,'listening',listeningId+'-listening-'+index+'.json'),'utf8'));
        const transcript=fs.readFileSync(path.join(drafts,'listening/transcripts',part.transcriptFile),'utf8');
        const {transcriptFile:_,...fields}=part;
        listening.push({...fields,transcript});
      }catch{break;}
    }
    if(reading.length!==3||listening.length!==3)continue;
    const draft=item as {id:string;theme:string;task1:Record<string,unknown>;task2:string;speaking:Record<string,unknown>};
    const raw={
      id,version:1,title:'Practice Exam '+id.slice(-2)+' · '+draft.theme,
      reading:{minutes:60,passages:reading},
      listening:{minutes:25,parts:listening},
      writing:{minutes:60,tasks:{
        task1:{...draft.task1,dataNote:'Synthetic educational data created for this practice exam.',source:originalSource},
        task2:{prompt:draft.task2,source:originalSource},
      }},
      speaking:{minutes:20,tasks:draft.speaking},
    };
    const parsed=FullExam.safeParse(raw);
    if(parsed.success)exams.push(parsed.data);
    else errors.push(id+': '+parsed.error.issues.map(issue=>issue.path.join('.')+': '+issue.message).join('; '));
  }
  return {exams,errors};
}
