import {useEffect,useRef,useState} from 'react';
import {Link,useParams} from 'react-router-dom';
import {get,set} from 'idb-keyval';
import {ArrowRight,Headphones,Timer} from 'lucide-react';
import {isCorrectAnswer} from '../../packages/exam-engine';
import type {FullExam} from '../../packages/shared/full-exam';
import {cacheKey} from './api';
import {SectionReview} from './section-review';
import {listeningSourceExamId,uniqueListeningSections} from '../../packages/shared/listening-reuse';

type Part=FullExam['listening']['parts'][number];
type DraftPart=Omit<Part,'transcript'>&{transcriptFile:string};
const files=import.meta.glob('../../content/exam-drafts/listening/*.json',{import:'default'}) as Record<string,()=>Promise<DraftPart>>;
const transcripts=import.meta.glob('../../content/exam-drafts/listening/transcripts/*.txt',{query:'?raw',import:'default'}) as Record<string,()=>Promise<string>>;
const grouped=new Map<string,string[]>();
for(const file of Object.keys(files)){
  const match=file.match(/(exam-\d\d)-listening-[1-3]\.json$/);
  if(!match)continue;
  const parts=grouped.get(match[1])??[];
  parts.push(file);grouped.set(match[1],parts);
}
export const listeningSections=[...grouped.entries()].filter(([,paths])=>paths.length===3).map(([id])=>({id})).sort((a,b)=>a.id.localeCompare(b.id));
export async function loadListeningSection(id:string){
  const sourceId=listeningSourceExamId(id);
  const paths=sourceId?grouped.get(sourceId):undefined;
  if(!paths||paths.length!==3)throw new Error('Секция Listening не найдена');
  const drafts=await Promise.all(paths.sort().map(file=>files[file]()));
  return Promise.all(drafts.map(async draft=>{
    const path=Object.keys(transcripts).find(name=>name.endsWith('/'+draft.transcriptFile));
    if(!path)throw new Error('Не найден транскрипт записи');
    const {transcriptFile:_,...part}=draft;
    return {...part,transcript:await transcripts[path]()} as Part;
  }));
}

export function ListeningCards(){
  return <section className="section-library"><div className="section-head"><div><h2>Listening · записи в приложении</h2><p>Три записи и 30 вопросов в каждом готовом комплекте. Сейчас готово {listeningSections.length} из {uniqueListeningSections} разных секций; в 30 полных вариантах Listening повторяется по два раза.</p></div></div><div className="exercise-grid">{listeningSections.map(section=><article className="panel" key={section.id}><span className="pill">{section.id.replace('exam-','Вариант ')} · 25 мин</span><h3>Три записи VOA Learning English</h3><p>Каждая запись запускается один раз в рамках попытки. После завершения откроются текст и разбор.</p><Link className="button primary" to={`/sections/listening/${section.id}`}>Слушать на сайте <ArrowRight size={15}/></Link></article>)}</div></section>;
}

export function ListeningPractice(){
  const {id}=useParams(),[parts,setParts]=useState<Part[]|null>(null),[error,setError]=useState('');
  useEffect(()=>{let live=true;setParts(null);setError('');if(!id)return;loadListeningSection(id).then(value=>{if(live)setParts(value);}).catch(()=>{if(live)setError('Не удалось загрузить секцию Listening. Повторите попытку.');});return()=>{live=false;};},[id]);
  if(!id||!listeningSections.some(item=>item.id===listeningSourceExamId(id)))return <section className="panel"><h1>Секция Listening не найдена</h1><Link to="/skills/listening">К списку</Link></section>;
  if(error)return <section className="panel"><h1>{error}</h1><Link to="/skills/listening">К списку</Link></section>;
  if(!parts)return <section className="panel"><h1>Загружаем Listening…</h1></section>;
  const scope=new URLSearchParams(window.location.search).get('scope')==='full'?'full':'standalone';
  return <ListeningSession key={id+'-'+scope} id={id} parts={parts} scope={scope}/>;
}

