import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AppError, atomic, hash, root, Store } from './store';
import { Id } from '../../packages/shared/schema';

export async function createApp(store = new Store(), production = process.env.NODE_ENV === 'production') {
  const app=express();app.disable('x-powered-by');
  app.use((req,res,next)=>{
    const host=req.headers.host??'';
    if(!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host))return res.status(403).json({error:'Local host only'});
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Permissions-Policy','microphone=(self), camera=()');
    if(req.path.startsWith('/api')){
      res.setHeader('Cache-Control','no-store');
      if(!['GET','HEAD'].includes(req.method)){
        if(req.headers['x-local-client']!=='hse-prep')return res.status(403).json({error:'Local client header required'});
        if(req.headers.origin && req.headers.origin!==`http://${host}`)return res.status(403).json({error:'Cross-origin write rejected'});
      }
    } next();
  });
  app.use(express.json({limit:'100mb',type:'application/json'}));
  const route=(fn:(req:express.Request,res:express.Response)=>unknown):express.RequestHandler=>(req,res,next)=>{try{fn(req,res);}catch(e){next(e);}};
  const param=(r:express.Request)=>Id.parse(r.params.id);
  app.get('/api/state',route((_r,s)=>s.json(store.state())));
  app.put('/api/settings',route((r,s)=>s.json(store.setSettings(r.body))));
  app.post('/api/attempts',route((r,s)=>{const b=z.object({exerciseId:Id,timed:z.boolean().default(false)}).parse(r.body);s.status(201).json(store.create(b.exerciseId,b.timed,z.uuid().safeParse(r.headers['x-operation-id']).data));}));
  app.get('/api/attempts/:id',route((r,s)=>s.json(store.view(store.attempt(param(r))))));
  app.put('/api/attempts/:id',route((r,s)=>s.json(store.save(param(r),r.body))));
  app.post('/api/attempts/:id/finish',route((r,s)=>s.json(store.finish(param(r)))));
  app.post('/api/attempts/:id/audio',express.raw({type:['audio/*','application/octet-stream'],limit:'30mb'}),route((r,s)=>{
    if(!Buffer.isBuffer(r.body))throw new AppError('Ожидается аудиофайл');s.json(store.audio(param(r),r.body,r.headers['content-type']??''));
  }));
  app.get('/api/attempts/:id/audio',route((r,s)=>{
    const a=store.attempt(param(r));if(!a.audio_file)throw new AppError('Запись не найдена',404);
    const file=path.resolve(store.dir,a.audio_file);if(!file.startsWith(path.resolve(store.dir,'submissions')+path.sep))throw new AppError('Недопустимый путь');
    s.type(a.audio_mime).sendFile(file);
  }));
  app.post('/api/attempts/:id/queue',route((r,s)=>s.json(store.queue(param(r)))));
  app.get('/api/jobs/:id/export',route((r,s)=>{
    const j=store.one('SELECT json FROM agent_jobs WHERE id=?',param(r));if(!j)throw new AppError('Задание не найдено',404);
    const job=JSON.parse(j.json);s.json({job,prompt:store.prompt(job)});
  }));
  app.post('/api/assessments/import',route((r,s)=>s.json(store.importResult(r.body))));
  app.put('/api/tasks/:id',route((r,s)=>{
    const id=param(r);if(!/^day-(?:[1-9]|1[0-4])-(reading|writing|listening|speaking)$/.test(id))throw new AppError('Неизвестная задача');
    const b=z.object({day:z.number().int().min(1).max(14),done:z.boolean()}).parse(r.body);
    store.run('INSERT INTO task_state VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET day=excluded.day,done=excluded.done',id,b.day,+b.done);store.rebuild();s.json({saved:true});
  }));
  app.post('/api/reviews/:id',route((r,s)=>s.json(store.review(param(r),z.object({answer:z.string().max(500)}).parse(r.body).answer))));
  app.get('/api/integrity',route((_r,s)=>s.json(store.integrity())));
  app.post('/api/backups',route((_r,s)=>s.json({name:store.backup().name})));
  app.get('/api/backups/:id',route((r,s)=>{
    const name=String(r.params.id);if(!/^backup-[0-9]+-[a-f0-9]+\.json$/.test(name))throw new AppError('Неверное имя');
    s.download(path.join(store.dir,'backups',name));
  }));
  app.post('/api/restore',route((r,s)=>{
    if(r.headers['x-confirm-restore']!=='RESTORE')throw new AppError('Подтверждение восстановления обязательно');s.json(store.restore(r.body));
  }));
  app.get('/api/export',route((r,s)=>{
    const kind=String(r.query.kind??'all');
    if(kind==='csv'){
      const rows=store.all('SELECT id,skill,status,started_at,submitted_at,result FROM attempts');
      s.attachment('analytics.csv').type('text/csv').send('id,skill,status,started_at,submitted_at,percent\n'+rows.map(a=>[a.id,a.skill,a.status,a.started_at,a.submitted_at,a.result?JSON.parse(a.result).percent:''].join(',')).join('\n'));return;
    }
    if(kind==='writing'){
      s.attachment('writing.md').type('text/markdown').send(store.all("SELECT * FROM attempts WHERE skill='writing'").map(a=>`# ${a.id}\n\n${JSON.parse(a.snapshot).instructions}\n\n${Object.values(JSON.parse(a.answers)).join('\n\n')}`).join('\n\n---\n\n'));return;
    }
    s.attachment('hse-progress.json').json(store.backup().value);
  }));
  app.get('/api/attempts/:id/export',route((r,s)=>{
    const a=store.attempt(param(r));s.attachment(`${a.id}.json`).json({schemaVersion:'1.0',attempt:store.view(a),audio:a.audio_file?{mime:a.audio_mime,sha256:hash(fs.readFileSync(path.join(store.dir,a.audio_file))),base64:fs.readFileSync(path.join(store.dir,a.audio_file)).toString('base64')}:null});
  }));
  function materials(){
    const result:Record<string,any>[]=[];
    for(const folder of ['matirials','materials']){
      const dir=path.join(root,folder);if(!fs.existsSync(dir))continue;
      for(const name of fs.readdirSync(dir)){
        if(!/\.(pdf|txt|md|mp3|webm|ogg|m4a|png|jpg|jpeg)$/i.test(name))continue;
        const full=path.join(dir,name);if(!fs.lstatSync(full).isFile())continue;
        const id=hash(`${folder}/${name}`).slice(0,24),state=store.one('SELECT * FROM material_state WHERE id=?',id);
        result.push({id,name,folder,bytes:fs.statSync(full).size,type:path.extname(name).slice(1).toLowerCase(),url:`/api/materials/${id}/file`,favorite:!!state?.favorite,studied:!!state?.studied,tags:state?.tags??'',description:'Локальный пользовательский файл. Содержимое не анализировалось; права на распространение не установлены.'});
      }
    }return result;
  }
  app.get('/api/materials',route((_r,s)=>s.json(materials())));
  app.get('/api/materials/:id/file',route((r,s)=>{
    const m=materials().find(m=>m.id===param(r));if(!m)throw new AppError('Материал не найден',404);
    s.sendFile(path.join(root,m.folder,m.name));
  }));
  app.put('/api/materials/:id',route((r,s)=>{
    const id=param(r);if(!materials().some(m=>m.id===id))throw new AppError('Материал не найден',404);
    const b=z.object({favorite:z.boolean(),studied:z.boolean(),tags:z.string().max(200)}).parse(r.body);
    store.run('INSERT INTO material_state VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET favorite=excluded.favorite,studied=excluded.studied,tags=excluded.tags',id,+b.favorite,+b.studied,b.tags);s.json({saved:true});
  }));
  app.post('/api/materials',express.raw({type:'application/pdf',limit:'20mb'}),route((r,s)=>{
    if(!Buffer.isBuffer(r.body)||r.body.subarray(0,5).toString()!=='%PDF-')throw new AppError('Допускается PDF до 20 MB');
    const name=z.string().max(160).parse(decodeURIComponent(String(r.headers['x-file-name']??'material.pdf')));
    const safe=name.replace(/[^\p{L}\p{N} ._-]/gu,'_');
    const file=`${randomUUID().slice(0,8)}-${safe.endsWith('.pdf')?safe:safe+'.pdf'}`;
    atomic(path.join(root,'materials',file),r.body,true);s.json({saved:true});
  }));
  app.use('/api',(_r,s)=>s.status(404).json({error:'API route not found'}));
  if(production){app.use(express.static(path.join(root,'dist/web')));app.get('/{*path}',(_r,s)=>s.sendFile(path.join(root,'dist/web/index.html')));}
  else {const {createServer}=await import('vite');const vite=await createServer({server:{middlewareMode:true},appType:'spa'});app.use(vite.middlewares);}
  app.use((err:any,_r:express.Request,s:express.Response,_n:express.NextFunction)=>{
    const status=err instanceof z.ZodError?400:err.status??500;
    if(status===500)console.error(err);
    s.status(status).json({error:err instanceof z.ZodError?z.prettifyError(err):status===500?'Ошибка сервера. Ответ не подтверждён; сохраните локальный черновик.':err.message});
  });
  return {app,store};
}

