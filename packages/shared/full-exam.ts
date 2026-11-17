import {z} from 'zod';
import {Question} from './schema.js';

const ExamQuestion=Question.extend({
  id:z.string().regex(/^[rl][0-9]{1,2}$/),
  number:z.number().int().min(1).max(30),
});

const Source=z.object({
  sourceId:z.string().min(3),
  sourceUrl:z.url().startsWith('https://'),
  attribution:z.string().min(3),
});

export const ReadingPassage=z.object({
  id:z.string().regex(/^reading-[1-3]$/),
  title:z.string().min(8),
  text:z.string().min(1800),
  source:Source,
  questions:z.array(ExamQuestion).length(10),
});

export const ListeningPart=z.object({
  id:z.string().regex(/^listening-[1-3]$/),
  title:z.string().min(8),
  audioUrl:z.url().startsWith('https://'),
  audioSha256:z.string().regex(/^[a-f0-9]{64}$/),
  durationSeconds:z.number().min(90).max(720),
  transcript:z.string().min(700),
  source:Source,
  questions:z.array(ExamQuestion).length(10),
});

const Writing=z.object({
  task1:z.object({
    prompt:z.string().min(70),
    chartType:z.enum(['line','bar','pie','table','mixed']),
    unit:z.string().min(1),
    categories:z.array(z.string().min(1)).min(3),
    series:z.array(z.object({
      name:z.string().min(1),
      values:z.array(z.number().finite()).min(3),
    })).min(2),
    dataNote:z.string().min(15),
    source:Source,
  }),
  task2:z.object({
    prompt:z.string().min(100),
    source:Source,
  }),
});

const Speaking=z.object({
  warmup:z.array(z.string().min(20)).length(3),
  monologue:z.string().min(80),
  discussion:z.array(z.string().min(40)).length(4),
});

export const FullExam=z.object({
  id:z.string().regex(/^exam-(?:0[1-9]|[12][0-9]|30)$/),
  version:z.literal(1),
  title:z.string().min(8),
  reading:z.object({minutes:z.literal(60),passages:z.array(ReadingPassage).length(3)}),
  listening:z.object({minutes:z.number().min(20).max(30),parts:z.array(ListeningPart).length(3)}),
  writing:z.object({minutes:z.literal(60),tasks:Writing}),
  speaking:z.object({minutes:z.number().min(15).max(20),tasks:Speaking}),
}).strict().superRefine((exam,ctx)=>{
  for(const [skill,parts] of [
    ['reading',exam.reading.passages],
    ['listening',exam.listening.parts],
  ] as const){
    const questions=parts.flatMap(part=>part.questions);
    const numbers=questions.map(q=>q.number);
    if(new Set(numbers).size!==30||numbers.some(n=>n<1||n>30))ctx.addIssue({code:'custom',message:skill+' must contain questions 1–30 exactly'});
    if(questions.some(q=>q.id!==(skill==='reading'?'r':'l')+q.number))ctx.addIssue({code:'custom',message:skill+' question IDs must match their numbers'});
    for(let i=0;i<parts.length;i++){
      if(parts[i].id!==skill+'-'+(i+1))ctx.addIssue({code:'custom',message:skill+' parts must be ordered 1–3'});
      if(parts[i].questions.some(q=>q.number<10*i+1||q.number>10*i+10))ctx.addIssue({code:'custom',message:skill+' question numbering does not match part '+(i+1)});
    }
  }
  const {categories,series}=exam.writing.tasks.task1;
  if(series.some(s=>s.values.length!==categories.length))ctx.addIssue({code:'custom',message:'Writing chart series length mismatch'});
});
export type FullExam=z.infer<typeof FullExam>;
