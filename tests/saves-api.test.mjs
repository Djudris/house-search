import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFile} from 'node:fs/promises';import worker from '../services/shared-saves/worker.mjs';
const origin='https://djudris.github.io';
test('shared saves persist between clients, independent saves are not overwritten, unsave is global',async()=>{
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(await readFile(new URL('../services/shared-saves/0000_saved_properties.sql',import.meta.url),'utf8'));
 const env={SAVE_SIGNING_KEY:'test-key',DB:{prepare:sql=>({bind(...args){return {run:()=>sqlite.prepare(sql).run(...args)}},all:()=>({results:sqlite.prepare(sql).all()})})}};
 const req=(path,method='GET',body,token)=>new Request('https://api.test'+path,{method,headers:{Origin:origin,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 const first=await(await worker.fetch(req('/api/session','POST'),env)).json();const second=await(await worker.fetch(req('/api/session','POST'),env)).json();
 const listing=n=>({id:'/msg/lv/real-estate/flats/riga/centre/test'+n+'.html',price:100000,adDate:'2026-12-16T10:00:00.000Z',title:'Home',region:'riga',rooms:3});
 assert.equal((await worker.fetch(req('/api/saves','PUT',{listing:listing(1)}),env)).status,401);
 assert.equal((await worker.fetch(req('/api/saves','PUT',{listing:listing(1)},first.token),env)).status,200);
 assert.equal((await worker.fetch(req('/api/saves','PUT',{listing:listing(2)},second.token),env)).status,200);
 const saved=(await(await worker.fetch(req('/api/saves'),env)).json()).listings;assert.equal(saved.length,2);assert.equal(saved[0].adDate,'2026-12-16T10:00:00.000Z');
 await worker.fetch(req('/api/saves?id='+encodeURIComponent(listing(1).id),'DELETE',null,second.token),env);
 assert.deepEqual((await(await worker.fetch(req('/api/saves'),env)).json()).listings.map(x=>x.id),[listing(2).id]);
 assert.equal((await worker.fetch(new Request('https://api.test/api/saves',{headers:{Origin:'https://evil.example'}}),env)).status,403);
 assert.equal((await worker.fetch(req('/api/saves','PUT',{listing:{id:'https://evil.example'}},first.token),env)).status,400);
 assert.equal((await worker.fetch(req('/api/saves','OPTIONS'),env)).status,204);
 sqlite.close();
});
