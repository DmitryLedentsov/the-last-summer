// Last Bus: a separate authored night clearing. Shared combat runtime, no network code.
import * as T from 'three';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {createHeightfield,buildTerrainGeometry} from './terrain.js';
import {collectWoodTriangles,combatTreeCollider,hitsCollider} from './tree_collision.js';
import {createWorldData} from './world_data.js';
import {createVegetationSystem,seededRandom} from './vegetation_system.js';
import {splitStaticInstances} from './duel_perf.js';
import {createLastBusEffects} from './lastbus_fx.js';
import {createIncident} from './lastbus_incident.js';
const level={title:'Последний рейс',size:128,limit:59,spawn:[0,-16],yaw:Math.PI};
const scene=new T.Scene(),camera=new T.PerspectiveCamera(72,innerWidth/innerHeight,.08,180);
camera.rotation.order='YXZ';
const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1)*.8);renderer.setSize(innerWidth,innerHeight);
renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.28;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;document.body.prepend(renderer.domElement);
scene.background=new T.Color(0x13263e);scene.fog=new T.FogExp2(0x243b51,.017);
scene.add(new T.HemisphereLight(0x95b9e8,0x535744,1.05));
const sun=new T.DirectionalLight(0xa6c8ff,1.15);sun.position.set(-25,50,12);sun.castShadow=true;
Object.assign(sun.shadow.camera,{left:-36,right:36,top:36,bottom:-36,near:1,far:150});
sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0002;sun.shadow.normalBias=.035;scene.add(sun);
const url=p=>new URL('./assets/'+p,import.meta.url).href,base='survival/lastbus/';
const hasPack=await fetch(url(base+'pack.json')).then(r=>r.ok?r.json():null).then(m=>m?.version===1).catch(()=>false);
const manager=new T.LoadingManager(),paths=new Map();
for(const n of ['PSX_Bark2_128px.png','PSX_Bark3_128px.png','PSX_Bark5_128px.png','PSX_Bark6_128px.png','PSX_Bolder_128px.png','PSX_Dandelion_64px.png','PSX_Grass_128px.png','PSX_PINECone_64px.png','PSX_TreeCrown1_128px.png','PSX_TreeCrown2_128px.png','PSX_TreeCrown3_Tex_128px.png','PSX_TreeCrown4_Tex_128px.png','PSX_TreeEnd_64px.png','PSX_TreeInside_128px.png'])paths.set(n.toLowerCase(),'curated/forest/textures/'+n);
for(let i=2;i<=7;i++)paths.set(i+'r.png','curated/street/'+i+'R.png');
for(const [folder,names] of [['bus',['bus_basecolor.png','nambus_wheel_basecolor.png','nambus_opacity.png','nambus_basecolor_original.png']],['campfire',['Ash.png','Log.png']]])for(const n of names)paths.set(n.toLowerCase(),base+folder+'/'+n);
manager.setURLModifier(p=>{if(/^(blob:|data:)/.test(p))return p;let n=p.split(/[\\/]/).pop();try{n=decodeURIComponent(n);}catch{}return paths.has(n.toLowerCase())?url(paths.get(n.toLowerCase())):p;});
const tx=new T.TextureLoader(manager),fbx=new FBXLoader(manager),gltf=new GLTFLoader(manager);
async function load(path,loader){try{return await loader.loadAsync(url(path));}catch(e){console.warn('Last Bus asset unavailable',path,e);return null;}}
function tune(t){if(t){t.colorSpace=T.SRGBColorSpace;t.magFilter=T.NearestFilter;t.minFilter=T.NearestMipmapLinearFilter;t.anisotropy=2;}return t;}
const ground=n=>'curated/ground/PSX_Seamless_'+n+'_128px.png';
const [sky,grass,earth,gravel,forest,stopModel,woodTex,fireModel,busModel,fireAtlas,emission,...mushModels]=await Promise.all([
 load('curated/sky/PSX_NIGHTSKY.hdr',new RGBELoader(manager)),load(ground('WildForestGrass'),tx),load(ground('ForestEarthGround'),tx),load(ground('ForestGravel_Ground'),tx),load('curated/forest/forest_collection.fbx',fbx),load('curated/street/busstop.fbx',fbx),load('curated/nature/woodplank.JPG',tx),
 hasPack?load(base+'campfire/Campfire.fbx',fbx):null,hasPack?load(base+'bus/bus.fbx',fbx):null,hasPack?load(base+'campfire/fire.png',tx):null,hasPack?load(base+'mushrooms/GMushroom_EmissionColor.png',tx):null,
 ...['01','03','05','08'].map(n=>hasPack?load(base+'mushrooms/Mushroom_'+n+'.glb',gltf):null)]);
