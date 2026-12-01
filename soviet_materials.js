// Opt-in art direction for authored low-resolution maps. No material clones,
// texture rebakes, extra draw calls, per-instance uploads or geometry changes.
export function classifySovietMaterial(mesh,material,terrain,actorMeshes){
 if(!mesh?.isMesh||!material||material.transparent||material.isShaderMaterial||
  !(material.isMeshStandardMaterial||material.isMeshPhongMaterial||material.isMeshLambertMaterial||material.isMeshBasicMaterial))return null;
 if(actorMeshes.has(mesh)||mesh.isSkinnedMesh)return 'actor';
 if(mesh===terrain||mesh.geometry?.attributes?.trailWeight)return 'terrain';
 const image=material.map?.image;
 const name=[mesh.name,material.name,material.map?.name,image?.currentSrc||image?.src].filter(Boolean).join(' ');
 if(mesh.name==='ground-cover'||/grass|dandelion|lavender|reed|ground.?cover/i.test(name)&&mesh.isInstancedMesh)return 'grass';
 if(/crown|corwn|leaf|leaves|foliage|bush|ivy|treeleaf/i.test(name))return 'foliage';
 if(material.map)return 'surface';
 return null;
}
const priority={surface:0,foliage:1,grass:2,terrain:3,actor:4};
function format(n){return Number.isFinite(n)?n.toFixed(5):'0.0';}
export function patchSovietShader(shader,profile,{min=0,max=1,rim=false}={}){
 const marker='#include <color_fragment>';
 if(!shader.fragmentShader.includes(marker))return false;
 let albedo='';
 if(profile==='grass'||profile==='foliage'||profile==='terrain'){
  const amount=profile==='grass'?'.82':profile==='foliage'?'.62':'.48';
  albedo=`
  float tlsY=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
  float tlsGreen=smoothstep(.006,.13,diffuseColor.g-max(diffuseColor.r,diffuseColor.b));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(tlsY*.94,tlsY*.99,tlsY*.63),tlsGreen*${amount});
  `;
  if(profile==='grass'&&shader.vertexShader.includes('#include <begin_vertex>')&&shader.vertexShader.includes('#include <common>')&&shader.fragmentShader.includes('#include <common>')){
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 tlsPlant;').replace('#include <begin_vertex>',`#include <begin_vertex>
   tlsPlant=vec2(clamp((position.y-${format(min)})/${format(Math.max(max-min,.001))},0.0,1.0),.5);
   #ifdef USE_INSTANCING
    vec2 tlsSeed=instanceMatrix[3].xz;
    tlsPlant.y=fract(sin(dot(tlsSeed,vec2(12.9898,78.233)))*43758.5453);
   #endif
   `);
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 tlsPlant;');
   albedo+=`
   diffuseColor.rgb*=mix(.48,.78,smoothstep(0.0,.85,tlsPlant.x))*mix(.90,1.10,tlsPlant.y);
   `;
  }else albedo+=profile==='foliage'?'diffuseColor.rgb*=.79;':'diffuseColor.rgb*=.91;';
 }else if(profile==='surface'){
  albedo='float tlsY=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));diffuseColor.rgb=mix(vec3(tlsY),diffuseColor.rgb,.83)*.94;';
 }else if(profile==='actor'){
  albedo='float tlsY=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));diffuseColor.rgb=mix(vec3(tlsY),diffuseColor.rgb,.91);';
 }
 shader.fragmentShader=shader.fragmentShader.replace(marker,marker+'\n'+albedo);
 if(profile==='actor'&&rim&&shader.fragmentShader.includes('#include <opaque_fragment>')){
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
  float tlsRim=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),2.0);
  outgoingLight+=vec3(.58,.75,1.0)*diffuseColor.rgb*tlsRim*.085;
  #include <opaque_fragment>`);
 }
 return true;
}
export function createSovietMaterials(scene,terrain,actors=[]){
 const records=new Map(),actorMeshes=new Set(),bounds=new Map();
 for(const actor of actors)actor?.root?.traverse?.(o=>{if(o.isMesh)actorMeshes.add(o);});
 scene.traverse(mesh=>{
  if(!mesh.isMesh)return;
  for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
   const profile=classifySovietMaterial(mesh,material,terrain,actorMeshes);if(!profile)continue;
   let rec=records.get(material);
   if(!rec){
    rec={material,profile,hook:material.onBeforeCompile,key:material.customProgramCacheKey,
     ownHook:Object.hasOwn(material,'onBeforeCompile'),ownKey:Object.hasOwn(material,'customProgramCacheKey'),
     baseKey:material.customProgramCacheKey?.call(material)||'',min:Infinity,max:-Infinity};
    records.set(material,rec);
   }else if(priority[profile]>priority[rec.profile])rec.profile=profile;
   if(profile==='grass'&&mesh.geometry){
    const geometry=mesh.geometry;let box=bounds.get(geometry);
    if(!box){geometry.computeBoundingBox?.();box=geometry.boundingBox;if(box)bounds.set(geometry,box);}
    if(box){rec.min=Math.min(rec.min,box.min.y);rec.max=Math.max(rec.max,box.max.y);}
   }
  }
 });
 let enabled=false;
 function setEnabled(value){
  if(enabled===value)return;enabled=value;
  for(const rec of records.values()){
   const m=rec.material;
   if(value){
    const min=Number.isFinite(rec.min)?rec.min:0,max=Number.isFinite(rec.max)?rec.max:1;
    const rim=m.isMeshStandardMaterial||m.isMeshPhongMaterial;
    m.onBeforeCompile=function(shader,renderer){rec.hook?.call(this,shader,renderer);patchSovietShader(shader,rec.profile,{min,max,rim});};
    m.customProgramCacheKey=()=>rec.baseKey+'|tls-soviet-084:'+rec.profile+':'+format(min)+':'+format(max)+':'+Number(!!rim);
   }else{
    if(rec.ownHook)m.onBeforeCompile=rec.hook;else delete m.onBeforeCompile;
    if(rec.ownKey)m.customProgramCacheKey=rec.key;else delete m.customProgramCacheKey;
   }
   m.needsUpdate=true;
  }
 }
 return {setEnabled,dispose(){setEnabled(false);records.clear();bounds.clear();actorMeshes.clear();}};
}
