import {build} from 'esbuild';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const result=await build({entryPoints:['api/index.ts'],outfile:'dist/cloud/handler.mjs',bundle:true,packages:'external',platform:'node',format:'esm',target:'node24',metafile:true});
const inputs=Object.keys(result.metafile!.inputs);
if(inputs.some(f=>f.includes('apps/server/')||f.includes('/data/')))throw new Error('Local storage leaked into cloud dependency graph');
fs.writeFileSync('dist/cloud/metafile.json',JSON.stringify(result.metafile,null,2));
console.log(`Cloud handler bundled (${inputs.length} source files); no local SQLite/server store in dependency graph. This is not a Vercel deployment test.`);
const files=fs.readdirSync('dist/web/assets').filter(f=>/\.(js|css)$/.test(f)).sort();
const workerSource=fs.readFileSync('dist/web/sw.js','utf8');
const revision=createHash('sha256').update(JSON.stringify(files)).update(fs.readFileSync('dist/web/index.html')).update(workerSource).digest('hex').slice(0,16);
const sw=workerSource.replace("const CACHE='hse-shell-v2';",`const CACHE='hse-shell-${revision}';`)
  .replace("'/icon.svg'];",`'/icon.svg',...${JSON.stringify(files.map(file=>'/assets/'+file))}];`);
fs.writeFileSync('dist/web/sw.js',sw);
console.log('PWA shell revision:',revision);
