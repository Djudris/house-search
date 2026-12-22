import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {scan} from './scanner.mjs';
import {matchesRigaBuilding} from '../dist/server/index.js';
import {channelsFromEnv,notify} from './notifications.mjs';
const read=async path=>{try{return JSON.parse(await readFile(path,'utf8'))}catch(error){if(error.code==='ENOENT')return null;throw error}};
await mkdir('data',{recursive:true});
const channels=channelsFromEnv(process.env),previous=[],current=[];let incomplete=false;
for(const type of ['houses','flats','cars']){
  const path=type==='houses'?'data/snapshot.json':type==='flats'?'data/flats-snapshot.json':'data/cars-snapshot.json';
  const old=await read(path),result=await scan(type,{previous:old});
  const alertMatches=items=>type==='flats'?items.filter(x=>matchesRigaBuilding(x)):items;
  if(type!=='cars')previous.push(...alertMatches(old?.data||result.data));
  // Only fully successful scans can generate new-listing notifications.
  if(result.report.complete){if(type!=='cars')current.push(...alertMatches(result.data));}else incomplete=true;
  await writeFile(path,JSON.stringify(result));
  console.log(`${type}: ${result.data.length} offers, ${result.report.pages} pages, ${result.report.complete?'complete':'INCOMPLETE'}`);
  for(const error of result.report.errors)console.error(error);
}
const state=await read('data/notification-state.json')||{};
const result=await notify({current,previous,state,channels});
await writeFile('data/notification-state.json',JSON.stringify(result.state));
console.log(`Notification deliveries: ${result.delivered}. Configured channels: ${channels.length}.`);
for(const failure of result.failures)console.error(failure);
// Nonzero makes failures visible in Actions. The workflow still commits state and
// publishes snapshots so old results remain available and failures appear in UI.
if(incomplete||result.failures.length)process.exitCode=1;
