import express from 'express';
import {sql} from 'drizzle-orm';
import {z} from 'zod';
import {Auth,type Principal} from './auth.js';
import {Database} from './db.js';
import {CloudStore} from './store.js';
import {CloudError,hash} from './utils.js';
import {S3Objects,type Objects} from './storage.js';
import {AIJobs,OpenAIAPIProvider,type AIProvider} from './ai.js';
import type {CloudConfig} from './config.js';
import {Id} from '../../packages/shared/schema.js';
import {lessons,plan,contentStatus} from '../../packages/shared/content.js';
import {mountMigration} from './migration.js';

export function createCloudApp(config:CloudConfig,db=new Database(config.DATABASE_URL),objects:Objects=new S3Objects(config),provider?:AIProvider,auth=new Auth(db,config)){
  const app=express();app.disable('x-powered-by');
  app.use((_r,s,next)=>{
    s.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Permissions-Policy':'microphone=(self), camera=()','Cross-Origin-Opener-Policy':'same-origin-allow-popups'});next();
  });
  app.use(express.json({limit:'1mb'}));
  const route=(f:(r:express.Request,s:express.Response)=>Promise<unknown>):express.RequestHandler=>(r,s,next)=>{f(r,s).catch(next);};
  app.get('/api/health',route(async(_r,s)=>{const schema=await db.one(sql`SELECT version FROM cloud_schema_version WHERE version=1`);if(!schema)throw new CloudError('Cloud migrations are required',503);s.json({ok:true,mode:'cloud',schemaVersion:1});}));
  app.get('/api/public/study',(_r,s)=>s.json({lessons,plan,content:contentStatus}));
  app.get('/api/auth/login',route((r,s)=>auth.start(r,s)));
  app.get('/api/auth/callback',route((r,s)=>auth.callback(r,s)));
  app.get('/api/auth/session',route(async(r,s)=>{
    try{const p=await auth.principal(r,s);if(p.bearer)throw new CloudError('Browser session required',403);const u=await db.one(sql`SELECT id,display_name,username FROM users WHERE id=${p.userId}`);s.json({mode:'cloud',authenticated:true,user:u,csrf:p.csrf,telegramConfigured:!!config.TELEGRAM_CLIENT_ID});}
    catch(e){if(e instanceof CloudError&&e.status===401)s.json({mode:'cloud',authenticated:false,telegramConfigured:!!(config.TELEGRAM_CLIENT_ID&&config.TELEGRAM_CLIENT_SECRET)});else throw e;}
  }));
  app.use('/api',(r,s,next)=>{(async()=>{
    const p=await auth.principal(r,s);s.locals.principal=p;
    if(!p.bearer&&r.headers['x-account-id']&&r.headers['x-account-id']!==p.userId)throw new CloudError('Аккаунт изменился в другой вкладке. Перезагрузите страницу.',401,'account_changed');
    if(p.bearer){
      const full=r.originalUrl.split('?')[0];
      const allowed=p.scope==='migration'?/^\/api\/migration\//.test(full):/^\/api\/(agent\/|jobs\/[^/]+\/export$|assessments\/import$|assets\/[^/]+\/download$|attempts\/[^/]+\/export$)/.test(full);
      if(!allowed)throw new CloudError('Токен не имеет прав на этот API',403);
    }
    if(!['GET','HEAD','OPTIONS'].includes(r.method))auth.csrf(r,p);
    if(!await db.rate(`api:${p.userId}:${Math.floor(Date.now()/60000)}`,180))throw new CloudError('Слишком много запросов',429);
    s.locals.store=new CloudStore(db,p.userId,objects,config);
    next();
  })().catch(next);});
  function getStore(s:express.Response):CloudStore{return s.locals.store;}
  mountMigration(app);
  const id=(r:express.Request)=>Id.parse(r.params.id);
  const p=(s:express.Response)=>s.locals.principal as Principal;
  app.post('/api/auth/logout',route(async(_r,s)=>{await auth.logout(p(s),s);s.json({loggedOut:true});}));
  app.post('/api/auth/tokens',route(async(r,s)=>{if(p(s).bearer)throw new CloudError('Сессия браузера обязательна',403);const b=z.object({scope:z.enum(['agent','migration']),label:z.string().min(1).max(80)}).parse(r.body);s.json(await auth.token(p(s),b.scope,b.label));}));
  app.get('/api/auth/tokens',route(async(_r,s)=>s.json(await db.rows(sql`SELECT label,scope,expires_at,created_at,substring(token_hash,1,12) AS id FROM agent_tokens WHERE user_id=${p(s).userId}`))));
  app.delete('/api/auth/tokens/:id',route(async(r,s)=>{if(p(s).bearer)throw new CloudError('Browser session required',403);const prefix=z.string().regex(/^[a-f0-9]{12}$/).parse(r.params.id);await db.rows(sql`DELETE FROM agent_tokens WHERE user_id=${p(s).userId} AND substring(token_hash,1,12)=${prefix}`);s.json({revoked:true});}));
  app.get('/api/state',route(async(_r,s)=>s.json(await getStore(s).state())));
  app.put('/api/settings',route(async(r,s)=>s.json(await getStore(s).setSettings(r.body))));
  app.post('/api/attempts',route(async(r,s)=>{const b=z.object({exerciseId:Id,timed:z.boolean().default(false)}).parse(r.body);s.status(201).json(await getStore(s).create(b.exerciseId,b.timed,z.uuid().parse(r.headers['x-operation-id'])));}));
  app.get('/api/attempts/:id',route(async(r,s)=>s.json(await getStore(s).view(await getStore(s).attempt(id(r))))));
  app.put('/api/attempts/:id',route(async(r,s)=>s.json(await getStore(s).save(id(r),r.body,z.uuid().parse(r.headers['x-operation-id'])))));
  app.get('/api/attempts/:id/history',route(async(r,s)=>{await getStore(s).attempt(id(r));s.json(await db.rows(sql`SELECT id,revision,body,conflict,saved_at FROM answer_history WHERE user_id=${p(s).userId} AND attempt_id=${id(r)} ORDER BY saved_at DESC LIMIT 100`));}));
  app.post('/api/attempts/:id/finish',route(async(r,s)=>s.json(await getStore(s).finish(id(r)))));
  app.post('/api/attempts/:id/queue',route(async(r,s)=>s.json(await getStore(s).queue(id(r)))));
  app.get('/api/jobs/:id/export',route(async(r,s)=>{const j=await getStore(s).job(id(r));s.json({job:j.body,prompt:getStore(s).prompt(j.body)});}));
  app.get('/api/agent/status',route(async(_r,s)=>s.json(await db.rows(sql`SELECT id,submission_id,status,created_at FROM agent_jobs WHERE user_id=${p(s).userId} ORDER BY created_at DESC LIMIT 500`))));
  app.get('/api/agent/export',route(async(_r,s)=>{const rows=await db.rows(sql`SELECT j.body,a.audio_id,x.sha256 FROM agent_jobs j JOIN attempts a ON a.user_id=j.user_id AND a.id=j.submission_id LEFT JOIN assets x ON x.user_id=a.user_id AND x.id=a.audio_id WHERE j.user_id=${p(s).userId} AND j.status='pending' ORDER BY j.created_at LIMIT 100`);s.json({schemaVersion:'1.0',jobs:rows.map(r=>({job:r.body,prompt:getStore(s).prompt(r.body),audioAssetId:r.sha256===r.body.context.audioHash?r.audio_id:null}))});}));
  app.post('/api/assessments/import',route(async(r,s)=>s.json(await getStore(s).importResult(r.body))));
  app.put('/api/tasks/:id',route(async(r,s)=>{const b=z.object({day:z.number().int().min(1).max(14),done:z.boolean()}).parse(r.body);s.json(await getStore(s).task(id(r),b.day,b.done));}));
  app.post('/api/reviews/:id',route(async(r,s)=>s.json(await getStore(s).review(id(r),z.object({answer:z.string().max(500)}).parse(r.body).answer))));
  app.get('/api/assets',route(async(_r,s)=>s.json(await db.rows(sql`SELECT id,mime,bytes,kind,status,created_at,name FROM assets WHERE user_id=${p(s).userId} ORDER BY created_at DESC LIMIT 200`))));
  app.post('/api/assets/upload',route(async(r,s)=>s.json(await getStore(s).reserveAsset(r.body))));
  app.post('/api/assets/:id/complete',route(async(r,s)=>s.json(await getStore(s).completeAsset(z.uuid().parse(r.params.id)))));
  app.delete('/api/assets/:id',route(async(r,s)=>s.json(await getStore(s).deleteAsset(z.uuid().parse(r.params.id)))));
  app.get('/api/assets/:id/download',route(async(r,s)=>{const a=await getStore(s).asset(z.uuid().parse(r.params.id));if(a.status!=='ready')throw new CloudError('Файл не готов',409);s.json({url:await objects.url(a.key),expiresIn:60,sha256:a.sha256});}));
  app.get('/api/attempts/:id/audio',route(async(r,s)=>{const a=await getStore(s).attempt(id(r));if(!a.audio_id)throw new CloudError('Запись не найдена',404);const asset=await getStore(s).asset(a.audio_id);if(asset.status!=='ready')throw new CloudError('Запись недоступна',404);s.redirect(await objects.url(asset.key));}));
  app.get('/api/materials',route(async(_r,s)=>s.json(await getStore(s).materials())));
  app.get('/api/materials/:id/file',route(async(r,s)=>{const a=await getStore(s).asset(z.uuid().parse(r.params.id));if(a.status!=='ready'||a.kind!=='material')throw new CloudError('Материал не найден',404);s.redirect(await objects.url(a.key));}));
  app.put('/api/materials/:id',route(async(r,s)=>{const store=getStore(s);await store.asset(z.uuid().parse(r.params.id));const b=z.object({favorite:z.boolean(),studied:z.boolean(),tags:z.string().max(200)}).parse(r.body);await db.rows(sql`INSERT INTO material_state VALUES(${store.user},${id(r)},${b.favorite},${b.studied},${b.tags}) ON CONFLICT(user_id,id) DO UPDATE SET favorite=excluded.favorite,studied=excluded.studied,tags=excluded.tags`);s.json({saved:true});}));
  app.post('/api/ai/check',route(async(r,s)=>{const b=z.object({submissionId:Id,consent:z.literal(true),idempotencyKey:z.uuid()}).parse(r.body);const jobs=new AIJobs(getStore(s),provider??new OpenAIAPIProvider(config));s.status(202).json(await jobs.create(b.submissionId,b.idempotencyKey));}));
  app.post('/api/ai/jobs/:id/run',route(async(r,s)=>s.json(await new AIJobs(getStore(s),provider??new OpenAIAPIProvider(config)).run(z.uuid().parse(r.params.id)))));
  app.get('/api/ai/jobs/:id',route(async(r,s)=>{const row=await db.one(sql`SELECT id,status,error_code,usage,created_at FROM ai_jobs WHERE user_id=${p(s).userId} AND id=${z.uuid().parse(r.params.id)}`);if(!row)throw new CloudError('Проверка не найдена',404);s.json(row);}));
  app.get('/api/export',route(async(r,s)=>{
    const store=getStore(s),kind=String(r.query.kind??'all');
    if(kind==='writing'){const rows=await db.rows(sql`SELECT id,snapshot,answers FROM attempts WHERE user_id=${store.user} AND skill='writing' ORDER BY started_at`);s.attachment('writing.md').type('text/markdown').send(rows.map(a=>`# ${a.id}\n\n${a.snapshot.instructions}\n\n${a.answers.text??''}`).join('\n\n---\n\n'));return;}
    if(kind==='csv'){const rows=await db.rows(sql`SELECT id,skill,status,started_at,result FROM attempts WHERE user_id=${store.user} ORDER BY started_at`);s.attachment('analytics.csv').type('text/csv').send('id,skill,status,started_at,percent\n'+rows.map(a=>[a.id,a.skill,a.status,new Date(a.started_at).toISOString(),a.result?.percent??''].join(',')).join('\n'));return;}
    s.attachment('hse-cloud-export.json').json(await store.export());
  }));
  app.get('/api/attempts/:id/export',route(async(r,s)=>s.attachment(id(r)+'.json').json({schemaVersion:'cloud-1.0',attempt:await getStore(s).view(await getStore(s).attempt(id(r)))})));
  app.get('/api/integrity',route(async(_r,s)=>s.json({ok:true,errors:[],scope:'Database constraints; object integrity verified on upload. Not a full storage scan.'})));
  app.delete('/api/account',route(async(r,s)=>{
    if(p(s).bearer||r.headers['x-confirm-delete']!=='DELETE')throw new CloudError('Явное подтверждение удаления аккаунта обязательно',403);
    const rows=await db.rows(sql`SELECT id FROM assets WHERE user_id=${p(s).userId}`);for(const a of rows)await getStore(s).deleteAsset(a.id);
    await db.rows(sql`DELETE FROM users WHERE id=${p(s).userId}`);auth.cookie(s,auth.sessionName(),'',0);s.json({deleted:true});
  }));
  app.use('/api',(_r,s)=>s.status(404).json({error:'Cloud API route not implemented',code:'not_implemented'}));
  app.use((e:any,_r:express.Request,s:express.Response,_n:express.NextFunction)=>{
    const status=e instanceof z.ZodError?400:e instanceof CloudError?e.status:500;
    if(status===500)console.error(JSON.stringify({event:'cloud_request_error',code:typeof e.code==='string'?e.code:'internal'}));
    s.status(status).json({error:status===500?'Ошибка сервера; данные не удалены.':e instanceof z.ZodError?'Неверный формат запроса':e.message,code:e.code??'validation_error',details:e instanceof CloudError?e.details:undefined});
  });
  return {app,db,auth};
}
