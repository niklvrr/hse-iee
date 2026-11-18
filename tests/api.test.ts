import {beforeAll,afterAll,it,expect} from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {Server} from 'node:http';
import {Store} from '../apps/server/store';
import {createApp} from '../apps/server/index';
let server:Server,store:Store,dir:string,base:string;
beforeAll(async()=>{
  dir=fs.mkdtempSync(path.join(os.tmpdir(),'hse-api-test-'));store=new Store(dir);const {app}=await createApp(store,true);
  server=app.listen(0,'127.0.0.1');await new Promise<void>(resolve=>server.once('listening',resolve));base=`http://127.0.0.1:${(server.address() as any).port}`;
});
afterAll(async()=>{await new Promise<void>(resolve=>server.close(()=>resolve()));store.close();fs.rmSync(dir,{recursive:true,force:true});});
it('serves state without demo data',async()=>{const s=await fetch(base+'/api/state').then(r=>r.json());expect(s.content.completeExams).toBe(10);expect(s.content.streamedAudio).toBe(30);expect(s.attempts).toHaveLength(0);});
it('blocks browser cross-origin writes and missing client header',async()=>{
  expect((await fetch(base+'/api/attempts',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status).toBe(403);
  expect((await fetch(base+'/api/attempts',{method:'POST',headers:{'Content-Type':'application/json','X-Local-Client':'hse-prep',Origin:'https://attacker.invalid'},body:'{}'})).status).toBe(403);
});
it('supports create/save/finish/restore through HTTP',async()=>{
  const headers={'Content-Type':'application/json','X-Local-Client':'hse-prep'};
  const a=await fetch(base+'/api/attempts',{method:'POST',headers,body:JSON.stringify({exerciseId:'writing-ai'})}).then(r=>r.json());
  const saved=await fetch(base+`/api/attempts/${a.id}`,{method:'PUT',headers,body:JSON.stringify({revision:0,answers:{text:'Actual HTTP test response'}})});expect(saved.status).toBe(200);
  const final=await fetch(base+`/api/attempts/${a.id}/finish`,{method:'POST',headers,body:'{}'}).then(r=>r.json());expect(final.status).toBe('submitted');
  expect((await fetch(base+'/api/restore',{method:'POST',headers,body:'{}'})).status).toBe(400);
});
it('rejects invalid IDs and protects audio endpoints',async()=>{
  expect((await fetch(base+'/api/attempts/nonexistent/audio')).status).toBe(404);
  expect((await fetch(base+'/api/materials/nonexistent/file')).status).toBe(404);
});
