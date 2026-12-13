// Fixed-rate snapshot buffer. Remote actors interpolate on one shared server
// timeline; the local player is predicted independently and never waits for RTT.
export const ACTOR_FIELDS=Object.freeze('id name kind variant bot alive evacuated x y z yaw vx vz ax ay az hp ammo stamina focus cd reload roll rollSide recover aim sprint smoke seat attack ack kills'.split(' '));
export function decodeWorld(world){if(!world||!Array.isArray(world.actors))return null;return {...world,actors:world.actors.map(a=>Array.isArray(a)?Object.fromEntries(ACTOR_FIELDS.map((k,i)=>[k,a[i]])):a)};}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const angle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
export function createSnapshotBuffer({delay=5,maxExtrapolate=5,maxSamples=8}={}){
 const history=[];let latest=null;
 function push(world,arrival){
  if(!world||!Array.isArray(world.actors)||!Number.isFinite(world.tick))return false;
  if(latest&&world.tick<latest.world.tick)return false;
  const sample={world,arrival,actors:new Map(world.actors.map(a=>[a.id,a]))};
  if(latest&&world.tick===latest.world.tick)history[history.length-1]=sample;else history.push(sample);
  latest=sample;while(history.length>maxSamples)history.shift();return true;
 }
 function sample(now,ownId){
  if(!latest)return [];
  const target=latest.world.tick+clamp((now-latest.arrival)/20,0,delay+maxExtrapolate)-delay;
  while(history.length>2&&history[1].world.tick<=target)history.shift();
  const a=history[0],b=history[1];
  const newer=b&&target>=b.world.tick?b:a,older=b&&target<b.world.tick?a:null;
  if(older&&b){
   const t=clamp((target-a.world.tick)/Math.max(1,b.world.tick-a.world.tick),0,1);
   return b.world.actors.filter(v=>v.id!==ownId).map(v=>{
    const p=a.actors.get(v.id);if(!p||p.alive!==v.alive||Math.hypot(v.x-p.x,v.z-p.z)>3)return v;
    return {...v,x:mix(p.x,v.x,t),y:mix(p.y,v.y,t),z:mix(p.z,v.z,t),yaw:angle(p.yaw,v.yaw,t)};
   });
  }
  const dt=clamp((target-newer.world.tick)*.02,0,maxExtrapolate*.02);
  return newer.world.actors.filter(v=>v.id!==ownId).map(v=>v.alive&&dt>0?{...v,x:v.x+v.vx*dt,z:v.z+v.vz*dt}:v);
 }
 return {push,sample,clear(){history.length=0;latest=null;},get latest(){return latest?.world||null;}};
}
export function createInputBuffer(send,interval=.05){
 let seq=0,elapsed=0,fire=false,roll=0,pending=[],last=null;
 function tick(dt,cmd,force=false){
  elapsed+=dt;fire=fire||!!cmd.fire;if(cmd.roll)roll=cmd.roll;last=cmd;
  if(!force&&elapsed+1e-8<interval)return false;
  const value={...cmd,seq:++seq,fire,roll};
  if(!send('INPUT',value))return false;
  pending.push({value,dt:clamp(elapsed,0,.10)});if(pending.length>12)pending.shift();
  elapsed=0;fire=false;roll=0;return true;
 }
 function ack(n){while(pending.length&&pending[0].value.seq<=n)pending.shift();}
 function clear(){pending=[];elapsed=0;fire=false;roll=0;}
 return {tick,ack,clear,neutral(){fire=false;roll=0;if(last)tick(0,{...last,mx:0,mz:0,fire:false,reload:false,roll:0,aim:false,sprint:false},true);},get pending(){return pending;},get elapsed(){return elapsed;}};
}
// Approximate replay of unacknowledged movement, limited to 250ms. All accepted
// health, ammo and hits remain server-owned; large errors are hard corrected.
export function predictedPosition(actor,pending,allowed){
 let x=actor.x,z=actor.z,vx=actor.vx,vz=actor.vz,budget=.25;
 if(!actor.alive||actor.seat>=0||actor.roll>0||actor.recover>0)return {x,z};
 for(const {value,dt} of pending){
  let left=Math.min(dt,budget);budget-=left;
  while(left>1e-8){const h=Math.min(.02,left);left-=h;const max=actor.smoke>=0?1.1:value.aim?1.12:value.sprint&&actor.stamina>0?4.7:2.65;
   const n=Math.hypot(value.mx,value.mz),scale=n>max?max/n:1,a=1-Math.exp(-h*16);
   vx+=(value.mx*scale-vx)*a;vz+=(value.mz*scale-vz)*a;
   const nx=x+vx*h,nz=z+vz*h;if(allowed(nx,z,x,z))x=nx;if(allowed(x,nz,x,z))z=nz;
  }
  if(budget<=0)break;
 }
 return {x,z};
}
