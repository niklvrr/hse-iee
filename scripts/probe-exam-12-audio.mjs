import {createHash} from 'node:crypto';
import {writeFile,unlink} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const urls=[
  'https://voa-audio.voanews.eu/vle/2024/02/01/01000000-0a00-0242-743c-08dc23481558_hq.mp3?download=1',
  'https://voa-audio.voanews.eu/vle/2021/12/09/f05d7b88-cc77-4284-858f-cae9c6bc2313_hq.mp3?download=1',
  'https://voa-audio.voanews.eu/vle/2021/07/13/7b12a577-7978-4b11-b10b-4809c8b28ed5_hq.mp3?download=1',
];

for(const [index,url] of urls.entries()){
  const file=join(tmpdir(),`exam-12-listening-${index+1}.mp3`);
  try{
    const response=await fetch(url,{signal:AbortSignal.timeout(30000)});
    if(!response.ok)throw new Error(`HTTP ${response.status}`);
    const bytes=Buffer.from(await response.arrayBuffer());
    await writeFile(file,bytes);
    const sha256=createHash('sha256').update(bytes).digest('hex');
    let duration='ffprobe-unavailable';
    try{duration=execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',file],{encoding:'utf8'}).trim();}catch{}
    console.log(`exam-12-listening-${index+1} sha256=${sha256} duration=${duration} bytes=${bytes.length}`);
  }catch(error){
    console.log(`exam-12-listening-${index+1} probe-error=${error instanceof Error?error.message:String(error)}`);
  }finally{
    await unlink(file).catch(()=>{});
  }
}
