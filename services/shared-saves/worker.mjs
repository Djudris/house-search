const allowedOrigins=new Set(['https://djudris.github.io','http://localhost:8787','http://127.0.0.1:8787']);
const encoder=new TextEncoder();
const base64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function keyFor(secret){return crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
export async function issueSession(secret){const payload=String(Math.floor(Date.now()/1000)+3600);const signature=base64url(await crypto.subtle.sign('HMAC',await keyFor(secret),encoder.encode(payload)));return payload+'.'+signature}
export async function validSession(token,secret){if(typeof token!=='string')return false;const [expires,signature,...extra]=token.split('.');if(extra.length||!/^\d+$/.test(expires)||!signature||Number(expires)<Date.now()/1000||Number(expires)>Date.now()/1000+3660)return false;try{const bytes=Uint8Array.from(atob(signature.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));return await crypto.subtle.verify('HMAC',await keyFor(secret),bytes,encoder.encode(expires))}catch{return false}}
export function sanitizeListing(input){
 if(!input||typeof input!=='object'||typeof input.id!=='string'||input.id.length>500||!/^\/msg\/lv\/(?:real-estate\/(flats|homes-summer-residences)|transport\/cars\/bmw)\/[a-z0-9/_-]+\.html$/i.test(input.id))throw Error('Invalid property');
 const type=input.id.includes('/transport/cars/')?'cars':input.id.includes('/flats/')?'flats':'houses';
 const text=(key,max=300)=>typeof input[key]==='string'?input[key].slice(0,max):'';
 const number=key=>Number.isFinite(input[key])&&input[key]>=0?input[key]:null;
 let image=null;try{const url=new URL(input.image);if(url.protocol==='https:'&&url.hostname==='i.ss.com'&&url.pathname.startsWith('/gallery/'))image=url.href}catch{}
 return {id:input.id,url:'https://www.ss.com'+input.id,type,adDate:typeof input.adDate==='string'&&Number.isFinite(Date.parse(input.adDate))?new Date(input.adDate).toISOString():null,title:text('title',1000),location:text('location'),region:text('region',80),regionName:text('regionName',100),price:number('price'),area:number('area'),rooms:number('rooms'),floors:text('floors',30),building:text('building',60),land:text('land',60),model:text('model',40),gt:input.gt===true,gtMatchVersion:input.gtMatchVersion===2?2:null,year:number('year'),engineLiters:number('engineLiters'),engine:text('engine',80),transmission:text('transmission',30),mileageKm:number('mileageKm'),image};
}
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get('Origin');
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};
 if(allowedOrigins.has(origin)){headers['Access-Control-Allow-Origin']=origin;headers['Access-Control-Allow-Methods']='GET, POST, PUT, DELETE, OPTIONS';headers['Access-Control-Allow-Headers']='Content-Type, Authorization';headers['Access-Control-Max-Age']='600'}
 const json=(value,status=200)=>Response.json(value,{status,headers});
 if(url.pathname==='/')return new Response('House Search shared saves service. Use https://djudris.github.io/house-search/',{headers:{'Content-Type':'text/plain'}});
 if(!allowedOrigins.has(origin))return json({error:'Origin not allowed'},403);
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(!env.DB||!env.SAVE_SIGNING_KEY)return json({error:'Shared saves are not configured'},503);
 if(url.pathname==='/api/session'&&request.method==='POST')return json({token:await issueSession(env.SAVE_SIGNING_KEY)});
 if(url.pathname==='/api/sync')return syncRoute(request,env,json);
 if(url.pathname!=='/api/saves')return json({error:'Not found'},404);
 if(request.method==='GET'){
  const result=await env.DB.prepare('SELECT listing_json, saved_at FROM saved_properties ORDER BY saved_at DESC').all();
  return json({listings:result.results.map(row=>({...JSON.parse(row.listing_json),savedAt:row.saved_at}))});
 }
 if(!['PUT','DELETE'].includes(request.method))return json({error:'Method not allowed'},405);
 if(!await validSession(request.headers.get('Authorization')?.replace(/^Bearer /,''),env.SAVE_SIGNING_KEY))return json({error:'Session expired'},401);
 try{
  if(request.method==='PUT'){
   if(Number(request.headers.get('Content-Length')||0)>10000)return json({error:'Property too large'},413);
   const body=await request.text();if(body.length>10000)return json({error:'Property too large'},413);
   const listing=sanitizeListing(JSON.parse(body).listing);
   await env.DB.prepare('INSERT INTO saved_properties (listing_id, property_type, listing_json, saved_at) VALUES (?, ?, ?, ?) ON CONFLICT(listing_id) DO UPDATE SET listing_json = excluded.listing_json').bind(listing.id,listing.type,JSON.stringify(listing),new Date().toISOString()).run();
   return json({saved:true,id:listing.id});
  }
  const id=url.searchParams.get('id');sanitizeListing({id});
  await env.DB.prepare('DELETE FROM saved_properties WHERE listing_id = ?').bind(id).run();
  return json({saved:false,id});
 }catch(error){if(error.message==='Invalid property'||error instanceof SyntaxError)return json({error:'Invalid property'},400);console.error('Shared saves database operation failed');return json({error:'Could not update shared saves'},500);}
}};

