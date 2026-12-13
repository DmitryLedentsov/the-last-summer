import assert from 'node:assert/strict';
import {Client} from '@stomp/stompjs';
import {MultiplayerClient} from '../vendor/mf-client.js';
import {decodeWorld} from '../network_tracks.js';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,ms=40000){
 const end=Date.now()+ms;let last;
 while(Date.now()<end){try{const v=await fn();if(v)return v;}catch(e){last=e;}await sleep(250);}
 throw Error(label+': '+(last?.message||'timeout'));
}
const baseUrl=process.env.TLS_TEST_BASE_URL||'http://127.0.0.1:8081',stamp=Date.now().toString(36);
async function account(name){
 let jwt='';const username=name+stamp;
 const client=new MultiplayerClient({baseUrl,token:()=>jwt,playerId:()=>username,StompClient:Client});
 const auth=await until(()=>client.register({username,password:'test12345'}),'register');
 jwt=auth.token;assert.ok(jwt);return {client,username};
}
const a=await account('alpha'),b=await account('bravo'),sessions=[];
async function join(user,descriptor){
 const session=user.client.openSession(descriptor);sessions.push(session);let world;
 session.onState('world',(v,e,personal)=>{if(!personal&&v)world=decodeWorld(v);});
 await Promise.race([session.connect(),sleep(15000).then(()=>{throw Error('connect timeout');})]);
 return {session,get world(){return world;}};
}
try{
 const room=await until(()=>a.client.createSession({title:'Integration',mode:'elimination',maxPlayers:2,config:{mapId:'lastbus',botCount:0}}),'room creation',90000);
 const x=await join(a,room),y=await join(b,room);
 await until(()=>x.world?.actors?.length===2&&y.world?.actors?.length===2,'two clients');
 x.session.send('START_MATCH');
 await until(()=>x.world?.phase==='RUNNING'&&y.world?.phase==='RUNNING','owner starts match');
 assert.deepEqual(x.world.actors.map(v=>v.id).sort(),y.world.actors.map(v=>v.id).sort());
 const before=x.world.tick;
 await until(()=>x.world.tick>before&&y.world.tick>before,'live authoritative snapshots');
 console.log('Two authenticated clients share a running elimination room and advancing server snapshots.');
}finally{await Promise.allSettled(sessions.map(s=>s.leave()));}
