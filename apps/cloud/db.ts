import {Pool, type PoolClient} from 'pg';
import {drizzle} from 'drizzle-orm/node-postgres';
import {sql, type SQL} from 'drizzle-orm';
export class Database {
  pool:Pool;
  constructor(url:string){this.pool=new Pool({connectionString:url,max:3,idleTimeoutMillis:10000,connectionTimeoutMillis:10000});}
  async rows<T=Record<string,any>>(query:SQL,client?:PoolClient):Promise<T[]>{return (await drizzle(client??this.pool).execute(query)).rows as T[];}
  async one(query:SQL,client?:PoolClient){return (await this.rows(query,client))[0];}
  async tx<T>(fn:(client:PoolClient)=>Promise<T>){const c=await this.pool.connect();try{await c.query('BEGIN');const result=await fn(c);await c.query('COMMIT');return result;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
  async lockUser(user:string,c:PoolClient){await this.rows(sql`SELECT id FROM users WHERE id=${user} FOR UPDATE`,c);}
  async rate(bucket:string,limit:number,windowSeconds=60){
    const row=await this.one(sql`INSERT INTO rate_limits(bucket,count,expires_at) VALUES(${bucket},1,now()+${windowSeconds}*interval '1 second') ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN rate_limits.expires_at<now() THEN 1 ELSE rate_limits.count+1 END,expires_at=CASE WHEN rate_limits.expires_at<now() THEN now()+${windowSeconds}*interval '1 second' ELSE rate_limits.expires_at END RETURNING count`);
    return row.count<=limit;
  }
  async close(){await this.pool.end();}
}
