export function paginate(items,page=1,pageSize=24){
 const size=[24,48,96].includes(Number(pageSize))?Number(pageSize):24;
 const pages=Math.max(1,Math.ceil(items.length/size));
 const current=Math.min(pages,Math.max(1,Math.trunc(Number(page))||1));
 const start=(current-1)*size;
 return {items:items.slice(start,start+size),page:current,pages,total:items.length,from:items.length?start+1:0,to:Math.min(start+size,items.length),pageSize:size};
}
export function isPropertyType(listing,type){return (listing.type||(listing.id.includes('/flats/')?'flats':'houses'))===type;}
