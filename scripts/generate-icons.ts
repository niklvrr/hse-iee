import fs from 'node:fs';
import zlib from 'node:zlib';
function crc32(data:Buffer){let c=0xffffffff;for(const byte of data){c^=byte;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(type:string,data:Buffer){const t=Buffer.from(type),n=Buffer.alloc(4),c=Buffer.alloc(4);n.writeUInt32BE(data.length);c.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([n,t,data,c]);}
for(const size of [192,512]){
  const raw=Buffer.alloc((size*4+1)*size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const p=y*(size*4+1)+1+x*4,nx=x/size,ny=y/size;
    const white=(nx>.22&&nx<.78&&Math.abs(ny-.3)<.018)||(nx>.22&&nx<.78&&Math.abs(ny-.7)<.018)||(ny>.3&&ny<.7&&[.22,.5,.78].some(v=>Math.abs(nx-v)<.014));
    raw[p]=white?255:54;raw[p+1]=white?255:85;raw[p+2]=white?255:214;raw[p+3]=255;
  }
  const header=Buffer.alloc(13);header.writeUInt32BE(size,0);header.writeUInt32BE(size,4);header[8]=8;header[9]=6;
  fs.mkdirSync('public',{recursive:true});fs.writeFileSync(`public/icon-${size}.png`,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));
}
