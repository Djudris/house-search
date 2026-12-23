import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';
import {pageHTML} from '../dist/server/index.js';import {paginate,scanFreshness} from '../web/view-model.mjs';
test('pagination bounds pages and sizes without dropping or repeating properties',()=>{
 const items=Array.from({length:53},(_,id)=>({id}));const all=[];
 for(let page=1;page<=3;page++)all.push(...paginate(items,page,24).items);assert.deepEqual(all,items);
 assert.equal(paginate(items,999,24).page,3);assert.equal(paginate(items,0,24).page,1);assert.equal(paginate([],1,24).from,0);assert.equal(paginate(items,5,48).page,2);assert.equal(paginate(items,1,7).pageSize,24);
});
function browser(snapshot,store,localSeed={},type='flats',scanService=()=>({configured:false,phase:'unconfigured'})){
 const selectors=['#search','#sort','#budget','#area','#riga-buildings','#min-year','#min-engine','#gt-only','#include-1-2','#page-size','#regions','#sources','#status','#listing-sync-status','#shared-status','#errors','#problems','#count','#saved','#pagination-top','#pagination-bottom','#grid','#empty','#refresh','#results-top','#sync-all','#full-sync-status','#sync-run-link'];
 const elements=new Map(selectors.map(selector=>[selector,{id:selector.slice(1),value:({'#search':'','#sort':'dateDesc','#budget':'120000','#area':'0','#riga-buildings':'projects','#page-size':'24','#min-year':'2014','#min-engine':'2'})[selector]||'',innerHTML:'',textContent:'',disabled:false,hidden:false,listeners:{},classList:{toggle(){}},addEventListener(name,fn){this.listeners[name]=fn},setAttribute(key,value){this[key]=value},scrollIntoView(){}}]));
 const regions=(type==='cars'?['latvia']:['riga','riga-region']).map(value=>({value,checked:true,addEventListener(){}}));
 const intervals=[],events={};let failSnapshot=false;const local=new Map(Object.entries(localSeed));
 const fetchFn=async(url,options={})=>{
  const path=new URL(url,'https://djudris.github.io/house-search/').pathname;
  if((path.endsWith('/data/flats-snapshot.json')||path.endsWith('/data/cars-snapshot.json'))){if(failSnapshot)throw Error('offline');return Response.json(snapshot);}
  if(path==='/api/sync')return Response.json(scanService(options));
  if(path==='/api/session')return Response.json({token:'test-session'});
  if(path==='/api/saves'){
   if(options.method==='PUT'){const listing=JSON.parse(options.body).listing;store.set(listing.id,listing);return Response.json({saved:true})}
   if(options.method==='DELETE'){store.delete(new URL(url).searchParams.get('id'));return Response.json({saved:false})}
   return Response.json({listings:[...store.values()]});
  }throw Error('Unexpected request '+path);
 };
 const context=vm.createContext({Response,AbortSignal,URL,console,fetch:fetchFn,setInterval:(fn,ms)=>intervals.push({fn,ms}),localStorage:{getItem:key=>local.get(key)||null,setItem:(key,value)=>local.set(key,value)},document:{visibilityState:'visible',querySelector:selector=>elements.get(selector)||null,querySelectorAll:selector=>selector==='#regions input:checked'?regions.filter(x=>x.checked):[...['#search','#sort','#budget','#area','#riga-buildings','#min-year','#min-engine','#gt-only','#include-1-2','#page-size'].map(x=>elements.get(x)),...regions],addEventListener(name,fn){events[name]=fn}}});
 const html=pageHTML(type,true);vm.runInContext(html.match(/<script>([\s\S]*)<\/script>/)[1],context);
 return {elements,context,intervals,local,events,replaceSnapshot(value){snapshot=value},failSnapshot(value){failSnapshot=value}};
}
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve))};
const snapshot={data:Array.from({length:53},(_,n)=>({id:'/msg/lv/real-estate/flats/riga/centre/test'+n+'.html',url:'https://www.ss.com/msg/lv/real-estate/flats/riga/centre/test'+n+'.html',type:'flats',region:'riga',regionName:'Rīga',price:50000+n,rooms:3,building:'602.',area:60,title:'Apartment '+n,location:'Rīga'})),report:{at:new Date().toISOString(),complete:true,errors:[]}};
test('all buildings default, page navigation, and saves sync between two browser sessions',async()=>{
 const store=new Map(),one=browser(snapshot,store);await settle();
 assert.equal(one.elements.get('#riga-buildings').value,'all');
 assert.match(one.elements.get('#count').textContent,/53 matching/);assert.equal((one.elements.get('#grid').innerHTML.match(/<article /g)||[]).length,24);
 one.elements.get('#pagination-top').onclick({target:{closest:()=>({dataset:{page:'next'}})}});assert.match(one.elements.get('#pagination-top').innerHTML,/Page 2 of 3/);
 const pageSize=one.elements.get('#page-size');pageSize.value='48';pageSize.listeners.input();assert.equal((one.elements.get('#grid').innerHTML.match(/<article /g)||[]).length,48);assert.match(one.elements.get('#pagination-top').innerHTML,/Page 1 of 2/);
 const id=snapshot.data[0].id;await one.elements.get('#grid').onclick({target:{closest:()=>({dataset:{save:id}})}});assert(store.has(id));
 const two=browser(snapshot,store);await settle();assert.equal(two.elements.get('#saved').textContent,'Saved (1)');
 // Saved mode ignores the ordinary building/budget filter, so a saved older flat stays visible.
 two.elements.get('#riga-buildings').value='projects';two.elements.get('#budget').value='1';two.elements.get('#saved').onclick();assert.match(two.elements.get('#grid').innerHTML,/Apartment 0/);
 await two.elements.get('#grid').onclick({target:{closest:()=>({dataset:{save:id}})}});assert(!store.has(id));
 await vm.runInContext('syncSaves()',one.context);assert.equal(one.elements.get('#saved').textContent,'Saved (0)');
});
test('previous local favourites migrate to the shared list once without re-adding later removals',async()=>{
 const old=snapshot.data[2],store=new Map(),one=browser(snapshot,store,{favourites:JSON.stringify([old.id]),flats:JSON.stringify(snapshot.data)});await settle();assert(store.has(old.id));assert.equal(one.local.get('shared-saves-migrated-v1'),'true');
 await one.elements.get('#grid').onclick({target:{closest:()=>({dataset:{save:old.id}})}});assert(!store.has(old.id));await vm.runInContext('migrateLocalSaves()',one.context);assert(!store.has(old.id));
});

