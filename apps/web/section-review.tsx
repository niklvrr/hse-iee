import {useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {api,cacheKey} from './api';

type ReviewInput={answers:Record<string,string>;recording?:{blob:Blob;duration:number}};
type Attempt={id:string;status:string;revision:number;answers:Record<string,string>;audioUrl:string|null;assessments:unknown[]};

function hex(bytes:ArrayBuffer){return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');}

async function submissionKey(scope:string,exerciseId:string,input:ReviewInput){
  const audio=input.recording?hex(await crypto.subtle.digest('SHA-256',await input.recording.blob.arrayBuffer())):null;
  const answers=Object.entries(input.answers).sort(([left],[right])=>left.localeCompare(right));
  const digest=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([scope,exerciseId,answers,audio]))));
  return `${digest.slice(0,8)}-${digest.slice(8,12)}-4${digest.slice(13,16)}-8${digest.slice(17,20)}-${digest.slice(20,32)}`;
}

export function SectionReview({exerciseId,scope,read,disabled=false,version}:{exerciseId:string;scope:string;read:()=>ReviewInput|Promise<ReviewInput>;disabled?:boolean;version?:string}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[sent,setSent]=useState<{id:string;completed:boolean;version?:string}|null>(null);
  const submitting=useRef(false);
  async function send(){
    if(submitting.current)return;
    submitting.current=true;setBusy(true);setError('');
    const account=cacheKey('');
    const ensureAccount=()=>{
      if(cacheKey('')!==account)throw new Error('Аккаунт изменился. Откройте задание снова.');
    };
    try{
      const input=await read(),operation=await submissionKey(scope,exerciseId,input);
      ensureAccount();
      let attempt=await api<Attempt>('/api/attempts','POST',{exerciseId},{'X-Operation-ID':operation});
      const url=`/api/attempts/${attempt.id}`;
      if(attempt.status==='active'){
        if(Object.entries(input.answers).some(([key,value])=>attempt.answers[key]!==value)){
          ensureAccount();
          attempt=await api<Attempt>(url,'PUT',{revision:attempt.revision,answers:input.answers});
        }
        if(input.recording&&!attempt.audioUrl){
          ensureAccount();
          attempt=await api<Attempt>(url+'/audio','POST',input.recording.blob,{'X-Audio-Duration':String(input.recording.duration)});
        }
        ensureAccount();
        attempt=await api<Attempt>(url+'/finish','POST',{});
      }
      ensureAccount();
      const completed=attempt.assessments.length>0;
      if(!completed)await api(url+'/queue','POST',{});
      setSent({id:attempt.id,completed,version});
      window.dispatchEvent(new Event('hse-review-queued'));
    }catch(cause){setError(cause instanceof Error?cause.message:String(cause));}
    finally{submitting.current=false;setBusy(false);}
  }
  return <div className="actions">
    <button type="button" onClick={send} disabled={disabled||busy}>{busy?'Отправляем…':'Отправить на ИИ-проверку'}</button>
    {sent&&sent.version===version&&<span role="status">{sent.completed?'Ответ уже проверен.':'Ответ в очереди.'} <Link to={`/practice/${sent.id}`}>Открыть проверку</Link></span>}
    {error&&<span className="error" role="alert">{error}</span>}
  </div>;
}