if(process.env.VITEST!=='true'){
  const {app,store}=await createApp();const port=Number(process.env.PORT??4310);
  const server=app.listen(port,'127.0.0.1',()=>console.log(`HSE English Prep → http://127.0.0.1:${port}`));
  const autoBackup=setInterval(()=>{try{store.backup();}catch(e){console.error('Backup failed',e);}},6*60*60*1000);autoBackup.unref();
  const importer=setInterval(()=>{
    const dir=path.join(store.dir,'agent-jobs/results');
    for(const f of fs.readdirSync(dir).filter(f=>/^[a-zA-Z0-9_-]+\.json$/.test(f))){
      const full=path.join(dir,f);if(!fs.lstatSync(full).isFile())continue;
      try{
        if(fs.statSync(full).size>1024*1024)throw new AppError('Report too large');
        store.importResult(JSON.parse(fs.readFileSync(full,'utf8')));fs.renameSync(full,path.join(store.dir,'agent-jobs/completed',`result-${Date.now()}-${f}`));
      }catch(e){fs.renameSync(full,path.join(store.dir,'agent-jobs/failed',`result-${Date.now()}-${f}`));console.error('Agent import failed:',String(e));}
    }
  },5000);importer.unref();
  store.backup();
  for(const signal of ['SIGINT','SIGTERM'] as const)process.on(signal,()=>{clearInterval(autoBackup);clearInterval(importer);server.close(()=>{store.close();process.exit(0);});});
}
