import test from 'node:test';
import assert from 'node:assert/strict';
import {solidPropCollider,createPropCollisionBuilder} from '../prop_collision.js';
import {hitsCollider,hitsTreeRay} from '../tree_collision.js';
import {createSpatialGrid} from '../spatial_grid.js';
import {collisionDebugLines,colliderTop} from '../collision_debug.js';
// A non-centred rectangular rock, 0.5m tall in model space. Every face is explicit.
const a=[-.4,0,-.2],b=[.8,0,-.2],c=[.8,0,.3],d=[-.4,0,.3],A=[-.4,.5,-.2],B=[.8,.5,-.2],C=[.8,.5,.3],D=[-.4,.5,.3];
const tri=[[a,b,c],[a,c,d],[A,C,B],[A,D,C],[a,A,B],[a,B,b],[b,B,C],[b,C,c],[c,C,D],[c,D,d],[d,D,A],[d,A,a]];
test('solid prop footprint matches batch yaw, scale and elevation',()=>{
 const shape=solidPropCollider(tri,[10,20,2,Math.PI/2],3,'wood');
 assert.ok(shape);assert.ok(Math.abs(shape.x0-9.6)<1e-8);assert.ok(Math.abs(shape.x1-10.6)<1e-8);
 assert.ok(Math.abs(shape.z0-18.4)<1e-8);assert.ok(Math.abs(shape.z1-20.8)<1e-8);
 assert.ok(hitsCollider(shape,10.2,19,.1));assert.equal(hitsCollider(shape,11.1,19,.1),false);
 assert.ok(hitsTreeRay(shape,10.2,3.5,19));assert.equal(hitsTreeRay(shape,10.2,4.01,19),false);
 assert.equal(hitsTreeRay(shape,10.2,2.99,19),false);assert.equal(shape.surface,'wood');
 assert.ok(Math.abs(Math.max(...shape.raySlices.map(s=>s.top))-4)<1e-8);
 const grid=createSpatialGrid();grid.insert(shape);assert.ok(grid.at(10.2,19).includes(shape));grid.clear();assert.equal(grid.at(10.2,19).length,0);
});
test('short stump does not block bullets above its top',()=>{
 const s=solidPropCollider(tri,[0,0,.6,0],0,'wood');
 assert.ok(hitsCollider(s,0,0,.32));assert.ok(hitsTreeRay(s,0,.15,0));
 assert.equal(hitsTreeRay(s,0,1.3,0),false);
 const lines=collisionDebugLines([s,{x:4,z:2,r:.3},{x0:8,x1:9,z0:2,z1:4,top:2}],()=>0);
 assert.ok(lines.movement.length>0&&lines.rays.length>0);assert.ok(lines.rays.every(Number.isFinite));assert.equal(colliderTop({x:4,z:2,r:.3},0),1.3);
});
test('decor reservations are removed without moving other colliders',()=>{
 const b={x:1,z:1,r:.28},s={x:2,z:3,r:.28},other={x:4,z:4,r:1},list=[b,s,other],builder=createPropCollisionBuilder({},()=>0);
 builder.removeReservation(b);builder.removeReservation(s);builder.finish(list);assert.deepEqual(list,[other]);
});
test('invalid or entirely subterranean geometry cannot create invisible proxy',()=>{
 assert.equal(solidPropCollider([],[0,0,1,0],0),null);assert.equal(solidPropCollider(tri.map(t=>t.map(p=>[p[0],p[1]-2,p[2]])),[0,0,1,0],0),null);
});
