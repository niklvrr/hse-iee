import {randomUUID} from 'node:crypto';
import {sql} from 'drizzle-orm';
import type {PoolClient} from 'pg';
import {z} from 'zod';
import {Database} from './db.js';
import {CloudError,digest,hash} from './utils.js';
import {Settings,SaveAttempt,Exercise,Id,type Skill} from '../../packages/shared/schema.js';
import {exercises,plan,lessons,contentStatus} from '../../packages/shared/content.js';
import {currentDay,grade,nextReview,recommend} from '../../packages/exam-engine/index.js';
import {parseReview,reviewCriteria,reviewPrompt} from '../../packages/shared/review.js';
import {repeatExercise,sectionExercise} from '../../packages/shared/section-exercises.js';
import type {CloudConfig} from './config.js';
import type {Objects} from './storage.js';

export class CloudStore {
  constructor(public db:Database,public user:string,public objects:Objects,public config:CloudConfig){}
  async attempt(id:string,c?:PoolClient,lock=false){Id.parse(id);const a=await this.db.one(sql`SELECT * FROM attempts WHERE user_id=${this.user} AND id=${id} ${lock?sql`FOR UPDATE`:sql``}`,c);if(!a)throw new CloudError('Попытка не найдена',404);return a;}
  async view(a:any){
    const e:Exercise=a.snapshot,reveal=a.status!=='active';
    return {...a,started_at:new Date(a.started_at).toISOString(),deadline:a.deadline?new Date(a.deadline).toISOString():null,submitted_at:a.submitted_at?new Date(a.submitted_at).toISOString():null,
      snapshot:reveal?e:{...e,modelAnswer:undefined,transcript:undefined,questions:e.questions.map(({answers,explanation,evidence,...q})=>q)},
      audioUrl:a.audio_id?`/api/attempts/${a.id}/audio`:null,
      elapsedSeconds:Math.round((new Date(a.submitted_at??Date.now()).getTime()-new Date(a.started_at).getTime())/1000),
      assessments:(await this.db.rows(sql`SELECT version,body FROM assessments WHERE user_id=${this.user} AND submission_id=${a.id} ORDER BY version DESC`)).map(r=>({version:r.version,...r.body})),
    };
  }
  async settings(){const row=await this.db.one(sql`SELECT body FROM user_settings WHERE user_id=${this.user}`);return Settings.parse(row?.body);}
  async setSettings(value:unknown){const s=Settings.parse(value);await this.db.rows(sql`UPDATE user_settings SET body=${JSON.stringify(s)}::jsonb WHERE user_id=${this.user}`);return s;}
  async operation(c:PoolClient,key:string,request:unknown,fn:()=>Promise<any>){
    z.uuid().parse(key);const h=digest(request);
    const prior=await this.db.one(sql`SELECT * FROM sync_operations WHERE user_id=${this.user} AND id=${key}`,c);
    if(prior){if(prior.request_hash!==h)throw new CloudError('Operation ID уже использован с другими данными',409);return prior.response;}
    const result=await fn();await this.db.rows(sql`INSERT INTO sync_operations VALUES(${this.user},${key},${h},${JSON.stringify(result)}::jsonb,now())`,c);return result;
  }
  async create(exerciseId:string,timed:boolean,key:string){
    let e=exercises.find(e=>e.id===exerciseId)??sectionExercise(exerciseId);
    if(!e&&exerciseId.startsWith('review-')){
      const repeat=await this.db.one(sql`SELECT r.question_id,a.snapshot FROM review_items r JOIN attempts a ON a.user_id=r.user_id AND a.id=r.attempt_id WHERE r.user_id=${this.user} AND r.id=${exerciseId}`);
      if(repeat)e=repeatExercise(exerciseId,repeat.snapshot,repeat.question_id);
    }
    if(!e)throw new CloudError('Упражнение не найдено',404);
    const id=await this.db.tx(async c=>{await this.db.lockUser(this.user,c);return this.operation(c,key,{exerciseId,timed},async()=>{
      const id=`sub-${randomUUID()}`;await this.db.rows(sql`INSERT INTO attempts(user_id,id,exercise_id,skill,status,snapshot,deadline) VALUES(${this.user},${id},${e.id},${e.skill},'active',${JSON.stringify(e)}::jsonb,${timed?new Date(Date.now()+e.minutes*60000):null})`,c);return id;
    });});return this.view(await this.attempt(id));
  }
  async save(id:string,input:unknown,key:string){
    const s=SaveAttempt.parse(input);
    const result=await this.db.tx(async c=>{
      await this.db.lockUser(this.user,c);
      return this.operation(c,key,{id,...s},async()=>{
        const a=await this.attempt(id,c,true);
        if(a.status!=='active'||a.deadline&&Date.now()>=new Date(a.deadline).getTime())throw new CloudError('Попытка завершена или время истекло',409);
        const e:Exercise=a.snapshot,allowed=e.questions.length?e.questions.map(q=>q.id):['text'];if(Object.keys(s.answers).some(k=>!allowed.includes(k)))throw new CloudError('Неизвестный вопрос');
        const conflict=a.revision!==s.revision;
        await this.db.rows(sql`INSERT INTO answer_history(user_id,attempt_id,id,revision,body,conflict) VALUES(${this.user},${id},${randomUUID()},${s.revision},${JSON.stringify(conflict?s:{answers:a.answers,transcript:a.transcript,transcriptSource:a.transcript_source})}::jsonb,${conflict})`,c);
        if(conflict)return {conflict:true,revision:a.revision};
        await this.db.rows(sql`UPDATE attempts SET answers=${JSON.stringify(s.answers)}::jsonb,transcript=${s.transcript},transcript_source=${s.transcriptSource},revision=revision+1 WHERE user_id=${this.user} AND id=${id}`,c);return {saved:true,revision:a.revision+1};
      });
    });
    if(result.conflict)throw new CloudError('Конфликт устройств: ваш текст сохранён отдельной конфликтной версией. Сравните версии перед продолжением.',409,'revision_conflict',result);
    return {...await this.view(await this.attempt(id)),acceptedRevision:result.revision};
  }
  async finish(id:string){
    await this.db.tx(async c=>{
      const a=await this.attempt(id,c,true);if(a.status!=='active')return;
      const expired=a.deadline&&Date.now()>=new Date(a.deadline).getTime();
      if(!expired&&!a.snapshot.questions.length&&a.skill==='writing'&&!String(a.answers.text??'').trim())throw new CloudError('Сначала напишите ответ');
      if(!expired&&!a.snapshot.questions.length&&a.skill==='speaking'&&!a.audio_id&&!a.transcript.trim())throw new CloudError('Сохраните запись или транскрипт');
      const result=a.snapshot.questions.length?grade(a.snapshot,a.answers):null;
      await this.db.rows(sql`UPDATE attempts SET status='submitted',submitted_at=now(),revision=revision+1,result=${JSON.stringify(result)}::jsonb WHERE user_id=${this.user} AND id=${id}`,c);
      for(const q of result?.details??[])if(!q.correct&&!a.exercise_id.startsWith('review-'))await this.db.rows(sql`INSERT INTO review_items(user_id,id,attempt_id,question_id,category,due) VALUES(${this.user},${'review-'+randomUUID()},${id},${q.questionId},${q.category},now())`,c);
    });return this.view(await this.attempt(id));
  }
  async state(){
    const expired=await this.db.rows(sql`SELECT id FROM attempts WHERE user_id=${this.user} AND status='active' AND deadline<now() LIMIT 50`);for(const a of expired)await this.finish(a.id);
    const rows=await this.db.rows(sql`SELECT id,exercise_id,skill,status,revision,started_at,submitted_at,audio_id,result,snapshot->>'title' AS title,snapshot->'reviewOnly' AS review_only FROM attempts WHERE user_id=${this.user} ORDER BY started_at DESC LIMIT 200`),settings=await this.settings();
    const reports=await this.db.rows(sql`SELECT DISTINCT ON(submission_id) submission_id,version,body->'assessment'->'overall' AS overall,body->'reviewer' AS reviewer FROM assessments WHERE user_id=${this.user} ORDER BY submission_id,version DESC`);
    const attempts:Record<string,any>[]=rows.map(a=>({...a,snapshot:{id:a.exercise_id,title:a.title,skill:a.skill,reviewOnly:a.review_only},audioUrl:a.audio_id?`/api/attempts/${a.id}/audio`:null,result:a.result?{percent:a.result.percent,correct:a.result.correct,total:a.result.total}:null,
      elapsedSeconds:Math.round((new Date(a.submitted_at??Date.now()).getTime()-new Date(a.started_at).getTime())/1000),
      assessments:reports.filter(r=>r.submission_id===a.id).map(r=>({version:r.version,reviewer:r.reviewer,assessment:{overall:r.overall,criteria:[],strengths:[],issues:[],recommendations:[],improvedExample:null,limitations:['Полный подробный отчёт доступен на странице попытки.']}})),
    }));
    const reviews=await this.db.rows(sql`SELECT r.*,a.snapshot FROM review_items r JOIN attempts a ON a.user_id=r.user_id AND a.id=r.attempt_id WHERE r.user_id=${this.user} ORDER BY r.due LIMIT 200`);
    return {settings,day:currentDay(settings.startDate),plan,lessons,content:contentStatus,
      exercises:exercises.map(({questions,modelAnswer,transcript,...e})=>({...e,questionCount:questions.length})),attempts,
      tasks:await this.db.rows(sql`SELECT id,day,done FROM task_state WHERE user_id=${this.user}`),
      jobs:await this.db.rows(sql`SELECT id,submission_id,status,created_at FROM agent_jobs WHERE user_id=${this.user} ORDER BY created_at DESC LIMIT 200`),
      aiJobs:await this.db.rows(sql`SELECT id,job_id,status,error_code,created_at,usage FROM ai_jobs WHERE user_id=${this.user} ORDER BY created_at DESC LIMIT 50`),
      imports:await this.db.rows(sql`SELECT id,status,message,created_at FROM import_log WHERE user_id=${this.user} ORDER BY id DESC LIMIT 30`),
      reviews:reviews.map(({snapshot,...r})=>{const q=snapshot.questions.find((q:any)=>q.id===r.question_id);return {...r,title:snapshot.title,passage:snapshot.passage,question:{id:q.id,prompt:q.prompt,options:q.options}};}),
      recommendations:recommend(exercises,attempts.filter(a=>a.status!=='active').map(a=>({skill:a.skill as Skill,percent:a.result?.percent??null}))),
      backups:[],storagePath:'Cloud PostgreSQL + private S3',mode:'cloud',
      capabilities:{ai:false,mcpReview:true,chatgptPlan:false,transcription:false,fullExams:false},
      pagination:{attemptLimit:200,reviewLimit:200,description:'Dashboard uses the most recent 200 attempts; complete data through export.'},
    };
  }
  async queue(id:string){
    return this.db.tx(async c=>{
      const a=await this.attempt(id,c,true);if(a.status==='active')throw new CloudError('Сначала завершите попытку');
      const prior=await this.db.one(sql`SELECT body FROM agent_jobs WHERE user_id=${this.user} AND submission_id=${id} AND status='pending'`,c);if(prior)return prior.body;
      const audio=a.audio_id?await this.db.one(sql`SELECT * FROM assets WHERE user_id=${this.user} AND id=${a.audio_id} AND status='ready'`,c):null;
      const context={submissionId:id,section:a.skill,task:a.snapshot,answers:a.answers,transcript:a.transcript,transcriptSource:a.transcript_source,audioPath:audio?`submissions/${id}/audio.${audio.mime==='audio/mp4'?'m4a':audio.mime==='audio/ogg'?'ogg':'webm'}`:null,audioAssetId:audio?.id??null,audioHash:audio?.sha256??null,startedAt:new Date(a.started_at).toISOString(),submittedAt:new Date(a.submitted_at).toISOString(),criteria:reviewCriteria(a.snapshot),scale:'Training 0–10, not official HSE; no fluency/pronunciation from transcript.'};
      const body={schemaVersion:'1.0',jobId:'job-'+randomUUID(),contextHash:digest(context),contextHashMethod:'canonical-json-sha256',createdAt:new Date().toISOString(),context};
      await this.db.rows(sql`INSERT INTO agent_jobs VALUES(${this.user},${body.jobId},${id},${body.contextHash},'pending',${JSON.stringify(body)}::jsonb,now())`,c);return body;
    });
  }
  async job(id:string,c?:PoolClient){const row=await this.db.one(sql`SELECT * FROM agent_jobs WHERE user_id=${this.user} AND id=${Id.parse(id)}`,c);if(!row)throw new CloudError('Задание не найдено',404);return row;}
  private async requirePending(id:string,c:PoolClient){
    const job=await this.job(id,c);
    if(job.status!=='pending')throw new CloudError('Задание уже проверено',409);
  }
  async importResult(input:unknown,provider='external',usage:unknown=null,c?:PoolClient):Promise<any>{
    const work=async(client:PoolClient)=>{
      const jobId=z.object({jobId:Id}).parse(input).jobId,j=await this.job(jobId,client),a=await this.attempt(j.submission_id,client,true);
      const r=parseReview(input,j.body,!!a.audio_id),json=JSON.stringify(r),h=hash(json);
      const existing=await this.db.one(sql`SELECT id,version FROM assessments WHERE user_id=${this.user} AND hash=${h}`,client);if(existing)return {...existing,duplicate:true};
      if(provider==='mcp-agent')await this.requirePending(jobId,client);
      const version=Number((await this.db.one(sql`SELECT COALESCE(MAX(version),0)+1 AS v FROM assessments WHERE user_id=${this.user} AND submission_id=${a.id}`,client)).v),id=randomUUID();
      await this.db.rows(sql`INSERT INTO assessments(user_id,id,job_id,submission_id,version,hash,body,provider,model,usage) VALUES(${this.user},${id},${jobId},${a.id},${version},${h},${json}::jsonb,${provider},${r.reviewer.model},${JSON.stringify(usage)}::jsonb)`,client);
      await this.db.rows(sql`UPDATE agent_jobs SET status='completed' WHERE user_id=${this.user} AND id=${jobId}`,client);
      await this.db.rows(sql`INSERT INTO import_log(user_id,status,message) VALUES(${this.user},'success',${`Assessment ${id} v${version}`})`,client);return {id,version,duplicate:false};
    };
    try{return c?await work(c):await this.db.tx(work);}catch(e){if(!c)await this.db.rows(sql`INSERT INTO import_log(user_id,status,message) VALUES(${this.user},'failed','Invalid assessment report')`);throw e;}
  }
  async task(id:string,day:number,done:boolean){if(!/^day-(?:[1-9]|1[0-4])-(reading|writing|listening|speaking)$/.test(id))throw new CloudError('Неизвестная задача');z.number().int().min(1).max(14).parse(day);await this.db.rows(sql`INSERT INTO task_state VALUES(${this.user},${id},${day},${done}) ON CONFLICT(user_id,id) DO UPDATE SET day=excluded.day,done=excluded.done`);return {saved:true};}
  async review(id:string,answer:string){return this.db.tx(async c=>{
    const r=await this.db.one(sql`SELECT * FROM review_items WHERE user_id=${this.user} AND id=${id} FOR UPDATE`,c);if(!r)throw new CloudError('Повтор не найден',404);
    const a=await this.attempt(r.attempt_id,c),e:Exercise=a.snapshot,result=grade({...e,questions:e.questions.filter(q=>q.id===r.question_id)},{[r.question_id]:answer});
    const settings=await this.settings(),end=new Date(settings.startDate);end.setUTCDate(end.getUTCDate()+13);const next=nextReview(r.streak,!!result.correct,new Date().toISOString(),end.toISOString());
    const history=[...r.history,{at:new Date().toISOString(),answer,correct:!!result.correct}];await this.db.rows(sql`UPDATE review_items SET streak=${next.streak},due=${next.due},mastered=${next.mastered},history=${JSON.stringify(history)}::jsonb WHERE user_id=${this.user} AND id=${id}`,c);return result;
  });}
  async asset(id:string){const r=await this.db.one(sql`SELECT * FROM assets WHERE user_id=${this.user} AND id=${z.uuid().parse(id)}`);if(!r)throw new CloudError('Файл не найден',404);return r;}
  async reserveAsset(input:unknown){
    const b=z.object({kind:z.enum(['audio','material']),attemptId:Id.optional(),mime:z.enum(['audio/webm','audio/mp4','audio/ogg','application/pdf']),bytes:z.number().int().positive().max(20*1024*1024),sha256:z.string().regex(/^[a-f0-9]{64}$/),durationSeconds:z.number().positive().max(180).optional(),name:z.string().max(160).optional()}).parse(input);
    if(b.kind==='audio'&&(!b.attemptId||!b.durationSeconds||!b.mime.startsWith('audio/')))throw new CloudError('Аудио требует попытку и длительность');
    if(b.kind==='material'&&(b.mime!=='application/pdf'||b.attemptId))throw new CloudError('Материалы: PDF');
    const id=randomUUID(),key=`users/${this.user}/${id}`;
    await this.db.tx(async c=>{
      await this.db.lockUser(this.user,c);
      if(b.attemptId){const a=await this.attempt(b.attemptId,c,true);if(a.status!=='active'||a.skill!=='speaking')throw new CloudError('Нужна активная Speaking-попытка');}
      const {total}=await this.db.one(sql`SELECT COALESCE(SUM(bytes),0)::bigint AS total FROM assets WHERE user_id=${this.user}`,c);
      if(Number(total)+b.bytes>this.config.STORAGE_QUOTA_MB*1024*1024)throw new CloudError('Квота хранилища исчерпана',413);
      await this.db.rows(sql`INSERT INTO assets(user_id,id,attempt_id,key,mime,bytes,sha256,duration_seconds,status,name,kind) VALUES(${this.user},${id},${b.attemptId??null},${key},${b.mime},${b.bytes},${b.sha256},${b.durationSeconds??null},'pending',${b.name??null},${b.kind})`,c);
    });
    return {id,...await this.objects.upload(key,b.mime,b.bytes,b.sha256) as any};
  }
  async completeAsset(id:string){
    const asset=await this.asset(id);if(asset.status==='ready')return {saved:true,id};
    const head=await this.objects.inspect(asset.key);
    if(head.bytes!==asset.bytes||head.mime!==asset.mime||head.checksum!==asset.sha256)throw new CloudError('Размер, тип или SHA-256 файла не совпадает');
    // Inspect actual bytes before trusting browser-provided MIME; checksum is enforced by S3.
    const bytes=await this.objects.read(asset.key);if(hash(bytes)!==asset.sha256)throw new CloudError('SHA-256 не совпадает');
    const ok=asset.mime==='application/pdf'?bytes.subarray(0,5).toString()==='%PDF-':asset.mime==='audio/webm'?bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])):asset.mime==='audio/ogg'?bytes.subarray(0,4).toString()==='OggS':bytes.subarray(4,8).toString()==='ftyp';if(!ok)throw new CloudError('Неверный контейнер файла');
    await this.db.tx(async c=>{
      await this.db.lockUser(this.user,c);
      const current=await this.db.one(sql`SELECT status FROM assets WHERE user_id=${this.user} AND id=${id} FOR UPDATE`,c);
      if(current?.status==='ready')return;
      if(current?.status!=='pending')throw new CloudError('Загрузка отменена или файл удаляется',409);
      if(asset.attempt_id){const a=await this.attempt(asset.attempt_id,c,true);if(a.status!=='active'||a.deadline&&Date.now()>=new Date(a.deadline).getTime())throw new CloudError('Попытка завершена или время истекло',409);await this.db.rows(sql`UPDATE attempts SET audio_id=${id},revision=revision+1 WHERE user_id=${this.user} AND id=${asset.attempt_id}`,c);}
      await this.db.rows(sql`UPDATE assets SET status='ready' WHERE user_id=${this.user} AND id=${id}`,c);
    });return {saved:true,id};
  }
  async deleteAsset(id:string){
    const a=await this.asset(id);
    await this.db.tx(async c=>{await this.db.rows(sql`UPDATE attempts SET audio_id=NULL WHERE user_id=${this.user} AND audio_id=${id}`,c);await this.db.rows(sql`UPDATE assets SET status='deleting' WHERE user_id=${this.user} AND id=${id}`,c);});
    await this.objects.delete(a.key);await this.db.rows(sql`DELETE FROM assets WHERE user_id=${this.user} AND id=${id}`);return {deleted:true};
  }
  async materials(){return (await this.db.rows(sql`SELECT a.*,s.favorite,s.studied,s.tags FROM assets a LEFT JOIN material_state s ON s.user_id=a.user_id AND s.id=a.id::text WHERE a.user_id=${this.user} AND a.kind='material' AND a.status='ready' ORDER BY a.created_at DESC LIMIT 200`)).map(a=>({...a,type:'pdf',folder:'private cloud',url:`/api/materials/${a.id}/file`,favorite:!!a.favorite,studied:!!a.studied,tags:a.tags??'',description:'Приватный материал текущего аккаунта; содержимое не анализировалось.'}));}
  async export(){
    const result:Record<string,unknown>={schemaVersion:'cloud-1.0',exportedAt:new Date().toISOString(),userId:this.user};
    for(const table of ['user_settings','attempts','answer_history','agent_jobs','assessments','task_state','review_items','assets','material_state','import_log','ai_jobs'])result[table]=await this.db.rows(sql`SELECT * FROM ${sql.identifier(table)} WHERE user_id=${this.user}`);
    // No session/API/agent credentials. Audio is fetched using authenticated asset APIs, not embedded.
    return result;
  }
  prompt=reviewPrompt;
}