if(!grass||!earth||!gravel||!forest)throw Error('Last Bus: required forest/terrain assets missing');
if(sky){sky.mapping=T.EquirectangularReflectionMapping;scene.background=sky;scene.backgroundIntensity=.66;}
for(const t of [grass,earth,gravel]){tune(t);t.wrapS=t.wrapT=T.RepeatWrapping;}
tune(woodTex);tune(emission);
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const camp={x:0,z:-8},roadZ=8,stop={x:0,z:13},boarding={x:0,z:4.7};
const road=x=>roadZ+2.6*smooth(21,59,Math.abs(x))*Math.sin(x*.06);
const rawHeight=(x,z)=>{const d=Math.hypot(x,z-camp.z),r=Math.abs(z-road(x));return (.55*Math.sin(x*.12+z*.08)+.38*Math.cos(z*.16-x*.07)+.26*Math.sin(x*.36+z*.28)+1.2*Math.sin(x*.07)*Math.cos(z*.07))*smooth(11,25,d)*smooth(4,13,r);};
const field=createHeightfield({size:level.size,segments:160,height:rawHeight}),height=field.sample;
const roadMask=(x,z)=>1-smooth(2.6,3.8,Math.abs(z-road(x))),campMask=(x,z)=>1-smooth(4.5,11,Math.hypot(x,z-camp.z));
const geometry=buildTerrainGeometry(T,field,campMask);
const p=geometry.getAttribute('position'),rm=new Float32Array(p.count),colors=new Float32Array(p.count*3);
for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),k=.86+.11*Math.sin(x*.26+Math.sin(z*.13));rm[i]=roadMask(x,z);colors.set([k,k,k],i*3);}
geometry.setAttribute('roadWeight',new T.BufferAttribute(rm,1));geometry.setAttribute('color',new T.BufferAttribute(colors,3));
const terrainMat=new T.MeshStandardMaterial({map:grass,roughness:1,vertexColors:true});
terrainMat.onBeforeCompile=s=>{s.uniforms.earth={value:earth};s.uniforms.roadMap={value:gravel};
s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float trailWeight; attribute float roadWeight; varying float vTrail; varying float vRoad;').replace('#include <begin_vertex>','#include <begin_vertex>\nvTrail=trailWeight;vRoad=roadWeight;');
s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D earth,roadMap; varying float vTrail,vRoad;').replace('#include <map_fragment>', 'vec4 g=texture2D(map,vMapUv); g=mix(g,texture2D(earth,vMapUv),vTrail);g=mix(g,texture2D(roadMap,vMapUv)*vec4(.61,.66,.68,1.),vRoad);diffuseColor*=g;');};
const terrain=new T.Mesh(geometry,terrainMat);terrain.receiveShadow=true;scene.add(terrain);
const rnd=seededRandom(81221),colliders=[],treeBatches=[],interactions=[],extraTextures=[grass,earth,gravel,woodTex,emission].filter(Boolean);
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),mat=(color,map=null)=>new T.MeshStandardMaterial({color,map,roughness:1});
function box(w,h,d,m,x,y,z,parent=scene){const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
function prepare(o){const remove=[];o.traverse(n=>{if(n.isCamera||n.isLight)remove.push(n);if(!n.isMesh)return;n.castShadow=true;n.receiveShadow=true;for(const m of Array.isArray(n.material)?n.material:[n.material]){if(!m)continue;tune(m.map);if(m.map)m.color?.set(0xffffff);if(/crown|corwn|grass|leaf|bush|dandelion/i.test(m.name+' '+n.name)){m.transparent=false;m.alphaTest=.42;m.side=T.DoubleSide;}m.needsUpdate=true;}});remove.forEach(n=>n.removeFromParent());return o;}
function fit(o,h,axis='y'){const wrapper=new T.Group(),inner=new T.Group(),pivot=new T.Group();pivot.add(o);inner.add(pivot);wrapper.add(inner);wrapper.updateMatrixWorld(true);
 let b=new T.Box3().setFromObject(pivot,true),size=b.getSize(V());if(axis==='bus'&&size.x>size.z){pivot.rotation.y=Math.PI/2;wrapper.updateMatrixWorld(true);b=new T.Box3().setFromObject(pivot,true);size=b.getSize(V());}
 if(!Number.isFinite(size.y)||size.y<.001)throw Error('Invalid map prop');const s=h/(axis==='bus'?Math.max(size.z,.001):size.y),c=b.getCenter(V());inner.scale.setScalar(s);inner.position.set(-c.x*s,-b.min.y*s,-c.z*s);wrapper.updateMatrixWorld(true);return wrapper;}
function place(o,x,z,yaw=0){o.position.set(x,height(x,z),z);o.rotation.y=yaw;scene.add(o);o.updateMatrixWorld(true);return o;}
function template(name,h){forest.updateMatrixWorld(true);let found;forest.traverse(n=>{if(n.isMesh&&n.name.trim().toLowerCase()===name.toLowerCase())found=n;});if(!found)return null;const c=found.clone();found.matrixWorld.decompose(c.position,c.quaternion,c.scale);return fit(prepare(c),h);}
function free(x,z,r=.32){return !colliders.some(c=>hitsCollider(c,x,z,r));}
function batch(t,points,shadow=false,isTree=false){if(!t||!points.length)return;t.updateMatrixWorld(true);const dummy=new T.Object3D();t.traverse(n=>{if(!n.isMesh)return;const g=n.geometry.clone().applyMatrix4(n.matrixWorld),m=new T.InstancedMesh(g,n.material,points.length);for(let i=0;i<points.length;i++){const [x,z,s,a]=points[i];dummy.position.set(x,height(x,z)-.02,z);dummy.rotation.set(0,a,0);dummy.scale.setScalar(s);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);}m.instanceMatrix.needsUpdate=true;m.castShadow=shadow;m.receiveShadow=true;m.computeBoundingSphere();scene.add(m);if(isTree)treeBatches.push({mesh:m,points});});}
const wood=mat(0x71624c,woodTex),bark=mat(0x56443a,woodTex),concrete=mat(0x818b87),metal=mat(0x47534f);
function log(x,z,yaw,length=1.25,r=.22){const g=new T.Group(),m=new T.Mesh(new T.CylinderGeometry(r*.94,r,length,9),bark);m.rotation.z=Math.PI/2;m.position.y=r;m.castShadow=true;m.receiveShadow=true;g.add(m);for(const xx of [-length/2,length/2]){const e=new T.Mesh(new T.CircleGeometry(r*.94,9),wood);e.rotation.y=xx>0?Math.PI/2:-Math.PI/2;e.position.set(xx,r,0);g.add(e);}return place(g,x,z,yaw);}
const seats=Array.from({length:8},(_,i)=>{const a=i*Math.PI/4+.16,x=camp.x+Math.sin(a)*3.25,z=camp.z+Math.cos(a)*3.25,yaw=a+Math.PI;log(x,z,a,1.35,.245);return {x,z,yaw};});
if(fireModel)try{place(fit(prepare(fireModel),.50),camp.x,camp.z);}catch(e){console.warn(e);}
if(!fireModel){for(let i=0;i<7;i++)log(camp.x+Math.sin(i*.9)*.3,camp.z+Math.cos(i*.9)*.3,i*1.1,.85,.085);const ash=new T.Mesh(new T.CircleGeometry(.7,12),mat(0x302927));ash.rotation.x=-Math.PI/2;ash.position.set(camp.x,height(camp.x,camp.z)+.012,camp.z);scene.add(ash);}
colliders.push({x:camp.x,z:camp.z,r:.65,top:height(camp.x,camp.z)+.45,surface:'wood'});
if(stopModel){const s=place(fit(prepare(stopModel),2.65),stop.x,stop.z);const b=new T.Box3().setFromObject(s);colliders.push({x0:b.min.x,x1:b.max.x,z0:b.max.z-.18,z1:b.max.z+.1,top:b.max.y,surface:'metal'});}
else{for(const x of [-2,2])box(.13,2.4,.13,metal,x,1.2,stop.z);box(4.4,.17,2.0,metal,0,2.4,stop.z);box(4.3,1.8,.12,concrete,0,1.05,stop.z+.95);}
for(const x of [-12,11]){const z=-2;box(2.3,.77,.48,concrete,x,height(x,z)+.385,z);colliders.push({x0:x-1.15,x1:x+1.15,z0:z-.24,z1:z+.24,top:height(x,z)+.77,surface:'concrete'});}
const signCanvas=document.createElement('canvas');signCanvas.width=128;signCanvas.height=64;const sc=signCanvas.getContext('2d');sc.fillStyle='#cec8a5';sc.fillRect(0,0,128,64);sc.fillStyle='#263c47';sc.fillRect(3,3,122,58);sc.fillStyle='#e3debf';sc.font='bold 14px monospace';sc.textAlign='center';sc.fillText('ОСТАНОВКА',64,21);sc.font='12px monospace';sc.fillText('ПОСЛЕДНИЙ',64,39);sc.fillText('РЕЙС  23:40',64,54);
const signTex=tune(new T.CanvasTexture(signCanvas));box(.09,2.6,.09,metal,3,1.3,12);box(1.05,.53,.06,mat(0xffffff,signTex),3,2.25,12);
interactions.push({x:0,z:11,radius:3,prompt:'F — расписание',message:'Последний рейс. Дождитесь автобуса.'});
const trees=['PSX_Tree1','PSX_Tree2','PSX_Tree3','PSX_Tree4'].map(n=>template(n,8)),treePoints=trees.map(()=>[]),shapes=trees.map(t=>collectWoodTriangles(T,t)),centers=[];
for(let i=0;i<3300&&centers.length<270;i++){const x=(rnd()-.5)*122,z=(rnd()-.5)*122;if(Math.hypot(x,z-camp.z)<13.4||Math.abs(z-road(x))<4.8||Math.hypot(x,z+16)<3||centers.some(p=>Math.hypot(x-p[0],z-p[1])<3.1))continue;const j=Math.floor(rnd()*trees.length);if(!trees[j])continue;const s=.72+rnd()*.65,a=rnd()*Math.PI*2;centers.push([x,z]);treePoints[j].push([x,z,s,a]);colliders.push(combatTreeCollider(shapes[j],x,z,s,a,height(x,z)-.02));}
trees.forEach((t,i)=>batch(t,treePoints[i],true,true));
const grassName=[];forest.traverse(n=>{if(n.isMesh&&/grass|dandelion/i.test(n.name))grassName.push(n.name);});
const grassTemplate=template(grassName[0]||'PSX_Grass',.47);
if(grassTemplate){const pts=[];for(let i=0;i<7000&&pts.length<2500;i++){const x=(rnd()-.5)*110,z=(rnd()-.5)*110;if(roadMask(x,z)>.1||campMask(x,z)>.75||!free(x,z,.1))continue;pts.push([x,z,.55+rnd()*.9,rnd()*6.28]);}batch(grassTemplate,pts);}
const mushroomSites=[];for(let i=0;i<22;i++){let x,z;for(let tries=0;tries<50;tries++){x=(rnd()-.5)*91;z=(rnd()-.5)*91;if(Math.hypot(x,z-camp.z)>12&&roadMask(x,z)<.02&&free(x,z,.4))break;}mushroomSites.push([x,z]);}
const imported=mushModels.filter(Boolean).map(g=>{const model=prepare(g.scene);model.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){if(m?.emissive){m.emissive.set(0xffffff);m.emissiveMap=emission;m.emissiveIntensity=.9;}}});return fit(model,.42);});
const mushroomPoints=imported.map(()=>[]);const fallback=[];
for(const [x,z] of mushroomSites)for(let k=0;k<8;k++){const a=rnd()*6.28,r=.25+rnd()*2.2,xx=x+Math.sin(a)*r,zz=z+Math.cos(a)*r;if(!free(xx,zz,.07)||roadMask(xx,zz)>.03)continue;const p=[xx,zz,.45+rnd()*1.25,a];if(imported.length)mushroomPoints[Math.floor(rnd()*imported.length)].push(p);else fallback.push(p);}
imported.forEach((m,i)=>batch(m,mushroomPoints[i]));
if(fallback.length){const cap=new T.InstancedMesh(new T.ConeGeometry(.15,.16,7),new T.MeshStandardMaterial({color:0x6593a3,emissive:0x31758e,emissiveIntensity:.75}),fallback.length),stem=new T.InstancedMesh(new T.CylinderGeometry(.032,.045,.22,5),mat(0x9ca49a),fallback.length),dummy=new T.Object3D();fallback.forEach(([x,z,s,a],i)=>{dummy.scale.setScalar(s);dummy.rotation.y=a;dummy.position.set(x,height(x,z)+.11*s,z);dummy.updateMatrix();stem.setMatrixAt(i,dummy.matrix);dummy.position.y+=.16*s;dummy.updateMatrix();cap.setMatrixAt(i,dummy.matrix);});scene.add(cap,stem);}
const bus=new T.Group();let loadedBus=false;
if(busModel)try{bus.add(fit(prepare(busModel),9.2,'bus'));loadedBus=true;}catch(e){console.warn('Bus geometry fallback',e);}
if(!loadedBus){const cream=mat(0xd0cec0),blue=mat(0x355b80),glass=new T.MeshStandardMaterial({color:0x274551,emissive:0x476c6f,emissiveIntensity:.18,roughness:.5}),rubber=mat(0x24292a);box(2.6,.6,9,blue,0,.8,0,bus);box(2.6,1.85,9,cream,0,2.02,0,bus);box(2.65,.13,9.1,blue,0,1.2,0,bus);for(const side of [-1,1])for(let i=0;i<6;i++)box(.035,.87,1.13,glass,side*1.31,2.17,-3.6+i*1.35,bus);box(2.25,1.05,.045,glass,0,2.2,4.52,bus);for(const x of [-1.25,1.25])for(const z of [-2.7,2.75]){const w=new T.Mesh(new T.CylinderGeometry(.47,.47,.30,12),rubber);w.rotation.z=Math.PI/2;w.position.set(x,.47,z);bus.add(w);}}
const headMat=new T.MeshBasicMaterial({color:0xffe6ae,toneMapped:false});for(const x of [-.9,.9])box(.4,.26,.06,headMat,x,1.03,4.65,bus);
const head=new T.SpotLight(0xffe5b6,95,32,.35,.55,2);head.position.set(0,1.15,4.7);head.target.position.set(0,.3,18);bus.add(head,head.target);bus.visible=false;scene.add(bus);
const effects=createLastBusEffects(T,{scene,camera,height,camp,fireAtlas,mushroomSites,rnd});
const incident=createIncident({camp,seats,boarding,hasPack,bus,road,height,effects});
const physics=createWorldData({id:'lastbus',revision:'incident-01',level,field,colliders});
export const world={THREE:T,scene,camera,renderer,level,height,free,colliders,terrain,treeBatches:splitStaticInstances(T,scene,treeBatches,42),sun,extraTextures,physics,localShadowRadius:36,interactions,incident,updateEnvironment:(dt,now)=>effects.update(dt,now)};
