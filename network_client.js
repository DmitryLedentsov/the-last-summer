import {createSnapshotBuffer,createInputBuffer,decodeWorld} from './network_tracks.js?v=100';
const TOKEN='tls_mf_token',USER='tls_mf_username';
export const username=()=>localStorage.getItem(USER)||'';
export const token=()=>localStorage.getItem(TOKEN)||'';
export function setAuth(a){localStorage.setItem(TOKEN,a.token);localStorage.setItem(USER,a.username);}
export function clearAuth(){localStorage.removeItem(TOKEN);localStorage.removeItem(USER);}
let clientPromise;
export function getClient(){
 return clientPromise??=Promise.all([import('./vendor/mf-client.js'),import('./vendor/stomp/index.js')]).then(([{MultiplayerClient},{Client}])=>new MultiplayerClient({baseUrl:location.origin,token,playerId:username,StompClient:Client,onUnauthorized:()=>{clearAuth();location.assign('./index.html');}})).catch(e=>{clientPromise=null;throw Error('Онлайн-сборка не установлена. Запустите сервисы по ONLINE.md. '+e.message);});
}
export async function openOnlineRoom(descriptor){
 const client=await getClient(),session=client.openSession(descriptor),buffer=createSnapshotBuffer(),events=[],ownId=username();
 let connection='connecting',world=null,serial=0,closed=false,problem='';
 const unsub=[
  session.onState('world',(v,e,personal)=>{if(personal||!v)return;const decoded=decodeWorld(v);if(buffer.push(decoded,performance.now())){world=decoded;serial++;}}),
  session.onEvent('*',(v,e)=>{events.push({name:e.name,value:v});if(events.length>256)events.shift();}),
  session.onConnection((s,message)=>{connection=s;problem=message||'';if(s==='reconnecting'||s==='rejected'){buffer.clear();inputs.clear();events.length=0;}})
 ];
 const inputs=createInputBuffer((type,value)=>session.connected&&session.send(type,value));
 try{await session.connect();}catch(e){await session.leave();throw e;}
 return {descriptor,ownId,mode:descriptor.mode,inputs,get world(){return world;},get serial(){return serial;},get connected(){return connection==='ready'&&session.connected;},get connection(){return connection;},get problem(){return problem;},sample:()=>buffer.sample(performance.now(),ownId),
  action:(type,payload)=>session.send(type,payload),drainEvents:()=>events.splice(0),async close(){if(closed)return;closed=true;inputs.neutral();for(const off of unsub)off();await session.leave();}};
}
