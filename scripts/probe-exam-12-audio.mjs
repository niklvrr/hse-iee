import {createHash} from 'node:crypto';
import {writeFile,unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const urls=[
  'https://voa-audio.voanews.eu/vle/2024/02/01/01000000-0a00-0242-743c-08dc23481558_hq.mp3?download=1',
  'https://voa-audio.voanews.eu/vle/2021/12/09/f05d7b88-cc77-4284-858f-cae9c6bc2313_hq.mp3?download=1',
  'https://voa-audio.voanews.eu/vle/2021/07/13/7b12a577-7978-4b11-b10b-4809c8b28ed5_hq.mp3?download=1',
];

function mp3Duration(bytes){
  let offset=0,frames=0,duration=0;
  if(bytes.toString('ascii',0,3)==='ID3'){
    offset=10+((bytes[6]&127)<<21)+((bytes[7]&127)<<14)+((bytes[8]&127)<<7)+(bytes[9]&127);
    if(bytes[5]&16)offset+=10;
  }
  const mpeg1Bitrates=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320];
  const mpeg2Bitrates=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];
  const sampleRates=[44100,48000,32000];
  while(offset+4<=bytes.length){
    const a=bytes[offset],b=bytes[offset+1],c=bytes[offset+2];
    const version=(b>>3)&3,layer=(b>>1)&3,rateIndex=(c>>2)&3,bitrateIndex=(c>>4)&15;
    if(a!==255||(b&224)!==224||version===1||layer!==1||rateIndex===3||bitrateIndex===0||bitrateIndex===15){offset++;continue;}
    const mpeg1=version===3;
    const bitrate=(mpeg1?mpeg1Bitrates:mpeg2Bitrates)[bitrateIndex];
    const sampleRate=sampleRates[rateIndex]/(mpeg1?1:version===2?2:4);
    const frameSize=Math.floor((mpeg1?144000:72000)*bitrate/sampleRate)+((c>>1)&1);
    if(frameSize<4||offset+frameSize>bytes.length){offset++;continue;}
    duration+=(mpeg1?1152:576)/sampleRate;
    frames++;
    offset+=frameSize;
  }
  return {duration:duration.toFixed(6),frames};
}

for(const [index,url] of urls.entries()){
  const file=join(tmpdir(),`exam-12-listening-${index+1}.mp3`);
  try{
    const response=await fetch(url,{signal:AbortSignal.timeout(30000)});
    if(!response.ok)throw new Error(`HTTP ${response.status}`);
    const bytes=Buffer.from(await response.arrayBuffer());
    await writeFile(file,bytes);
    const sha256=createHash('sha256').update(bytes).digest('hex');
    const {duration,frames}=mp3Duration(bytes);
    console.log(`exam-12-listening-${index+1} sha256=${sha256} duration=${duration} frames=${frames} bytes=${bytes.length}`);
  }catch(error){
    console.log(`exam-12-listening-${index+1} probe-error=${error instanceof Error?error.message:String(error)}`);
  }finally{
    await unlink(file).catch(()=>{});
  }
}
