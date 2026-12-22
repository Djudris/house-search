import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {scan} from './scripts/scanner.mjs';
const type=process.argv.includes('--cars')?'cars':process.argv.includes('--flats')?'flats':'houses';
const path=new URL(type==='cars'?'./data/cars-snapshot.json':type==='flats'?'./data/flats-snapshot.json':'./data/snapshot.json',import.meta.url);
let previous=null;try{previous=JSON.parse(await readFile(path,'utf8'))}catch{}
const result=await scan(type,{previous});
await mkdir(new URL('./data/',import.meta.url),{recursive:true});
await writeFile(path,JSON.stringify(result));
console.log(JSON.stringify({type,offers:result.data.length,...result.report}));
if(!result.report.complete)process.exitCode=1;
