import '../dns-fallback.mjs';
import {scanBMW} from './cars-scanner.mjs';
import worker from '../dist/server/index.js';
import {enrichAdDates,fetchAdDate} from './ad-dates.mjs';
export const regionsByType={houses:['riga','riga-region','jelgava-and-reg','ogre-and-reg','jurmala'],flats:['riga','riga-region']};
export async function scan(type,{previous=null,fetchDate=fetchAdDate,fetchPage=async(region,page)=>{
  const response=await worker.fetch(new Request(`http://local/api/listings?type=${type}&region=${region}&page=${page}`));
  const result=await response.json();if(!response.ok||result.error)throw Error(result.error||'Source unavailable');return result;
},pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
  if(type==='cars')return scanBMW({previous,pause});
  const found=new Map(),errors=[];let pages=0;
  // Two parallel regions; sequential pages within a region.
  const queue=[...regionsByType[type]];
  async function nextRegion(){while(queue.length){const region=queue.shift(),regional=new Map();let complete=false;
    try{for(let page=1;page<=200;page++){
      const result=await fetchPage(region,page);pages++;
      for(const listing of result.listings)regional.set(listing.id,listing);
      if(!result.next){complete=true;break;}
      if(page===200)throw Error('Page limit reached');
      await pause(150);
    }}catch(error){errors.push(`${region}: ${error.message}`);}
    if(!complete)for(const listing of previous?.data||[])if(listing.region===region)found.set(listing.id,listing);
    for(const [id,listing] of regional)found.set(id,listing);
  }}
  await Promise.all([nextRegion(),nextRegion()]);
  const dates=await enrichAdDates([...found.values()],{previous,fetchDate,pause});
  const at=new Date().toISOString();
  const lastCompleteAt=errors.length===0?at:previous?.report?.complete?previous.report.at:previous?.report?.lastCompleteAt||null;
  return {data:dates.listings,report:{at,lastCompleteAt,complete:errors.length===0,errors,pages,adDatesMissing:dates.missing,adDateFetchFailures:dates.failed}};
}
