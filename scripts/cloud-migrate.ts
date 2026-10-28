import 'dotenv/config';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Database} from '../apps/cloud/db';
const db=new Database(process.env.DATABASE_URL??'');
try{
  await db.tx(async c=>{
    await c.query("SELECT pg_advisory_xact_lock(hashtext('hse-cloud-migrations'))");
    await c.query('CREATE TABLE IF NOT EXISTS cloud_schema_version(version integer PRIMARY KEY)');
    const applied=await c.query('SELECT version FROM cloud_schema_version WHERE version=1');
    if(!applied.rowCount){await c.query(fs.readFileSync(fileURLToPath(new URL('../apps/cloud/migrations/001.sql',import.meta.url)),'utf8'));console.log('Applied cloud schema 1');}
    else console.log('Cloud schema 1 already applied');
  });
}finally{await db.close();}