test('new listing snapshots refresh automatically and when a hidden tab becomes visible',async()=>{
 const one=browser(snapshot,new Map());await settle();const poll=one.intervals.find(x=>x.ms===60000);assert(poll);
 const extra={...snapshot.data[0],id:'/msg/lv/real-estate/flats/riga/centre/fresh.html',title:'New arrival'};
 one.replaceSnapshot({...snapshot,data:[...snapshot.data,extra],report:{...snapshot.report,at:new Date(Date.now()+1000).toISOString()}});
 await poll.fn();assert.match(one.elements.get('#count').textContent,/54 matching/);assert.match(one.elements.get('#listing-sync-status').textContent,/1 new listings received/);
 one.context.document.visibilityState='hidden';one.replaceSnapshot({...snapshot,data:[...snapshot.data,extra,{...extra,id:extra.id+'2'}],report:{...snapshot.report,at:new Date(Date.now()+2000).toISOString()}});
 await poll.fn();assert.match(one.elements.get('#count').textContent,/54 matching/);
 one.context.document.visibilityState='visible';one.events.visibilitychange();await settle();assert.match(one.elements.get('#count').textContent,/55 matching/);
 one.failSnapshot(true);await poll.fn();assert.match(one.elements.get('#listing-sync-status').textContent,/Could not check/);assert.match(one.elements.get('#count').textContent,/55 matching/);
});
test('old successful scans are marked overdue and partial scans retain the last complete timestamp',()=>{
 const now=Date.now(),old=new Date(now-3*60*60*1000).toISOString();assert(scanFreshness({complete:true,at:old},now).overdue);
 const recent=new Date(now-5*60*1000).toISOString();assert(!scanFreshness({complete:true,at:recent},now).overdue);
 assert.equal(scanFreshness({complete:false,at:new Date(now).toISOString(),lastCompleteAt:old},now).ageMinutes,180);
});
test('newest ads appear by default, with price and oldest-first sorts still available',async()=>{
 const dated={...snapshot,data:[{...snapshot.data[0],title:'Old dated property',price:50000,adDate:'2026-12-01T10:00:00Z'},{...snapshot.data[1],title:'New dated property',price:60000,adDate:'2026-12-16T10:00:00Z'},{...snapshot.data[2],title:'Unknown dated property',price:40000}]};
 const one=browser(dated,new Map());await settle();const grid=()=>one.elements.get('#grid').innerHTML;
 assert(grid().indexOf('New dated property')<grid().indexOf('Old dated property'));assert(grid().indexOf('Old dated property')<grid().indexOf('Unknown dated property'));
 const sort=one.elements.get('#sort');sort.value='price';sort.listeners.input();assert(grid().indexOf('Unknown dated property')<grid().indexOf('Old dated property'));sort.value='dateDesc';sort.listeners.input();assert(grid().indexOf('New dated property')<grid().indexOf('Old dated property'));assert(grid().indexOf('Old dated property')<grid().indexOf('Unknown dated property'));
 sort.value='dateAsc';sort.listeners.input();assert(grid().indexOf('Old dated property')<grid().indexOf('New dated property'));assert.match(grid(),/SS ad date:/);
});

