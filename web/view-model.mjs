export function paginate(items,page=1,pageSize=24){
 const size=[24,48,96].includes(Number(pageSize))?Number(pageSize):24;
 const pages=Math.max(1,Math.ceil(items.length/size));
 const current=Math.min(pages,Math.max(1,Math.trunc(Number(page))||1));
 const start=(current-1)*size;
 return {items:items.slice(start,start+size),page:current,pages,total:items.length,from:items.length?start+1:0,to:Math.min(start+size,items.length),pageSize:size};
}
export function isPropertyType(listing,type){return (listing.type||(listing.id.includes('/transport/cars/')?'cars':listing.id.includes('/flats/')?'flats':'houses'))===type;}
export function scanFreshness(report,now=Date.now()){
 const at=report?.complete?report.at:report?.lastCompleteAt;
 const timestamp=at?Date.parse(at):NaN;
 const ageMinutes=Number.isFinite(timestamp)?Math.max(0,Math.floor((now-timestamp)/60000)):null;
 return {ageMinutes,overdue:ageMinutes===null||ageMinutes>=15,lastCompleteAt:at||null};
}

export function compareAdDates(a,b,oldestFirst=false){
 const first=Date.parse(a.adDate),second=Date.parse(b.adDate);
 if(!Number.isFinite(first))return Number.isFinite(second)?1:0;
 if(!Number.isFinite(second))return -1;
 return oldestFirst?first-second:second-first;
}
