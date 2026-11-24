import {get,set,del,keys} from 'idb-keyval';
let mode:'local'|'cloud'='local',csrf='',user='local';
let syncing=false;
export const clientMode=()=>mode;
export const cacheKey=(key:string)=>`${mode}:${user}:${key}`;
export function configureClient(next:'local'|'cloud',identity='local',token=''){mode=next;user=identity;csrf=token;}
export async function clearPrivateCache(){for(const key of await keys())if(typeof key==='string'&&key.startsWith(`${mode}:${user}:`))await del(key);}
export class ApiError extends Error {constructor(message:string,public status:number,public code?:string,public details?:unknown){super(message);}}
export async function api<T=any>(url:string, method='GET', body?:unknown, headers:Record<string,string>={}) : Promise<T> {
  const binary=body instanceof Blob;
  if(mode==='cloud'&&binary&&method==='POST'){
    if(url==='/api/materials'){await uploadPrivate(body as Blob,{kind:'material',name:decodeURIComponent(headers['X-File-Name']??'material.pdf')});return {saved:true} as T;}
    const recording=url.match(/^\/api\/attempts\/([^/]+)\/audio$/);
    if(recording){await uploadPrivate(body as Blob,{kind:'audio',attemptId:recording[1],durationSeconds:Number(headers['X-Audio-Duration'])});return api<T>(`/api/attempts/${recording[1]}`);}
  }
  const operation=headers['X-Operation-ID']??crypto.randomUUID();
  let response:Response;
  try{response=await fetch(url,{method,credentials:'same-origin',headers:{...(mode==='cloud'?{'X-Account-ID':user}:{}),...(method!=='GET'?{'X-Local-Client':'hse-prep','X-CSRF-Token':csrf,'X-Operation-ID':operation}:{}),...(body!==undefined?{'Content-Type':binary?(body as Blob).type:'application/json'}:{}),...headers},body:body===undefined?undefined:binary?body as Blob:JSON.stringify(body)});}
  catch(e){
    if(mode==='cloud'&&method==='PUT'&&/^\/api\/attempts\/[^/]+$/.test(url)){
      const key=cacheKey('outbox'),queue=await get(key)??[];
      if(!queue.some((q:any)=>q.url===url&&JSON.stringify(q.body)===JSON.stringify(body)))queue.push({url,method,body,operation,at:Date.now()});
      await set(key,queue);window.dispatchEvent(new Event('hse-sync'));
      throw new ApiError('Нет сети: черновик сохранён на устройстве и поставлен в очередь. Облачное сохранение ещё не подтверждено.',0,'offline_queued');
    }throw e;
  }
  if(mode==='cloud'&&response.status===403&&response.headers.get('x-vercel-mitigated')==='challenge'){
    throw new ApiError('Vercel запросил проверку браузера. Откройте сайт в новой вкладке, дождитесь его загрузки и повторите сохранение.',403,'browser_check_required');
  }
  if(!response.ok){let error;try{error=await response.json();}catch{}if(mode==='cloud'&&response.status===401)window.dispatchEvent(new Event('hse-auth-required'));throw new ApiError(error?.error??`Ошибка ${response.status}`,response.status,error?.code,error?.details);}
  return response.json();
}
export async function syncPending(){
  if(mode!=='cloud')return {pending:0};
  if(syncing)throw new Error('Синхронизация уже выполняется');
  syncing=true;
  try{
  const key=cacheKey('outbox'),queue:any[]=await get(key)??[];
  while(queue.length){
    const item=queue[0];
    const result=await api(item.url,item.method,item.body,{'X-Operation-ID':item.operation});
    queue.shift();
    // Only rebase our own offline sequence after a confirmed accepted write. A different device still causes 409.
    const next=queue.find(q=>q.url===item.url);if(next&&next.body.revision===item.body.revision){next.body.revision=result.acceptedRevision??result.revision;next.operation=crypto.randomUUID();}
    await set(key,queue);
  }window.dispatchEvent(new Event('hse-sync'));return {pending:0};
  }finally{syncing=false;}
}
export async function uploadPrivate(blob:Blob,metadata:Record<string,unknown>){
  const bytes=await blob.arrayBuffer(),digest=await crypto.subtle.digest('SHA-256',bytes),sha256=Array.from(new Uint8Array(digest)).map(b=>b.toString(16).padStart(2,'0')).join('');
  const mime=blob.type.split(';')[0];const key=cacheKey(`upload:${sha256}`);let upload=await get(key);
  if(!upload){upload=await api('/api/assets/upload','POST',{...metadata,mime,bytes:blob.size,sha256});await set(key,{...upload,blob,metadata});}
  const form=new FormData();for(const [k,v] of Object.entries(upload.fields))form.append(k,String(v));form.append('file',blob);
  let response:Response;try{response=await fetch(upload.url,{method:'POST',body:form});}catch(e){await del(key);throw e;}
  if(!response.ok){await del(key);throw new Error('Загрузка прервана. Запись остаётся на устройстве; повторите загрузку.');}
  const result=await api(`/api/assets/${upload.id}/complete`,'POST',{});await del(key);return result;
}
export function download(name:string,value:unknown,type='application/json'){
  const url=URL.createObjectURL(new Blob([typeof value==='string'?value:JSON.stringify(value,null,2)],{type}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
