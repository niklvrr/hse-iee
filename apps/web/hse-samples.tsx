import {Link,useSearchParams} from 'react-router-dom';
import {ArrowRight} from 'lucide-react';
import {hseSamples} from '../../content/hse-samples';
import {ReadingSession,type ReadingPart} from './reading-sections';
import {SpeakingSection,WritingSection} from './full-sections';

const skills=['reading','writing','speaking'] as const;
type SampleSkill=(typeof skills)[number];
const romanLabels=['I','II','III','IV','V','VI','VII','VIII'];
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
    let questionNumber=0;
    const passages=sample.reading.map(part=>({
      title:part.title,
      paragraphs:part.paragraphs,
      groups:part.groups.map(group=>({
        instruction:group.instruction,
        questions:group.items.map(([prompt,key,individualChoices])=>{
          const number=++questionNumber;
          const choiceLabels=individualChoices?'letters':group.choiceLabels;
          const options=(individualChoices??group.choices)?.map((label,index)=>{
            const value=choiceLabels==='roman'?romanLabels[index]:choiceLabels==='letters'?String.fromCharCode(65+index):label;
            return {value,label:value===label?label:`${value}. ${label}`};
          });
          return {id:`r${number}`,number,prompt,answers:key.split('/'),options};
        }),
      })),
    }));
    const blocks:ReadingPart[]=[
      {id:'task-1',title:'Задание 1',samplePassages:[passages[0]]},
      {id:'task-2',title:'Задание 2',samplePassages:passages.slice(1)},
    ];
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
