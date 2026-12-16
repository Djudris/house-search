import test from 'node:test';
import assert from 'node:assert/strict';
import {notify,sendBatch,channelsFromEnv} from '../scripts/notifications.mjs';
import {scan} from '../scripts/scanner.mjs';
import worker,{pageHTML,matchesRigaBuilding} from '../dist/server/index.js';
const listing=id=>({id,url:'https://www.ss.com/msg/'+id+'.html',title:'A home',price:100000,location:'Rīga',regionName:'Rīga',region:'riga',area:70,rooms:3,building:'Jaun.',type:'flats'});
test('new listing sent once per channel; existing baseline is silent',async()=>{
 const delivered=[],channels=[{name:'telegram'},{name:'discord'}],old=listing('old'),fresh=listing('new');
 const send=async(c,items)=>delivered.push([c.name,...items.map(x=>x.id)]);
 const first=await notify({current:[old,fresh,fresh],previous:[old],channels,send});
 assert.equal(first.delivered,2);assert.deepEqual(delivered,[['telegram','new'],['discord','new']]);
 await notify({current:[old,fresh],previous:[old,fresh],state:first.state,channels,send});assert.equal(delivered.length,2);
});
test('first scan baselines silently; failed deliveries retry without resending successful channels',async()=>{
 const old=listing('old'),fresh=listing('new'),channels=[{name:'telegram'},{name:'discord'}];
 const baseline=await notify({current:[old],previous:[old],channels,send:()=>assert.fail('unexpected baseline message')});
 const first=await notify({current:[old,fresh],previous:[old],state:baseline.state,channels,send:async(c)=>{if(c.name==='telegram')throw Error('delivery failed')}});
 assert.equal(first.failures.length,1);
 const deliveries=[];await notify({current:[old,fresh],previous:[old,fresh],state:first.state,channels,send:async c=>deliveries.push(c.name)});
 assert.deepEqual(deliveries,['telegram']);
});
test('Discord prevents mentions and Telegram uses plain text; transport failures redact credentials',async()=>{
 let body;await sendBatch({name:'discord',url:'https://discord.com/api/webhooks/1/secret'},[listing('new')],async(u,options)=>{body=JSON.parse(options.body);return new Response('{}')});
 assert.deepEqual(body.allowed_mentions,{parse:[]});
 await sendBatch({name:'telegram',token:'secret',chatId:'123'},[listing('new')],async(u,options)=>{body=JSON.parse(options.body);return Response.json({ok:true})});assert(!body.parse_mode);assert.equal(body.chat_id,'123');
 await assert.rejects(sendBatch({name:'telegram',token:'secret',chatId:'123'},[],async()=>{throw Error('secret token in URL')}),error=>!error.message.includes('secret'));
 assert.throws(()=>channelsFromEnv({TELEGRAM_CHAT_ID:'123'}));assert.throws(()=>channelsFromEnv({DISCORD_WEBHOOK_URL:'https://evil.example/api/webhooks/1/2'}));
});
test('scanner follows pagination, retains previous region on failure, marks result incomplete',async()=>{
 const old={...listing('old'),region:'riga'};const seen=[];
 const result=await scan('flats',{previous:{data:[old]},fetchDate:async()=>null,pause:async()=>{},fetchPage:async(region,page)=>{
 seen.push([region,page]);if(region==='riga'&&page===2)throw Error('source down');return {listings:[{...listing(region+page),region}],next:region==='riga'};
 }});assert(!result.report.complete);assert(result.data.some(x=>x.id==='old'));assert(seen.some(([r,p])=>r==='riga'&&p===2));assert.equal(result.report.errors.length,1);
});
test('flat parser collects all buildings while enforcing budget and minimum rooms',async()=>{
 const row=(id,rooms,building,price)=>`<tr id="tr_${id}"><td><a href="/msg/lv/real-estate/flats/riga/test-${id}.html">Flat</a></td><td>Test address</td><td>${rooms}</td><td>70</td><td>3/5</td><td>${building}</td><td>1,000 €</td><td>${price} €</td></tr>`;
 const original=globalThis.fetch;globalThis.fetch=async()=>new Response(row(1,3,'Jaun.','120,000')+row(2,4,'Renov.','110,000')+row(3,3,'602.','90,000')+row(4,2,'Jaun.','80,000')+row(5,3,'Jaun.','120,001'));
 try{for(const [region,count] of [['riga',3],['riga-region',3]]){const result=await(await worker.fetch(new Request('https://test/api/listings?type=flats&region='+region))).json();assert.equal(result.listings.length,count);assert(result.listings.every(x=>x.area===70&&x.rooms>=3&&x.price<=120000))}}finally{globalThis.fetch=original}
});
test('static tabs work under a GitHub Pages project subpath with independent snapshots',()=>{
 for(const type of ['houses','flats']){const html=pageHTML(type,true);new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]);assert(html.includes('href="flats.html"'));assert(html.includes('href="./"'));assert(html.includes('const staticMode=true'));const imageFn=new Function('staticMode','return '+html.match(/const imageURL=([^;]+);/)[1])(true);assert.equal(imageFn('https://i.ss.com/gallery/123.th2.jpg'),'https://i.ss.com/gallery/123.800.jpg');assert(html.includes("'data/flats-snapshot.json'"));}
});

test('Rīga building selector includes older buildings only in all mode and leaves Rīgas rajons unchanged',()=>{
 const older={...listing('old'),building:'602.'},renovated={...listing('renovated'),building:'Renov.'};
 assert.equal(matchesRigaBuilding(older),false);assert.equal(matchesRigaBuilding(older,'all'),true);
 assert.equal(matchesRigaBuilding(renovated),true);assert.equal(matchesRigaBuilding(listing('new')),true);
 assert.equal(matchesRigaBuilding({...older,region:'riga-region'}),true);
 const html=pageHTML('flats',true);assert(html.includes('id="riga-buildings"'));assert(html.includes('<option value="all">All building types</option>'));
 assert(!pageHTML('houses',true).includes('id="riga-buildings"'));
});