test('garage renders car specs and stricter filters, and shared car saves stay separate from flats',async()=>{
 const cars={data:[{id:'/msg/lv/transport/cars/bmw/320/one.html',url:'https://www.ss.com/msg/lv/transport/cars/bmw/320/one.html',type:'cars',region:'latvia',regionName:'Latvia',location:'BMW 320',model:'320',title:'BMW 320 diesel',year:2014,engineLiters:2,engine:'2.0 dīzelis',transmission:'automatic',mileageKm:200000,price:8000},{id:'/msg/lv/transport/cars/bmw/520/two.html',url:'https://www.ss.com/msg/lv/transport/cars/bmw/520/two.html',type:'cars',region:'latvia',regionName:'Latvia',location:'BMW 520',model:'520',title:'BMW 520 diesel',year:2016,engineLiters:2,engine:'2.0 dīzelis',transmission:'automatic',mileageKm:180000,price:10000}],report:snapshot.report};
 cars.data.push(...['118','218'].map((model,n)=>({...cars.data[0],id:'/msg/lv/transport/cars/bmw/'+model+'/small'+n+'.html',model,location:'BMW '+model,title:'BMW '+model,price:8500})));
 const store=new Map(),one=browser(cars,store,{},'cars');await settle();assert.equal(one.elements.get('#include-1-2').checked,false);assert.match(one.elements.get('#count').textContent,/2 matching/);
 const include=one.elements.get('#include-1-2');include.checked=true;include.listeners.input();assert.match(one.elements.get('#count').textContent,/4 matching/);include.checked=false;include.listeners.input();assert.match(one.elements.get('#count').textContent,/2 matching/);
 const returning=browser(cars,store,{'bmw-show-1-2-series':'true'},'cars');await settle();assert.match(returning.elements.get('#count').textContent,/4 matching/);const grid=one.elements.get('#grid').innerHTML;assert(grid.includes('Automatic'));assert(grid.includes('200,000 km'));assert(!grid.includes('m²'));assert(!grid.includes('Land '));
 one.elements.get('#min-year').value='2015';one.elements.get('#min-year').listeners.input();assert.match(one.elements.get('#count').textContent,/1 matching/);
 const id=cars.data[1].id;await one.elements.get('#grid').onclick({target:{closest:()=>({dataset:{save:id}})}});assert(store.has(id));
 const second=browser(cars,store,{},'cars');await settle();assert.equal(second.elements.get('#saved').textContent,'Saved (1)');const flats=browser(snapshot,store);await settle();assert.equal(flats.elements.get('#saved').textContent,'Saved (0)');
});
test('GT checkbox filters descriptions as well as titles, resets pagination, and is off by default',async()=>{
 const car=(n,title,description)=>({id:'/msg/lv/transport/cars/bmw/530/gt'+n+'.html',url:'https://www.ss.com/msg/lv/transport/cars/bmw/530/gt'+n+'.html',type:'cars',region:'latvia',regionName:'Latvia',location:'BMW 530',model:'530',title,description,year:2014,engineLiters:3,engine:'3.0 diesel',transmission:'automatic',mileageKm:200000,price:8000+n});
 const cars={data:[car(1,'BMW 530 diesel','Full description only: Gran Turismo'),car(2,'BMW 530 GT','Comfortable car'),car(3,'BMW 530 diesel','A regular sedan'),car(4,'BMW GTS','Sport version')],report:snapshot.report};
 const store=new Map(),one=browser(cars,store,{},'cars');await settle();assert.equal(one.elements.get('#gt-only').checked,false);assert.match(one.elements.get('#count').textContent,/4 matching/);
 const checkbox=one.elements.get('#gt-only');checkbox.checked=true;checkbox.listeners.input();assert.match(one.elements.get('#count').textContent,/2 matching/);assert(!one.elements.get('#grid').innerHTML.includes('regular sedan'));assert(!one.elements.get('#grid').innerHTML.includes('BMW GTS'));
 const id=cars.data[0].id;await one.elements.get('#grid').onclick({target:{closest:()=>({dataset:{save:id}})}});assert.equal(store.get(id).gt,true);assert.equal(store.get(id).description,undefined);
 checkbox.checked=false;checkbox.listeners.input();assert.match(one.elements.get('#count').textContent,/4 matching/);
});

