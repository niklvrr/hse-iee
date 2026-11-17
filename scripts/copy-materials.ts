import fs from 'node:fs';
import path from 'node:path';
import {bundledMaterials} from '../apps/web/materials-catalog.js';

const source='matirials',target='public/pdf';
fs.mkdirSync(target,{recursive:true});
for(const material of bundledMaterials){
  const from=path.join(source,material.name);
  if(!fs.existsSync(from))throw new Error('Missing bundled PDF: '+from);
  const bytes=fs.statSync(from).size;
  if(bytes!==material.bytes)throw new Error('Bundled PDF size changed: '+from);
  const contents=fs.readFileSync(from);
  if(contents.toString('ascii',0,5)!=='%PDF-')throw new Error('Invalid bundled PDF: '+from);
  fs.copyFileSync(from,path.join(target,material.file));
}
console.log('Copied '+bundledMaterials.length+' bundled PDFs.');
