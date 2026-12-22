import './dns-fallback.mjs';
import {readFile} from 'node:fs/promises';
import http from 'node:http';
import worker from './dist/server/index.js';
const port=Number(process.env.PORT||8787);
http.createServer(async(req,res)=>{try{if(new URL(req.url,'http://local').pathname==='/api/snapshot'){try{const body=await readFile(new URL(new URL(req.url,'http://local').searchParams.get('type')==='cars'?'./data/cars-snapshot.json':new URL(req.url,'http://local').searchParams.get('type')==='flats'?'./data/flats-snapshot.json':'./data/snapshot.json',import.meta.url));res.writeHead(200,{'Content-Type':'application/json'});res.end(body)}catch{res.writeHead(404);res.end('{}')}return;}const response=await worker.fetch(new Request(`http://localhost:${port}${req.url}`));res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));}catch(e){res.writeHead(500);res.end(e.message)}}).listen(port,'127.0.0.1',()=>console.log(`House finder: http://localhost:${port}`));
