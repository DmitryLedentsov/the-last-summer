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
import {createLastBusEffects} from './lastbus_fx.js?v=092';
import {busTextureRole,applyDiffuseTexture} from './lastbus_materials.js?v=094';
import {createIncident} from './lastbus_incident.js?v=092';
import {LASTBUS,CAMP,STOP,BOARDING,BUS_EDGE,LANDMARKS,road,roadDistance,groundHeight,roadMask,campMask,trailMask,trailDistance,reserved,forestDensity,biome} from './lastbus_layout.js';
import {createSpatialGrid} from './spatial_grid.js';
import {solidPropCollider} from './prop_collision.js';
const level={...LASTBUS};
const scene=new T.Scene(),camera=new T.PerspectiveCamera(72,innerWidth/innerHeight,.08,290);
camera.rotation.order='YXZ';
const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1)*.8);renderer.setSize(innerWidth,innerHeight);
renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.33;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;document.body.prepend(renderer.domElement);
scene.background=new T.Color(0x132338);scene.fog=new T.FogExp2(0x26374d,.0115);
scene.add(new T.HemisphereLight(0x91b6de,0x77705a,1.32));
const sun=new T.DirectionalLight(0xb4caff,1.55);sun.position.set(-43,47,-25);sun.castShadow=true;
Object.assign(sun.shadow.camera,{left:-36,right:36,top:36,bottom:-36,near:1,far:150});
sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0002;sun.shadow.normalBias=.035;scene.add(sun);
const url=p=>new URL('./assets/'+p,import.meta.url).href,base='survival/lastbus/';
const hasPack=await fetch(url(base+'pack.json')).then(r=>r.ok?r.json():null).then(m=>m?.version===1).catch(()=>false);
const manager=new T.LoadingManager(),paths=new Map();
for(const n of ['PSX_Bark2_128px.png','PSX_Bark3_128px.png','PSX_Bark5_128px.png','PSX_Bark6_128px.png','PSX_Bolder_128px.png','PSX_Dandelion_64px.png','PSX_Grass_128px.png','PSX_PINECone_64px.png','PSX_TreeCrown1_128px.png','PSX_TreeCrown2_128px.png','PSX_TreeCrown3_Tex_128px.png','PSX_TreeCrown4_Tex_128px.png','PSX_TreeEnd_64px.png','PSX_TreeInside_128px.png'])paths.set(n.toLowerCase(),'curated/forest/textures/'+n);
for(let i=2;i<=7;i++)paths.set(i+'r.png','curated/street/'+i+'R.png');for(let i=1;i<=6;i++)paths.set(i+'h.png','curated/houses/'+i+'h.png');
for(const n of ['dirt.JPG','grass.jpg','ivy.JPG','leaf.JPG','rock.jpg','stone.JPG','stonebuild.JPG','stonewall.JPG','treeleaf.jpg','wood.JPG','woodplank.JPG'])paths.set(n.toLowerCase(),'curated/nature/'+n);
for(const [folder,names] of [['bus',['bus_basecolor.png','nambus_wheel_basecolor.png','nambus_opacity.png','nambus_basecolor_original.png']],['campfire',['Ash.png','Log.png']]])for(const n of names)paths.set(n.toLowerCase(),base+folder+'/'+n);
paths.set('untitled.001.png',base+'bus/nambus_wheel_basecolor.png');
manager.setURLModifier(p=>{if(/^(blob:|data:)/.test(p))return p;let n=p.split(/[\\/]/).pop();try{n=decodeURIComponent(n);}catch{}return paths.has(n.toLowerCase())?url(paths.get(n.toLowerCase())):p;});
const tx=new T.TextureLoader(manager),fbx=new FBXLoader(manager),gltf=new GLTFLoader(manager);
async function load(path,loader){try{return await loader.loadAsync(url(path));}catch(e){console.warn('Last Bus asset unavailable',path,e);return null;}}
function tune(t){if(t){t.colorSpace=T.SRGBColorSpace;t.magFilter=T.NearestFilter;t.minFilter=T.NearestMipmapLinearFilter;t.anisotropy=2;}return t;}
const ground=n=>'curated/ground/PSX_Seamless_'+n+'_128px.png';
const [sky,grass,earth,gravel,forest,stopModel,woodTex,fireModel,busModel,fireAtlas,emission,nature,garage,wall,utility,short,clover,woods,dry,stoneTex,busBodyMap,busWheelMap,...mushModels]=await Promise.all([
 load('curated/sky/PSX_NIGHTSKY.hdr',new RGBELoader(manager)),load(ground('WildForestGrass'),tx),load(ground('ForestEarthGround'),tx),load(ground('ForestGravel_Ground'),tx),load('curated/forest/forest_collection.fbx',fbx),load('curated/street/busstop.fbx',fbx),load('curated/nature/woodplank.JPG',tx),
 hasPack?load(base+'campfire/Campfire.fbx',fbx):null,hasPack?load(base+'bus/bus.fbx',fbx):null,hasPack?load(base+'campfire/fire.png',tx):null,hasPack?load(base+'mushrooms/GMushroom_EmissionColor.png',tx):null,
 load('curated/nature/nature_collection.fbx',fbx),load('curated/street/garage01.fbx',fbx),load('curated/street/wall.fbx',fbx),load('curated/street/electricbox01.fbx',fbx),...['ShortForestGrass','WildForestClover','ForestWildGround','ForestDryGround'].map(n=>load(ground(n),tx)),load('curated/nature/stone.JPG',tx),hasPack?load(base+'bus/bus_basecolor.png',tx):null,hasPack?load(base+'bus/nambus_wheel_basecolor.png',tx):null,
 ...['01','03','05','08'].map(n=>hasPack?load(base+'mushrooms/Mushroom_'+n+'.glb',gltf):null)]);
