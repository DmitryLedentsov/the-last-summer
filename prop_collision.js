// Static model collision: identical instance translation, scale and yaw as batch().
import {collectWoodTriangles,treeCollider,trunkBandFootprint} from './tree_collision.js?v=061';
export function solidPropCollider(triangles,[x,z,s,a],baseY,surface='stone'){
 if(!(s>0)||!triangles.length)return null;
 let min=Infinity,max=-Infinity;for(const t of triangles)for(const p of t){min=Math.min(min,p[1]*s);max=Math.max(max,p[1]*s);}
 if(!Number.isFinite(min)||max<=.015||min>1.65)return null;
 const low=Math.max(min,-.04),high=Math.min(max,1.675);
 const foot=trunkBandFootprint(triangles,low/s,high/s);if(!foot)return null;
 const move=treeCollider(foot,x,z,s,a),raySlices=[];
 // Clip to the actual model top, with small height bands. No default 1.3m cylinder.
 for(let lo=min;lo<max-1e-8;lo+=.20){const hi=Math.min(max,lo+.20),hull=trunkBandFootprint(triangles,lo/s,hi/s);if(hull)raySlices.push({...treeCollider(hull,x,z,s,a),bottom:baseY+lo,top:baseY+hi});}
 const bounds=[move,...raySlices];return {...move,surface:surface==='stone'?'concrete':surface,raySlices,rayBounds:{x0:Math.min(...bounds.map(c=>c.x0)),x1:Math.max(...bounds.map(c=>c.x1)),z0:Math.min(...bounds.map(c=>c.z0)),z1:Math.max(...bounds.map(c=>c.z1))}};
}
// Preserve the procedural placement seed and old exclusion rules until all decoration is placed.
// Replace temporary reservations only after generation; no render LOD affects these shapes.
export function createPropCollisionBuilder(T,height,offset=-.025){
 const cache=new WeakMap(),pending=[],temporary=new Set();
 function queue(template,point,surface,placeholder=null){if(placeholder)temporary.add(placeholder);if(!template)return;
 let triangles=cache.get(template);if(!triangles){triangles=collectWoodTriangles(T,template);cache.set(template,triangles);}
 pending.push({triangles,point,surface});}
 function removeReservation(c){if(c)temporary.add(c);}
 function finish(colliders){let i=0;for(const c of colliders)if(!temporary.has(c))colliders[i++]=c;colliders.length=i;
 for(const {triangles,point,surface} of pending){const c=solidPropCollider(triangles,point,height(point[0],point[1])+offset,surface);if(c)colliders.push(c);}
 pending.length=0;temporary.clear();}
 return {queue,removeReservation,finish};
}
