import fs from 'node:fs';
import path from 'node:path';
import { atomic, Store } from '../apps/server/store';
import {runCloudAgent} from './cloud-agent';
if(process.env.CLOUD_APP_URL){try{await runCloudAgent(process.argv[2]);}catch(e){console.error(String(e));process.exitCode=1;}}
else {
const store=new Store();
try{
  const cmd=process.argv[2];
   if(cmd==='status')console.log(JSON.stringify(store.state().jobs,null,2));
  else if(cmd==='export'){
    const dir=path.join(store.dir,'agent-jobs/export');
    for(const row of store.all("SELECT json FROM agent_jobs WHERE status='pending'")){
      const job=JSON.parse(row.json);atomic(path.join(dir,`${job.jobId}.json`),job);atomic(path.join(dir,`${job.jobId}.md`),store.prompt(job),true);
    }console.log(`Exported pending jobs: ${dir}. Audio remains under data/submissions; attach it separately.`);
  }else if(cmd==='import'){
    const file=process.argv[3];if(!file)throw new Error('Usage: npm run agent:import -- /absolute/path/report.json');
    if(fs.statSync(file).size>1024*1024)throw new Error('Max report size: 1 MB');
    console.log(store.importResult(JSON.parse(fs.readFileSync(file,'utf8'))));
  }else if(cmd==='validate'){const result=store.integrity();console.log(JSON.stringify(result,null,2));if(!result.ok)process.exitCode=1;}
  else if(cmd==='rebuild'){store.rebuild();console.log('File projections rebuilt from SQLite');}
  else throw new Error('Commands: status, export, import FILE, validate, rebuild');
}catch(e){console.error(String(e));process.exitCode=1;}finally{store.close();}
}
import 'dotenv/config';
