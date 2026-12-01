import {Link,useSearchParams} from 'react-router-dom';
import {ArrowRight} from 'lucide-react';
import {hsePdfPage,hseSamples} from '../../content/hse-samples';
import {ReadingSession,type ReadingPart} from './reading-sections';
import {SpeakingSection,WritingSection} from './full-sections';

const skills=['reading','writing','speaking'] as const;
type SampleSkill=(typeof skills)[number];
const headings=['I','II','III','IV','V','VI','VII','VIII'];
const truth=['True','False','Not Given'];
const claims=['Yes','No','Not Given'];
const letters=['A','B','C','D'];
const choices=[
  [[6,headings],[10,truth],[15,letters.slice(0,3)],[20,claims],[26,letters]],
  [[6,headings],[10,letters.slice(0,3)],[16,claims],[20,letters],[26,truth]],
] satisfies [number,string[]][][];
const labels={reading:'Reading',writing:'Writing',speaking:'Speaking'};

export function HseSampleCards({skill}:{skill?:SampleSkill}){
  return <section className="section-library">
    <h2>{skill?labels[skill]+' · ':''}Демоверсия ВШЭ 2024</h2>
    <div className="exercise-grid">
      {hseSamples.map((sample,index)=><article className="panel" key={sample.id}>
        <h3>Вариант {index+1}</h3>
        <p>{skill==='reading'?'Два блока · 30 вопросов':skill==='writing'?'Описание данных и эссе':skill==='speaking'?'Монолог и четыре вопроса на аргументацию':'Reading, Writing и Speaking · по два задания'}</p>
        <Link className="button primary" to={`/exams/${sample.id}${skill?'?section='+skill:''}`}>
          {skill?'Решать '+labels[skill]:'Открыть вариант'} <ArrowRight size={16}/>
        </Link>
      </article>)}
    </div>
  </section>;
}

export function HseSamplePractice({sample}:{sample:(typeof hseSamples)[number]}){
  const [params]=useSearchParams();
  const skill=skills.find(item=>item===params.get('section'))??'reading';
  const base=`/exams/${sample.id}`;
  if(skill==='reading'){
    // Keep the PDF numbering while grouping all three passages into two assignments.
    const options=choices[hseSamples.indexOf(sample)];
    const passages=sample.reading.map((part,index)=>({
      page:part.page,
      questions:part.keys.map((key,offset)=>{
        const number=10*index+offset+1;
        return {id:`r${number}`,number,answers:key.split('/'),options:options.find(([end])=>number<=end)?.[1]};
      }),
    }));
    const blocks:ReadingPart[]=[[passages[0]],[passages[1],passages[2]]].map((parts,index)=>({
      id:`task-${index+1}`,
      title:`Задание ${index+1}`,
      sources:parts.map(part=>({
        label:`Вопросы ${part.questions[0].number}–${part.questions.at(-1)!.number} · стр. ${part.page}`,
        url:hsePdfPage(part.page),
      })),
      questions:parts.flatMap(part=>part.questions),
    }));
    return <><HseSampleHeader title={sample.theme} base={base} skill={skill}/><ReadingSession id={sample.id} passages={blocks}/></>;
  }
  return <><HseSampleHeader title={sample.theme} base={base} skill={skill}/>
    {skill==='writing'?<WritingSection key={sample.id} section={sample}/>:<SpeakingSection key={sample.id} section={sample}/>}
  </>;
}

function HseSampleHeader({title,base,skill}:{title:string;base:string;skill:SampleSkill}){
  return <>
    <div className="page-heading"><h1>{title}</h1><Link className="button" to="/exams">Все варианты</Link></div>
    <nav className="actions" aria-label="Разделы варианта">
      {skills.map(item=><Link className={item===skill?'button primary':'button'} aria-current={item===skill?'page':undefined} key={item} to={base+'?section='+item}>{labels[item]}</Link>)}
    </nav>
  </>;
}
