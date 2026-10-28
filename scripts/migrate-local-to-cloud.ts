import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {Store,atomic,hash} from '../apps/server/store';
const local=new Store();
try{
  const integrity=local.integrity();if(!integrity.ok)throw new Error(JSON.stringify(integrity));
  const rows=local.all('SELECT * FROM attempts ORDER BY started_at'),apply=process.argv.includes('--apply');
  console.log(JSON.stringify({mode:apply?'APPLY':'DRY RUN',attempts:rows.length,assessments:local.all('SELECT id FROM assessments').length,audio:rows.filter(a=>a.audio_file).length,unreadBrowserDrafts:'Save IndexedDB drafts through the local website before migrating.'},null,2));
  if(apply){
    const origin=new URL(process.env.CLOUD_APP_URL??'');if(origin.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(origin.hostname))throw new Error('HTTPS required');
    const token=process.env.HSE_MIGRATION_TOKEN;if(!token)throw new Error('Create a 24h migration token in cloud settings; set HSE_MIGRATION_TOKEN.');
    const backup=local.backup();console.log('Safety backup:',backup.name);
    const sourceFile=path.join(local.dir,'cloud-migration-source.json');if(!fs.existsSync(sourceFile))atomic(sourceFile,{id:randomUUID()});const source=JSON.parse(fs.readFileSync(sourceFile,'utf8')).id;
    const call=async(route:string,body:any)=>{const response=await fetch(new URL(route,origin),{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body)});const value=await response.json();if(!response.ok)throw new Error(`Migration API ${response.status}: ${value.error}`);return value;};
    const reports:any[]=[];
    reports.push(await call('/api/migration/import',{sourceId:`${source}/profile`,settings:local.settings(),tasks:local.all('SELECT * FROM task_state')}));
    for(const a of rows){
      let audioAssetId:string|undefined;
      if(a.audio_file){
        const file=path.resolve(local.dir,a.audio_file);if(!file.startsWith(path.resolve(local.dir,'submissions')+path.sep))throw new Error('Unsafe local audio path');
        const data=fs.readFileSync(file),up=await call('/api/migration/uploads',{mime:a.audio_mime,bytes:data.length,sha256:hash(data)});audioAssetId=up.id;
        if(!up.ready){const form=new FormData();for(const [k,v] of Object.entries(up.fields))form.append(k,String(v));form.append('file',new Blob([data],{type:a.audio_mime}));const upload=await fetch(up.url,{method:'POST',body:form});if(!upload.ok)throw new Error('S3 upload failed');await call(`/api/migration/assets/${up.id}/complete`,{});}
      }
      reports.push(await call('/api/migration/import',{sourceId:`${source}/${a.id}`,attempt:a,audioAssetId,history:local.all('SELECT * FROM answer_history WHERE attempt_id=?',a.id),jobs:local.all('SELECT * FROM agent_jobs WHERE submission_id=?',a.id),assessments:local.all('SELECT * FROM assessments WHERE submission_id=?',a.id),reviews:local.all('SELECT * FROM review_items WHERE attempt_id=?',a.id)}));
    }
    const report={schemaVersion:'1.0',completedAt:new Date().toISOString(),source,backup:backup.name,reports,verifiedCounts:{attempts:reports.filter(r=>r.attemptId).length,expectedAttempts:rows.length},limitations:['PDF files and unbound historical audio are not migrated by this command. Upload PDF through cloud materials. Source remains unchanged.']};
    atomic(path.join(local.dir,`migration-report-${Date.now()}.json`),report);console.log(JSON.stringify(report,null,2));
  }
}catch(e){console.error(String(e));process.exitCode=1;}finally{local.close();}
