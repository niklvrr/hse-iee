// Test-only localhost server. Never imported by api/index.ts or deployed.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {sql} from 'drizzle-orm';
import {Database} from '../../apps/cloud/db';
import {createCloudApp} from '../../apps/cloud/app';
import {loadConfig} from '../../apps/cloud/config';
import {hash} from '../../apps/cloud/utils';
import type {Objects} from '../../apps/cloud/storage';
import type {AIProvider} from '../../apps/cloud/ai';
if(process.env.HSE_CLOUD_TEST_SERVER!=='1'||!process.env.DATABASE_TEST_URL)throw new Error('Explicit local test configuration required');
const port=4332,base=`http://127.0.0.1:${port}`,admin=new Database(process.env.DATABASE_TEST_URL),schema='hse_e2e_'+randomUUID().replaceAll('-','');
await admin.rows(sql`CREATE SCHEMA ${sql.identifier(schema)}`);
const url=new URL(process.env.DATABASE_TEST_URL);url.searchParams.set('options',`-c search_path=${schema}`);const db=new Database(url.toString());const client=await db.pool.connect();try{await client.query(fs.readFileSync('apps/cloud/migrations/001.sql','utf8'));}finally{client.release();}
const objects=new Map<string,{bytes:Buffer;mime:string}>();
const storage:Objects={
  upload:async(key,mime,bytes,checksum)=>({url:base+'/__test/upload',fields:{key,mime,bytes:String(bytes),checksum}}),
  inspect:async key=>{const a=objects.get(key)!;return {bytes:a.bytes.length,mime:a.mime,checksum:hash(a.bytes)};},
  read:async key=>objects.get(key)!.bytes,put:async(key,mime,bytes)=>{objects.set(key,{mime,bytes});},
  url:async key=>base+'/__test/audio?key='+encodeURIComponent(key),delete:async key=>{objects.delete(key);},
};
const provider:AIProvider={
  evaluateWriting:async({job})=>({result:{schemaVersion:'1.0',jobId:job.jobId,submissionId:job.context.submissionId,contextHash:job.contextHash,section:job.context.section,status:'completed',audioAnalyzed:false,assessment:{overall:6,criteria:['content','coherence','lexical_range','grammar'].map(name=>({name:name as any,status:'assessed',score:6,feedback:'Synthetic E2E fixture, not an expert evaluation.'})),strengths:['Test fixture'],issues:[],recommendations:['Practice'],improvedExample:null,confidence:null,limitations:['Test-only mock provider.']},reviewer:{type:'human',model:'mock-provider'}},usage:{input_tokens:100,output_tokens:100},transcript:null}),
  evaluateSpeaking:async()=>{throw new Error('Speaking provider deliberately unavailable in this test.');},
};
const config=loadConfig({APP_URL:base,DATABASE_URL:url.toString(),AUTH_SECRET:'local-test-only-secret-'.repeat(3),OPENAI_API_KEY:'test-only-not-real',OPENAI_MODEL:'mock-provider',TELEGRAM_CLIENT_ID:'test-client',TELEGRAM_CLIENT_SECRET:'test-secret'} as any);
const {app,auth}=createCloudApp(config,db,storage,provider);
app.get('/__test/login',async(req,res)=>{
  const subject=String(req.query.account??'A');const user=await db.one(sql`INSERT INTO users(id,telegram_sub,display_name) VALUES(${randomUUID()},${'fixture-'+subject},${'Cloud '+subject}) ON CONFLICT(telegram_sub) DO UPDATE SET last_login=now() RETURNING id`);
  await db.rows(sql`INSERT INTO user_settings VALUES(${user.id},${JSON.stringify({name:'Cloud '+subject,goal:7,dailyMinutes:150,startDate:'2026-10-28',theme:'light'})}::jsonb) ON CONFLICT DO NOTHING`);
  await auth.issueSession(user.id,res);res.json({test:true});
});
app.post('/__test/upload',express.raw({type:'multipart/form-data',limit:'22mb'}),async(req,res)=>{
  const form=await new Response(req.body,{headers:{'Content-Type':req.headers['content-type']!}}).formData(),file=form.get('file') as File,bytes=Buffer.from(await file.arrayBuffer());
  if(bytes.length!==Number(form.get('bytes'))||hash(bytes)!==form.get('checksum')){res.status(400).end();return;}
  objects.set(String(form.get('key')),{mime:String(form.get('mime')),bytes});res.status(204).end();
});
app.get('/__test/audio',(req,res)=>{const a=objects.get(String(req.query.key));if(!a){res.status(404).end();return;}res.type(a.mime).send(a.bytes);});
app.use(express.static(path.resolve('dist/web')));app.get('/{*path}',(_r,res)=>res.sendFile(path.resolve('dist/web/index.html')));
const server=app.listen(port,'127.0.0.1',()=>console.log('Isolated cloud test server ready'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(async()=>{await db.close();await admin.rows(sql`DROP SCHEMA ${sql.identifier(schema)} CASCADE`);await admin.close();process.exit(0);}));
