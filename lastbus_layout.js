// Last Bus 09.2: an authored forest valley. All coordinates in world metres.
// Terrain, visual roads, AI and collision sample the same heightfield.
export const LASTBUS=Object.freeze({title:'Последний рейс',size:240,limit:108,spawn:[-3,-19],yaw:Math.PI});
export const CAMP=Object.freeze({x:0,z:-8}),STOP=Object.freeze({x:0,z:13}),BOARDING=Object.freeze({x:0,z:4.7});
export const BUS_EDGE=111;
export const LANDMARKS=Object.freeze([
 {id:'service',x:26,z:-24,r:8,y:6.1},
 {id:'lookout',x:-39,z:-43,r:8,y:12.2},
 {id:'garage',x:-58,z:32,r:9,y:4.3},
 {id:'grove',x:39,z:37,r:7,y:0.1},
 {id:'saddle',x:48,z:-58,r:6,y:15.5}
]);
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const ridge=(x,z,cx,cz,rx,rz,a,h)=>{const u=x-cx,v=z-cz,c=Math.cos(a),s=Math.sin(a);return h*Math.exp(-(((u*c+v*s)/rx)**2+((-u*s+v*c)/rz)**2));};
export const road=x=>8+smooth(12,65,Math.abs(x))*(9*Math.sin(x*.038)+4*Math.sin(x*.074));
export const roadGrade=x=>2.1+smooth(12,90,Math.abs(x))*(3.3+2.6*Math.sin(x*.025)+1.4*Math.cos(x*.063));
export function roadDistance(x,z){const dz=(road(x+.1)-road(x-.1))/.2;return Math.abs(z-road(x))/Math.sqrt(1+dz*dz);}
const paths=[
 [[0,-8],[-3,-19],[-12,-27],[-25,-33],[-39,-43],[-48,-62]],
 [[0,-8],[11,-16],[18,-20],[26,-24],[41,-38],[48,-58],[66,-77]],
 [[0,-8],[0,2],[0,13],[15,22],[25,32],[39,37],[57,46],[72,65]],
 [[-8,-4],[-19,0],[-32,12],[-45,25],[-58,32],[-71,41]]
];
function segmentDistance(x,z,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz));return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);}
export function trailDistance(x,z){let d=Infinity;for(const p of paths)for(let i=1;i<p.length;i++)d=Math.min(d,segmentDistance(x,z,p[i-1],p[i]));return d;}
export function groundHeight(x,z){
 let h=2.7+.65*Math.sin(x*.115+z*.071)+.55*Math.cos(z*.13-x*.09)+.31*Math.sin(x*.36+z*.27);
 h+=ridge(x,z,-48,-62,43,32,.35,17)+ridge(x,z,55,-63,46,26,-.33,21)+ridge(x,z,88,48,35,34,.5,13)+ridge(x,z,-82,57,38,26,-.4,11);
 h-=ridge(x,z,36,37,19,42,-.45,5.9)+ridge(x,z,-20,-83,9,38,-.25,4.7)+ridge(x,z,-38,65,17,28,.32,4);
 h=Math.max(-3.2,h);
 // Camp and its immediate paths are level; the hill falls away toward the road.
 h=mix(4.1,h,smooth(7,22,Math.hypot(x-CAMP.x,z-CAMP.z)));
 for(const l of LANDMARKS)h=mix(l.y,h,smooth(l.r*.65,l.r+8,Math.hypot(x-l.x,z-l.z)));
 const r=roadDistance(x,z);h=mix(roadGrade(x),h,smooth(3.2,15,r));
 return h;
}
export function roadMask(x,z){return 1-smooth(2.6,4.2,roadDistance(x,z));}
export function campMask(x,z){return 1-smooth(3.6,7.8,Math.hypot(x-CAMP.x,z-CAMP.z));}
export function trailMask(x,z){return Math.max(campMask(x,z),1-smooth(.70,1.75,trailDistance(x,z)));}
export function reserved(x,z){return Math.hypot(x-CAMP.x,z-CAMP.z)<9.2||roadDistance(x,z)<4.8||trailDistance(x,z)<1.9||LANDMARKS.some(l=>Math.hypot(x-l.x,z-l.z)<l.r);}
export function forestDensity(x,z){
 const stands=Math.max(ridge(x,z,-29,-16,24,17,-.5,1),ridge(x,z,27,-4,20,19,.4,.95),ridge(x,z,5,-58,30,31,0,1),ridge(x,z,-77,-48,32,31,.4,1),ridge(x,z,67,-42,33,40,0,1),ridge(x,z,15,51,29,44,.3,1),ridge(x,z,-55,62,43,35,.1,.97),ridge(x,z,80,68,31,33,.6,1));
 return clamp(.21+stands*.77+.13*Math.sin(x*.22+Math.cos(z*.17)*2),.12,.98);
}
export function biome(x,z,y,slope){const grove=ridge(x,z,36,37,22,33,-.45,1),wet=clamp(grove*.85+(.5-y)*.06),dry=clamp(slope*.65+Math.max(0,y-9)*.035);return [clamp((1-forestDensity(x,z))*.75*(1-wet)),wet*.72,clamp(forestDensity(x,z)*.74*(1-wet)),dry*.65];}