export function ListeningSession({id,parts,scope='standalone',onCompleted}:{id:string;parts:Part[];scope?:string;onCompleted?:(score:number)=>void}){
  const key=cacheKey(scope==='standalone'?`full-section:${id}:listening`:`full-exam:${id}:listening`);
  const [answers,setAnswers]=useState<Record<string,string>>({}),[started,setStarted]=useState<number|null>(null),[now,setNow]=useState(Date.now()),[submitted,setSubmitted]=useState(false),[startedParts,setStartedParts]=useState<number[]>([]),[completedParts,setCompletedParts]=useState<number[]>([]),[progress,setProgress]=useState<Record<number,number>>({}),[loaded,setLoaded]=useState(false),[error,setError]=useState('');
  const audio=useRef<Record<number,HTMLAudioElement|null>>({});
  useEffect(()=>{let live=true;get(key).then(value=>{if(live&&value){setAnswers(value.answers??{});setStarted(value.started??null);setSubmitted(!!value.submitted);setStartedParts(value.startedParts??[]);setCompletedParts(value.completedParts??[]);}}).catch(()=>setError('Не удалось загрузить сохранённую попытку.')).finally(()=>{if(live)setLoaded(true);});return()=>{live=false;};},[key]);
  useEffect(()=>{if(!loaded)return;const handle=setTimeout(()=>set(key,{answers,started,submitted,startedParts,completedParts}).then(()=>setError('')).catch(()=>setError('Не удалось сохранить попытку на устройстве.')),250);return()=>clearTimeout(handle);},[key,answers,started,submitted,startedParts,completedParts,loaded]);
  useEffect(()=>{if(!started||submitted)return;const handle=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(handle);},[started,submitted]);
  const questions=parts.flatMap(part=>part.questions),score=questions.filter(q=>isCorrectAnswer(q,answers[q.id])).length;
  const remaining=started?Math.max(0,1500-Math.floor((now-started)/1000)):1500;
  const play=async(index:number)=>{
    const element=audio.current[index];
    if(!element)return;
    setError('');
    try{await element.play();setStartedParts(old=>old.includes(index)?old:[...old,index]);}
    catch{setError('Запись не запустилась. Проверьте соединение и попробуйте ещё раз.');}
  };
  const finish=async()=>{try{await set(key,{answers,started,submitted:true,startedParts,completedParts});setSubmitted(true);onCompleted?.(score);}catch{setError('Не удалось сохранить ответы. Повторите завершение секции.');}};
  const reset=()=>{Object.values(audio.current).forEach(element=>{if(element){element.pause();element.currentTime=0;}});setAnswers({});setStarted(Date.now());setNow(Date.now());setSubmitted(false);setStartedParts([]);setCompletedParts([]);setProgress({});setError('');};
  return <div className="section-practice"><div className="page-heading"><div><span className="eyebrow">{id.toUpperCase()} · LISTENING</span><h1>Три записи · 30 вопросов</h1><p>Воспроизведение происходит на этой странице. Каждая запись доступна один раз в рамках попытки; транскрипт откроется после сдачи.</p></div><Link className="button" to="/skills/listening">Все секции</Link></div>
    {!started?<button className="primary" onClick={()=>{setStarted(Date.now());setNow(Date.now());}}><Timer size={16}/> Начать таймер на 25 минут</button>:<div className="actions"><p role="timer"><Timer size={16}/> {submitted?'Секция завершена':`Осталось ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`}</p>{!submitted&&<button onClick={reset}>Начать попытку заново</button>}</div>}
    {parts.map((part,index)=><section className="panel" key={part.id}><span className="eyebrow">RECORDING {index+1}</span><h2>{part.title}</h2><p className="muted">{Math.ceil(part.durationSeconds/60)} мин · {part.source.attribution}</p>
      <audio ref={element=>{audio.current[index]=element;}} src={part.audioUrl} preload="none" onTimeUpdate={event=>{const time=event.currentTarget.currentTime;setProgress(old=>({...old,[index]:time}));}} onEnded={()=>setCompletedParts(old=>old.includes(index)?old:[...old,index])} onError={()=>{if(startedParts.includes(index)&&!completedParts.includes(index)){setStartedParts(old=>old.filter(n=>n!==index));setError('Не удалось воспроизвести запись полностью. Можно повторить запуск.');}}} aria-label={`Запись ${index+1}`}/>
      {!submitted&&<button className="primary" disabled={!started||startedParts.includes(index)||(index>0&&!completedParts.includes(index-1))} onClick={()=>play(index)}><Headphones size={16}/>{completedParts.includes(index)?'Прослушано':startedParts.includes(index)?'Идёт воспроизведение':'Слушать запись один раз'}</button>}
      {startedParts.includes(index)&&!submitted&&<p role="status">{completedParts.includes(index)?'Запись завершена':`Прослушано ${Math.floor((progress[index]??0)/60)}:${String(Math.floor((progress[index]??0)%60)).padStart(2,'0')}`}</p>}
      {part.questions.map(q=><fieldset key={q.id}><legend><b>{q.number}.</b> <span lang="en">{q.prompt}</span></legend>{q.options?<div className="options">{q.options.map(option=><label key={option}><input type="radio" name={q.id} value={option} checked={answers[q.id]===option} disabled={submitted} onChange={()=>setAnswers(old=>({...old,[q.id]:option}))}/>{option}</label>)}</div>:<input aria-label={`Ответ на вопрос ${q.number}`} value={answers[q.id]??''} disabled={submitted} onChange={event=>setAnswers(old=>({...old,[q.id]:event.target.value}))}/>}
        {submitted&&<div className="info"><strong>{isCorrectAnswer(q,answers[q.id])?'Верно':'Ответ: '+q.answers[0]}</strong><p>{q.explanation}</p><blockquote lang="en">{q.evidence}</blockquote></div>}</fieldset>)}
      {submitted&&<details><summary>Транскрипт записи · VOA Learning English</summary><article className="passage" lang="en">{part.transcript.split('\n\n').map((paragraph,j)=><p key={j}>{paragraph}</p>)}</article><a href={part.source.sourceUrl} target="_blank" rel="noreferrer">Страница оригинала VOA</a></details>}
    </section>)}
    {submitted?<section className="panel"><h2>Результат: {score} / 30</h2><p>Тренировочная самопроверка на текущем устройстве, не официальный балл.</p><SectionReview key={started} exerciseId={id+'-listening'} scope={scope} read={()=>({answers})}/><button onClick={reset}>Начать заново</button></section>:<button className="primary" disabled={completedParts.length!==3} onClick={finish}>{onCompleted?'Завершить Listening и продолжить':'Завершить и проверить ответы'}</button>}
    {error&&<p className="error" role="alert">{error}</p>}
  </div>;
}
