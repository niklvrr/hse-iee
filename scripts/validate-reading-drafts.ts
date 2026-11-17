import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {ReadingPassage} from '../packages/shared/full-exam.js';

const digest=(value:string)=>createHash('sha256').update(value.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()).digest('hex');
export function validateReadingDrafts(root:string){
  const dir=path.join(root,'content/exam-drafts/reading'),errors:string[]=[];
  if(!fs.existsSync(dir))return {readySections:0,passages:0,errors};
  const files=fs.readdirSync(dir).filter(file=>file.endsWith('.json'));
  const counts=new Map<string,number>(),titles=new Set<string>(),texts=new Set<string>(),questions=new Set<string>();
  for(const file of files){
    const match=file.match(/^(exam-(?:0[1-9]|[12][0-9]|30))-reading-([1-3])\.json$/);
    if(!match){errors.push(file+': invalid filename');continue;}
    let raw:unknown;
    try{raw=JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));}catch{errors.push(file+': invalid JSON');continue;}
    const result=ReadingPassage.safeParse(raw);
    if(!result.success){errors.push(file+': '+result.error.issues.map(issue=>issue.path.join('.')+': '+issue.message).join('; '));continue;}
    const passage=result.data,offset=(Number(match[2])-1)*10;
    if(passage.id!=='reading-'+match[2])errors.push(file+': passage ID mismatch');
    if(passage.questions.some((q,index)=>q.number!==offset+index+1||q.id!=='r'+q.number))errors.push(file+': question numbers must be sequential');
    if(passage.questions.some(q=>!passage.text.includes(q.evidence)))errors.push(file+': evidence missing from passage');
    if(passage.questions.some(q=>q.options&&q.answers.some(answer=>!q.options!.includes(answer))))errors.push(file+': answer missing from options');
    const title=digest(passage.title),text=digest(passage.text);
    if(titles.has(title))errors.push(file+': duplicate title');titles.add(title);
    if(texts.has(text))errors.push(file+': duplicate text');texts.add(text);
    for(const q of passage.questions){const prompt=digest(q.prompt);if(questions.has(prompt))errors.push(file+'/'+q.id+': duplicate question');questions.add(prompt);}
    counts.set(match[1],(counts.get(match[1])??0)+1);
  }
  for(const [id,count] of counts)if(count!==3)errors.push(id+': incomplete Reading section ('+count+'/3 passages)');
  return {readySections:[...counts.values()].filter(count=>count===3).length,passages:files.length,errors};
}

if(process.argv[1]?.endsWith('validate-reading-drafts.ts')){
  const result=validateReadingDrafts(process.cwd());
  console.log(JSON.stringify(result,null,2));
  if(result.errors.length)process.exitCode=1;
}
