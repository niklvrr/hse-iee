import {z} from 'zod';
const Env=z.object({
  APP_URL:z.url(),DATABASE_URL:z.string().min(1),AUTH_SECRET:z.string().min(32),
  TELEGRAM_CLIENT_ID:z.string().optional(),TELEGRAM_CLIENT_SECRET:z.string().optional(),
  S3_BUCKET:z.string().optional(),S3_REGION:z.string().default('us-east-1'),S3_ENDPOINT:z.url().optional(),
  S3_ACCESS_KEY_ID:z.string().optional(),S3_SECRET_ACCESS_KEY:z.string().optional(),
  OPENAI_API_KEY:z.string().optional(),OPENAI_MODEL:z.string().optional(),OPENAI_TRANSCRIPTION_MODEL:z.string().default('gpt-transcribe'),
  AI_DAILY_LIMIT:z.coerce.number().int().min(0).max(100).default(3),
  AI_MAX_JOB_CENTS:z.coerce.number().int().positive().default(50),AI_MONTHLY_BUDGET_CENTS:z.coerce.number().int().nonnegative().default(1000),
  AI_INPUT_CENTS_PER_MILLION:z.preprocess(v=>v===''?undefined:v,z.coerce.number().nonnegative().optional()),AI_OUTPUT_CENTS_PER_MILLION:z.preprocess(v=>v===''?undefined:v,z.coerce.number().nonnegative().optional()),
  STORAGE_QUOTA_MB:z.coerce.number().int().positive().default(250),
});
export type CloudConfig=z.infer<typeof Env>;
export function loadConfig(env=process.env):CloudConfig{
  const c=Env.parse(Object.fromEntries(Object.entries(env).filter(([,value])=>value!==''))),u=new URL(c.APP_URL);
  if(c.AUTH_SECRET.startsWith('replace-'))throw new Error('Replace the example AUTH_SECRET with a fresh random secret');
  if(u.pathname!=='/'||u.search||u.hash||u.username||u.password)throw new Error('APP_URL must be an origin');
  if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)))throw new Error('HTTPS required except loopback development');
  return {...c,APP_URL:u.origin};
}