const workflowPath='/repos/Djudris/house-search/actions/workflows/property-monitor.yml';
async function github(env,path,method='GET',body){
 let response;try{response=await(env.GITHUB_FETCH||fetch)('https://api.github.com'+path,{method,headers:{Authorization:'Bearer '+env.GITHUB_SCAN_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2026-03-10','User-Agent':'house-search-sync',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)})}catch{throw Error('GitHub is temporarily unreachable')}
 if(!response.ok)throw Error(response.status===401||response.status===403?'The scan service GitHub credential needs attention':'GitHub scan request failed (HTTP '+response.status+')');
 const text=await response.text();if(!text)return {};try{return JSON.parse(text)}catch{throw Error('GitHub returned an invalid scan response')}
}
function runInfo(run){return run?{id:run.id,status:run.status,conclusion:run.conclusion,createdAt:run.created_at,completedAt:run.status==='completed'?run.updated_at:null,url:'https://github.com/Djudris/house-search/actions/runs/'+run.id}:null;}
async function syncState(env){
 const control=await env.DB.prepare("SELECT * FROM sync_control WHERE id = 'all'").first();
 const result=await github(env,workflowPath+'/runs?per_page=5');const runs=result.workflow_runs||[];
 const active=runs.find(run=>run.status!=='completed');
 let run=active||runs.find(run=>run.id===control?.run_id);
 if(!run&&control?.run_id)run=await github(env,'/repos/Djudris/house-search/actions/runs/'+control.run_id);
 if(!run&&control)run=runs.find(run=>run.event==='workflow_dispatch'&&run.display_title?.includes(control.request_id));
 if(!run&&control&&Date.now()-control.requested_at<120000)return {configured:true,phase:'requested',requestedAt:control.requested_at,retryAfter:5,run:null};
 if(!run&&control)return {configured:true,phase:'failed',run:null,requestedAt:control.requested_at,retryAfter:0};
 run??=runs[0];
 let phase=run?.status==='completed'?(run.conclusion==='success'?'complete':'failed'):run?'queued':control?'failed':'idle';
 if(run?.status==='in_progress'){
  const result=await github(env,'/repos/Djudris/house-search/actions/runs/'+run.id+'/jobs');const steps=(result.jobs||[]).flatMap(job=>job.steps||[]),current=steps.find(step=>step.status==='in_progress');
  phase=current&&/deploy|upload|build|configure-pages/i.test(current.name)?'publishing':current&&/scan and notify/i.test(current.name)?'scanning':'starting';
 }
 return {configured:true,phase,run:runInfo(run),requestedAt:control?.requested_at||null,retryAfter:0};
}
export async function syncRoute(request,env,json){
 if(!env.GITHUB_SCAN_TOKEN)return json({configured:false,phase:'unconfigured',error:'Full scans are not configured yet'},request.method==='GET'?200:503);
 if(!['GET','POST'].includes(request.method))return json({error:'Method not allowed'},405);
 if(request.method==='POST'&&!await validSession(request.headers.get('Authorization')?.replace(/^Bearer /,''),env.SAVE_SIGNING_KEY))return json({error:'Session expired'},401);
 try{
  if(request.method==='GET')return json(await syncState(env));
  const body=await request.text();if(body.length>1000)return json({error:'Request too large'},413);let input={};try{input=body?JSON.parse(body):{}}catch{return json({error:'Invalid request'},400)}
  const automatic=input.automatic===true,state=await syncState(env),now=Date.now();
  if(['requested','queued','starting','scanning','publishing'].includes(state.phase))return json({...state,reused:true},202);
  if(automatic&&state.run?.conclusion==='success'&&now-Date.parse(state.run.completedAt)<300000)return json({...state,reused:true,reason:'recent-scan'});
  const id=crypto.randomUUID();
  const claimed=await env.DB.prepare("INSERT INTO sync_control (id, request_id, requested_at, lease_until, run_id) VALUES ('all', ?, ?, ?, NULL) ON CONFLICT(id) DO UPDATE SET request_id=excluded.request_id, requested_at=excluded.requested_at, lease_until=excluded.lease_until, run_id=NULL WHERE sync_control.lease_until <= ? RETURNING request_id").bind(id,now,now+60000,now).first();
  if(!claimed){const control=await env.DB.prepare("SELECT * FROM sync_control WHERE id='all'").first();return json({...state,reused:true,reason:'cooldown',retryAfter:Math.max(1,Math.ceil((control.lease_until-now)/1000))},202)}
  try{
   const result=await github(env,workflowPath+'/dispatches','POST',{ref:'main',inputs:{request_source:automatic?'website-auto':'website-button',request_id:id}});
   const runId=result.workflow_run_id||null;
   if(runId)await env.DB.prepare("UPDATE sync_control SET run_id = ? WHERE id='all' AND request_id = ?").bind(runId,id).run();
   return json({configured:true,phase:'requested',requestedAt:now,retryAfter:5,run:runId?{id:runId,status:'queued',conclusion:null,createdAt:new Date(now).toISOString(),completedAt:null,url:'https://github.com/Djudris/house-search/actions/runs/'+runId}:null},202);
  }catch(error){await env.DB.prepare("DELETE FROM sync_control WHERE id='all' AND request_id=?").bind(id).run();throw error;}
 }catch(error){console.error('Full scan service request failed');return json({configured:true,phase:'unavailable',error:error.message},502)}
}
