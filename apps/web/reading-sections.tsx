import {useEffect,useState} from 'react';
import {Link,useParams} from 'react-router-dom';
import {get,set} from 'idb-keyval';
import {ArrowRight,Timer} from 'lucide-react';
import {isCorrectAnswer} from '../../packages/exam-engine';
import type {FullExam} from '../../packages/shared/full-exam';
import {cacheKey} from './api';
import {SectionReview} from './section-review';

type Passage=FullExam['reading']['passages'][number];
type SampleQuestion=Pick<Passage['questions'][number],'id'|'number'|'prompt'|'answers'> & {
  options?:{value:string;label:string}[];
};
export type ReadingPart=Passage|{
  id:string;
  title:string;
  samplePassages:{title:string;paragraphs:string[];groups:{instruction:string;questions:SampleQuestion[]}[]}[];
};
const files=import.meta.glob('../../content/exam-drafts/reading/*.json',{import:'default'}) as Record<string,()=>Promise<Passage>>;
const grouped=new Map<string,string[]>();
for(const file of Object.keys(files)){
  const match=file.match(/(exam-\d\d)-reading-[1-3]\.json$/);
  if(!match)continue;
  const parts=grouped.get(match[1])??[];
  parts.push(file);grouped.set(match[1],parts);
}
export const readingSections=[...grouped.entries()].filter(([,paths])=>paths.length===3).map(([id])=>({id})).sort((a,b)=>a.id.localeCompare(b.id));
export async function loadReadingSection(id:string){
  const paths=grouped.get(id);
  if(!paths||paths.length!==3)throw new Error('Секция Reading не найдена');
  return (await Promise.all(paths.sort().map(file=>files[file]()))).sort((a,b)=>a.id.localeCompare(b.id));
}

export function ReadingCards(){
  return <section className="section-library"><div className="section-head"><div><h2>Reading · полные секции</h2><p>Три академических текста и 30 вопросов на 60 минут. Сейчас готово {readingSections.length} из 30 секций.</p></div></div><div className="exercise-grid">{readingSections.map(section=><article className="panel" key={section.id}><span className="pill">{section.id.replace('exam-','Вариант ')} · 60 мин</span><h3>Три авторских текста</h3><p>Вопросы с цитатами и объяснениями откроются после завершения.</p><Link className="button primary" to={`/sections/reading/${section.id}`}>Открыть Reading <ArrowRight size={15}/></Link></article>)}</div></section>;
}

export function ReadingPractice(){
  const {id}=useParams(),[passages,setPassages]=useState<Passage[]|null>(null),[error,setError]=useState('');
  useEffect(()=>{let live=true;setPassages(null);setError('');if(!id)return;loadReadingSection(id).then(parts=>{if(live)setPassages(parts);}).catch(()=>{if(live)setError('Не удалось загрузить секцию Reading. Повторите попытку.');});return()=>{live=false;};},[id]);
  if(!id||!readingSections.some(item=>item.id===id))return <section className="panel"><h1>Секция Reading не найдена</h1><Link to="/skills/reading">К списку</Link></section>;
  if(error)return <section className="panel"><h1>{error}</h1><Link to="/skills/reading">К списку</Link></section>;
  if(!passages)return <section className="panel"><h1>Загружаем Reading…</h1></section>;
  const scope=new URLSearchParams(window.location.search).get('scope')==='full'?'full':'standalone';
  return <ReadingSession key={id+'-'+scope} id={id} passages={passages} scope={scope}/>;
}

