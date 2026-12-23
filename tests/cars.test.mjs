import test from 'node:test';import assert from 'node:assert/strict';
import {parseBMWRows,parseBMWDetails,matchesBMW,scanBMW} from '../scripts/cars-scanner.mjs';import {pageHTML} from '../dist/server/index.js';import {isPropertyType} from '../web/view-model.mjs';import {sanitizeListing} from '../services/shared-saves/worker.mjs';
const row=(id,year,engine,price,title='Automatic BMW')=>`<tr id="tr_${id}"><td><a href="/msg/lv/transport/cars/bmw/320/test${id}.html">${title}</a></td><td>320</td><td>${year}</td><td>${engine}</td><td>250 tūkst.</td><td>${price} €</td></tr>`;
const detail=(gearbox='Automāts 8 ātrumi')=>`<td id="tdo_18">2014 janvāris</td><td id="tdo_15">2.0 dīzelis</td><td id="tdo_35">${gearbox}</td><td id="tdo_16">250 000</td><td>Datums: 22.12.2026 10:00</td>`;
test('BMW source candidates enforce inclusive year, engine and price boundaries',()=>{
 const html=row(1,2014,'2.0D','10,000')+row(2,2013,'3.0D','8,000')+row(3,2015,'1.6','7,000')+row(4,2014,'2.0D','10,001')+row(5,2018,'3.0D','9,999')+'<a href="page2.html">Next</a>';
 const result=parseBMWRows(html);assert.equal(result.candidates.length,2);assert.equal(result.candidates[0].mileageKm,250000);assert(result.next);assert(!parseBMWRows(html,2).next);
});
test('transmission comes from the structured ad field, never from description',()=>{
 const automatic=parseBMWDetails(detail()),manual=parseBMWDetails(detail('Manuāla')+'Automāts in description');
 assert.equal(automatic.transmission,'automatic');assert.equal(automatic.year,2014);assert.equal(automatic.engineLiters,2);assert.equal(automatic.adDate,'2026-12-22T08:00:00.000Z');assert.equal(manual.transmission,'manual');
 assert(matchesBMW({...automatic,price:10000}));assert(!matchesBMW({...manual,price:5000}));assert(!matchesBMW({...automatic,engineLiters:1.9,price:5000}));assert(!matchesBMW({...automatic,year:2013,price:5000}));
});
test('BMW crawl checks every page, excludes manuals and caches detail checks',async()=>{
 const first=parseBMWRows(row(1,2014,'2.0D','9,000'),1),second=parseBMWRows(row(2,2014,'2.0D','8,000'),2);let calls=0;
 const fetchPage=async page=>({candidates:page===1?first.candidates:second.candidates,next:page===1});
 const result=await scanBMW({fetchPage,pause:async()=>{},fetchDetail:async car=>{calls++;return parseBMWDetails(detail(car.id.includes('test1')?'Automāts':'Manuāla'))}});
 assert.equal(result.data.length,1);assert.equal(result.detailCache.length,2);assert.equal(result.report.pages,2);assert(result.report.complete);assert.equal(calls,2);
 const again=await scanBMW({previous:result,fetchPage,pause:async()=>{},fetchDetail:()=>assert.fail('Cached transmission should not be fetched again')});assert.equal(again.data.length,1);
});
test('garage is tucked into footer and car saves retain car fields without appearing as houses',()=>{
 const home=pageHTML('houses',true),garage=pageHTML('cars',true);assert(home.includes('<summary>More searches</summary>'));assert(home.includes('href="bmw.html"'));assert(!home.match(/<nav class="bar"[\s\S]*?<\/nav>/)[0].includes('>BMW<'));
 assert(garage.includes('Minimum engine L'));assert(garage.includes('Automatic transmission only'));assert(garage.includes("propertyType='cars',budgetLimit=10000"));assert(!garage.includes('Minimum size m²'));new Function(garage.match(/<script>([\s\S]*)<\/script>/)[1]);
 const saved=sanitizeListing({...parseBMWRows(row(1,2014,'2.0D','9,000')).candidates[0],...parseBMWDetails(detail())});assert.equal(saved.type,'cars');assert.equal(saved.year,2014);assert.equal(saved.transmission,'automatic');assert(isPropertyType(saved,'cars'));assert(!isPropertyType(saved,'houses'));
});

