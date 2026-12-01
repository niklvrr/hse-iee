import {useEffect,useRef,useState} from 'react';
import {Link,useParams} from 'react-router-dom';
import {get,set} from 'idb-keyval';
import {Bar,BarChart,CartesianGrid,Legend,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {ArrowRight,Mic,Timer} from 'lucide-react';
import sections from '../../content/exam-drafts/writing-speaking.json';
import {cacheKey} from './api';
import {SectionReview} from './section-review';
import {hsePdfPage,type hseSamples} from '../../content/hse-samples';

type Section=(typeof sections)[number];
type Sample=(typeof hseSamples)[number];
type SavedRecording=Blob|{blob:Blob;duration:number};

async function readRecording(key:string){
  const saved=await get<SavedRecording>(key);
  if(!saved)throw new Error('Запись ещё не сохранена. Повторите отправку.');
  if(!(saved instanceof Blob))return saved;
  const context=new AudioContext();
  try{
    const audio=await context.decodeAudioData(await saved.arrayBuffer());
    return {blob:saved,duration:audio.duration};
  }catch{throw new Error('Браузер не определил длительность старой записи. Запишите ответ заново для отправки.');}
  finally{await context.close();}
}
export const writingSpeakingSections=sections;
const words=(value:string)=>value.trim().split(/\s+/).filter(Boolean).length;
const sectionKey=(id:string,skill:string,scope:string)=>cacheKey(scope==='standalone'?`full-section:${id}:${skill}`:`full-exam:${id}:${skill}`);
const audioKey=(id:string,index:number,scope:string)=>cacheKey(scope==='standalone'?`full-section:${id}:speaking:audio:${index}`:`full-exam:${id}:speaking:audio:${index}`);
const speakingPrompts=(section:Section|Sample)=>[
  ...section.speaking.warmup.map((text,index)=>({label:`Разминка · вопрос ${index+1}`,text,seconds:120})),
  {label:'Монолог · 1 минута подготовки, до 3 минут ответа',text:section.speaking.monologue,seconds:180},
  ...section.speaking.discussion.map((text,index)=>({label:`Аргументация · вопрос ${index+1}`,text,seconds:120})),
];

export function SectionCards({skill}:{skill:'writing'|'speaking'}){
  return <section className="section-library"><div className="section-head"><div><h2>30 полных секций {skill==='writing'?'Writing':'Speaking'}</h2><p>Авторские задания по формату демоверсии ВШЭ. Каждая секция — часть будущего полного варианта.</p></div></div>
    <div className="exercise-grid">{sections.map(section=><article className="panel" key={section.id}><span className="pill">{section.id.replace('exam-','Вариант ')} · {skill==='writing'?'60':'15–20'} мин</span><h3>{section.theme}</h3><p>{skill==='writing'?'График и эссе':'3 коротких вопроса, монолог и 4 вопроса на аргументацию'}</p><Link className="button primary" to={`/sections/${skill}/${section.id}`}>Открыть секцию <ArrowRight size={15}/></Link></article>)}</div>
  </section>;
}

export function SectionPractice(){
  const {skill,id}=useParams();
  const section=sections.find(item=>item.id===id);
  const scope=new URLSearchParams(window.location.search).get('scope')==='full'?'full':'standalone';
  if(!section||!['writing','speaking'].includes(skill??''))return <section className="panel"><h1>Секция не найдена</h1><Link to="/exams">К экзаменам</Link></section>;
  return <div className="section-practice"><div className="page-heading"><div><span className="eyebrow">{section.id.toUpperCase()} · {skill?.toUpperCase()}</span><h1>{section.theme}</h1><p>{skill==='writing'?'60 минут · два задания':'15–20 минут · восемь вопросов'}. Ответы сохраняются на этом устройстве.</p></div><Link className="button" to={`/skills/${skill}`}>Все секции</Link></div>
    {skill==='writing'?<WritingSection key={section.id+'-'+scope} section={section} scope={scope}/>:<SpeakingSection key={section.id+'-'+scope} section={section} scope={scope}/>}
  </div>;
}

export function WritingSection({section,scope='standalone',onCompleted}:{section:Section|Sample;scope?:string;onCompleted?:()=>void}){
  const key=sectionKey(section.id,'writing',scope);
  const sample='chartPage' in section;
  const [first,setFirst]=useState(''),[second,setSecond]=useState(''),[started,setStarted]=useState<number|null>(null),[now,setNow]=useState(Date.now()),[loaded,setLoaded]=useState(false),[saveError,setSaveError]=useState('');
  useEffect(()=>{let live=true;get(key).then(value=>{if(live&&value){setFirst(value.first??'');setSecond(value.second??'');setStarted(value.started??null);}}).catch(()=>setSaveError('Не удалось загрузить сохранённые ответы.')).finally(()=>{if(live)setLoaded(true);});return()=>{live=false;};},[key]);
  useEffect(()=>{
    if(!loaded)return;
    const save=()=>set(key,{first,second,started}).then(()=>setSaveError('')).catch(()=>setSaveError('Не удалось сохранить ответы на устройстве.'));
    if(sample){void save();return;}
    const handle=setTimeout(save,350);
    return()=>clearTimeout(handle);
  },[key,first,second,started,loaded,sample]);
  useEffect(()=>{if(!started)return;const handle=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(handle);},[started]);
  const elapsed=started?Math.floor((now-started)/1000):0,remaining=Math.max(0,3600-elapsed);
  const finish=async()=>{try{await set(key,{first,second,started});onCompleted?.();}catch{setSaveError('Не удалось сохранить ответы. Повторите завершение секции.');}};
  return <>{!started?<button className="primary" onClick={()=>{setStarted(Date.now());setNow(Date.now());}}><Timer size={16}/> Начать таймер на 60 минут</button>:<p role="timer"><Timer size={16}/> Осталось {Math.floor(remaining/60)}:{String(remaining%60).padStart(2,'0')}{remaining===0?' · время вышло, ответы сохранены':''}</p>}
    <section className="panel"><div className="section-head"><div><span className="eyebrow">WRITING · TASK 1</span><h2>Описание данных</h2></div><span className="pill">{words(first)} слов · минимум 150</span></div><p lang="en">{section.task1.prompt}</p>{sample
        ? <p><a className="button" href={hsePdfPage(section.chartPage)} target="_blank" rel="noreferrer">Открыть графики в PDF ВШЭ · стр. {section.chartPage}</a></p>
        : <WritingChart section={section}/>}
      <label className="field">Ваш ответ на Task 1<textarea className="essay" lang="en" value={first} onChange={event=>setFirst(event.target.value)} placeholder="Write at least 150 words…"/></label>
      <SectionReview exerciseId={section.id+'-writing-1'} scope={scope} disabled={!loaded||!first.trim()} version={first} read={()=>({answers:{text:first}})}/>
    </section>
    <section className="panel"><div className="section-head"><div><span className="eyebrow">WRITING · TASK 2</span><h2>Эссе</h2></div><span className="pill">{words(second)} слов · минимум 250</span></div><p lang="en">{section.task2}</p><label className="field">Ваш ответ на Task 2<textarea className="essay" lang="en" value={second} onChange={event=>setSecond(event.target.value)} placeholder="Write at least 250 words…"/></label><SectionReview exerciseId={section.id+'-writing-2'} scope={scope} disabled={!loaded||!second.trim()} version={second} read={()=>({answers:{text:second}})}/></section>
    <p className="muted" role={saveError?'alert':'status'}>{saveError||'Ответы сохраняются автоматически на этом устройстве.'}</p>
    {onCompleted&&<button className="primary" onClick={finish}>Завершить Writing и продолжить</button>}
  </>;
}

function WritingChart({section}:{section:Section}){
  const chart=section.task1.categories.map((name,index)=>({name,...Object.fromEntries(section.task1.series.map(s=>[s.name,s.values[index]]))}));
  const colors=['#3655d6','#8ba3eb'];
  return <><p className="muted">Числа созданы для учебного задания и не описывают реальную статистику. Единица измерения: {section.task1.unit}.</p>
      {section.task1.chartType!=='table'&&<div className="chart"><ResponsiveContainer width="100%" height={280}>{section.task1.chartType==='line'?<LineChart data={chart}><CartesianGrid vertical={false} stroke="var(--border)"/><XAxis dataKey="name"/><YAxis/><Tooltip/><Legend/>{section.task1.series.map((s,index)=><Line key={s.name} dataKey={s.name} stroke={colors[index%colors.length]} strokeWidth={3}/>)}</LineChart>:<BarChart data={chart}><CartesianGrid vertical={false} stroke="var(--border)"/><XAxis dataKey="name"/><YAxis/><Tooltip/><Legend/>{section.task1.series.map((s,index)=><Bar key={s.name} dataKey={s.name} fill={colors[index%colors.length]} radius={[4,4,0,0]}/>)}</BarChart>}</ResponsiveContainer></div>}
      <details open={section.task1.chartType==='table'}><summary>Таблица значений</summary><table><thead><tr><th>Категория</th>{section.task1.series.map(s=><th key={s.name}>{s.name}</th>)}</tr></thead><tbody>{chart.map(row=><tr key={row.name}><td>{row.name}</td>{section.task1.series.map(s=><td key={s.name}>{row[s.name as keyof typeof row]}</td>)}</tr>)}</tbody></table></details></>;
}

export function SpeakingSection({section,scope='standalone',onCompleted}:{section:Section|Sample;scope?:string;onCompleted?:()=>void}){
  const prompts=speakingPrompts(section);
  const [urls,setUrls]=useState<Record<number,string>>({}),[active,setActive]=useState<number|null>(null),[seconds,setSeconds]=useState(0),[error,setError]=useState(''),[prepEnd,setPrepEnd]=useState<number|null>(null),[prepSeconds,setPrepSeconds]=useState(60);
  const recorder=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),started=useRef(0),recordingUrls=useRef(new Map<number,string>());
  useEffect(()=>{let live=true;const savedUrls=recordingUrls.current;Promise.all(prompts.map((_,index)=>get<SavedRecording>(audioKey(section.id,index,scope)).then(saved=>{if(saved&&live&&!savedUrls.has(index)){const url=URL.createObjectURL(saved instanceof Blob?saved:saved.blob);savedUrls.set(index,url);setUrls(old=>({...old,[index]:url}));}}))).catch(()=>{if(live)setError('Не удалось загрузить сохранённые записи.');});return()=>{live=false;savedUrls.forEach(URL.revokeObjectURL);savedUrls.clear();if(recorder.current?.state==='recording')recorder.current.stop();stream.current?.getTracks().forEach(track=>track.stop());};},[section.id,scope]);
  useEffect(()=>{if(active===null)return;const handle=setInterval(()=>{const elapsed=Math.floor((Date.now()-started.current)/1000);setSeconds(elapsed);if(elapsed>=prompts[active].seconds&&recorder.current?.state==='recording')recorder.current.stop();},500);return()=>clearInterval(handle);},[active,section.id]);
  useEffect(()=>{if(prepEnd===null)return;const handle=setInterval(()=>{const left=Math.max(0,Math.ceil((prepEnd-Date.now())/1000));setPrepSeconds(left);if(left===0)setPrepEnd(null);},250);return()=>clearInterval(handle);},[prepEnd]);
  const start=async(index:number)=>{
    setError('');try{
      if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw new Error('Этот браузер не поддерживает запись голоса.');
      const media=await navigator.mediaDevices.getUserMedia({audio:true});stream.current=media;
      const mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(type=>MediaRecorder.isTypeSupported(type));
      const instance=new MediaRecorder(media,mime?{mimeType:mime}:undefined),chunks:BlobPart[]=[];recorder.current=instance;
      instance.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
      instance.onstop=()=>{media.getTracks().forEach(track=>track.stop());const blob=new Blob(chunks,{type:instance.mimeType});const duration=Math.min(prompts[index].seconds,Math.max(0.001,(Date.now()-started.current)/1000));if(!blob.size){setActive(null);return;}set(audioKey(section.id,index,scope),{blob,duration}).then(()=>{const old=recordingUrls.current.get(index);if(old)URL.revokeObjectURL(old);const url=URL.createObjectURL(blob);recordingUrls.current.set(index,url);setUrls(old=>({...old,[index]:url}));}).catch(()=>setError('Запись не удалось сохранить на устройстве.')).finally(()=>setActive(null));};
      instance.onerror=()=>{media.getTracks().forEach(track=>track.stop());setActive(null);setError('Ошибка записи. Проверьте разрешение на микрофон.');};
      started.current=Date.now();setSeconds(0);setActive(index);instance.start(1000);
    }catch(cause){stream.current?.getTracks().forEach(track=>track.stop());setError(String(cause));}
  };
  const sample='chartPage' in section;
  const Card=sample?'div':'section';
  const cards=prompts.map((prompt,index)=><Card className="panel" key={index}>{sample?<h3>{prompt.label}</h3>:<><span className="eyebrow">SPEAKING · {index+1} / 8</span><h2>{prompt.label}</h2></>}<p lang="en">{prompt.text}</p>{prompt.seconds===180&&<button onClick={()=>{setPrepSeconds(60);setPrepEnd(Date.now()+60000);}} disabled={prepEnd!==null}><Timer size={16}/>{prepEnd===null?'Начать минуту подготовки':`Подготовка · ${prepSeconds} сек`}</button>}<div className="actions">{active===index?<button onClick={()=>recorder.current?.stop()}><Mic size={16}/> Остановить · {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</button>:<button className="primary" disabled={active!==null} onClick={()=>start(index)}><Mic size={16}/>{urls[index]?'Перезаписать ответ':'Записать ответ'}</button>}</div>{urls[index]&&<audio controls aria-label={`Прослушать ответ ${index+1}`} src={urls[index]}/>}{urls[index]&&<SectionReview key={urls[index]} exerciseId={section.id+'-speaking-'+(index+1)} scope={scope} disabled={active!==null} read={async()=>({answers:{},recording:await readRecording(audioKey(section.id,index,scope))})}/>}</Card>);
  return <>{sample?
    <><section className="panel">
      <p>Ответьте на вопросы вслух и сохраните записи. Перед началом можно пройти разминку из PDF.</p>
      <a href={hsePdfPage(section.speaking.page)} target="_blank" rel="noreferrer">Speaking в PDF ВШЭ · стр. {section.speaking.page}</a>
    </section>
    <section className="panel"><h2>Задание 1 · Монолог</h2>{cards[0]}</section>
    <section className="panel"><h2>Задание 2 · Аргументация</h2><div className="exercise-grid">{cards.slice(1)}</div></section></>
    :<><section className="panel"><h2>Порядок ответа</h2><p>Ответьте на 3 коротких вопроса, затем подготовьте монолог за 1 минуту и говорите до 3 минут. После этого ответьте на 4 вопроса для аргументации, до 2 минут каждый. Записи сохраняются на этом устройстве. Вы можете отправить каждый ответ на проверку отдельно.</p></section>{cards}</>}
    {error&&<p className="error" role="alert">{error}</p>}
    {onCompleted&&<button className="primary" disabled={Object.keys(urls).length!==8||active!==null} onClick={onCompleted}>Завершить Speaking и экзамен</button>}
  </>;
}
