import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';
import {pageHTML} from '../dist/server/index.js';import {paginate} from '../web/view-model.mjs';
test('pagination bounds pages and sizes without dropping or repeating properties',()=>{
 const items=Array.from({length:53},(_,id)=>({id}));const all=[];
 for(let page=1;page<=3;page++)all.push(...paginate(items,page,24).items);assert.deepEqual(all,items);
 assert.equal(paginate(items,999,24).page,3);assert.equal(paginate(items,0,24).page,1);assert.equal(paginate([],1,24).from,0);assert.equal(paginate(items,5,48).page,2);assert.equal(paginate(items,1,7).pageSize,24);
});
function browser(snapshot,store,localSeed={}){
 const selectors=['#search','#sort','#budget','#area','#riga-buildings','#page-size','#regions','#sources','#status','#shared-status','#errors','#problems','#count','#saved','#pagination-top','#pagination-bottom','#grid','#empty','#refresh','#results-top'];
 const elements=new Map(selectors.map(selector=>[selector,{id:selector.slice(1),value:({'#search':'','#sort':'price','#budget':'120000','#area':'0','#riga-buildings':'projects','#page-size':'24'})[selector]||'',innerHTML:'',textContent:'',disabled:false,hidden:false,listeners:{},classList:{toggle(){}},addEventListener(name,fn){this.listeners[name]=fn},setAttribute(key,value){this[key]=value},scrollIntoView(){}}]));
 const regions=['riga','riga-region'].map(value=>({value,checked:true,addEventListener(){}}));
 const intervals=[];const local=new Map(Object.entries(localSeed));
 const fetchFn=async(url,options={})=>{
  const path=new URL(url,'https://djudris.github.io/house-search/').pathname;
  if(path.endsWith('/data/flats-snapshot.json'))return Response.json(snapshot);
  if(path==='/api/session')return Response.json({token:'test-session'});
  if(path==='/api/saves'){
   if(options.method==='PUT'){const listing=JSON.parse(options.body).listing;store.set(listing.id,listing);return Response.json({saved:true})}
   if(options.method==='DELETE'){store.delete(new URL(url).searchParams.get('id'));return Response.json({saved:false})}
   return Response.json({listings:[...store.values()]});
  }throw Error('Unexpected request '+path);
 };
 const context=vm.createContext({Response,AbortSignal,URL,console,fetch:fetchFn,setInterval:fn=>intervals.push(fn),localStorage:{getItem:key=>local.get(key)||null,setItem:(key,value)=>local.set(key,value)},document:{visibilityState:'visible',querySelector:selector=>elements.get(selector)||null,querySelectorAll:selector=>selector==='#regions input:checked'?regions.filter(x=>x.checked):[...['#search','#sort','#budget','#area','#riga-buildings','#page-size'].map(x=>elements.get(x)),...regions],addEventListener(){}}});
 const html=pageHTML('flats',true);vm.runInContext(html.match(/<script>([\s\S]*)<\/script>/)[1],context);
 return {elements,context,intervals,local};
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
