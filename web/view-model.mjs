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

export function isBMWGT(car){
 if(car.gt===true&&car.gtMatchVersion===2)return true;
 const text=[car.model,car.title,car.description,car.location,car.bodyStyle].filter(x=>typeof x==='string').join(' ').replace(/&(?:amp;)?gt;/gi,'>').replace(/&(?:amp;)?lt;/gi,'<').replace(/&#(?:x([0-9a-f]+)|([0-9]+));/gi,(_,hex,decimal)=>{const code=parseInt(hex||decimal,hex?16:10);return code>0&&code<=0x10ffff?String.fromCodePoint(code):' ';}).replace(/&nbsp;|&quot;|&apos;|&amp;/gi,' ').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
 const full=/grand?[\s\p{P}]*t(?:u|ou)ri[sz]{1,2}m[oa]/u;
 const short=/(?:^|[^\p{L}])g[\s\p{P}]*t(?=$|[^\p{L}]|xdrive\b)/u;
 const attachedModel=/\b(?:bmw[\s-]*)?\d{3}\p{L}?g[\s\p{P}]*t(?=$|[^\p{L}]|xdrive\b)/u;
 const cyrillic=/(?:^|[^\p{L}])г[\s\p{P}]*т(?=$|[^\p{L}]|xdrive\b)|гранд?[\s\p{P}]*тури[зс]{1,2}м[оа]/u;
 return full.test(text)||short.test(text)||attachedModel.test(text)||cyrillic.test(text);
}

export function isBMW12Series(car){
 const model=String(car.model||car.location||'').normalize('NFKD').replace(/\p{M}/gu,'').trim().replace(/^bmw[\s-]*/i,'');
 return /^m?[12]\d{2}(?=$|\D)/i.test(model)||/^[12](?:\s*\.?\s*(?:series|serija))?$/i.test(model)||/^m2(?:\s|$)/i.test(model);
}
