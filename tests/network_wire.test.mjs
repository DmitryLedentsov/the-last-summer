import test from 'node:test';
import assert from 'node:assert/strict';
import {ACTOR_FIELDS,decodeWorld} from '../network_tracks.js';
import {encodePhysics} from '../tools/encode_physics.mjs';
test('compact snapshot has stable field layout and substantially smaller payload',()=>{
 const a={id:'creature:1',name:'VaelKor',kind:'monster',variant:'vaelkor',bot:true,alive:true,evacuated:false,x:12.34,y:3.42,z:-32.31,yaw:1.32,vx:2.1,vz:0,ax:0,ay:0,az:0,hp:175,ammo:6,stamina:100,focus:0,cd:0,reload:0,roll:0,rollSide:0,recover:0,aim:false,sprint:false,smoke:-1,seat:-1,attack:.45,ack:-1,kills:0};
 const world={tick:100,clock:2,phase:'RUNNING',winner:'',escaped:0,actors:Array.from({length:26},()=>a)};
 const packed={...world,actors:world.actors.map(v=>ACTOR_FIELDS.map(k=>v[k]))};
 assert.deepEqual(decodeWorld(packed),world);
 const verbose=JSON.stringify(world).length,compact=JSON.stringify(packed).length;
 console.log('26 actor JSON bytes:',verbose,'->',compact,'at 20Hz:',compact*20,'B/s per client');
 assert.ok(compact<verbose*.5);
});
test('binary geometry header and exact height samples',()=>{
 const data={id:'lastbus',limit:1,half:2,step:4,spawn:[0,0],side:2,heights:[0,1,2,3],access:[1,1,1,0],colliders:[]},b=encodePhysics(data);
 assert.equal(b.readUInt32BE(0),0x544c5332);assert.equal(b.readUInt16BE(4),7);assert.equal(b.toString('utf8',6,13),'lastbus');
 assert.equal(b.readInt32BE(53),2);assert.equal(b.readFloatBE(57+12),3);assert.deepEqual([...b.subarray(73,77)],[1,1,1,0]);
});
