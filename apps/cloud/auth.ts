import {randomUUID} from 'node:crypto';
import {createRemoteJWKSet,jwtVerify,type JWTVerifyGetKey,type JWTPayload} from 'jose';
import {sql} from 'drizzle-orm';
import type {Request,Response} from 'express';
import type {CloudConfig} from './config.js';
import {Database} from './db.js';
import {CloudError,hash,random,secretHash} from './utils.js';

const issuer='https://oauth.telegram.org';
const telegramKeys=createRemoteJWKSet(new URL(issuer+'/.well-known/jwks.json'));
export async function verifyTelegram(token:string,clientId:string,nonce:string,key:JWTVerifyGetKey=telegramKeys):Promise<JWTPayload>{
  const {payload}=await jwtVerify(token,key,{issuer,audience:clientId,algorithms:['RS256'],requiredClaims:['sub','iat','exp','nonce'],maxTokenAge:'10 minutes'});
  if(payload.nonce!==nonce||typeof payload.sub!=='string')throw new CloudError('Неверный nonce Telegram',401);
  return payload;
}
export function cookies(req:Request){return Object.fromEntries((req.headers.cookie??'').split(';').map(s=>{const i=s.indexOf('=');return [s.slice(0,i).trim(),s.slice(i+1).trim()];}).filter(([k])=>k));}
export type Principal={userId:string;csrf:string;bearer:boolean;scope:'session'|'agent'|'migration';tokenHash:string};
export class Auth {
  constructor(public db:Database,public config:CloudConfig,public verify=verifyTelegram,public request=fetch){}
  cookie(res:Response,name:string,value:string,maxAge:number){res.cookie(name,value,{httpOnly:true,secure:this.config.APP_URL.startsWith('https:'),sameSite:'lax',path:'/',maxAge});}
  sessionName(){return this.config.APP_URL.startsWith('https:')?'__Host-hse-session':'hse-session';}
  loginName(){return this.config.APP_URL.startsWith('https:')?'__Host-hse-login':'hse-login';}
  digest(value:string){return secretHash(value,this.config.AUTH_SECRET);}
  async start(req:Request,res:Response){
    if(!this.config.TELEGRAM_CLIENT_ID||!this.config.TELEGRAM_CLIENT_SECRET)throw new CloudError('Telegram не настроен владельцем приложения',503);
    if(!await this.db.rate('login:'+this.digest(req.ip??'unknown'),10))throw new CloudError('Слишком много попыток входа',429);
    const state=random(),binder=random(),nonce=random(),verifier=random();
    await this.db.rows(sql`INSERT INTO login_flows VALUES(${this.digest(state)},${this.digest(binder)},${nonce},${verifier},now()+interval '10 minutes')`);
    this.cookie(res,this.loginName(),binder,600000);
    const url=new URL(issuer+'/auth');
    for(const [k,v] of Object.entries({client_id:this.config.TELEGRAM_CLIENT_ID,redirect_uri:this.config.APP_URL+'/api/auth/callback',response_type:'code',scope:'openid profile',state,nonce,code_challenge:Buffer.from(hash(verifier),'hex').toString('base64url'),code_challenge_method:'S256'}))url.searchParams.set(k,v);
    res.redirect(url.toString());
  }
  async callback(req:Request,res:Response){
    const state=String(req.query.state??''),code=String(req.query.code??''),binder=cookies(req)[this.loginName()];
    if(!binder||state.length>200||!code||code.length>4000)throw new CloudError('Некорректный callback',401);
    // Single-use atomic consume, browser-bound; callbacks replayed on another instance fail.
    const flow=await this.db.one(sql`DELETE FROM login_flows WHERE state_hash=${this.digest(state)} AND browser_hash=${this.digest(binder)} AND expires_at>now() RETURNING *`);
    if(!flow)throw new CloudError('Вход истёк или уже использован. Начните заново.',401);
    this.cookie(res,this.loginName(),'',0);
    const response=await this.request(issuer+'/token',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(`${this.config.TELEGRAM_CLIENT_ID}:${this.config.TELEGRAM_CLIENT_SECRET}`).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',code,redirect_uri:this.config.APP_URL+'/api/auth/callback',client_id:this.config.TELEGRAM_CLIENT_ID!,code_verifier:flow.verifier}),signal:AbortSignal.timeout(15000)});
    const tokens=await response.json() as Record<string,unknown>;
    if(!response.ok||typeof tokens.id_token!=='string'){
      const error=typeof tokens.error==='string'&&/^[a-z_]{1,64}$/.test(tokens.error)?tokens.error:null;
      console.error(JSON.stringify({event:'telegram_token_exchange_failed',httpStatus:response.status,oauthError:error,hasIdToken:typeof tokens.id_token==='string'}));
      const message=error==='invalid_client'?'Telegram отклонил Client ID или Client Secret. Проверьте значения из Login Widget в BotFather.':error==='invalid_grant'?'Telegram отклонил код входа. Начните вход заново; если ошибка повторится, проверьте callback URL в BotFather.':`Telegram не завершил вход${error?` (${error})`:''}. Начните вход заново.`;
      throw new CloudError(message,401,'telegram_token_exchange_failed');
    }
    const p=await this.verify(tokens.id_token,this.config.TELEGRAM_CLIENT_ID!,flow.nonce);
    const user=await this.db.tx(async c=>{
      const user=await this.db.one(sql`INSERT INTO users(id,telegram_sub,telegram_id,username,display_name,avatar_url) VALUES(${randomUUID()},${p.sub!},${p.id==null?null:String(p.id)},${typeof p.preferred_username==='string'?p.preferred_username.slice(0,100):null},${typeof p.name==='string'?p.name.slice(0,100):'Студент'},${typeof p.picture==='string'&&p.picture.startsWith('https://')?p.picture:null}) ON CONFLICT(telegram_sub) DO UPDATE SET last_login=now(),display_name=excluded.display_name,username=excluded.username,avatar_url=excluded.avatar_url RETURNING *`,c);
      await this.db.rows(sql`INSERT INTO user_settings VALUES(${user.id},${JSON.stringify({name:user.display_name,goal:7,dailyMinutes:150,startDate:new Date().toISOString().slice(0,10),theme:'light'})}::jsonb) ON CONFLICT DO NOTHING`,c);
      return user;
    });
    await this.issueSession(user.id,res);await this.db.rows(sql`INSERT INTO audit_log(user_id,event) VALUES(${user.id},'telegram_login')`);res.redirect('/');
  }
  async issueSession(user:string,res:Response){
    const token=random(),csrf=random();await this.db.rows(sql`INSERT INTO sessions(token_hash,user_id,csrf,expires_at,absolute_expiry) VALUES(${this.digest(token)},${user},${csrf},now()+interval '7 days',now()+interval '30 days')`);this.cookie(res,this.sessionName(),token,7*86400000);return {token,csrf};
  }
  async principal(req:Request,res?:Response):Promise<Principal>{
    const bearer=req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
    if(bearer){const token=await this.db.one(sql`SELECT * FROM agent_tokens WHERE token_hash=${this.digest(bearer)} AND expires_at>now()`);if(!token)throw new CloudError('Токен истёк или отозван',401);return {userId:token.user_id,csrf:'',bearer:true,scope:token.scope,tokenHash:token.token_hash};}
    const token=cookies(req)[this.sessionName()];if(!token||token.length!==43)throw new CloudError('Требуется вход через Telegram',401);
    const s=await this.db.one(sql`SELECT * FROM sessions WHERE token_hash=${this.digest(token)} AND expires_at>now() AND absolute_expiry>now()`);
    if(!s)throw new CloudError('Сессия истекла',401);
    if(res&&Date.parse(s.expires_at)-Date.now()<3*86400000){await this.db.rows(sql`UPDATE sessions SET expires_at=LEAST(absolute_expiry,now()+interval '7 days') WHERE token_hash=${s.token_hash}`);this.cookie(res,this.sessionName(),token,Math.min(7*86400000,Date.parse(s.absolute_expiry)-Date.now()));}
    return {userId:s.user_id,csrf:s.csrf,bearer:false,scope:'session',tokenHash:s.token_hash};
  }
  csrf(req:Request,p:Principal){
    if(p.bearer)return;
    if(req.headers.origin!==this.config.APP_URL||req.headers['x-csrf-token']!==p.csrf||req.headers['x-local-client']!=='hse-prep')throw new CloudError('CSRF validation failed',403);
  }
  async logout(p:Principal,res:Response){await this.db.rows(sql`DELETE FROM sessions WHERE token_hash=${p.tokenHash}`);await this.db.rows(sql`INSERT INTO audit_log(user_id,event) VALUES(${p.userId},'logout')`);this.cookie(res,this.sessionName(),'',0);}
  async token(p:Principal,scope:'agent'|'migration',label:string){const token=random();await this.db.rows(sql`INSERT INTO agent_tokens(token_hash,user_id,label,scope,expires_at) VALUES(${this.digest(token)},${p.userId},${label},${scope},now()+interval '1 day')`);return {token,expiresIn:86400,scope};}
}
