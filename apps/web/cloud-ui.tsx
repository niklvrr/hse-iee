import React,{useEffect,useRef,useState} from 'react';
import {NavLink} from 'react-router-dom';
import {get,set} from 'idb-keyval';
import {api,configureClient,clientMode,clearPrivateCache,cacheKey,syncPending,download} from './api';
import {PublicMaterials} from './materials-catalog';
type Data=Record<string,any>;
export function MobileNav(){return <nav className="bottom-nav" aria-label="Мобильная навигация"><NavLink to="/" end>Главная</NavLink><NavLink to="/plan">План</NavLink><NavLink to="/skills/reading">Практика</NavLink><NavLink to="/checks">Проверки</NavLink><NavLink to="/settings">Аккаунт</NavLink></nav>;}
export function ReadingTools({attemptId}:{attemptId:string}){
  const [size,setSize]=useState(17),[notes,setNotes]=useState('');
  useEffect(()=>{get(cacheKey(`reading-${attemptId}`)).then(v=>{if(v){setSize(v.size);setNotes(v.notes);}}).catch(()=>{});},[attemptId]);
  useEffect(()=>{document.documentElement.style.setProperty('--reading-font',`${size}px`);},[size]);
  const save=(next:Data)=>set(cacheKey(`reading-${attemptId}`),next).catch(()=>{});
  return <div className="reading-tools"><label>Размер текста <input aria-label="Размер текста" type="range" min="15" max="26" value={size} onChange={e=>{const value=Number(e.target.value);setSize(value);save({size:value,notes});}}/></label><button onClick={()=>document.querySelector('.passage')?.scrollIntoView({behavior:'smooth'})}>К тексту</button><button onClick={()=>document.querySelector('.questions')?.scrollIntoView({behavior:'smooth'})}>К вопросам</button><details><summary>Личные заметки · только на этом устройстве</summary><textarea aria-label="Заметки Reading" value={notes} onChange={e=>{setNotes(e.target.value);save({size,notes:e.target.value});}}/><button onClick={()=>{const text=window.getSelection()?.toString()??'';if(text){const value=notes+'\n'+text;setNotes(value);save({size,notes:value});}}}>Добавить выделенный текст</button></details></div>;
}
export function CloudPreferences({initial,onSaved}:{initial:Data;onSaved:()=>Promise<void>}){
  const [value,setValue]=useState(initial),[status,setStatus]=useState('');
  return <section className="panel"><h2>Учебный профиль</h2><form onSubmit={async e=>{e.preventDefault();try{await api('/api/settings','PUT',value);await onSaved();setStatus('Сохранено в облаке');}catch(e){setStatus(String(e));}}}><label className="field">Имя<input required maxLength={80} value={value.name} onChange={e=>setValue({...value,name:e.target.value})}/></label><label className="field">Начало плана<input type="date" required value={value.startDate} onChange={e=>setValue({...value,startDate:e.target.value})}/></label><label className="field">Цель<input type="number" min="1" max="10" required value={value.goal} onChange={e=>setValue({...value,goal:Number(e.target.value)})}/></label><button className="primary">Сохранить профиль</button><p role="status">{status}</p></form></section>;
}
export function CloudGate({children}:{children:React.ReactNode}){
  const [session,setSession]=useState<Data|null>(null),[error,setError]=useState(''),[offline,setOffline]=useState<Data|null>(null);
  useEffect(()=>{(async()=>{
    const response=await fetch('/api/auth/session',{credentials:'same-origin'});
    if(response.status===404){configureClient('local');setSession({mode:'local',authenticated:true});return;}
    if(!response.ok)throw new Error('Облачная конфигурация недоступна. Проверьте переменные Vercel.');
    const s=await response.json();configureClient('cloud',s.user?.id??'anonymous',s.csrf??'');setSession(s);fetch('/api/public/study').catch(()=>{});
  })().catch(async e=>{setError(e.message);setOffline(await caches.match('/api/public/study').then(r=>r?.json()).catch(()=>null));});},[]);
  useEffect(()=>{const expired=()=>setError('Сессия истекла или аккаунт изменился. Локальные черновики сохранены под прежним аккаунтом. Перезагрузите страницу для повторного входа.');window.addEventListener('hse-auth-required',expired);return()=>window.removeEventListener('hse-auth-required',expired);},[]);
  if(!session)return <div className="boot"><h1>HSE English Prep</h1><p>{error||'Проверяем режим и безопасную сессию…'}</p>{offline&&<><h2>Загруженная теория · офлайн</h2><p>Приватные данные после перезапуска доступны только после входа. Уже открытый редактор сохраняет офлайн-черновики.</p>{offline.lessons.map((l:Data)=><details className="panel" key={l.id}><summary>{l.title}</summary><p>{l.explanation}</p><blockquote>{l.example}</blockquote></details>)}</>}</div>;
  if(session.mode==='cloud'&&!session.authenticated)return location.pathname==='/materials'?<PublicMaterials/>:<div className="boot"><h1>Ваш английский. На любом устройстве.</h1><p>HSE English Prep · безопасный вход через Telegram</p>{session.telegramConfigured?<a className="button primary" href="/api/auth/login">Войти через Telegram</a>:<p role="alert">Владелец ещё не подключил Telegram OIDC. Фиктивного входа нет.</p>}<a className="button" href="/materials">Учебные PDF</a><p>Проверку Writing и Speaking выполняет подключённый вами агент через MCP.</p></div>;
  return <>{error&&<div className="pwa-update" role="alert">{error} <button onClick={()=>location.reload()}>Перезагрузить</button></div>}{children}{session.mode==='cloud'&&<SyncStatus/>}<PWAUpdates/></>;
}
function SyncStatus(){
  const [count,setCount]=useState(0),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
  const check=async()=>setCount((await get(cacheKey('outbox'))??[]).length);
  useEffect(()=>{check();window.addEventListener('hse-sync',check);const online=()=>{setStatus('Восстановлена сеть: синхронизируем…');syncPending().then(()=>{setStatus('Очередь синхронизирована. Перезагрузите открытую попытку перед редактированием.');check();}).catch(e=>setStatus(String(e)));};window.addEventListener('online',online);return()=>{window.removeEventListener('hse-sync',check);window.removeEventListener('online',online);};},[]);
  if(!count&&!status)return null;
  return <div className="sync-status" role="status">{status||`${count} изменений ожидают синхронизации`} <button disabled={busy} onClick={async()=>{setBusy(true);try{await syncPending();await check();setStatus('Очередь синхронизирована. Перезагрузите открытую попытку перед редактированием.');}catch(e){setStatus(String(e));}finally{setBusy(false);}}}>Синхронизировать</button></div>;
}
function activateUpdate(worker:ServiceWorker,container:ServiceWorkerContainer){
  return new Promise<void>((resolve,reject)=>{
    function finish(error?:Error){
      clearTimeout(timer);
      container.removeEventListener('controllerchange',check);
      worker.removeEventListener('statechange',check);
      if(error)reject(error);else resolve();
    }
    function check(){
      if(container.controller===worker||worker.state==='activated')finish();
      else if(worker.state==='redundant')finish(new Error('Обновление прервалось. Нажмите «Обновить» ещё раз.'));
    }
    const timer=window.setTimeout(()=>finish(new Error('Обновление не завершилось. Проверьте соединение и повторите попытку.')),10000);
    container.addEventListener('controllerchange',check);
    worker.addEventListener('statechange',check);
    try{worker.postMessage({type:'SKIP_WAITING'});check();}
    catch{finish(new Error('Не удалось запустить обновление. Нажмите «Обновить» ещё раз.'));}
  });
}

