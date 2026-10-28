import {randomUUID} from 'node:crypto';
import {sql} from 'drizzle-orm';
import {z} from 'zod';
import type {Express,Request,Response,NextFunction} from 'express';
import {Exercise,SaveAttempt,AssessmentResult,Settings,Id} from '../../packages/shared/schema.js';
import {CloudStore} from './store.js';
import {CloudError,digest,hash} from './utils.js';
export function mountMigration(app:Express){
  const route=(f:(r:Request,s:Response)=>Promise<unknown>)=>(r:Request,s:Response,n:NextFunction)=>{f(r,s).catch(n);};
  const store=(s:Response)=>s.locals.store as CloudStore;
  app.post('/api/migration/uploads',route(async(r,s)=>{
    const b=z.object({mime:z.enum(['audio/webm','audio/mp4','audio/ogg']),bytes:z.number().int().positive().max(20*1024*1024),sha256:z.string().regex(/^[a-f0-9]{64}$/)}).parse(r.body),st=store(s);
    const existing=await st.db.one(sql`SELECT * FROM assets WHERE user_id=${st.user} AND sha256=${b.sha256} AND mime=${b.mime} AND bytes=${b.bytes} AND kind='audio' ORDER BY created_at DESC LIMIT 1`);
    if(existing){s.json({id:existing.id,ready:existing.status==='ready',...existing.status==='pending'?await st.objects.upload(existing.key,b.mime,b.bytes,b.sha256) as any:{}});return;}
    const id=randomUUID(),key=`users/${st.user}/${id}`;
    await st.db.tx(async c=>{await st.db.lockUser(st.user,c);const row=await st.db.one(sql`SELECT COALESCE(SUM(bytes),0) AS n FROM assets WHERE user_id=${st.user}`,c);if(Number(row.n)+b.bytes>st.config.STORAGE_QUOTA_MB*1024*1024)throw new CloudError('Storage quota exceeded',413);await st.db.rows(sql`INSERT INTO assets(user_id,id,key,mime,bytes,sha256,status,kind) VALUES(${st.user},${id},${key},${b.mime},${b.bytes},${b.sha256},'pending','audio')`,c);});
    s.json({id,...await st.objects.upload(key,b.mime,b.bytes,b.sha256) as any});
  }));
  app.post('/api/migration/assets/:id/complete',route(async(r,s)=>s.json(await store(s).completeAsset(z.uuid().parse(r.params.id)))));
  app.post('/api/migration/import',route(async(r,s)=>{
    const b=z.object({sourceId:z.string().regex(/^[a-zA-Z0-9/_-]{1,180}$/),attempt:z.record(z.string(),z.any()).optional(),history:z.array(z.record(z.string(),z.any())).max(2000).default([]),jobs:z.array(z.record(z.string(),z.any())).max(100).default([]),assessments:z.array(z.record(z.string(),z.any())).max(500).default([]),reviews:z.array(z.record(z.string(),z.any())).max(500).default([]),tasks:z.array(z.object({id:Id,day:z.number().int().min(1).max(14),done:z.union([z.boolean(),z.number().int().min(0).max(1)])})).max(100).default([]),settings:Settings.optional(),audioAssetId:z.uuid().optional()}).strict().parse(r.body);
    const st=store(s),h=digest(b);
    const report=await st.db.tx(async c=>{
      await st.db.lockUser(st.user,c);const prior=await st.db.one(sql`SELECT * FROM migration_imports WHERE user_id=${st.user} AND source_id=${b.sourceId}`,c);
      if(prior){if(prior.digest!==h)throw new CloudError('Источник изменился после импорта. Нельзя перезаписать облачные результаты.',409);return {...prior.report,duplicate:true};}
      if(b.attempt){
        const a=b.attempt;Id.parse(a.id);const e=Exercise.parse(typeof a.snapshot==='string'?JSON.parse(a.snapshot):a.snapshot),answers=typeof a.answers==='string'?JSON.parse(a.answers):a.answers;
        const parsed=SaveAttempt.parse({revision:a.revision,answers,transcript:a.transcript,transcriptSource:a.transcript_source});
        z.enum(['active','submitted']).parse(a.status);z.iso.datetime().parse(a.started_at);if(a.submitted_at)z.iso.datetime().parse(a.submitted_at);if(a.deadline)z.iso.datetime().parse(a.deadline);
        if(a.skill!==e.skill)throw new CloudError('Skill mismatch');
        if(await st.db.one(sql`SELECT id FROM attempts WHERE user_id=${st.user} AND id=${a.id}`,c))throw new CloudError('Попытка уже существует вне этого импорта; автоматическая замена запрещена',409);
        if(a.audio_file&&!b.audioAssetId)throw new CloudError('Аудио нужно перенести до попытки');
        if(b.audioAssetId){const asset=await st.db.one(sql`SELECT * FROM assets WHERE user_id=${st.user} AND id=${b.audioAssetId} AND status='ready' AND kind='audio'`,c);if(!asset)throw new CloudError('Аудио не загружено или принадлежит другому пользователю');}
        await st.db.rows(sql`INSERT INTO attempts(user_id,id,exercise_id,skill,status,revision,started_at,deadline,submitted_at,snapshot,answers,transcript,transcript_source,audio_id,result) VALUES(${st.user},${a.id},${e.id},${e.skill},${a.status},${parsed.revision},${a.started_at},${a.deadline??null},${a.submitted_at??null},${JSON.stringify(e)}::jsonb,${JSON.stringify(parsed.answers)}::jsonb,${parsed.transcript},${parsed.transcriptSource},${b.audioAssetId??null},${typeof a.result==='string'?a.result:JSON.stringify(a.result??null)}::jsonb)`,c);
        for(const row of b.history){if(row.attempt_id!==a.id)throw new CloudError('History owner mismatch');await st.db.rows(sql`INSERT INTO answer_history(user_id,attempt_id,id,revision,body,saved_at) VALUES(${st.user},${a.id},${randomUUID()},${z.number().int().nonnegative().parse(row.revision)},${row.json}::jsonb,${z.iso.datetime().parse(row.saved_at)})`,c);}
        for(const row of b.jobs){const job=JSON.parse(row.json);Id.parse(row.id);if(row.submission_id!==a.id||job.jobId!==row.id||job.context.submissionId!==a.id||hash(JSON.stringify(job.context))!==row.context_hash)throw new CloudError('Job integrity failed');await st.db.rows(sql`INSERT INTO agent_jobs VALUES(${st.user},${row.id},${a.id},${row.context_hash},${z.enum(['pending','completed']).parse(row.status)},${row.json}::jsonb,${row.created_at})`,c);}
        for(const row of b.assessments){const result=AssessmentResult.parse(JSON.parse(row.json));if(row.submission_id!==a.id||result.submissionId!==a.id||hash(JSON.stringify(result))!==row.hash)throw new CloudError('Assessment integrity failed');await st.db.rows(sql`INSERT INTO assessments(user_id,id,job_id,submission_id,version,hash,body,created_at) VALUES(${st.user},${randomUUID()},${result.jobId},${a.id},${z.number().int().positive().parse(row.version)},${row.hash},${JSON.stringify(result)}::jsonb,${row.imported_at})`,c);}
        for(const row of b.reviews){if(row.attempt_id!==a.id||!e.questions.some(q=>q.id===row.question_id))throw new CloudError('Review mismatch');await st.db.rows(sql`INSERT INTO review_items VALUES(${st.user},${Id.parse(row.id)},${a.id},${row.question_id},${z.string().parse(row.category)},${z.number().int().nonnegative().parse(row.streak)},${row.due},${row.history}::jsonb,${!!row.mastered})`,c);}
      }
      for(const t of b.tasks)await st.db.rows(sql`INSERT INTO task_state VALUES(${st.user},${t.id},${t.day},${!!t.done}) ON CONFLICT(user_id,id) DO NOTHING`,c);
      // Settings migration is explicit and only applies to a pristine cloud profile.
      if(b.settings){const n=await st.db.one(sql`SELECT count(*)::int AS n FROM attempts WHERE user_id=${st.user}`,c);if(n.n===0)await st.db.rows(sql`UPDATE user_settings SET body=${JSON.stringify(b.settings)}::jsonb WHERE user_id=${st.user}`,c);}
      const report={imported:true,duplicate:false,attemptId:b.attempt?.id??null,history:b.history.length,jobs:b.jobs.length,assessments:b.assessments.length,reviews:b.reviews.length,audioAssetId:b.audioAssetId??null};
      await st.db.rows(sql`INSERT INTO migration_imports(user_id,source_id,digest,report) VALUES(${st.user},${b.sourceId},${h},${JSON.stringify(report)}::jsonb)`,c);return report;
    });s.json(report);
  }));
}