test('full scans dispatch all lists explicitly and wait for published snapshots before claiming receipt',async()=>{
 let state={configured:true,phase:'idle'},requests=[];
 const scanService=options=>{if(options.method==='POST'){requests.push(JSON.parse(options.body));state={configured:true,phase:'requested',run:{id:42,createdAt:new Date(Date.now()+1000).toISOString()}}}return state};
 const one=browser(snapshot,new Map(),{},'flats',scanService);await settle();assert.equal(requests.length,0);assert.equal(one.elements.get('#sync-all').disabled,false);
 await one.elements.get('#sync-all').onclick();assert.deepEqual(requests,[{automatic:false}]);assert.equal(one.elements.get('#sync-all').disabled,true);
 state={...state,phase:'complete'};await vm.runInContext('checkFullSync()',one.context);assert(!one.elements.get('#full-sync-status').textContent.includes('has received'));
 one.replaceSnapshot({...snapshot,report:{...snapshot.report,at:new Date(Date.now()+2000).toISOString()}});await vm.runInContext('checkFullSync()',one.context);assert.match(one.elements.get('#full-sync-status').textContent,/has received/);
});
test('opening stale listings requests one automatic full scan and an active scan is reused',async()=>{
 const old={...snapshot,report:{...snapshot.report,at:new Date(Date.now()-600000).toISOString()}},requests=[];
 const scanService=options=>{if(options.method==='POST')requests.push(JSON.parse(options.body));return {configured:true,phase:requests.length?'requested':'idle'}};
 const one=browser(old,new Map(),{},'flats',scanService);await settle();assert.deepEqual(requests,[{automatic:true}]);await vm.runInContext('requestFullSync(true)',one.context);assert.equal(requests.length,1);
});
