import {mkdir,copyFile,writeFile} from 'node:fs/promises';
import {pageHTML} from '../dist/server/index.js';
await mkdir('public/data',{recursive:true});
await writeFile('public/index.html',pageHTML('houses',true));
await writeFile('public/flats.html',pageHTML('flats',true));
await writeFile('public/bmw.html',pageHTML('cars',true));
await writeFile('public/.nojekyll','');
for(const name of ['snapshot.json','flats-snapshot.json','cars-snapshot.json'])await copyFile('data/'+name,'public/data/'+name);
console.log('Built GitHub Pages site in public/');
