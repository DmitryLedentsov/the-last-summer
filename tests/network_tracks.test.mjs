import test from 'node:test';
import assert from 'node:assert/strict';
import {createSnapshotBuffer,createInputBuffer,predictedPosition} from '../network_tracks.js';
test('remote interpolation uses server ticks and bounded extrapolation',()=>{
 const b=createSnapshotBuffer({delay:5,maxExtrapolate:5}),a=(x)=>({id:'r',x,y:0,z:0,yaw:0,vx:2,vz:0,alive:true});
 b.push({tick:100,actors:[a(0)]},0);b.push({tick:105,actors:[a(.2)]},100);
 assert.ok(Math.abs(b.sample(150,'self')[0].x-.1)<1e-8);
 assert.ok(b.sample(2000,'self')[0].x<=.4+1e-8);assert.equal(b.push({tick:90,actors:[]},200),false);
});
test('20Hz input latches fire and roll, history is acked',()=>{
 const sent=[],b=createInputBuffer((_,v)=>(sent.push(v),true)),cmd={mx:1,mz:0};
 b.tick(.017,{...cmd,fire:true,roll:1});b.tick(.017,cmd);b.tick(.017,cmd);
 assert.equal(sent.length,1);assert.equal(sent[0].fire,true);assert.equal(sent[0].roll,1);b.ack(1);assert.equal(b.pending.length,0);
});
test('prediction cannot cross a collision and does not replay unbounded history',()=>{
 const a={x:0,z:0,vx:0,vz:0,alive:true,seat:-1,roll:0,recover:0,smoke:-1,stamina:100},p=Array.from({length:12},()=>({value:{mx:4.7,mz:0,sprint:true},dt:.05}));
 assert.ok(predictedPosition(a,p,()=>true).x<=4.7*.25);
 assert.ok(predictedPosition(a,p,(x)=>x<.2).x<.2);
});
