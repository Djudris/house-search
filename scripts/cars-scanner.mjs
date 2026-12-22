import {parseAdDate} from './ad-dates.mjs';
import {isBMWGT} from '../web/view-model.mjs';
const clean=value=>value.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/&gt;/gi,'>').replace(/&lt;/gi,'<').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
const mileage=value=>{const n=Number(value.replace(/[^\d.,]/g,'').replace(',','.'));return n>0?Math.round(n*(/tūkst/i.test(value)?1000:1)):null};
export function matchesBMW(car){return car.year>=2014&&car.engineLiters>=2&&car.price>0&&car.price<=10000&&car.transmission==='automatic';}
export function parseBMWRows(html,page=1){
 const rows=[...html.matchAll(/<tr\b[^>]*id=["']tr_\d+["'][^>]*>([\s\S]*?)<\/tr>/gi)],candidates=[];
 for(const [,row] of rows){
  const link=[...row.matchAll(/<a\b[^>]*href=["'](\/msg\/lv\/transport\/cars\/bmw\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)].find(x=>clean(x[2]));if(!link)continue;
  const cells=[...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(x=>clean(x[1])),[model,yearText,engine,mileageText,priceText]=cells.slice(-5);
  if(!priceText?.includes('€')||/\/(?:m|dien|ned)/i.test(priceText))continue;
  const year=Number.parseInt(yearText,10),engineLiters=Number.parseFloat(engine?.replace(',','.')),price=Number(priceText.replace(/[^\d.,]/g,'').replace(/,/g,''));
  if(!(year>=2014&&engineLiters>=2&&price>0&&price<=10000))continue;
  const image=row.match(/<img[^>]*src=["']([^"']+)["']/i)?.[1];
  candidates.push({id:link[1],url:'https://www.ss.com'+link[1],type:'cars',region:'latvia',regionName:'Latvia',location:'BMW '+model,model,year,engineLiters,engine,mileageKm:mileage(mileageText),price,title:clean(link[2]),image:image?new URL(image,'https://www.ss.com').href:null,sourcePage:page});
 }
 if(!rows.length&&!/\/msg\/lv\/transport\/cars\/bmw\//.test(html))throw Error('BMW source did not return recognizable listings');
 return {candidates,next:new RegExp(`page${page+1}\\.html`).test(html)};
}
export function parseBMWDetails(html){
 const field=id=>clean(html.match(new RegExp(`<td\\b[^>]*id=["']tdo_${id}["'][^>]*>([\\s\\S]*?)<\\/td>`,'i'))?.[1]||'');
 const gearbox=field(35),engine=field(15);
 const descriptionHTML=html.match(/<div\b[^>]*id=["']msg_div_msg["'][^>]*>([\s\S]*?)<table\b[^>]*class=["']options_list["']/i)?.[1]||'';
 const description=clean(descriptionHTML),bodyStyle=field(32);
 const gt=isBMWGT({description,bodyStyle,model:field(31)});
 return {detailParserVersion:2,gtMatchVersion:2,description,bodyStyle,gt,year:Number.parseInt(field(18),10)||null,engineLiters:Number.parseFloat(engine.replace(',','.'))||null,engine,transmission:/^Automāts(?:\s|$)/i.test(gearbox)?'automatic':/^Manuāla(?:\s|$)/i.test(gearbox)?'manual':'unknown',mileageKm:mileage(field(16)),adDate:parseAdDate(html)};
}
async function readSource(url){const response=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0','Accept-Language':'lv,en;q=0.8'},signal:AbortSignal.timeout(20000)});if(!response.ok){const error=Error('BMW source returned '+response.status);error.status=response.status;throw error}return response.text()}
export async function fetchBMWPage(page){const source='https://www.ss.com/lv/transport/cars/bmw/sell/'+(page===1?'':`page${page}.html`);return {...parseBMWRows(await readSource(source),page),source,page};}
export async function scanBMW({previous=null,fetchPage=fetchBMWPage,fetchDetail=async car=>parseBMWDetails(await readSource(car.url)),pause=ms=>new Promise(r=>setTimeout(r,ms)),now=Date.now()}={}){
 const candidates=new Map(),errors=[];let pages=0,sourceComplete=false;
 for(let page=1;page<=200;page++){try{const result=await fetchPage(page);pages++;for(const car of result.candidates)candidates.set(car.id,car);if(!result.next){sourceComplete=true;break;}if(page===200)throw Error('BMW page limit reached');await pause(150)}catch(error){errors.push(error.message);break}}
 const cache=new Map([...(previous?.data||[]),...(previous?.detailCache||[])].map(x=>[x.id,x]));
 const found=new Map(),verifiedCache=new Map(),queue=[...candidates.values()];
 async function worker(){while(queue.length){const car=queue.shift(),old=cache.get(car.id),age=now-Date.parse(old?.detailCheckedAt);let detail=old;
  try{if(!old||old.detailParserVersion!==2||typeof old.description!=='string'||!Number.isFinite(age)||age>=86400000||(car.sourcePage===1&&age>=240000))detail={...await fetchDetail(car),detailCheckedAt:new Date(now).toISOString()};
   const record={...car,...detail,id:car.id,url:car.url,type:'cars',price:car.price,title:car.title,image:car.image,sourcePage:car.sourcePage};record.gtMatchVersion=2;record.gt=isBMWGT({...record,gt:false});verifiedCache.set(car.id,record);
   if(matchesBMW(record))found.set(car.id,record);
  }catch(error){if(error.status!==404){errors.push(car.id+': '+error.message);if(old&&matchesBMW(old))found.set(car.id,{...old,...car,transmission:old.transmission});}}
  await pause(100);
 }}
 await Promise.all(Array.from({length:4},worker));
 if(!sourceComplete)for(const car of previous?.data||[])if(!found.has(car.id)&&!candidates.has(car.id))found.set(car.id,car);
 const at=new Date().toISOString(),complete=errors.length===0&&sourceComplete;
 return {data:[...found.values()],detailCache:[...verifiedCache.values()],report:{at,complete,errors,pages,lastCompleteAt:complete?at:previous?.report?.complete?previous.report.at:previous?.report?.lastCompleteAt||null,transmissionVerified:true}};
}
