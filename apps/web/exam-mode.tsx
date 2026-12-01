import {useEffect,useState} from 'react';
import {Link,useParams} from 'react-router-dom';
import {get,set} from 'idb-keyval';
import {ArrowRight,ClipboardList} from 'lucide-react';
import {ReadingSession,loadReadingSection,readingSections} from './reading-sections';
import {ListeningSession,loadListeningSection,listeningSections} from './listening-sections';
import {SpeakingSection,WritingSection,writingSpeakingSections} from './full-sections';
import {cacheKey} from './api';
import {hseSamples} from '../../content/hse-samples';
import {HseSamplePractice} from './hse-samples';
import {listeningSourceExamId} from '../../packages/shared/listening-reuse';

const labels=['Reading','Listening','Writing','Speaking'] as const;
type ExamContent={reading:Awaited<ReturnType<typeof loadReadingSection>>;listening:Awaited<ReturnType<typeof loadListeningSection>>};
export const availableExams=writingSpeakingSections.flatMap(writing=>{
  const listeningId=listeningSourceExamId(writing.id);
  const reading=readingSections.find(item=>item.id===writing.id),listening=listeningSections.find(item=>item.id===listeningId);
  return reading&&listening?[{id:writing.id,writing,reading,listening}]:[];
});

export function ExamMode(){
  const {id}=useParams(),exam=availableExams.find(item=>item.id===id);
  const sample=hseSamples.find(item=>item.id===id);
  if(sample)return <HseSamplePractice key={sample.id} sample={sample}/>;
  if(!exam)return <section className="panel"><h1>Вариант не найден</h1><p>Полный вариант появится после подготовки всех четырёх секций.</p><Link to="/exams">К списку экзаменов</Link></section>;
  return <ExamSession key={exam.id} exam={exam}/>;
}

function ExamSession({exam}:{exam:(typeof availableExams)[number]}){
  const key=cacheKey(`full-exam:${exam.id}:progress`);
  const [stage,setStage]=useState(0),[scores,setScores]=useState<{reading?:number;listening?:number}>({}),[loaded,setLoaded]=useState(false),[content,setContent]=useState<ExamContent|null>(null),[error,setError]=useState('');
  useEffect(()=>{let live=true;get(key).then(value=>{if(live&&value){setStage(Math.min(4,Math.max(0,Number(value.stage)||0)));setScores(value.scores??{});}}).catch(()=>setError('Не удалось загрузить прогресс экзамена.')).finally(()=>{if(live)setLoaded(true);});return()=>{live=false;};},[key]);
  useEffect(()=>{let live=true;Promise.all([loadReadingSection(exam.id),loadListeningSection(exam.id)]).then(([reading,listening])=>{if(live)setContent({reading,listening});}).catch(()=>{if(live)setError('Не удалось загрузить задания варианта. Повторите попытку.');});return()=>{live=false;};},[exam.id]);
  const advance=async(score?:number)=>{
    const next=Math.min(4,stage+1),nextScores={...scores,...(stage===0?{reading:score}:stage===1?{listening:score}:{})};
    try{await set(key,{stage:next,scores:nextScores});setScores(nextScores);setStage(next);window.scrollTo({top:0,behavior:'instant'});}
    catch{setError('Не удалось сохранить переход к следующей секции. Попробуйте ещё раз.');}
  };
  if(!loaded||!content)return <section className="panel"><h1>{error||'Загружаем вариант…'}</h1></section>;
  return <><div className="page-heading"><div><span className="eyebrow">{exam.id.toUpperCase()} · УЧЕБНЫЙ ПОЛНЫЙ ВАРИАНТ</span><h1>{stage===4?'Вариант завершён':labels[stage]}</h1><p>Reading → Listening → Writing → Speaking. Прогресс хранится в этом браузере; это не официальный НЭ ВШЭ или IELTS.</p></div><Link className="button" to="/exams">Все варианты</Link></div>
    <div className="workflow">{labels.map((label,index)=><span key={label} aria-current={index===stage?'step':undefined}>{index<stage?'✓ ':''}{label}</span>)}</div>
    {stage===0&&<ReadingSession id={exam.id} passages={content.reading} scope="full" onCompleted={score=>advance(score)}/>}
    {stage===1&&<ListeningSession id={exam.id} parts={content.listening} scope="full" onCompleted={score=>advance(score)}/>}
    {stage===2&&<WritingSection section={exam.writing} scope="full" onCompleted={()=>advance()}/>}
    {stage===3&&<SpeakingSection section={exam.writing} scope="full" onCompleted={()=>advance()}/>}
    {stage===4&&<section className="panel"><ClipboardList size={28}/><h2>Все четыре секции пройдены</h2><p>Reading: {scores.reading??'—'} / 30 · Listening: {scores.listening??'—'} / 30. Откройте ответы или записи, чтобы отправить их на ИИ-проверку.</p><div className="actions"><Link className="button" to={`/sections/reading/${exam.id}?scope=full`}>Разбор Reading <ArrowRight size={15}/></Link><Link className="button" to={`/sections/listening/${exam.id}?scope=full`}>Разбор Listening</Link><Link className="button" to={`/sections/writing/${exam.id}?scope=full`}>Ответы Writing</Link><Link className="button" to={`/sections/speaking/${exam.id}?scope=full`}>Записи Speaking</Link></div></section>}
    {error&&<p className="error" role="alert">{error}</p>}
  </>;
}
