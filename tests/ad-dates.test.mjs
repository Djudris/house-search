import test from 'node:test';import assert from 'node:assert/strict';
import {parseAdDate,enrichAdDates} from '../scripts/ad-dates.mjs';import {compareAdDates} from '../web/view-model.mjs';import {pageHTML} from '../dist/server/index.js';
test('SS ad dates use Latvia local time in winter and summer',()=>{
 assert.equal(parseAdDate('<td class="msg_footer">Datums: 16.12.2026 13:06</td>'),'2026-12-16T11:06:00.000Z');
 assert.equal(parseAdDate('Datums: 16.07.2026 13:06'),'2026-07-16T10:06:00.000Z');
 assert.equal(parseAdDate('Datums: 31.02.2026 13:06'),null);assert.equal(parseAdDate('No date'),null);
});
test('newest and oldest ordering put unknown dates last; newest first is the default for all lists',()=>{
 const old={id:'old',adDate:'2026-12-01T10:00:00Z'},fresh={id:'new',adDate:'2026-12-16T10:00:00Z'},unknown={id:'unknown'};
 assert.deepEqual([unknown,old,fresh].sort(compareAdDates).map(x=>x.id),['new','old','unknown']);
 assert.deepEqual([unknown,old,fresh].sort((a,b)=>compareAdDates(a,b,true)).map(x=>x.id),['old','new','unknown']);
 for(const type of ['houses','flats','cars']){const html=pageHTML(type,true);assert.match(html,/<select id="sort"[^>]*><option value="dateDesc" selected>/);assert(html.includes('Ad date: newest first'));}
});
test('date cache avoids fetching unchanged older pages while refreshing new and newly promoted ads',async()=>{
 const now=Date.now(),date='2026-12-01T10:00:00.000Z',checked=new Date(now-300000).toISOString();
 const previous={data:[{id:'cached',adDate:date,adDateCheckedAt:checked},{id:'promoted',adDate:date,adDateCheckedAt:checked}]};
 const called=[];const result=await enrichAdDates([{id:'cached',sourcePage:3},{id:'promoted',sourcePage:1},{id:'new',sourcePage:1}],{previous,now,pause:async()=>{},fetchDate:async item=>{called.push(item.id);return '2026-12-16T10:00:00.000Z'}});
 assert.deepEqual(called.sort(),['new','promoted']);assert.equal(result.listings[0].adDate,date);assert.equal(result.missing,0);
 const failed=await enrichAdDates([{id:'new'}],{now,pause:async()=>{},fetchDate:async()=>{throw Error('Ad unavailable')}});assert.equal(failed.missing,1);assert.equal(failed.listings[0].adDate,null);
});
