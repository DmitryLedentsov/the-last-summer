import './asset-cache.js?v=081';
import {MAPS,resolveMap,populationFor} from './map_registry.js?v=091';
import {startSurvival} from './survival_combat.js?v=100';
const params=new URLSearchParams(location.search),sessionId=params.get('session');
let network=null,descriptor=null;
if(sessionId){
 const {getClient,token,openOnlineRoom}=await import('./network_client.js?v=100');
 if(!token()){location.replace('./index.html');throw Error('Войдите в аккаунт');}
 const api=await getClient();descriptor=await api.getSession(sessionId);
 if(!Object.hasOwn(MAPS,descriptor.config?.mapId))throw Error('Сервер выбрал неизвестную карту');
 params.set('map',descriptor.config.mapId);params.delete('fast');history.replaceState(null,'',location.pathname+'?'+params);
}
const id=resolveMap(params.get('map')||params.get('level')),map=MAPS[id];
const loaders={lastbus:()=>import('./lastbus_map.js?v=094'),swamp:()=>import('./swamp_microdistrict.js?v=089'),hillside:()=>import('./forest_outskirts.js?v=089'),forest:()=>import('./survival_map.js?v=089'),panel:()=>import('./landscape_panel.js?v=089'),landscape:()=>import('./landscape.js?v=089'),courtyard:()=>import('./game.js?v=089'),mindbreak:()=>import('./mindbreak.js?v=089')};
const {world}=await loaders[map.builder]();
if(!world||typeof world.height!=='function'||!Array.isArray(world.colliders)||!world.level?.spawn||!world.sun)throw Error('Invalid map world: '+id);
document.querySelector('#title').textContent=map.title;
document.querySelector('#subtitle').textContent='THE LAST SUMMER / '+map.subtitle;
document.title=map.title+' — Последнее лето';
const ps=document.querySelectorAll('#menu .panel>p');
if(id==='lastbus'||sessionId){ps[0].textContent=descriptor?.mode==='elimination'?'Elimination. Один выживший, без возрождений.':'Осада. Дождитесь последнего рейса. Одна жизнь.';ps[1].textContent+=' · C — закурить / убрать сигарету · F — взаимодействие';}
if(sessionId){document.querySelector('#status').textContent='Подключение к комнате…';const {openOnlineRoom}=await import('./network_client.js?v=100');network=await openOnlineRoom(descriptor);}
else document.querySelector('#menu a').href='./offline.html';
try{
 const runtime=await startSurvival({...world,network,population:sessionId?{bots:0,monsters:0}:populationFor(id)});
 window.addEventListener('pagehide',event=>{if(!event.persisted)runtime.dispose();});
}catch(e){await network?.close();throw e;}
