// Height-from-albedo bump approximation: preserve original texture and lighting.
// No generated texture, no new draw calls, no modification to collision or geometry.
export function isReliefSurface(mesh,material,terrain,actors){
 if(!mesh?.isMesh||mesh.isSkinnedMesh||actors.has(mesh)||!material?.map||material.transparent||material.alphaTest>0||material.bumpMap||material.normalMap)return false;
 if(!(material.isMeshStandardMaterial||material.isMeshPhongMaterial||material.isMeshLambertMaterial))return false;
 const image=material.map.image;
 const name=[mesh.name,material.name,material.map.name,image?.currentSrc||image?.src].filter(Boolean).join(' ');
 if(/ground.cover|grass|leaf|leaves|crown|corwn|foliage|bush|ivy|water|reed|flower|dandelion|lavender|sky|glass|sign|label|hazmat|body|weapon/i.test(name)&&mesh!==terrain&&!mesh.geometry?.attributes?.trailWeight)return false;
 return true;
}
export function patchReliefShader(shader,strength){
 const color='#include <color_fragment>',normal='#include <normal_fragment_maps>';
 if(!shader.fragmentShader.includes(color)||!shader.fragmentShader.includes(normal))return false;
 const amount=Math.max(0,Math.min(.1,strength)).toFixed(4);
 shader.fragmentShader=shader.fragmentShader.replace(color,color+`
 // Albedo is already linearized and includes the terrain's original blended textures.
 float tlsHeight=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
 vec2 tlsDH=vec2(dFdx(tlsHeight),dFdy(tlsHeight));
 `).replace(normal,normal+`
 // Surface gradient in view space (Mikkelsen-style derivative bump mapping).
 vec3 tlsDx=dFdx(-vViewPosition),tlsDy=dFdy(-vViewPosition);
 vec3 tlsR1=cross(tlsDy,normal),tlsR2=cross(normal,tlsDx);
 float tlsDet=dot(tlsDx,tlsR1);
 float tlsFade=1.0-smoothstep(12.0,42.0,length(vViewPosition));
 vec3 tlsGrad=sign(tlsDet)*(tlsDH.x*tlsR1+tlsDH.y*tlsR2)/max(abs(tlsDet),1e-8);
 tlsGrad*=${amount}*tlsFade;
 tlsGrad*=min(1.0,.48/max(length(tlsGrad),.0001));
 normal=normalize(normal-tlsGrad);
 `);
 return true;
}
export function createReliefMaterials(scene,terrain,actors=[]){
 let enabled=false,records=null;
 function collect(){
  const actorMeshes=new Set(),selected=new Map(),excluded=new Set();
  for(const a of actors)a?.root?.traverse?.(o=>{if(o.isMesh)actorMeshes.add(o);});
  scene.traverse(mesh=>{
   if(!mesh.isMesh)return;
   for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
    if(!material)continue;
    if(!isReliefSurface(mesh,material,terrain,actorMeshes)){excluded.add(material);continue;}
    const ground=mesh===terrain||!!mesh.geometry?.attributes?.trailWeight;
    selected.set(material,ground?.045:.065);
   }
  });
  return [...selected].filter(([m])=>!excluded.has(m)).map(([m,strength])=>({m,strength,hook:m.onBeforeCompile,key:m.customProgramCacheKey,base:m.customProgramCacheKey?.call(m)||'',ownHook:Object.hasOwn(m,'onBeforeCompile'),ownKey:Object.hasOwn(m,'customProgramCacheKey')}));
 }
 function setEnabled(value){
  if(enabled===value)return;
  if(value&&!records)records=collect();
  enabled=value;
  for(const r of records||[]){
   const m=r.m;
   if(value){
    m.onBeforeCompile=function(shader,renderer){r.hook?.call(this,shader,renderer);patchReliefShader(shader,r.strength);};
    m.customProgramCacheKey=()=>r.base+'|tls-relief-085:'+r.strength;
   }else{
    if(r.ownHook)m.onBeforeCompile=r.hook;else delete m.onBeforeCompile;
    if(r.ownKey)m.customProgramCacheKey=r.key;else delete m.customProgramCacheKey;
   }
   m.needsUpdate=true;
  }
 }
 return {setEnabled,dispose(){setEnabled(false);records=null;}};
}
