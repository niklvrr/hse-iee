import {z} from 'zod';
const Env=z.object({
  APP_URL:z.url(),DATABASE_URL:z.string().min(1),AUTH_SECRET:z.string().min(32),
  TELEGRAM_CLIENT_ID:z.string().optional(),TELEGRAM_CLIENT_SECRET:z.string().optional(),
  S3_BUCKET_NAME:z.string().optional(),AWS_REGION:z.string().default('us-east-1'),AWS_ROLE_ARN:z.string().optional(),S3_ENDPOINT:z.url().optional(),
  S3_ACCESS_KEY_ID:z.string().optional(),S3_SECRET_ACCESS_KEY:z.string().optional(),
  STORAGE_QUOTA_MB:z.coerce.number().int().positive().default(250),
});
export type CloudConfig=z.infer<typeof Env>;
export function loadConfig(env=process.env):CloudConfig{
  const values=Object.fromEntries(Object.entries(env).filter(([,value])=>value!==''));
  // Accept older local configuration while using the names issued by Vercel's AWS integration.
  values.S3_BUCKET_NAME??=values.S3_BUCKET;
  values.AWS_REGION??=values.S3_REGION;
  const c=Env.parse(values),u=new URL(c.APP_URL);
  if(c.AUTH_SECRET.startsWith('replace-'))throw new Error('Replace the example AUTH_SECRET with a fresh random secret');
  if(u.pathname!=='/'||u.search||u.hash||u.username||u.password)throw new Error('APP_URL must be an origin');
  if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)))throw new Error('HTTPS required except loopback development');
  return {...c,APP_URL:u.origin};
}