if(!grass||!earth||!gravel||!forest)throw Error('Last Bus: required forest/terrain assets missing');
if(sky){sky.mapping=T.EquirectangularReflectionMapping;scene.background=sky;scene.backgroundIntensity=.85;}
for(const t of [grass,earth,gravel,short,clover,woods,dry,stoneTex]){if(!t)continue;tune(t);t.wrapS=t.wrapT=T.RepeatWrapping;}
tune(woodTex);tune(emission);
const camp=CAMP,stop=STOP,boarding=BOARDING;
const field=createHeightfield({size:level.size,segments:240,height:groundHeight}),height=field.sample;
const geometry=buildTerrainGeometry(T,field,trailMask);
const p=geometry.getAttribute('position'),rm=new Float32Array(p.count),colors=new Float32Array(p.count*3),biomes=new Float32Array(p.count*4);
for(let i=0;i<p.count;i++){
 const x=p.getX(i),z=p.getZ(i),y=p.getY(i),slope=Math.hypot(height(x+.65,z)-height(x-.65,z),height(x,z+.65)-height(x,z-.65))/1.3;
 const k=.85+.12*Math.sin(x*.17+Math.sin(z*.11)*2)+.04*Math.sin(z*.37+x*.29);rm[i]=roadMask(x,z);colors.set([k,k,k],i*3);biomes.set(biome(x,z,y,slope),i*4);
}
geometry.setAttribute('roadWeight',new T.BufferAttribute(rm,1));geometry.setAttribute('color',new T.BufferAttribute(colors,3));geometry.setAttribute('biomeWeights',new T.BufferAttribute(biomes,4));
function asphaltTexture(){
 const cv=document.createElement('canvas');cv.width=cv.height=256;const ctx=cv.getContext('2d'),rand=seededRandom(819),im=ctx.createImageData(256,256);
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){const i=(y*256+x)*4,v=86+rand()*43+7*Math.sin(x*.043+y*.027);im.data[i]=v;im.data[i+1]=v;im.data[i+2]=v-4;im.data[i+3]=255;}ctx.putImageData(im,0,0);
 for(let j=0;j<7;j++){let x=rand()*256,y=rand()*256;ctx.beginPath();ctx.moveTo(x,y);for(let k=0;k<12;k++){x+=rand()*23-11;y+=rand()*20-5;ctx.lineTo(x,y);}ctx.strokeStyle='rgba(28,32,31,.65)';ctx.lineWidth=.65+rand()*1.1;ctx.stroke();}
 const tex=tune(new T.CanvasTexture(cv));tex.wrapS=tex.wrapT=T.RepeatWrapping;return tex;
}
const asphalt=asphaltTexture(),terrainMat=new T.MeshStandardMaterial({map:grass,roughness:1,vertexColors:true});
terrainMat.onBeforeCompile=s=>{
 s.uniforms.trailMap={value:earth};s.uniforms.roadMap={value:asphalt};s.uniforms.gravelMap={value:gravel};
 for(const [i,name] of ['shortMap','cloverMap','woodsMap','dryMap'].entries())s.uniforms[name]={value:[short,clover,woods,dry][i]||grass};
 s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float trailWeight; attribute float roadWeight; attribute vec4 biomeWeights; varying float vTrail; varying float vRoad; varying vec4 vBiome;').replace('#include <begin_vertex>','#include <begin_vertex>\nvTrail=trailWeight;vRoad=roadWeight;vBiome=biomeWeights;');
 s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D trailMap,roadMap,gravelMap,shortMap,cloverMap,woodsMap,dryMap; varying float vTrail,vRoad; varying vec4 vBiome;').replace('#include <map_fragment>', 
 'vec4 g=texture2D(map,vMapUv);g=mix(g,texture2D(shortMap,vMapUv),vBiome.x);g=mix(g,texture2D(cloverMap,vMapUv),vBiome.y);g=mix(g,texture2D(woodsMap,vMapUv),vBiome.z);g=mix(g,texture2D(dryMap,vMapUv),vBiome.w);g=mix(g,texture2D(trailMap,vMapUv),vTrail);g=mix(g,texture2D(gravelMap,vMapUv),smoothstep(0.,.48,vRoad));g=mix(g,texture2D(roadMap,vMapUv*.27),smoothstep(.25,1.,vRoad));diffuseColor*=g;');
};
const terrain=new T.Mesh(geometry,terrainMat);terrain.receiveShadow=true;scene.add(terrain);
const rnd=seededRandom(81221),colliders=[],treeBatches=[],interactions=[],extraTextures=[grass,earth,gravel,woodTex,emission,short,clover,woods,dry,stoneTex,asphalt].filter(Boolean);
const placementGrid=createSpatialGrid(5,1.3);function addCollider(c){colliders.push(c);placementGrid.insert(c);return c;}
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),mat=(color,map=null)=>new T.MeshStandardMaterial({color,map,roughness:1});
function box(w,h,d,m,x,y,z,parent=scene){const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
function prepare(o){const remove=[];o.traverse(n=>{if(n.isCamera||n.isLight)remove.push(n);if(!n.isMesh)return;n.castShadow=true;n.receiveShadow=true;for(const m of Array.isArray(n.material)?n.material:[n.material]){if(!m)continue;tune(m.map);if(m.map)m.color?.set(0xffffff);if(/crown|corwn|grass|leaf|bush|dandelion/i.test(m.name+' '+n.name)){m.transparent=false;m.alphaTest=.42;m.side=T.DoubleSide;}m.needsUpdate=true;}});remove.forEach(n=>n.removeFromParent());return o;}
function fit(o,h,axis='y'){const wrapper=new T.Group(),inner=new T.Group(),pivot=new T.Group();pivot.add(o);inner.add(pivot);wrapper.add(inner);wrapper.updateMatrixWorld(true);
 let b=new T.Box3().setFromObject(pivot,true),size=b.getSize(V());if(axis==='bus'&&size.x>size.z){pivot.rotation.y=Math.PI/2;wrapper.updateMatrixWorld(true);b=new T.Box3().setFromObject(pivot,true);size=b.getSize(V());}
 if(!Number.isFinite(size.y)||size.y<.001)throw Error('Invalid map prop');const s=h/(axis==='bus'?Math.max(size.z,.001):size.y),c=b.getCenter(V());inner.scale.setScalar(s);inner.position.set(-c.x*s,-b.min.y*s,-c.z*s);wrapper.updateMatrixWorld(true);return wrapper;}
function place(o,x,z,yaw=0){o.position.set(x,height(x,z),z);o.rotation.y=yaw;scene.add(o);o.updateMatrixWorld(true);return o;}
function template(name,h,collection=forest){if(!collection)return null;collection.updateMatrixWorld(true);let found;collection.traverse(n=>{if(n.isMesh&&n.name.trim().toLowerCase()===name.toLowerCase())found=n;});if(!found)return null;const c=found.clone();found.matrixWorld.decompose(c.position,c.quaternion,c.scale);return fit(prepare(c),h);}
function free(x,z,r=.32){return !placementGrid.at(x,z).some(c=>hitsCollider(c,x,z,r));}
function batch(t,points,shadow=false,isTree=false){if(!t||!points.length)return;t.updateMatrixWorld(true);const dummy=new T.Object3D();t.traverse(n=>{if(!n.isMesh)return;const g=n.geometry.clone().applyMatrix4(n.matrixWorld),m=new T.InstancedMesh(g,n.material,points.length);for(let i=0;i<points.length;i++){const [x,z,s,a]=points[i];dummy.position.set(x,height(x,z)-.02,z);dummy.rotation.set(0,a,0);dummy.scale.setScalar(s);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);}m.instanceMatrix.needsUpdate=true;m.castShadow=shadow;m.receiveShadow=true;m.computeBoundingSphere();scene.add(m);if(isTree)treeBatches.push({mesh:m,points});});}
const wood=mat(0x9d8a6c,woodTex),bark=mat(0x69543e,woodTex),concrete=mat(0x979e99,stoneTex),metal=mat(0x59645f),rust=mat(0x826550),dark=mat(0x353c3b);
function log(x,z,yaw,length=1.25,r=.22){const g=new T.Group(),m=new T.Mesh(new T.CylinderGeometry(r*.94,r,length,9),bark);m.rotation.z=Math.PI/2;m.position.y=r;m.castShadow=true;m.receiveShadow=true;g.add(m);for(const xx of [-length/2,length/2]){const e=new T.Mesh(new T.CircleGeometry(r*.94,9),wood);e.rotation.y=xx>0?Math.PI/2:-Math.PI/2;e.position.set(xx,r,0);g.add(e);}return place(g,x,z,yaw);}
const seats=Array.from({length:8},(_,i)=>{const a=i*Math.PI/4+.16,x=camp.x+Math.sin(a)*3.25,z=camp.z+Math.cos(a)*3.25,yaw=a+Math.PI;log(x,z,a,1.35,.245);return {x,z,yaw};});
if(fireModel)try{place(fit(prepare(fireModel),.50),camp.x,camp.z);}catch(e){console.warn(e);}
if(!fireModel){for(let i=0;i<7;i++)log(camp.x+Math.sin(i*.9)*.3,camp.z+Math.cos(i*.9)*.3,i*1.1,.85,.085);const ash=new T.Mesh(new T.CircleGeometry(.7,12),mat(0x302927));ash.rotation.x=-Math.PI/2;ash.position.set(camp.x,height(camp.x,camp.z)+.012,camp.z);scene.add(ash);}
addCollider({x:camp.x,z:camp.z,r:.65,top:height(camp.x,camp.z)+.45,surface:'wood'});
if(stopModel){const s=place(fit(prepare(stopModel),2.65),stop.x,stop.z);const b=new T.Box3().setFromObject(s);addCollider({x0:b.min.x,x1:b.max.x,z0:b.max.z-.18,z1:b.max.z+.1,top:b.max.y,surface:'metal'});}
else{const y=height(stop.x,stop.z);for(const x of [-2,2])box(.13,2.4,.13,metal,x,y+1.2,stop.z);box(4.4,.17,2.0,metal,0,y+2.4,stop.z);box(4.3,1.8,.12,concrete,0,y+1.05,stop.z+.95);}
for(const x of [-12,11]){const z=-2;box(2.3,.77,.48,concrete,x,height(x,z)+.385,z);addCollider({x0:x-1.15,x1:x+1.15,z0:z-.24,z1:z+.24,top:height(x,z)+.77,surface:'concrete'});}
const signCanvas=document.createElement('canvas');signCanvas.width=128;signCanvas.height=64;const sc=signCanvas.getContext('2d');sc.fillStyle='#cec8a5';sc.fillRect(0,0,128,64);sc.fillStyle='#263c47';sc.fillRect(3,3,122,58);sc.fillStyle='#e3debf';sc.font='bold 14px monospace';sc.textAlign='center';sc.fillText('ОСТАНОВКА',64,21);sc.font='12px monospace';sc.fillText('ПОСЛЕДНИЙ',64,39);sc.fillText('РЕЙС  23:40',64,54);
const signTex=tune(new T.CanvasTexture(signCanvas));box(.09,2.6,.09,metal,3,height(3,12)+1.3,12);box(1.05,.53,.06,mat(0xffffff,signTex),3,height(3,12)+2.25,12);
interactions.push({x:0,z:11,radius:3,prompt:'F — расписание',message:'Последний рейс. Дождитесь автобуса.'});
// Distinct places, not a featureless clearing: a service shed, ridge lookout,
// abandoned garages and a low mushroom grove linked by narrow dirt paths.
function aabb(o,pad=.06,surface='concrete'){const b=new T.Box3().setFromObject(o,true);return addCollider({x0:b.min.x-pad,x1:b.max.x+pad,z0:b.min.z-pad,z1:b.max.z+pad,top:b.max.y,surface});}
function solid(w,h,d,m,x,z,y=0){const o=box(w,h,d,m,x,height(x,z)+y+h/2,z);aabb(o,.02);return o;}
function prop(src,x,z,h,yaw=0){if(!src)return null;const o=place(fit(prepare(src.clone(true)),h),x,z,yaw);aabb(o,.04,'metal');return o;}
function beam(a,b,r,m,parent=scene){const d=b.clone().sub(a),o=new T.Mesh(new T.CylinderGeometry(r,r,d.length(),6),m);o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
const haloCanvas=document.createElement('canvas');haloCanvas.width=haloCanvas.height=64;const hc=haloCanvas.getContext('2d'),hg=hc.createRadialGradient(32,32,0,32,32,31);hg.addColorStop(0,'rgba(255,255,255,.82)');hg.addColorStop(.14,'rgba(255,255,255,.30)');hg.addColorStop(.48,'rgba(255,255,255,.075)');hg.addColorStop(1,'rgba(255,255,255,0)');hc.fillStyle=hg;hc.fillRect(0,0,64,64);const haloTex=new T.CanvasTexture(haloCanvas);haloTex.generateMipmaps=false;haloTex.minFilter=T.LinearFilter;
function halo(x,y,z,color,size,opacity=.7){const s=new T.Sprite(new T.SpriteMaterial({map:haloTex,color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));s.position.set(x,y,z);s.scale.set(size,size,1);scene.add(s);return s;}
function lamp(x,z,y,color,intensity=33,distance=14){const h=height(x,z)+y,l=new T.PointLight(color,intensity,distance,2);l.position.set(x,h,z);scene.add(l);halo(x,h,z,color,2.25,.68);return l;}
function pole(x,z,yaw=0,lit=true){const y=height(x,z),g=new T.Group();box(.12,5.2,.12,concrete,0,2.6,0,g);box(.85,.08,.08,metal,.38,5.05,0,g);box(.29,.12,.19,dark,.78,5,0,g);if(lit)box(.22,.045,.15,new T.MeshBasicMaterial({color:0xffe1ad,toneMapped:false}),.78,4.92,0,g);place(g,x,z,yaw);addCollider({x,z,r:.10,top:y+5.2,surface:'concrete'});if(lit)lamp(x+Math.cos(yaw)*.78,z-Math.sin(yaw)*.78,4.9,0xffcb87,59,19);return V(x,y+5.12,z);}
const cable=[];for(const x of [-82,-55,-28,3,33,63,91]){const z=road(x)+5.6;cable.push(pole(x,z,0,x===3||x===-55||x===63));}
for(let i=1;i<cable.length;i++){const a=cable[i-1],b=cable[i];let old=a;for(let j=1;j<=7;j++){const t=j/7,p=a.clone().lerp(b,t);p.y-=1.25*Math.sin(t*Math.PI);beam(old,p,.013,dark);old=p;}}
const shed=LANDMARKS[0];solid(5.8,2.9,4.4,concrete,shed.x,shed.z);box(6.2,.22,4.8,metal,shed.x,height(shed.x,shed.z)+3.0,shed.z);box(1.2,2.1,.07,dark,shed.x-.9,height(shed.x,shed.z)+1.05,shed.z+2.24);
box(1.5,.7,.07,new T.MeshBasicMaterial({color:0xddad72,toneMapped:false}),shed.x+1.1,height(shed.x,shed.z)+1.8,shed.z+2.25);lamp(shed.x+1.1,shed.z+2.8,1.9,0xf5b16b,26,12);
prop(utility,shed.x+4,shed.z+1,1.25);
interactions.push({x:shed.x,z:shed.z+3,radius:3,prompt:'F — осмотреть',message:'Теплопункт. Окно ещё светится, но внутри никого.'});
const lookout=LANDMARKS[1],ly=height(lookout.x,lookout.z),tower=new T.Group();
for(const x of [-1.6,1.6])for(const z of [-1.6,1.6])beam(V(x,0,z),V(x*.7,7.6,z*.7),.09,metal,tower);
for(let h=1.2;h<7;h+=1.55)for(const z of [-1.3,1.3])beam(V(-1.5,h,z),V(1.5,h+1.4,z),.045,rust,tower);
box(3.2,.2,3.2,wood,0,5.6,0,tower);box(3.6,.18,3.6,metal,0,7.8,0,tower);
box(2.5,1.6,.12,wood,0,6.6,-1.28,tower);box(.12,1.6,2.5,wood,-1.28,6.6,0,tower);place(tower,lookout.x,lookout.z);aabb(tower);
const signal=new T.Mesh(new T.SphereGeometry(.09,8,6),new T.MeshBasicMaterial({color:0xe98761,toneMapped:false}));signal.position.set(lookout.x,ly+8.05,lookout.z);scene.add(signal);halo(lookout.x,ly+8.05,lookout.z,0xe9784d,1.4,.66);
interactions.push({x:lookout.x,z:lookout.z+3.1,radius:4,prompt:'F — наблюдательный пост',message:'Внизу, между деревьями, горит наш костёр.'});
const gsite=LANDMARKS[2];for(let i=0;i<3;i++){const x=gsite.x+(i-1)*4.2;if(!prop(garage,x,gsite.z,2.8,Math.PI))solid(3.8,2.6,4.6,metal,x,gsite.z);}
for(const x of [gsite.x-7,gsite.x+7]){if(!prop(wall,x,gsite.z+4,1.6,Math.PI/2))solid(3.2,1.3,.24,concrete,x,gsite.z+4);}
interactions.push({x:gsite.x,z:gsite.z+5,radius:4,prompt:'F — гаражи',message:'Ржавые ворота закрыты. На дороге — следы шин.'});
const saddle=LANDMARKS[4];for(const [dx,dz] of [[-3,-2],[3,1]])solid(2.8,.9,.42,concrete,saddle.x+dx,saddle.z+dz);
interactions.push({x:saddle.x,z:saddle.z,radius:4,prompt:'F — осмотреть перевал',message:'Вдалеке за деревьями виднеется дорога.'});
// Camp details: scattered field equipment and a broken fence, leaving clear
// routes in and out. Seats are still the only social interaction anchors.
for(const [x,z,a] of [[-6.8,-11,.1],[6.9,-12,.2],[-7.4,-5,.9]]){const g=new T.Group();box(.85,.47,.55,wood,0,.235,0,g);for(const dx of [-.30,.30])box(.08,.49,.59,metal,dx,.25,0,g);place(g,x,z,a);aabb(g,.02,'wood');}
for(const [x,z,a] of [[-10,-9,0],[-10,-13,.25],[9,-14,.2],[11,-17,.45]]){const g=new T.Group();for(const d of [-1.2,1.2])box(.14,1.0,.13,wood,d,.5,0,g);box(2.5,.12,.12,wood,0,.73,0,g);place(g,x,z,a);for(const d of [-1.2,1.2]){const w=g.localToWorld(V(d,0,0));addCollider({x:w.x,z:w.z,r:.10,top:w.y+1,surface:'wood'});}}
const trees=['PSX_Tree1','PSX_Tree2','PSX_Tree3','PSX_Tree4'].map(n=>template(n,8)),treePoints=trees.map(()=>[]),shapes=trees.map(t=>collectWoodTriangles(T,t)),centers=[];
const treeGrid=createSpatialGrid(4,1);
for(let i=0;i<16000&&centers.length<1020;i++){
 const x=(rnd()-.5)*234,z=(rnd()-.5)*234,d=forestDensity(x,z);
 if(reserved(x,z)||Math.hypot(x-level.spawn[0],z-level.spawn[1])<2.8||rnd()>d||!free(x,z,.65)||treeGrid.at(x,z).some(p=>Math.hypot(x-p.x,z-p.z)<2.7))continue;
 const j=Math.floor(rnd()*trees.length);if(!trees[j])continue;const s=.62+rnd()*.98,a=rnd()*Math.PI*2;centers.push([x,z]);treeGrid.insert({x,z,r:2.7});treePoints[j].push([x,z,s,a]);addCollider(combatTreeCollider(shapes[j],x,z,s,a,height(x,z)-.02));
}
trees.forEach((t,i)=>batch(t,treePoints[i],true,true));
const rock=template('PSX_Rock',.85),bush=template('Bush',.85,nature);
for(const [t,count,lo,hi,kind] of [[rock,330,.7,2.6,'rock'],[bush,420,.65,1.55,'bush']]){
 if(!t)continue;const pts=[],shapes=kind==='rock'?collectWoodTriangles(T,t):null;
 for(let i=0;i<count*8&&pts.length<count;i++){const x=(rnd()-.5)*211,z=(rnd()-.5)*211;if(reserved(x,z)||!free(x,z,.55))continue;const s=lo+(hi-lo)*rnd()**1.7,a=rnd()*6.28,point=[x,z,s,a];pts.push(point);if(kind==='rock'&&s>1.3){const c=solidPropCollider(shapes,point,height(x,z)-.02,'stone');if(c)addCollider(c);}}
 batch(t,pts,kind==='rock');
}
const vegetation=createVegetationSystem(T,scene,height,{chunkSize:20}),plantRandom=seededRandom(99181);
const grassTemplate=template('PSX_Grass',.47);
for(const [t,count,lo,hi,kind] of [[grassTemplate,22000,.50,1.55,'grass'],[template('Grass',.38,nature),7500,.55,1.4,'grass'],[template('PSX_Reed',.8),2900,.6,1.3,'reed'],[template('PSX_Dandelion',.32),1600,.6,1.25,'flower'],[template('PSX_Lavender',.62),1200,.6,1.4,'flower']]){
 if(!t)continue;const pts=[];for(let i=0;i<count*5&&pts.length<count;i++){
  const x=(plantRandom()-.5)*217,z=(plantRandom()-.5)*217,y=height(x,z);
  if(roadMask(x,z)>.05||trailMask(x,z)>.48||!free(x,z,.09)||Math.hypot(height(x+.65,z)-height(x-.65,z),height(x,z+.65)-height(x,z-.65))>1.5)continue;
  const wet=biome(x,z,y,0)[1];if(plantRandom()>(kind==='reed'?.06+wet*.9:kind==='flower'?.27+.3*(1-forestDensity(x,z)):.48+.52*forestDensity(x,z)))continue;
  pts.push([x,z,lo+(hi-lo)*plantRandom()**1.5,plantRandom()*6.28]);
 }vegetation.add(t,pts);
}
const mushroomSites=[[39,37],[33,33],[43,41],[47,34],[37,47],[26,30],[-12,-17],[11,-18],[-18,-9],[15,-4],[-28,-28],[-36,-35],[26,-34],[42,-50],[-50,45],[-64,25],[57,54],[60,28]];
for(let i=0;i<22;i++){let x,z;for(let tries=0;tries<50;tries++){x=(rnd()-.5)*186;z=(rnd()-.5)*186;if(Math.hypot(x,z-camp.z)>10&&roadMask(x,z)<.02&&free(x,z,.4))break;}mushroomSites.push([x,z]);}
const imported=mushModels.filter(Boolean).map(g=>{const model=prepare(g.scene);model.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){if(m?.emissive){m.emissive.set(0xffffff);if(emission){emission.flipY=false;emission.needsUpdate=true;m.emissiveMap=emission;}m.emissiveIntensity=.72;}}});return fit(model,.42);});
const mushroomPoints=imported.map(()=>[]);const fallback=[];
for(const [x,z] of mushroomSites)for(let k=0;k<8;k++){const a=rnd()*6.28,r=.25+rnd()*2.2,xx=x+Math.sin(a)*r,zz=z+Math.cos(a)*r;if(!free(xx,zz,.07)||roadMask(xx,zz)>.03)continue;const p=[xx,zz,.45+rnd()*1.25,a];if(imported.length)mushroomPoints[Math.floor(rnd()*imported.length)].push(p);else fallback.push(p);}
imported.forEach((m,i)=>batch(m,mushroomPoints[i]));
if(fallback.length){const cap=new T.InstancedMesh(new T.ConeGeometry(.15,.16,7),new T.MeshStandardMaterial({color:0x6593a3,emissive:0x31758e,emissiveIntensity:.75}),fallback.length),stem=new T.InstancedMesh(new T.CylinderGeometry(.032,.045,.22,5),mat(0x9ca49a),fallback.length),dummy=new T.Object3D();fallback.forEach(([x,z,s,a],i)=>{dummy.scale.setScalar(s);dummy.rotation.y=a;dummy.position.set(x,height(x,z)+.11*s,z);dummy.updateMatrix();stem.setMatrixAt(i,dummy.matrix);dummy.position.y+=.16*s;dummy.updateMatrix();cap.setMatrixAt(i,dummy.matrix);});scene.add(cap,stem);}
const bus=new T.Group();let loadedBus=false;
if(busModel)try{
 // The original Bus mesh has a material but no DiffuseColor texture
 // connection in its FBX. Its wheel texture uses Untitled.001.png.
 if(!busBodyMap||!busWheelMap)throw Error('Missing original bus texture');
 const maps={body:tune(busBodyMap),wheel:tune(busWheelMap)},counts={body:0,wheel:0};
 busModel.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){
  const role=busTextureRole(o.name,m?.name);if(role&&applyDiffuseTexture(m,maps[role]))counts[role]++;
 }});
 if(!counts.body||!counts.wheel)throw Error('Could not bind original bus body/wheel textures');
 bus.add(fit(prepare(busModel),9.2,'bus'));loadedBus=true;
 console.info('Last Bus original texture bindings',counts);
}catch(e){console.warn('Bus geometry fallback',e);}
if(!loadedBus){const cream=mat(0xd0cec0),blue=mat(0x355b80),glass=new T.MeshStandardMaterial({color:0x274551,emissive:0x476c6f,emissiveIntensity:.18,roughness:.5}),rubber=mat(0x24292a);box(2.6,.6,9,blue,0,.8,0,bus);box(2.6,1.85,9,cream,0,2.02,0,bus);box(2.65,.13,9.1,blue,0,1.2,0,bus);for(const side of [-1,1])for(let i=0;i<6;i++)box(.035,.87,1.13,glass,side*1.31,2.17,-3.6+i*1.35,bus);box(2.25,1.05,.045,glass,0,2.2,4.52,bus);for(const x of [-1.25,1.25])for(const z of [-2.7,2.75]){const w=new T.Mesh(new T.CylinderGeometry(.47,.47,.30,12),rubber);w.rotation.z=Math.PI/2;w.position.set(x,.47,z);bus.add(w);}}
const headMat=new T.MeshBasicMaterial({color:0xffe6ae,toneMapped:false});for(const x of [-.9,.9])box(.4,.26,.06,headMat,x,1.03,4.65,bus);
const head=new T.SpotLight(0xffe5b6,95,32,.35,.55,2);head.position.set(0,1.15,4.7);head.target.position.set(0,.3,18);bus.add(head,head.target);bus.visible=false;scene.add(bus);
const grove=LANDMARKS[3];lamp(grove.x-2,grove.z+1,.75,0x4ab7c9,7,9);lamp(grove.x+4,grove.z+4,.65,0x7569d7,6,8);halo(grove.x, height(grove.x,grove.z)+.48,grove.z,0x489eaa,3.4,.20);
interactions.push({x:grove.x,z:grove.z,radius:4,prompt:'F — осмотреть грибы',message:'Светятся прямо под ногами. Здесь не слышно дороги.'});
const effects=createLastBusEffects(T,{scene,camera,height,camp,fireAtlas,mushroomSites,rnd,mistSites:[[35,39,12],[48,49,10],[-33,56,11],[-20,-76,12],[7,44,10]]});
const incident=createIncident({camp,seats,boarding,hasPack,bus,road,height,effects,busEdge:BUS_EDGE});
if(!free(...level.spawn,.48))throw Error('Last Bus spawn obstructed');
const physics=createWorldData({id:'lastbus',revision:'incident-02',level,field,colliders});
export const world={THREE:T,scene,camera,renderer,level,height,free,colliders,terrain,treeBatches:splitStaticInstances(T,scene,treeBatches,40),sun,extraTextures,vegetation,physics,localShadowRadius:36,interactions,incident,updateEnvironment:(dt,now)=>effects.update(dt,now)};
