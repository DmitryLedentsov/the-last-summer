import {MAPS} from '../map_registry.js';
const id=new URLSearchParams(location.search).get('map');
const loaders={lastbus:'lastbus_map.js',hillside:'forest_outskirts.js',forest:'survival_map.js',landscape:'landscape.js',courtyard:'game.js',mindbreak:'mindbreak.js',panel:'landscape_panel.js',swamp:'swamp_microdistrict.js'};
try{
 const {world}=await import('../'+loaders[MAPS[id].builder]),half=world.level.limit+2,side=Math.ceil(half*4)+1,step=2*half/(side-1),heights=[],access=[];
 for(let j=0;j<side;j++)for(let i=0;i<side;i++){const x=i*step-half,z=j*step-half,y=world.height(x,z);if(!Number.isFinite(y))throw Error('Invalid height '+id);heights.push(Math.round(y*10000)/10000);access.push(world.canEnter&&!world.canEnter(x,z,.32)?0:1);}
 window.exportedPhysics={schema:2,id,limit:world.level.limit,half,side,step,spawn:world.level.spawn,heights,access,colliders:world.colliders};
}catch(e){window.exportError=e.stack||String(e);}
