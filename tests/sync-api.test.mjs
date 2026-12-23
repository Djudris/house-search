import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import worker,{issueSession} from '../services/shared-saves/worker.mjs';
async function fixture(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(await readFile(new URL('../services/shared-saves/0001_sync_control.sql',import.meta.url),'utf8'));
 let runs=[],dispatches=0,dispatchFailure=false;
 const env={SAVE_SIGNING_KEY:'test-key',GITHUB_SCAN_TOKEN:'test-only',DB:{prepare(sql){const statement=sqlite.prepare(sql);const bound=(args=[])=>({first:async()=>statement.get(...args)||null,run:async()=>statement.run(...args)});return {...bound(),bind:(...args)=>bound(args)}}},GITHUB_FETCH:async(url,options)=>{
  assert(url.startsWith('https://api.github.com/repos/Djudris/house-search/'));assert.equal(options.headers.Authorization,'Bearer test-only');
  if(url.endsWith('/dispatches')){dispatches++;assert.equal(JSON.parse(options.body).ref,'main');if(dispatchFailure)return Response.json({}, {status:403});return Response.json({workflow_run_id:42})}
  if(url.includes('/jobs'))return Response.json({jobs:[{steps:[{name:'Scan and notify',status:'in_progress'}]}]});
  if(url.endsWith('/runs/42'))return Response.json(runs.find(r=>r.id===42));
  return Response.json({workflow_runs:runs});
 }};
 const token=await issueSession(env.SAVE_SIGNING_KEY);
 const request=(method='GET',body={},auth=true)=>worker.fetch(new Request('https://api.example/api/sync',{method,headers:{Origin:'https://djudris.github.io',...(auth?{Authorization:'Bearer '+token}:{})},body:method==='POST'?JSON.stringify(body):undefined}),env);
 return {env,sqlite,request,setRuns:value=>runs=value,failDispatch:()=>dispatchFailure=true,dispatches:()=>dispatches};
}
const run=(status='in_progress',conclusion=null)=>({id:42,status,conclusion,created_at:new Date(Date.now()-60000).toISOString(),updated_at:new Date().toISOString()});
test('sync is explicit when unconfigured and rejects unauthenticated dispatch',async()=>{
 const f=await fixture();assert.equal((await f.request('POST',{},false)).status,401);delete f.env.GITHUB_SCAN_TOKEN;assert.equal((await(await f.request()).json()).configured,false);assert.equal((await f.request('POST')).status,503);f.sqlite.close();
});
test('a full scan dispatch is reused across tabs, exposes stages and preserves failure status',async()=>{
 const f=await fixture();assert.equal((await f.request('POST')).status,202);assert.equal(f.dispatches(),1);
 f.setRuns([run()]);assert.equal((await(await f.request('POST')).json()).reused,true);assert.equal(f.dispatches(),1);assert.equal((await(await f.request()).json()).phase,'scanning');
 f.setRuns([run('completed','failure')]);assert.equal((await(await f.request()).json()).phase,'failed');
 f.setRuns([run('completed','success')]);assert.equal((await(await f.request('POST',{automatic:true})).json()).reason,'recent-scan');assert.equal(f.dispatches(),1);f.sqlite.close();
});
test('simultaneous initial requests claim one dispatch, and rejected dispatches release the lease',async()=>{
 const f=await fixture();await Promise.all([f.request('POST'),f.request('POST')]);assert.equal(f.dispatches(),1);f.sqlite.close();
 const failed=await fixture();failed.failDispatch();assert.equal((await failed.request('POST')).status,502);assert.equal(failed.sqlite.prepare('SELECT count(*) AS n FROM sync_control').get().n,0);failed.sqlite.close();
});
