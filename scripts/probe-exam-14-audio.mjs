import {createHash} from 'node:crypto';
import {readFile,unlink} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const urls=[
  'https://voa-audio.voanews.eu/vle/2021/11/11/b2784b9a-2afc-4b91-af2c-b525e059d967.mp3?download=1',
  'https://voa-audio.voanews.eu/vle/2017/01/27/7b896a9e-66ad-4639-9684-4454ccc4aa27.mp3?download=1',
  'https://voa-audio.voanews.eu/vle/2019/08/23/6ba33a62-ec09-496c-9a2e-534d12421e44.mp3?download=1',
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
  const file=join(tmpdir(),`exam-14-listening-${index+1}.mp3`);
  try{
    execFileSync('curl',['--fail','--location','--retry','2','--retry-all-errors','--connect-timeout','15','--max-time','75','--silent','--show-error','--output',file,url],{timeout:180000});
    const bytes=await readFile(file);
    const sha256=createHash('sha256').update(bytes).digest('hex');
    const {duration,frames}=mp3Duration(bytes);
    console.log(`exam-14-listening-${index+1} sha256=${sha256} duration=${duration} frames=${frames} bytes=${bytes.length}`);
  }catch(error){
    console.log(`exam-14-listening-${index+1} probe-error=${error instanceof Error?error.message:String(error)}`);
  }finally{
    await unlink(file).catch(()=>{});
  }
}
