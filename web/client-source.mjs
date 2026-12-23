import {paginate,isPropertyType,scanFreshness,compareAdDates,isBMWGT,isBMW12Series} from './view-model.mjs';
export const clientCode=`const paginate=${paginate.toString()};const isPropertyType=${isPropertyType.toString()};const scanFreshness=${scanFreshness.toString()};const compareAdDates=${compareAdDates.toString()};const isBMWGT=${isBMWGT.toString()};const isBMW12Series=${isBMW12Series.toString()};`+String.raw`
const $=s=>document.querySelector(s);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
const isCars=propertyType==='cars';const dataKey=isCars?'cars':propertyType==='flats'?'flats':'houses',scanKey=isCars?'cars-scan':propertyType==='flats'?'flats-scan':'scan';
const snapshotURL=staticMode?(isCars?'data/cars-snapshot.json':propertyType==='flats'?'data/flats-snapshot.json':'data/snapshot.json'):'/api/snapshot?type='+propertyType;
const imageURL=image=>staticMode?image.replace(/\.th2?\.(jpg|jpeg|png)$/i,'.800.$1'):'/api/image?url='+encodeURIComponent(image)+'&quality=large';
let data=read(dataKey,[]),report=read(scanKey,null),favourites=new Set(),sharedRecords=new Map(),sharedReady=false,sessionToken=null,onlySaved=false,page=1,pageSize=24;
const pending=new Set();let syncVersion=0;
function sharedStatus(message,error=false){$('#shared-status').textContent=message;$('#shared-status').className='meta'+(error?' save-error':'');}
function scanStatus(){
 const health=scanFreshness(report);$('#status').className='status'+(!report?.complete||health.overdue?' error':'');
 const scanned=health.lastCompleteAt?new Date(health.lastCompleteAt).toLocaleString():'not yet';
 $('#status').textContent=!report?'No listings fetched yet.':!report.complete?'Incomplete scan — some results may be outdated. Last complete scan: '+scanned:health.overdue?'Scan overdue — results may be outdated. Last successful scan: '+scanned+' ('+health.ageMinutes+' minutes ago).':'Last successful scan: '+scanned+' ('+health.ageMinutes+' minutes ago).';
 $('#errors').hidden=!report?.errors?.length;$('#problems').textContent=(report?.errors||[]).join('\n');
}
function savedForType(){return [...sharedRecords.values()].filter(x=>isPropertyType(x,propertyType));}
function render(){
 const selected=[...document.querySelectorAll('#regions input:checked')].map(e=>e.value);
 const query=$('#search').value.toLocaleLowerCase(),max=Math.min(budgetLimit,Number($('#budget').value)||0),min=Number($('#area')?.value)||0;
 const live=new Map(data.map(x=>[x.id,x]));
 const source=onlySaved?savedForType().map(x=>live.get(x.id)||x):data;
 let items=source.filter(x=>(onlySaved||(selected.includes(x.region)&&(propertyType!=='flats'||matchesRigaBuilding(x,$('#riga-buildings').value))&&x.price<=max&&(isCars?(x.year>=Math.max(2014,Number($('#min-year').value)||2014)&&x.engineLiters>=Math.max(2,Number($('#min-engine').value)||2)):(x.area||0)>=min)))&&(!isCars||$('#include-1-2').checked||!isBMW12Series(x))&&(!isCars||!$('#gt-only').checked||isBMWGT(x))&&(x.title+' '+x.location+' '+x.regionName+' '+(x.building||'')).toLocaleLowerCase().includes(query));
 const sort=$('#sort').value;
 items.sort((a,b)=>sort==='dateDesc'?compareAdDates(a,b):sort==='dateAsc'?compareAdDates(a,b,true):sort==='yearDesc'?b.year-a.year:sort==='mileage'?(a.mileageKm??Infinity)-(b.mileageKm??Infinity):sort==='priceDesc'?b.price-a.price:sort==='area'?(b.area||0)-(a.area||0):sort==='unit'?(a.area?a.price/a.area:Infinity)-(b.area?b.price/b.area:Infinity):a.price-b.price);
 const result=paginate(items,page,pageSize);page=result.page;
 $('#count').textContent=result.total+(onlySaved?' saved properties':' matching offers');
 $('#saved').textContent='Saved ('+savedForType().length+')';$('#saved').setAttribute('aria-pressed',String(onlySaved));$('#saved').classList.toggle('primary',onlySaved);
 const pager='<button data-page="previous"'+(page===1?' disabled':'')+'>Previous</button><span>Page '+page+' of '+result.pages+' · '+result.from+'–'+result.to+' of '+result.total+'</span><button data-page="next"'+(page===result.pages?' disabled':'')+'>Next</button>';
 $('#pagination-top').innerHTML=pager;$('#pagination-bottom').innerHTML=pager;
 $('#grid').innerHTML=result.items.map(x=>'<article class="card"><div class="photo">'+(x.image?'<img loading="lazy" src="'+esc(imageURL(x.image))+'" alt="Property listing photo" onerror="this.hidden=true">':'No photo')+'</div><button class="save" data-save="'+esc(x.id)+'" aria-label="'+(favourites.has(x.id)?'Unsave':'Save')+' listing for everyone" aria-pressed="'+favourites.has(x.id)+'"'+(!sharedReady||pending.has(x.id)?' disabled':'')+'>'+(pending.has(x.id)?'Saving…':favourites.has(x.id)?'♥ Saved':'♡ Save')+'</button><div class="body"><div class="meta">'+esc(x.regionName)+'</div>'+(!live.has(x.id)?'<p class="archive">Not in latest results · verify original ad</p>':'')+'<div class="price">'+Number(x.price).toLocaleString('en-IE')+' €</div><h2>'+esc(x.location)+'</h2><p class="meta">'+(x.adDate?'SS ad date: '+esc(new Date(x.adDate).toLocaleString('en-GB',{timeZone:'Europe/Riga',dateStyle:'medium',timeStyle:'short'})):'SS ad date unavailable')+'</p><p class="meta">'+esc(x.title)+'</p><div class="spec"><span>'+(isCars?x.year:x.area?x.area+' m²':'Area unknown')+'</span><span>'+esc(isCars?(x.engine||x.engineLiters+' L')+' · Automatic'+(x.mileageKm?' · '+Number(x.mileageKm).toLocaleString('en-GB')+' km':''):propertyType==='flats'?x.rooms+' rooms · '+x.building:'Land '+(x.land||'unknown'))+'</span></div><a href="'+esc(x.url)+'" target="_blank" rel="noopener">View original listing</a></div></article>').join('');
 $('#empty').hidden=!!items.length;
 $('#empty').innerHTML=onlySaved?'<h2>No saved properties here yet</h2><p>Save a listing and it will appear for both of you. '+(isCars?'Search, GT and series filters also apply to saved cars.':'Search applies here; the other filters do not.')+'</p>':data.length?'<h2>No matches for these filters</h2><p>Try more regions or a broader search.</p>':report&&!report.complete?'<h2>Listings could not be loaded</h2><p>Open Source details for the error, then retry.</p>':'<h2>Your search starts here</h2><p>Refresh listings to load the latest scan.</p>';
}
async function saveRequest(method,path,body,retry=true){
 if(!sessionToken){const r=await fetch(sharedAPI+'/api/session',{method:'POST',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Shared saves unavailable');sessionToken=(await r.json()).token;}
 const options={method,headers:{Authorization:'Bearer '+sessionToken,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)};
 let r=await fetch(sharedAPI+path,options);
 if(r.status===401&&retry){sessionToken=null;return saveRequest(method,path,body,false);}
 if(!r.ok){const error=await r.json().catch(()=>({}));throw Error(error.error||'Could not update the service');}return r.json();
}
async function syncSaves(){
 const version=++syncVersion;const response=await fetch(sharedAPI+'/api/saves',{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('Could not load shared saves');
 const result=await response.json();if(version!==syncVersion)return;sharedRecords=new Map(result.listings.map(x=>[x.id,x]));favourites=new Set(sharedRecords.keys());sharedReady=true;
 sharedStatus('Saved properties are shared with everyone on this site. Changes sync automatically.');render();
}
async function migrateLocalSaves(){
 if(isCars||read('shared-saves-migrated-v1',false))return;
 const old=read('favourites',[]);if(!old.length){write('shared-saves-migrated-v1',true);return;}
 const candidates=new Map([...read('houses',[]),...read('flats',[]),...data].map(x=>[x.id,x]));
 const missing=old.filter(id=>!favourites.has(id)&&candidates.has(id));
 for(const id of missing)await saveRequest('PUT','/api/saves',{listing:candidates.get(id)});
 write('shared-saves-migrated-v1',true);if(missing.length)await syncSaves();
}
$('#grid').onclick=async event=>{
 const button=event.target.closest('[data-save]');if(!button||!sharedReady)return;
 const id=button.dataset.save;if(pending.has(id))return;
 const listing=data.find(x=>x.id===id)||sharedRecords.get(id),wasSaved=favourites.has(id);pending.add(id);syncVersion++;render();
 try{await saveRequest(wasSaved?'DELETE':'PUT',wasSaved?'/api/saves?id='+encodeURIComponent(id):'/api/saves',wasSaved?null:{listing:isCars?{...listing,description:undefined,gt:isBMWGT(listing),gtMatchVersion:2}:listing});if(wasSaved){sharedRecords.delete(id);favourites.delete(id)}else{sharedRecords.set(id,listing);favourites.add(id)}try{await syncSaves()}catch{sharedStatus('Your change was saved. The shared list will refresh shortly.',true)};}
 catch{sharedStatus('Could not update shared saves. Please try again.',true)}finally{pending.delete(id);render();}
};
$('#saved').onclick=()=>{onlySaved=!onlySaved;page=1;render();};
$('#regions').innerHTML=Object.entries(regions).map(([key,name])=>'<label><input type="checkbox" value="'+key+'" checked> '+name+'</label>').join('');
$('#sources').innerHTML=isCars?'<a target="_blank" rel="noopener" href="https://www.ss.com/lv/transport/cars/bmw/sell/">BMW on SS.com</a>':Object.entries(regions).map(([key,name])=>'<a target="_blank" rel="noopener" href="https://www.ss.com/lv/real-estate/'+(isCars?'cars/bmw':propertyType==='flats'?'flats':'homes-summer-residences')+'/'+key+'/sell/">'+name+'</a>').join('');
if($('#riga-buildings')){$('#riga-buildings').value=read('riga-building-types-v2','all');$('#riga-buildings').addEventListener('input',()=>write('riga-building-types-v2',$('#riga-buildings').value));}
if($('#include-1-2')){$('#include-1-2').checked=read('bmw-show-1-2-series',false);$('#include-1-2').addEventListener('input',()=>write('bmw-show-1-2-series',$('#include-1-2').checked));}
if($('#gt-only')){$('#gt-only').checked=read('bmw-gt-only',false);$('#gt-only').addEventListener('input',()=>write('bmw-gt-only',$('#gt-only').checked));}
for(const element of document.querySelectorAll('input,select'))element.addEventListener('input',()=>{page=1;if(element.id==='page-size')pageSize=Number(element.value);render();});
for(const selector of ['#pagination-top','#pagination-bottom'])$(selector).onclick=event=>{const button=event.target.closest('[data-page]');if(!button||button.disabled)return;page+=button.dataset.page==='next'?1:-1;render();$('#results-top').scrollIntoView({behavior:'smooth',block:'start'});};
let listingRefreshInFlight=null;
async function loadSnapshot(){
 if(listingRefreshInFlight)return listingRefreshInFlight;
 listingRefreshInFlight=(async()=>{
  const response=await fetch(snapshotURL+(snapshotURL.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('Snapshot unavailable');
  const snapshot=await response.json(),before=new Set(data.map(x=>x.id)),added=snapshot.data.filter(x=>!before.has(x.id)).length;
  if(!report||snapshot.report.at>=report.at){data=snapshot.data;report=snapshot.report;write(dataKey,data);write(scanKey,report);}
  scanStatus();render();$('#listing-sync-status').textContent=(added?added+' new listings received. ':'')+'Checking for new results every minute · Last checked '+new Date().toLocaleTimeString();
 })();
 try{return await listingRefreshInFlight}finally{listingRefreshInFlight=null;}
}
async function refreshListingsAutomatically(){
 scanStatus();if(document.visibilityState!=='visible')return;
 try{await loadSnapshot()}catch{$('#listing-sync-status').textContent='Could not check for new listings. Retrying automatically.';}
}
let fullSync=null,scanRequestInFlight=false,scanPollInFlight=false,lastAutoAttempt=0;
const activePhases=['requested','queued','starting','scanning','publishing'];
function showFullSync(state){
 fullSync=state;const active=activePhases.includes(state.phase);
 $('#sync-all').disabled=!state.configured||active||scanRequestInFlight;
 $('#sync-all').textContent=active?'Sync in progress…':'Sync all now';
 const messages={unconfigured:'Full scans need server setup. Reload listings fetches the latest published results.',requested:'All-list scan requested. Waiting for GitHub…',queued:'All-list scan queued.',starting:'All-list scan starting…',scanning:'Scanning houses, flats and BMWs…',publishing:'Publishing updated listings…',complete:'Latest all-list workflow finished. Published results are checked every minute.',failed:'The latest all-list scan failed. Open View scan for details; cached results remain available.',idle:'Sync all now scans houses, flats and BMWs. Stale results request a scan automatically while this page is open.'};
 $('#full-sync-status').textContent=state.error||messages[state.phase]||'Scan service temporarily unavailable. Retrying shortly.';
 const link=$('#sync-run-link');link.hidden=!state.run?.id;if(state.run?.id)link.href='https://github.com/Djudris/house-search/actions/runs/'+state.run.id;
}
async function checkFullSync(){
 if(scanPollInFlight)return;scanPollInFlight=true;
 try{const response=await fetch(sharedAPI+'/api/sync',{cache:'no-store',signal:AbortSignal.timeout(25000)});const state=await response.json();if(!response.ok)throw Error(state.error||'Scan service unavailable');showFullSync(state);
  if(state.phase==='complete'&&state.run?.id){await loadSnapshot();if(report?.complete&&Date.parse(report.at)>=Date.parse(state.run.createdAt))$('#full-sync-status').textContent='All-list scan finished. This list has received the published results.';}
 }catch(error){$('#full-sync-status').textContent=error.message;}finally{scanPollInFlight=false;}
}
async function requestFullSync(automatic=false){
 if(scanRequestInFlight||!fullSync?.configured||activePhases.includes(fullSync.phase))return;
 if(automatic){const scanned=report?.lastCompleteAt||report?.at;if(document.visibilityState!=='visible'||(scanned&&Date.now()-Date.parse(scanned)<300000)||Date.now()-lastAutoAttempt<300000)return;lastAutoAttempt=Date.now();}
 scanRequestInFlight=true;$('#sync-all').disabled=true;
 try{const result=await saveRequest('POST','/api/sync',{automatic});showFullSync(result);await syncSaves();}
 catch(error){$('#full-sync-status').textContent='Could not request a full scan. '+error.message;}
 finally{scanRequestInFlight=false;$('#sync-all').disabled=!fullSync?.configured||activePhases.includes(fullSync?.phase);}
}
$('#sync-all').onclick=()=>requestFullSync(false);
$('#refresh').onclick=async()=>{
 const button=$('#refresh');button.disabled=true;
 try{if(staticMode){await loadSnapshot();await syncSaves();return;}
  const found=new Map(),errors=[];let pages=0;
  await Promise.all(Object.keys(regions).map(async region=>{for(let p=1;p<=200;p++){try{const r=await fetch('/api/listings?type='+propertyType+'&region='+region+'&page='+p,{signal:AbortSignal.timeout(30000)}),result=await r.json();if(!r.ok||result.error)throw Error(result.error||'Source unavailable');for(const listing of result.listings)found.set(listing.id,listing);pages++;$('#status').textContent='Scanning '+regions[region]+' · '+pages+' pages checked';if(!result.next)return;if(p===200)throw Error('Page limit reached');}catch(error){errors.push(regions[region]+': '+error.message);return;}}}));
  if(pages)data=[...found.values()];report={at:new Date().toISOString(),complete:errors.length===0,errors};write(dataKey,data);write(scanKey,report);scanStatus();render();await syncSaves();
 }catch{$('#status').textContent='Could not reload all data. Showing the last loaded results.'}finally{button.disabled=false;}
};
scanStatus();render();sharedStatus('Connecting to shared saved properties…');
Promise.all([loadSnapshot(),syncSaves()]).then(migrateLocalSaves).catch(()=>{if(!sharedReady)sharedStatus('Shared saves are temporarily unavailable. Retrying shortly.',true);});
setInterval(()=>{if(document.visibilityState==='visible'&&!pending.size)syncSaves().then(migrateLocalSaves).catch(()=>sharedStatus('Shared saves could not sync. Retrying shortly.',true));},10000);
setInterval(async()=>{await refreshListingsAutomatically();await checkFullSync();await requestFullSync(true);},60000);
Promise.allSettled([loadSnapshot(),checkFullSync()]).then(()=>requestFullSync(true));
setInterval(()=>{if(document.visibilityState==='visible'&&activePhases.includes(fullSync?.phase))checkFullSync();},15000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){refreshListingsAutomatically().then(checkFullSync).then(()=>requestFullSync(true));if(!pending.size)syncSaves().catch(()=>{});}});
`;
