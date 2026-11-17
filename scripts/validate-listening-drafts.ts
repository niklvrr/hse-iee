import fs from 'node:fs';
import path from 'node:path';
import {ListeningPart} from '../packages/shared/full-exam.js';

export function validateListeningDrafts(root:string){
  const dir=path.join(root,'content/exam-drafts/listening'),transcripts=path.join(dir,'transcripts'),errors:string[]=[];
  if(!fs.existsSync(dir))return {readySections:0,parts:0,errors};
  const files=fs.readdirSync(dir).filter(file=>file.endsWith('.json'));
  const counts=new Map<string,number>(),urls=new Set<string>(),hashes=new Set<string>(),titles=new Set<string>();
  for(const file of files){
    const match=file.match(/^(exam-(?:0[1-9]|[12][0-9]|30))-listening-([1-3])\.json$/);
    if(!match){errors.push(file+': invalid filename');continue;}
    let raw:Record<string,unknown>;
    try{raw=JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));}catch{errors.push(file+': invalid JSON');continue;}
    const transcriptFile=raw.transcriptFile;
    if(transcriptFile!==file.replace('.json','.txt')){errors.push(file+': transcript filename mismatch');continue;}
    let transcript:string;
    try{transcript=fs.readFileSync(path.join(transcripts,transcriptFile as string),'utf8');}catch{errors.push(file+': missing transcript');continue;}
    const {transcriptFile:_,...part}=raw;
    const result=ListeningPart.safeParse({...part,transcript});
    if(!result.success){errors.push(file+': '+result.error.issues.map(issue=>issue.path.join('.')+': '+issue.message).join('; '));continue;}
    const data=result.data,offset=(Number(match[2])-1)*10;
    if(data.id!=='listening-'+match[2])errors.push(file+': part ID mismatch');
    if(data.questions.some((q,index)=>q.number!==offset+index+1||q.id!=='l'+q.number))errors.push(file+': question numbers must be sequential');
    if(data.questions.some(q=>!transcript.includes(q.evidence)))errors.push(file+': evidence missing from transcript');
    if(data.questions.some(q=>q.options&&q.answers.some(answer=>!q.options!.includes(answer))))errors.push(file+': answer missing from options');
    if(urls.has(data.audioUrl)||hashes.has(data.audioSha256))errors.push(file+': duplicate audio');
    urls.add(data.audioUrl);hashes.add(data.audioSha256);
    if(titles.has(data.title))errors.push(file+': duplicate title');titles.add(data.title);
    counts.set(match[1],(counts.get(match[1])??0)+1);
  }
  for(const [id,count] of counts)if(count!==3)errors.push(id+': incomplete Listening section ('+count+'/3 parts)');
  return {readySections:[...counts.values()].filter(count=>count===3).length,parts:files.length,errors};
}

if(process.argv[1]?.endsWith('validate-listening-drafts.ts')){
  const result=validateListeningDrafts(process.cwd());
  console.log(JSON.stringify(result,null,2));
  if(result.errors.length)process.exitCode=1;
}
