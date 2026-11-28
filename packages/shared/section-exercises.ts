import fs from 'node:fs';
import path from 'node:path';
import sections from '../../content/exam-drafts/writing-speaking.json' with {type:'json'};
import {lessons} from './content.js';
import {listeningSourceExamId} from './listening-reuse.js';
import {ListeningPart,ReadingPassage} from './full-exam.js';
import {Exercise} from './schema.js';

export function sectionExercise(id:string,drafts=path.join(process.cwd(),'content','exam-drafts')):Exercise|undefined {
  const lesson=lessons.find(item=>id===`quiz-${item.id}`);
  if(lesson)return Exercise.parse({
    id,version:1,kind:'practice',skill:lesson.skill,title:`Мини-тест · ${lesson.title}`,
    sourceId:lesson.id,difficulty:'B1–B2',minutes:1,reviewOnly:true,
    instructions:lesson.quiz,passage:[lesson.explanation,lesson.example].join('\n\n'),
    questions:[{id:'text',type:'completion',prompt:lesson.quiz,answers:[lesson.answer],explanation:lesson.explanation,evidence:lesson.example,category:lesson.skill}],
  });

  const match=/^(exam-\d\d)-(writing|speaking|reading|listening)(?:-([1-8]))?$/.exec(id);
  if(!match)return;
  const [,examId,skill,number]=match;
  const section=sections.find(item=>item.id===examId);
  if(!section)return;
  const base={id,version:1,kind:'practice',skill,sourceId:examId,difficulty:'B1–B2',reviewOnly:true};
  const title=`Вариант ${examId.slice(-2)} · ${section.theme}`;
  if(skill==='writing'){
    if(number==='1')return Exercise.parse({...base,title:`${title} · Writing Task 1`,minutes:20,instructions:section.task1.prompt,chartData:section.task1});
    if(number==='2')return Exercise.parse({...base,title:`${title} · Writing Task 2`,minutes:40,instructions:section.task2});
    return;
  }
  if(skill==='speaking'){
    if(!number)return;
    const prompts=[...section.speaking.warmup,section.speaking.monologue,...section.speaking.discussion];
    return Exercise.parse({...base,title:`${title} · Speaking ${number}`,minutes:number==='4'?3:2,instructions:prompts[Number(number)-1]});
  }
  if(number)return;
  const sourceId=skill==='listening'?listeningSourceExamId(examId):examId;
  if(!sourceId)return;

  const sources=Array.from({length:3},(_,index)=>path.join(drafts,skill,`${sourceId}-${skill}-${index+1}.json`));
  if(!sources.every(file=>fs.existsSync(file)))return;
  const parts=sources.map(file=>{
    const data=JSON.parse(fs.readFileSync(file,'utf8'));
    if(skill==='reading'){
      const part=ReadingPassage.parse(data);
      return {title:part.title,text:part.text,questions:part.questions};
    }
    const transcript=fs.readFileSync(path.join(drafts,'listening','transcripts',path.basename(data.transcriptFile)),'utf8');
    const part=ListeningPart.parse({...data,transcript});
    return {title:part.title,text:part.transcript,questions:part.questions};
  });
  const material=parts.map(part=>part.title+'\n\n'+part.text).join('\n\n');
  return Exercise.parse({...base,title:`${title} · ${skill==='reading'?'Reading':'Listening'}`,
    minutes:skill==='reading'?60:25,instructions:'Answer the questions using the material provided.',
    ...(skill==='reading'?{passage:material}:{transcript:material}),questions:parts.flatMap(part=>part.questions),
  });
}

export function repeatExercise(id:string,task:Exercise,questionId:string):Exercise|undefined {
  const question=task.questions.find(item=>item.id===questionId);
  if(!question)return;
  return Exercise.parse({...task,id,title:`Повтор · ${task.title}`,minutes:1,reviewOnly:true,questions:[question]});
}
