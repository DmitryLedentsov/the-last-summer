import './asset-cache.js?v=081';
import {MAPS,resolveMap,populationFor} from './map_registry.js?v=091';
import {startSurvival} from './survival_combat.js?v=091';
const params=new URLSearchParams(location.search),id=resolveMap(params.get('map')||params.get('level')),map=MAPS[id];
const loaders={lastbus:()=>import('./lastbus_map.js?v=091'),swamp:()=>import('./swamp_microdistrict.js?v=089'),hillside:()=>import('./forest_outskirts.js?v=089'),forest:()=>import('./survival_map.js?v=089'),panel:()=>import('./landscape_panel.js?v=089'),landscape:()=>import('./landscape.js?v=089'),courtyard:()=>import('./game.js?v=089'),mindbreak:()=>import('./mindbreak.js?v=089')};
const {world}=await loaders[map.builder]();
if(!world||typeof world.height!=='function'||!Array.isArray(world.colliders)||!world.level?.spawn||!world.sun)throw Error('Invalid map world: '+id);
document.querySelector('#title').textContent=map.title;
document.querySelector('#subtitle').textContent='THE LAST SUMMER / '+map.subtitle;
document.title=map.title+' — Последнее лето';
if(id==='lastbus'){const ps=document.querySelectorAll('#menu .panel>p');ps[0].textContent='Осада. Дождитесь последнего рейса. Одна жизнь.';ps[1].textContent+=' · C — закурить / убрать сигарету · F — сесть / встать / сесть в автобус';}
const runtime=await startSurvival({...world,population:populationFor(id)});
window.addEventListener('pagehide',event=>{if(!event.persisted)runtime.dispose();});