function PWAUpdates(){
  const registration=useRef<ServiceWorkerRegistration|null>(null);
  const [available,setAvailable]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{
    if(!('serviceWorker'in navigator)||!import.meta.env.PROD)return;
    const container=navigator.serviceWorker,events=new AbortController();
    let controller=container.controller;
    function controllerChanged(){
      if(controller&&container.controller&&container.controller!==controller)setAvailable(true);
      controller=container.controller;
    }
    container.addEventListener('controllerchange',controllerChanged,{signal:events.signal});
    container.register('/sw.js',{updateViaCache:'none'}).then(current=>{
      if(events.signal.aborted)return;
      registration.current=current;
      function watchInstallation(){
        const worker=current.installing;
        function check(){
          if(current.waiting&&(current.active||container.controller))setAvailable(true);
        }
        worker?.addEventListener('statechange',check,{signal:events.signal});
        check();
      }
      current.addEventListener('updatefound',watchInstallation,{signal:events.signal});
      watchInstallation();
    }).catch(()=>{});
    return()=>events.abort();
  },[]);
  async function update(){
    if(busy)return;
    if(!navigator.onLine){setError('Для обновления подключитесь к интернету.');return;}
    setBusy(true);setError('');
    try{
      const waiting=registration.current?.waiting;
      if(waiting)await activateUpdate(waiting,navigator.serviceWorker);
      window.location.reload();
    }catch(cause){setError(cause instanceof Error?cause.message:String(cause));setBusy(false);}
  }
  return available?<div className="pwa-update"><span role={error?'alert':'status'}>{error||'Доступна новая версия. Сначала сохраните ответы.'}</span> <button onClick={update} disabled={busy}>{busy?'Обновляем…':'Обновить'}</button></div>:null;
}
export function CloudAccount(){
  const [message,setMessage]=useState(''),[token,setToken]=useState(''),[tokens,setTokens]=useState<Data[]>([]);
  const [assets,setAssets]=useState<Data[]>([]);
  const load=()=>api('/api/auth/tokens').then(setTokens);useEffect(()=>{load().catch(()=>{});},[]);
  useEffect(()=>{api('/api/assets').then(setAssets).catch(()=>{});},[]);
  return <>
    <section className="panel"><h2>Облачный аккаунт</h2><p>Telegram защищает ваши ответы. Проверку Writing и Speaking выполняет ваш внешний агент через MCP; сервер не вызывает платный OpenAI API.</p><button onClick={async()=>{if(!confirm('Выйти? Несинхронизированные данные этого аккаунта на устройстве будут удалены. Экспортируйте их перед выходом.'))return;try{await api('/api/auth/logout','POST',{});await clearPrivateCache();location.reload();}catch(e){setMessage(String(e));}}}>Выйти</button> <button onClick={async()=>{if(!confirm('Удалить аккаунт, ответы, записи и проверки? Это действие нельзя отменить.'))return;try{await api('/api/account','DELETE',undefined,{'X-Confirm-Delete':'DELETE'});await clearPrivateCache();location.reload();}catch(e){setMessage(String(e));}}}>Удалить аккаунт</button></section>
    <section className="panel"><h2>Подключить своего агента</h2><p>После завершения Writing или Speaking подготовьте задание для проверки. Создайте agent token и добавьте в MCP-клиент сервер <code>{location.origin+'/api/mcp'}</code> с заголовком <code>Authorization: Bearer &lt;token&gt;</code>. Попросите агента найти ожидающие задания, проверить работу и отправить разбор. Токен действует 24 часа и показывается один раз. Отзывайте его после проверки.</p><div className="actions">{['agent','migration'].map(scope=><button key={scope} onClick={async()=>{try{const r=await api('/api/auth/tokens','POST',{scope,label:scope==='agent'?'MCP reviewer':'Local data migration'});setToken(r.token);await load();}catch(e){setMessage(String(e));}}}>Создать {scope} token</button>)}</div>{token&&<><pre>{token}</pre><button onClick={()=>{download('hse-access-token.txt',token,'text/plain');setToken('');}}>Скачать и скрыть</button></>}{tokens.map(t=><p key={t.id}>{t.label} · {t.scope} · до {new Date(t.expires_at).toLocaleString()} <button onClick={async()=>{await api(`/api/auth/tokens/${t.id}`,'DELETE');await load();}}>Отозвать</button></p>)}</section>
    <section className="panel"><h2>Приватные файлы</h2><p>До 200 последних объектов; сюда входят прежние записи, сохранённые при перезаписи. Удаление необратимо и освобождает квоту.</p>{assets.length?assets.map(a=><p key={a.id}>{a.name??a.kind} · {Math.round(a.bytes/1024)} KB · {a.status} <button onClick={async()=>{if(!confirm('Удалить файл из облака? Связанные ответы и оценки сохранятся.'))return;try{await api(`/api/assets/${a.id}`,'DELETE');setAssets(await api('/api/assets'));}catch(e){setMessage(String(e));}}}>Удалить</button>{a.status==='ready'&&<button onClick={async()=>{try{const r=await api(`/api/assets/${a.id}/download`);window.open(r.url,'_blank','noopener,noreferrer');}catch(e){setMessage(String(e));}}}>Скачать</button>}</p>):<p>Загруженных файлов пока нет.</p>}</section>
    <section className="panel"><h2>Экспорт и приватность</h2><p>Экспорт metadata содержит все ответы, ревизии и оценки. Аудио скачивается отдельно по защищённым маршрутам. Полный облачный backup/restore через браузер пока не реализован; используйте PITR провайдера и приватный S3 backup.</p><a className="button" href="/api/export">Скачать свои данные</a> <a className="button" href="/api/export?kind=writing">Writing · Markdown</a> <a className="button" href="/api/export?kind=csv">Аналитика · CSV</a></section>{message&&<p role="alert">{message}</p>}
  </>;
}
