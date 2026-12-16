export function parseAdDate(html){
 const match=html.match(/\bDatums:\s*(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})/);
 if(!match)return null;
 const [,day,month,year,hour,minute]=match.map(Number);
 if(month<1||month>12||day<1||day>31||hour>23||minute>59)return null;
 const localUTC=Date.UTC(year,month-1,day,hour,minute);
 if(new Date(localUTC).getUTCDate()!==day)return null;
 // SS displays Latvia local time. Resolve the appropriate winter/summer offset.
 const offset=new Intl.DateTimeFormat('en',{timeZone:'Europe/Riga',timeZoneName:'longOffset'}).formatToParts(new Date(localUTC)).find(x=>x.type==='timeZoneName').value;
 const parts=offset.match(/GMT([+-])(\d{2}):(\d{2})/);if(!parts)return null;
 const minutes=(Number(parts[2])*60+Number(parts[3]))*(parts[1]==='-'?-1:1);
 return new Date(localUTC-minutes*60000).toISOString();
}
export async function fetchAdDate(listing){
 const response=await fetch(listing.url,{headers:{'User-Agent':'Mozilla/5.0','Accept-Language':'lv,en;q=0.8'},signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('Ad returned '+response.status);
 return parseAdDate(await response.text());
}
export async function enrichAdDates(listings,{previous=null,fetchDate=fetchAdDate,pause=ms=>new Promise(r=>setTimeout(r,ms)),now=Date.now()}={}){
 const old=new Map((previous?.data||[]).map(x=>[x.id,x]));
 const result=listings.map(item=>({...item,adDate:old.get(item.id)?.adDate||null,adDateCheckedAt:old.get(item.id)?.adDateCheckedAt||null}));
 const queue=result.filter(item=>{
  const checked=Date.parse(item.adDateCheckedAt),age=now-checked;
  return !Number.isFinite(checked)||(item.adDate?(age>=86400000||(item.sourcePage===1&&age>=240000)):age>=900000);
 });
 let failed=0;
 async function worker(){while(queue.length){const item=queue.shift();try{const date=await fetchDate(item);if(date)item.adDate=date;else failed++;}catch{failed++;}item.adDateCheckedAt=new Date(now).toISOString();await pause(100);}}
 await Promise.all(Array.from({length:4},worker));
 return {listings:result,failed,missing:result.filter(x=>!x.adDate).length};
}