test('GT matching covers model, title and full descriptions without matching GTI/GTS',async()=>{
 const {isBMWGT}=await import('../web/view-model.mjs');
 for(const text of ['BMW 530 GT','BMW 530dGT','BMW530dGT','BMW530dGTxDrive','GTXDrive','GT320d','G.T.','G/T','G—T','g-t','G T','Gran Turismo','GRANTURISMO','Grand Turismo','Gran Tourismo','Gran Turissmo','Gran Turizmo','Grán Turísmo','Гран Туризмо','грандтуризмо','ГТ'])assert(isBMWGT({description:text}),text);
 assert(isBMWGT({model:'530GT'}));assert(isBMWGT({title:'BMW Gran Turismo'}));assert(isBMWGT({gt:true,gtMatchVersion:2}));
 for(const text of ['GTI','BMW M4 GTS','GTX','Gran Coupe','Sportline automatic','Baggage capacity'])assert(!isBMWGT({description:text}),text);
 const html='<div id="msg_div_msg"><div id="content_sys_div_msg"></div>Ordinary title.<br>Full description: Gran&nbsp;Turismo.<table class="options_list">'+detail()+'</table></div><footer>Related GTI ads</footer>';
 const parsed=parseBMWDetails(html);assert(parsed.description.includes('Full description: Gran Turismo.'));assert(parsed.gt);assert(!parsed.description.includes('Related'));
 const notGT=parseBMWDetails('<div id="msg_div_msg">Regular sedan<table class="options_list">'+detail()+'</table></div><footer>Related GT cars</footer>');assert(!notGT.gt);
});

test('regression: structured automatic/manual gear counts are recognised',()=>{
 for(const value of ['Automāts','Automāts 8 ātrumi','Automāts 7 ātrumi','Automāts 6 ātrumi'])assert.equal(parseBMWDetails(detail(value)).transmission,'automatic',value);
 for(const value of ['Manuāla','Manuāla 6 ātrumi'])assert.equal(parseBMWDetails(detail(value)).transmission,'manual',value);
});
test('regression: HTML greater-than entities and old cached flags never count as GT',async()=>{
 const {isBMWGT}=await import('../web/view-model.mjs');
 for(const text of ['&gt; Heated seats','-&gt; Service history','&amp;gt; Air conditioning','&lt; Equipment','&#62; Alloy wheels'])assert(!isBMWGT({description:text}),text);
 assert(!isBMWGT({gt:true,description:'&gt; Heated seats'}));assert(!isBMWGT({gt:true}));
 assert(isBMWGT({description:'BMW &#71;&#84; 320d'}));assert(isBMWGT({description:'F34 GT &gt; Heated seats'}));
 const parsed=parseBMWDetails('<div id="msg_div_msg">Regular sedan &gt; Heated seats &gt; Alloys<table class="options_list">'+detail('Automāts 8 ātrumi')+'</table></div>');assert.equal(parsed.transmission,'automatic');assert.equal(parsed.gt,false);assert.equal(parsed.detailParserVersion,2);
});

test('1 and 2 Series classification uses the model and preserves X1/X2 and larger series',async()=>{
 const {isBMW12Series}=await import('../web/view-model.mjs');
 for(const model of ['116','118d','120i','M135i','218','220d','M240i','1. sērija','2 Series','BMW 118','M2'])assert(isBMW12Series({model}),model);
 for(const model of ['318','320','530','730','X1','X2','i3','M3'])assert(!isBMW12Series({model,title:'Trade for BMW 118'}),model);
 assert(isBMW12Series({location:'BMW 218'}));assert(!isBMW12Series({model:'320',description:'BMW 120'}));
});
