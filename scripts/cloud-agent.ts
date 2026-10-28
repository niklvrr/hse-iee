import fs from 'node:fs';
import path from 'node:path';
import {hash} from '../apps/cloud/utils';
export async function runCloudAgent(cmd:string){
  const origin=new URL(process.env.CLOUD_APP_URL!);if(origin.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(origin.hostname))throw new Error('HTTPS required');
  const token=process.env.HSE_AGENT_TOKEN;if(!token)throw new Error('Set HSE_AGENT_TOKEN from cloud settings; do not use your database credentials.');
  const call=async(route:string,method='GET',body?:unknown)=>{const response=await fetch(new URL(route,origin),{method,headers:{Authorization:`Bearer ${token}`,...body?{'Content-Type':'application/json'}:{}},body:body?JSON.stringify(body):undefined});const out=await response.json();if(!response.ok)throw new Error(`Cloud API ${response.status}: ${out.error}`);return out;};
  const workspace=path.resolve(process.env.AGENT_WORKSPACE??'data/cloud-agent');
  const write=(name:string,data:string|Buffer)=>{const file=path.join(workspace,name);fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});const tmp=file+'.tmp';fs.writeFileSync(tmp,data,{mode:0o600});fs.renameSync(tmp,file);};
  if(cmd==='status'){console.log(JSON.stringify(await call('/api/agent/status'),null,2));return;}
  if(cmd==='export'||cmd==='sync'){
    const result=await call('/api/agent/export');
    for(const {job,prompt,audioAssetId} of result.jobs){
      if(!/^job-[a-f0-9-]+$/.test(job.jobId)||!/^sub-[a-f0-9-]+$/.test(job.context.submissionId))throw new Error('Unsafe export ID');
      write(`agent-jobs/pending/${job.jobId}.json`,JSON.stringify(job,null,2));write(`prompts/${job.jobId}.md`,prompt);
      write(`submissions/${job.context.submissionId}/answer.md`,Object.values(job.context.answers).join('\n\n'));
      write(`submissions/${job.context.submissionId}/transcript.md`,job.context.transcript??'');
      const assetId=audioAssetId??job.context.audioAssetId;
      if(assetId){
        const {url,sha256}=await call(`/api/assets/${assetId}/download`);const u=new URL(url);if(u.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(u.hostname))throw new Error('Unsafe object URL');
        const response=await fetch(url);if(!response.ok)throw new Error('Audio download failed');const bytes=Buffer.from(await response.arrayBuffer());if(hash(bytes)!==sha256||sha256!==job.context.audioHash)throw new Error('Audio hash mismatch');
        const audioPath=job.context.audioPath;if(!/^submissions\/sub-[a-f0-9-]+\/audio(?:-[a-f0-9-]+)?\.(webm|m4a|ogg)$/.test(audioPath))throw new Error('Unsafe audio path');write(audioPath,bytes);
      }
    }
    console.log(`Exported ${result.jobs.length} pending jobs to ${workspace}. Only this account's data. Revoke the token in cloud settings.`);return;
  }
  if(cmd==='import'){
    const file=process.argv[3];if(!file||fs.statSync(file).size>1024*1024)throw new Error('Provide a result JSON <=1 MB');
    console.log(await call('/api/assessments/import','POST',JSON.parse(fs.readFileSync(file,'utf8'))));return;
  }
  throw new Error('Cloud commands: status, export, sync, import FILE');
}
