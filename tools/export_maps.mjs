import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {createReadStream,existsSync,mkdirSync,statSync,writeFileSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {MAPS} from '../map_registry.js';
import {encodePhysics} from './encode_physics.mjs';
const root=resolve(import.meta.dirname,'..'),out=resolve(root,'dist/physics');mkdirSync(out,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const server=createServer((req,res)=>{try{const p=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));if(!p.startsWith(root+sep)||!existsSync(p)||!statSync(p).isFile()){res.writeHead(404).end();return;}res.setHeader('Content-Type',mime[extname(p)]||'application/octet-stream');createReadStream(p).pipe(res);}catch{res.writeHead(400).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
 for(const id of Object.keys(MAPS)){
  const page=await browser.newPage({viewport:{width:320,height:240}});const start=performance.now();
  page.on('pageerror',e=>console.error(id,e.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/tools/map-export.html?map='+id,{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>window.exportedPhysics||window.exportError,{},{timeout:180000});
  const result=await page.evaluate(()=>window.exportError?{error:window.exportError}:window.exportedPhysics);
  if(result.error)throw Error(id+': '+result.error);
  const data=JSON.stringify(result);writeFileSync(resolve(out,id+'.json'),data);writeFileSync(resolve(out,id+'.bin'),encodePhysics(result));
  console.log(id,result.side,result.colliders.length,Math.round(data.length/1024)+' KiB',Math.round(performance.now()-start)+' ms');await page.close();
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