export function ReadingSession({id,passages,scope='standalone',onCompleted}:{id:string;passages:ReadingPart[];scope?:string;onCompleted?:(score:number)=>void}){
  const key=cacheKey(scope==='standalone'?`full-section:${id}:reading`:`full-exam:${id}:reading`);
  const [answers,setAnswers]=useState<Record<string,string>>({}),[submitted,setSubmitted]=useState(false),[started,setStarted]=useState<number|null>(null),[loaded,setLoaded]=useState(false),[now,setNow]=useState(Date.now()),[error,setError]=useState('');
  const sample=passages.some(part=>'samplePassages' in part);
  useEffect(()=>{let live=true;get(key).then(value=>{if(live&&value){setAnswers(value.answers??{});setStarted(value.started??null);setSubmitted(!!value.submitted);}}).catch(()=>setError('Не удалось загрузить ответы.')).finally(()=>{if(live)setLoaded(true);});return()=>{live=false;};},[key]);
  useEffect(()=>{
    if(!loaded)return;
    const save=()=>set(key,{answers,started,submitted}).then(()=>setError('')).catch(()=>setError('Не удалось сохранить ответы.'));
    if(sample){void save();return;}
    const handle=setTimeout(save,250);
    return()=>clearTimeout(handle);
  },[key,answers,started,submitted,loaded,sample]);
  useEffect(()=>{if(!started||submitted)return;const handle=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(handle);},[started,submitted]);
  const questions=passages.flatMap<Pick<Passage['questions'][number],'id'|'answers'|'maxWords'>>(part=>'samplePassages' in part
    ?part.samplePassages.flatMap(passage=>passage.groups.flatMap(group=>group.questions))
    :part.questions),score=questions.filter(q=>isCorrectAnswer(q,answers[q.id])).length;
  const remaining=started?Math.max(0,3600-Math.floor((now-started)/1000)):3600;
  const finish=async()=>{try{await set(key,{answers,started,submitted:true});setSubmitted(true);onCompleted?.(score);}catch{setError('Не удалось сохранить ответы. Повторите завершение секции.');}};
  return <div className="section-practice"><div className="page-heading"><div><span className="eyebrow">{id.toUpperCase()} · READING</span><h1>{sample?'Reading · 30 вопросов':'Три текста · 30 вопросов'}</h1><p>{sample?'60 минут. Прочитайте тексты и ответьте на вопросы. Результат появится после завершения.':'60 минут. Выберите один ответ или впишите слово из текста. Разбор появится после завершения.'}</p></div>{!sample&&<Link className="button" to="/skills/reading">Все секции</Link>}</div>
    {!started?<button className="primary" onClick={()=>{setStarted(Date.now());setNow(Date.now());}}><Timer size={16}/> Начать таймер на 60 минут</button>:<p role="timer"><Timer size={16}/> {submitted?'Секция завершена':`Осталось ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`}</p>}
    {passages.map((part,index)=>'samplePassages' in part?<section className="panel" key={part.id}>
      <h2>{part.title}</h2>
      {part.samplePassages.map(passage=><section lang="en" key={passage.title}>
        <h3>{passage.title}</h3>
        <div className="reading-layout">
          <div className="passage">{passage.paragraphs.map(paragraph=><p key={paragraph}>{paragraph}</p>)}</div>
          <div className="questions">
            {passage.groups.map(group=><div key={group.instruction}>
              <p>{group.instruction}</p>
              {group.questions.map(q=><label className="field" key={q.id}>
                <span><b>{q.number}.</b> {q.prompt}</span>
                {q.options?<select aria-label={`Ответ на вопрос ${q.number}`} value={answers[q.id]??''} disabled={!loaded||submitted} onChange={event=>setAnswers(old=>({...old,[q.id]:event.target.value}))}>
                  <option value="">Choose an answer</option>
                  {q.options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
                </select>:<input aria-label={`Ответ на вопрос ${q.number}`} autoComplete="off" value={answers[q.id]??''} disabled={!loaded||submitted} onChange={event=>setAnswers(old=>({...old,[q.id]:event.target.value}))}/>}
                {submitted&&<span className="info" lang="ru">{isCorrectAnswer(q,answers[q.id])?'Верно':'Ответ: '+q.answers.map(answer=>q.options?.find(option=>option.value===answer)?.label??answer).join(' / ')}</span>}
              </label>)}
            </div>)}
          </div>
        </div>
      </section>)}
    </section>:<section className="panel" key={part.id}><span className="eyebrow">PASSAGE {index+1}</span><h2 lang="en">{part.title}</h2><div className="passage" lang="en">{part.text.split('\n\n').map((paragraph,j)=><p key={j}>{paragraph}</p>)}</div><p className="muted">Авторский учебный текст по материалам: <a href={part.source.sourceUrl} target="_blank" rel="noreferrer">{new URL(part.source.sourceUrl).hostname}</a>. {part.source.attribution}</p>
      {part.questions.map(q=><fieldset key={q.id}>
        <legend><b>{q.number}.</b> <span lang="en">{q.prompt}</span></legend>
        {q.options?q.options.map(option=><label className={answers[q.id]===option?'option chosen':'option'} lang="en" key={option}>
          <input type="radio" name={q.id} value={option} checked={answers[q.id]===option} disabled={submitted} onChange={()=>setAnswers(old=>({...old,[q.id]:option}))}/>
          {option}
        </label>):<input aria-label={`Ответ на вопрос ${q.number}`} value={answers[q.id]??''} disabled={submitted} onChange={event=>setAnswers(old=>({...old,[q.id]:event.target.value}))}/>}
        {submitted&&<div className="info"><strong>{isCorrectAnswer(q,answers[q.id])?'Верно':'Ответ: '+q.answers[0]}</strong><p>{q.explanation}</p><blockquote lang="en">{q.evidence}</blockquote></div>}</fieldset>)}
    </section>)}
    {submitted?<section className="panel"><h2>Результат: {score} / 30</h2><p>Тренировочная самопроверка. Этот результат хранится на текущем устройстве и не является официальной оценкой.</p>{!sample&&<SectionReview key={started} exerciseId={id+'-reading'} scope={scope} read={()=>({answers})}/>}<button onClick={()=>{setAnswers({});setSubmitted(false);setStarted(Date.now());setNow(Date.now());}}>Начать заново</button></section>:<button className="primary" onClick={finish}>{onCompleted?'Завершить Reading и продолжить':'Завершить и проверить ответы'}</button>}
    {error&&<p className="error" role="alert">{error}</p>}
  </div>;
}
