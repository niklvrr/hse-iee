import fs from 'node:fs';
import path from 'node:path';
import {z} from 'zod';

const Prompt=z.string().min(20);
const Draft=z.object({
  id:z.string().regex(/^exam-(?:0[1-9]|[12][0-9]|30)$/),
  theme:z.string().min(8),
  task1:z.object({
    chartType:z.enum(['line','bar','table']),
    unit:z.string().min(3),
    categories:z.array(z.string().min(1)).length(3),
    series:z.array(z.object({name:z.string().min(2),values:z.array(z.number().finite()).length(3)})).length(2),
    prompt:z.string().min(100),
  }),
  task2:z.string().min(100),
  speaking:z.object({
    warmup:z.array(Prompt).length(3),
    monologue:z.string().min(100),
    discussion:z.array(z.string().min(40)).length(4),
  }),
}).strict();

const normal=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
export function validateWritingSpeakingDrafts(root:string){
  const file=path.join(root,'content/exam-drafts/writing-speaking.json');
  const errors:string[]=[];
  let raw:unknown;
  try{raw=JSON.parse(fs.readFileSync(file,'utf8'));}catch{return {count:0,errors:['Writing/Speaking draft catalog is missing or invalid JSON']};}
  const parsed=z.array(Draft).safeParse(raw);
  if(!parsed.success)return {count:0,errors:parsed.error.issues.map(issue=>issue.path.join('.')+': '+issue.message)};
  const drafts=parsed.data;
  if(drafts.length!==30)errors.push('Required 30 Writing/Speaking draft pairs, found '+drafts.length);
  const prompts=new Set<string>(),themes=new Set<string>(),charts=new Set<string>();
  drafts.forEach((draft,index)=>{
    if(draft.id!==`exam-${String(index+1).padStart(2,'0')}`)errors.push(draft.id+': order or ID mismatch');
    const theme=normal(draft.theme);
    if(themes.has(theme))errors.push(draft.id+': duplicate theme');themes.add(theme);
    if(!normal(draft.task1.prompt).includes(draft.task1.chartType))errors.push(draft.id+': chart type and task prompt differ');
    if(new Set(draft.task1.categories.map(normal)).size!==3)errors.push(draft.id+': duplicate chart category');
    if(new Set(draft.task1.series.map(s=>normal(s.name))).size!==2)errors.push(draft.id+': duplicate chart series');
    const chart=JSON.stringify(draft.task1.series.map(s=>s.values));
    if(charts.has(chart))errors.push(draft.id+': duplicate chart data');charts.add(chart);
    for(const prompt of [draft.task1.prompt,draft.task2,...draft.speaking.warmup,draft.speaking.monologue,...draft.speaking.discussion]){
      const value=normal(prompt);
      if(prompts.has(value))errors.push(draft.id+': duplicate prompt');prompts.add(value);
    }
  });
  return {count:drafts.length,errors};
}

if(process.argv[1]?.endsWith('validate-writing-speaking-drafts.ts')){
  const result=validateWritingSpeakingDrafts(process.cwd());
  console.log(JSON.stringify(result,null,2));
  if(result.errors.length)process.exitCode=1;
}
