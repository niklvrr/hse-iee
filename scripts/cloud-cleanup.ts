import 'dotenv/config';
import {sql} from 'drizzle-orm';
import {Database} from '../apps/cloud/db';
import {loadConfig} from '../apps/cloud/config';
import {S3Objects} from '../apps/cloud/storage';
const config=loadConfig(),db=new Database(config.DATABASE_URL),objects=new S3Objects(config),apply=process.argv.includes('--apply');
try{
  const rows=await db.rows(sql`SELECT * FROM assets WHERE (status='pending' AND created_at<now()-interval '24 hours') OR status='deleting' ORDER BY created_at LIMIT 100`);
  console.log({mode:apply?'APPLY':'DRY RUN',objects:rows.length});
  if(apply)for(const a of rows){const claimed=await db.one(sql`UPDATE assets SET status='deleting' WHERE user_id=${a.user_id} AND id=${a.id} AND (status='deleting' OR (status='pending' AND created_at<now()-interval '24 hours')) RETURNING key`);if(!claimed)continue;await objects.delete(claimed.key);await db.rows(sql`DELETE FROM assets WHERE user_id=${a.user_id} AND id=${a.id} AND status='deleting'`);}
  if(apply){await db.rows(sql`DELETE FROM login_flows WHERE expires_at<now()`);await db.rows(sql`DELETE FROM rate_limits WHERE expires_at<now()-interval '1 day'`);await db.rows(sql`DELETE FROM sessions WHERE expires_at<now()`);await db.rows(sql`DELETE FROM agent_tokens WHERE expires_at<now()`);}
}finally{await db.close();}
