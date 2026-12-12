// One local incident. The clock advances only during the fixed simulation step.
export const SIEGE_WAVES=Object.freeze([[55,4],[118,6],[192,8],[270,10],[345,12],[420,15]]);
export const BUS_TIMES=Object.freeze({approach:418,arrive:444,leave:474,end:500});
export function busPhase(t,times=BUS_TIMES){
 return t<times.approach?'waiting':t<times.arrive?'approaching':t<times.leave?'boarding':t<times.end?'departing':'complete';
}
export function smokingFrame(elapsed){
 const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x);};
 if(elapsed<0||elapsed>=15)return {weight:0,puff:0,exhale:0,active:false};
 // Smooth take-out, three deliberate draws, lower the hand and put the cigarette away.
 const weight=ease(elapsed/.55)*ease((15-elapsed)/.65);
 let puff=0,exhale=0;for(const start of [1.1,5.2,9.3,12.3]){const x=elapsed-start;puff=Math.max(puff,ease(x/.65)*ease((1.85-x)/.65));exhale=Math.max(exhale,ease((x-1.8)/.3)*ease((3.0-x)/.65));}
 return {weight,puff,exhale,active:true};
}
export function smokeHeal(hp,dt,active){return active?Math.min(100,hp+35*dt/15):hp;}
export function isEnemy(a,b,incident=false){return a!==b&&(!incident||((a.kind==='monster')!==(b.kind==='monster')));}
export function createIncident({camp,seats,boarding,hasPack,bus,road,height,effects,busEdge=58}){
 const fast=new URLSearchParams(location.search).get('fast')==='1',scale=fast?.25:1;
 const times=Object.fromEntries(Object.entries(BUS_TIMES).map(([k,v])=>[k,v*scale]));
 const waves=SIEGE_WAVES.map(([t,n])=>[t*scale,n]);let wave=0,clock=0,ended=false,reason=null;
 function nextWave(t){let n=0;while(wave<waves.length&&t>=waves[wave][0]){n+=waves[wave][1];wave++;}return n;}
 function tick(t){clock=t;const phase=busPhase(t,times);if(phase==='waiting'||phase==='complete'){bus.visible=false;return;}
  bus.visible=true;let x=0;if(phase==='approaching')x=busEdge*(1-(t-times.approach)/(times.arrive-times.approach));else if(phase==='departing')x=-busEdge*(t-times.leave)/(times.end-times.leave);
  const z=road(x);bus.position.set(x,height(x,z),z);const dx=-.2,dz=road(x+dx)-z;bus.rotation.y=Math.atan2(dx,dz);bus.updateMatrixWorld(true);
 }
 const phase=()=>busPhase(clock,times);
 return {camp,seats,boarding,hasPack,bus,effects,times,fast,nextWave,tick,phase,
  get clock(){return clock;},get ended(){return ended;},get reason(){return reason;},finish(why){ended=true;reason=why;},canBoard(p){return phase()==='boarding'&&Math.hypot(p.x-boarding.x,p.z-boarding.z)<2.2;},
  hud(){const phaseNow=phase(),remaining=Math.ceil(Math.max(0,(phaseNow==='boarding'?times.leave:times.arrive)-clock)),fmt=Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');return phaseNow==='waiting'?'ДОЖДИТЕСЬ АВТОБУСА · '+fmt:phaseNow==='approaching'?'ФАРЫ НА ДОРОГЕ · '+fmt:phaseNow==='boarding'?'АВТОБУС У ОСТАНОВКИ · '+fmt:phaseNow==='departing'?'ПОСЛЕДНИЙ РЕЙС УХОДИТ':'РЕЙС ЗАВЕРШЁН';}
 };
}
