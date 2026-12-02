// The wet look lives in the material lighting stage. No screen-space tint, new fog,
// normal-map synthesis, or replacement textures. Original hooks and cache keys are restored.
const LUMA='vec3(.2126,.7152,.0722)';
export function wetProfile(mesh,m,terrain,actorMeshes){
 if(!mesh?.isMesh||!m||actorMeshes.has(mesh)||mesh.isSkinnedMesh||m.transparent||m.isShaderMaterial||!(m.isMeshStandardMaterial||m.isMeshPhongMaterial||m.isMeshLambertMaterial))return null;
 if(mesh===terrain||mesh.geometry?.attributes?.trailWeight)return 'terrain';
 const img=m.map?.image;
 const name=[mesh.name,m.name,m.map?.name,img?.currentSrc||img?.src].filter(Boolean).join(' ');
 if(/window|glass|sign|label|lantern|lamp|light|water|sky|muzzle|blood|weapon|hazmat|body|character/i.test(name)||m.emissiveIntensity>0&&m.emissive?.getHex?.()!==0&&m.emissive?.getHex?.()!=null)return null;
 if(mesh.name==='ground-cover'||/grass|crown|corwn|foliage|leaf|leaves|treeleaf|bush|ivy|reed|dandelion|lavender/i.test(name))return 'foliage';
 if(m.alphaTest>0)return null;
 if(m.userData?.wetSurface)return m.userData.wetSurface;
 if(!m.map||img?.getContext||m.map.isCanvasTexture)return null;
 if(/road|asphalt|pavement|paving|gravel/i.test(name))return 'paving';
 if(/concrete|stone|rock|brick|house|panel|wall|mossyrock|garage|building|[1-6]h\.png/i.test(name))return 'masonry';
 if(/wood|bark|trunk|timber|plank/i.test(name))return 'wood';
 // Mild damp finish for unidentified opaque mapped scenery; never a puddle.
 return 'surface';
}
const common=`
varying vec3 tlsWetWorld;
uniform vec3 tlsSkyTint;
uniform vec3 tlsHorizonTint;
#ifdef TLS_WET_SKY
 uniform sampler2D tlsSkyMap;
#endif
float tlsHash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float tlsNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
 return mix(mix(tlsHash(i),tlsHash(i+vec2(1.,0.)),f.x),mix(tlsHash(i+vec2(0.,1.)),tlsHash(i+1.0),f.x),f.y);
}
vec3 tlsSky(vec3 r){
 vec3 sky=mix(tlsHorizonTint,tlsSkyTint,smoothstep(0.0,.8,max(r.y,0.0)));
 #ifdef TLS_WET_SKY
  vec2 uv=vec2(atan(r.z,r.x)*.159154943+.5,asin(clamp(r.y,-1.0,1.0))*.318309886+.5);
  vec3 photo=texture2D(tlsSkyMap,uv).rgb;
  sky=mix(sky,min(photo,vec3(1.3)),.46);
 #endif
 return sky;
}
`;
export function patchWetShader(shader,profile,{sky=false,skyTint,horizonTint,skyMap}={}){
 const v=shader.vertexShader,f=shader.fragmentShader;
 if(!v.includes('#include <common>')||!v.includes('#include <project_vertex>')||!f.includes('#include <common>')||!f.includes('#include <color_fragment>')||!f.includes('#include <opaque_fragment>'))return false;
 const foliage=profile==='foliage',terrain=profile==='terrain',paving=profile==='paving';
 if(!foliage&&!f.includes('#include <normal_fragment_begin>'))return false;
 shader.uniforms??={};
 shader.uniforms.tlsSkyTint={value:skyTint};shader.uniforms.tlsHorizonTint={value:horizonTint};
 if(sky)shader.uniforms.tlsSkyMap={value:skyMap};
 shader.vertexShader=v.replace('#include <common>','#include <common>\nvarying vec3 tlsWetWorld;').replace('#include <project_vertex>',`#include <project_vertex>
 vec4 tlsWP=vec4(transformed,1.0);
 #ifdef USE_BATCHING
 tlsWP=batchingMatrix*tlsWP;
 #endif
 #ifdef USE_INSTANCING
 tlsWP=instanceMatrix*tlsWP;
 #endif
 tlsWetWorld=(modelMatrix*tlsWP).xyz;`);
 let fs=f.replace('#include <common>','#include <common>\n'+(sky?'#define TLS_WET_SKY\n':'')+common);
 if(foliage){
  // Keep foliage chromatic; only suppress the fluorescent green component.
  fs=fs.replace('#include <color_fragment>',`#include <color_fragment>
  float tlsY=dot(diffuseColor.rgb,${LUMA});
  float tlsG=smoothstep(.018,.21,diffuseColor.g-max(diffuseColor.r,diffuseColor.b));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(tlsY*1.04,tlsY*.99,tlsY*.68),tlsG*.38);
  diffuseColor.rgb*=mix(.98,.84,tlsG);`);
 }else{
  // Terrain's existing trail/road weights distinguish wet asphalt from grassy verges.
  const trail=terrain&&f.includes('varying float vTrail')?'smoothstep(.22,.85,vTrail)':terrain&&f.includes('varying float vPath')?'smoothstep(.24,.82,max(vPath,vWet))':'0.0';
  const road=terrain&&f.includes('varying float vRoad')?'smoothstep(.25,.85,vRoad)':'0.0';
  const mask=terrain?`max(${trail},${road})`:paving?'1.0':profile==='masonry'?'.42':profile==='wood'?'.23':'.14';
  fs=fs.replace('#include <color_fragment>',`#include <color_fragment>
  float tlsY=dot(diffuseColor.rgb,${LUMA});
  float tlsPatch=tlsNoise(tlsWetWorld.xz*.72)*.75+tlsNoise(tlsWetWorld.xz*2.7)*.25;
  float tlsRoad=${mask};
  float tlsWet=clamp((.12+tlsRoad*.80)*smoothstep(.25,.73,tlsPatch),0.0,.92);
  // Water fills pores and deepens dark pigments; preserve hue and texture detail.
  float tlsAbsorb=mix(.84,.64,tlsRoad);
  diffuseColor.rgb*=mix(1.0,tlsAbsorb,tlsWet);
  ${terrain?'float tlsG=smoothstep(.025,.22,diffuseColor.g-max(diffuseColor.r,diffuseColor.b))*(1.0-tlsRoad); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(tlsY*.97,tlsY*.97,tlsY*.68),tlsG*.25);':''}
  `);
  if(fs.includes('#include <roughnessmap_fragment>'))fs=fs.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  roughnessFactor=mix(roughnessFactor,max(.30,roughnessFactor*.39),tlsWet);`);
  fs=fs.replace('#include <opaque_fragment>',`
  // Analytic dielectric Fresnel plus soft reflection of the existing sky.
  // No reflected geometry, and no additive highlight over the entire image.
  vec3 tlsN=normalize(inverseTransformDirection(normal,viewMatrix));
  vec3 tlsV=normalize(cameraPosition-tlsWetWorld);
  vec3 tlsR=reflect(-tlsV,tlsN);
  float tlsNV=clamp(dot(tlsN,tlsV),0.0,1.0);
  float tlsF=.025+.975*pow(1.0-tlsNV,5.0);
  float tlsUp=smoothstep(.03,.60,tlsN.y)*smoothstep(-.04,.24,tlsR.y);
  float tlsDist=1.0-smoothstep(35.0,110.0,length(cameraPosition-tlsWetWorld));
  float tlsReflect=clamp(tlsWet*tlsUp*tlsDist*(.09+.45*tlsF)*mix(.35,1.0,tlsRoad),0.0,.36);
  outgoingLight=mix(outgoingLight,tlsSky(tlsR)*.83,tlsReflect);
  #include <opaque_fragment>`);
 }
 shader.fragmentShader=fs;return true;
}
export function createWetDiorama(T,{scene,terrain,actors=[]}){
 let enabled=false,records=null,lenses=null;
 const anchorList=(scene.userData?.wetAnchors||[]).filter(a=>[a.x,a.y,a.z].every(Number.isFinite));
 const pool=[],skyMap=scene.background?.isTexture&&scene.background.mapping===T.EquirectangularReflectionMapping?scene.background:null;
 const hemi=scene.children.find(o=>o.isHemisphereLight);
 // Linear colors derive from the authored sky/hemisphere rather than a generic blue filter.
 const skyTint=(hemi?.color?.clone()||new T.Color(0xaabecb)).multiplyScalar(.78);
 const horizonTint=scene.fog?.color?.clone()||new T.Color(0x8c9a9b);
 function collect(){
  const actorMeshes=new Set(),selected=new Map(),excluded=new Set();
  for(const a of actors)a?.root?.traverse?.(o=>{if(o.isMesh)actorMeshes.add(o);});
  scene.traverse(mesh=>{
   if(!mesh.isMesh)return;
   for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
    if(!m)continue;const profile=wetProfile(mesh,m,terrain,actorMeshes);
    if(!profile){excluded.add(m);continue;}
    const prior=selected.get(m);
    if(!prior||profile==='terrain'||(profile==='foliage'&&prior!=='terrain'))selected.set(m,profile);
   }
  });
  return [...selected].filter(([m])=>!excluded.has(m)).map(([m,profile])=>({m,profile,hook:m.onBeforeCompile,key:m.customProgramCacheKey,base:m.customProgramCacheKey?.call(m)||'',ownHook:Object.hasOwn(m,'onBeforeCompile'),ownKey:Object.hasOwn(m,'customProgramCacheKey')}));
 }
 function makeLenses(){
  const lamps=anchorList.filter(a=>a.lens);
  if(!lamps.length)return;
  const geo=new T.BoxGeometry(.29,.032,.16),material=new T.MeshBasicMaterial({color:0xffce8d});
  lenses=new T.InstancedMesh(geo,material,lamps.length);lenses.name='wet-diorama-lenses';
  const m=new T.Matrix4();lamps.forEach((a,i)=>lenses.setMatrixAt(i,m.makeTranslation(a.x,a.y,a.z)));lenses.instanceMatrix.needsUpdate=true;lenses.computeBoundingSphere();scene.add(lenses);
 }
 function clearLights(){for(const l of pool)scene.remove(l);pool.length=0;if(lenses){scene.remove(lenses);lenses.geometry.dispose();lenses.material.dispose();lenses=null;}}
 function setEnabled(value){
  if(enabled===value)return;
  if(value&&!records)records=collect();
  enabled=value;
  for(const r of records||[]){
   const m=r.m;
   if(value){
    m.onBeforeCompile=function(shader,renderer){r.hook?.call(this,shader,renderer);patchWetShader(shader,r.profile,{sky:!!skyMap,skyTint,horizonTint,skyMap});};
    m.customProgramCacheKey=()=>r.base+'|tls-wet-087:'+r.profile+':'+Number(!!skyMap);
   }else{
    if(r.ownHook)m.onBeforeCompile=r.hook;else delete m.onBeforeCompile;
    if(r.ownKey)m.customProgramCacheKey=r.key;else delete m.customProgramCacheKey;
   }
   m.needsUpdate=true;
  }
  if(value)makeLenses();else clearLights();
 }
 function update(origin,quality){
  if(!enabled||!anchorList.length)return;
  const limit=Math.min(anchorList.length,[1,2,2,3][quality]||2);
  while(pool.length<limit){const l=new T.PointLight(0xffc27b,0,10,2);l.castShadow=false;scene.add(l);pool.push(l);}
  while(pool.length>limit)scene.remove(pool.pop());
  const ranked=anchorList.map(a=>({a,d:(a.x-origin.x)**2+(a.z-origin.z)**2})).sort((a,b)=>a.d-b.d);
  for(let i=0;i<pool.length;i++){const {a,d}=ranked[i],l=pool[i];l.position.set(a.x,a.y-.12,a.z);l.distance=a.lens?11:6;l.intensity=d>55*55?0:(a.lens?29:5);}
 }
 return {setEnabled,update,stats:()=>({enabled,materials:enabled?records?.length||0:0,anchors:anchorList.length,lights:pool.length}),dispose(){setEnabled(false);records=null;}};
}
