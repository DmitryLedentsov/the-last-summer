// Native-texel reconstruction and dry material response. Three r170 / WebGL2.
// GPU Gems 2 ch.27; Mikkelsen, Surface Gradient-Based Bump Mapping Framework, JCGT 2020.
const PROFILE=Object.freeze({surface:0,foliage:1,masonry:2,earth:3,wood:4,metal:5,atlas:6,terrain:0});
const LAYERS=Object.freeze({map:'foliage',shortMap:'foliage',cloverMap:'foliage',woodsMap:'earth',dryMap:'earth',trailMap:'earth',gravelMap:'masonry',roadMap:'masonry',dirt:'earth'});
export function textureProfile(mesh,m,terrain,actorMeshes=new Set()){
 if(!mesh?.isMesh||!m?.map||actorMeshes.has(mesh)||mesh.isSkinnedMesh||m.transparent||m.map.isVideoTexture||m.map.isCanvasTexture||!(m.isMeshStandardMaterial||m.isMeshPhongMaterial||m.isMeshLambertMaterial))return null;
 if(mesh===terrain||mesh.geometry?.attributes?.trailWeight)return 'terrain';
 const img=m.map.image;
 if(img?.getContext)return null;
 const name=[mesh.name,m.name,m.map.name,img?.currentSrc||img?.src].filter(Boolean).join(' ');
 if(/window|glass|sign|label|lantern|lamp|light|water|sky|muzzle|blood|weapon|hazmat|character|emission|rune/i.test(name))return null;
 if(m.emissiveMap||(m.emissive?.getHex?.()||0)!==0)return null;
 if(mesh.name==='ground-cover'||/grass|crown|corwn|foliage|leaf|leaves|bush|ivy|reed|dandelion|lavender|plant|birchtree|tree[.]png/i.test(name))return 'foliage';
 if(/[1-6]h[.]png|[2-7]r[.]png|misc[.]png|cabinprops|house|building|garage/i.test(name))return 'atlas';
 if(/concrete|stone|rock|bolder|brick|panel|wall|gravel|asphalt|paving/i.test(name))return 'masonry';
 if(/dirt|earth|soil|dryground|wildground/i.test(name))return 'earth';
 if(/wood|bark|trunk|timber|plank|logcabbin|treeinside|treeend/i.test(name))return 'wood';
 if(/metal|iron|steel|rust|pipe/i.test(name))return 'metal';
 return m.alphaTest>0?'foliage':'surface';
}
export function reconstructAxis(uv,size,footprint){
 const p=uv*size-.5,i=Math.floor(p),frac=p-i,w=Math.max(.08,Math.min(1,footprint*.9));
 const a=Math.max(0,Math.min(1,(frac-.5)/w+.5)),edge=(i+a+.5)/size;
 const t=Math.max(0,Math.min(1,(footprint-.45)/.85)),mix=t*t*(3-2*t);
 return edge*(1-mix)+uv*mix;
}
const helpers=`
float tlsLuma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec4 tlsSample(sampler2D tex,vec2 uv,vec2 dx,vec2 dy,int profile,bool cutout){
 vec2 size=max(vec2(textureSize(tex,0)),vec2(1.0));
 vec2 footprint=abs(dx*size)+abs(dy*size);
 float coverage=max(footprint.x,footprint.y);
 // Minified surfaces keep the normal mip sample; the material palette remains coherent.
 vec2 p=uv*size-.5;
 vec2 width=clamp(footprint*.9,vec2(.08),vec2(1.0));
 vec2 edge=(floor(p)+clamp((fract(p)-.5)/width+.5,0.0,1.0)+.5)/size;
 vec2 sharpUV=mix(edge,uv,smoothstep(.45,1.30,coverage));
 vec4 c=textureGrad(tex,sharpUV,dx,dy);
 float closeUp=1.0-smoothstep(.55,1.30,coverage);
 if(cutout&&coverage<1.3){
  // Keep the original alpha-test/depth/shadow silhouette.
  vec4 original=textureGrad(tex,uv,dx,dy);
  c.rgb=mix(original.rgb,c.rgb,smoothstep(.4,.95,original.a));
  c.a=original.a;
 }
 // A coarse mip sample approximates neighboring texel colors, not a screen blur.
 float y=tlsLuma(c.rgb);
 if(coverage<1.3){
  vec3 avg=textureGrad(tex,uv,vec2(1.8/size.x,0.0),vec2(0.0,1.8/size.y)).rgb;
  float detail=clamp((y-tlsLuma(avg))*.34,-.045,.045)*closeUp;
  float gain=clamp((y+detail)/max(y,.018),.88,1.16);
  if(y<.018)gain=1.0;
  c.rgb*=gain;y=tlsLuma(c.rgb);
 }
 vec3 chroma=c.rgb-vec3(y);
 float saturation=1.04;
 if(profile==1)saturation=1.13;
 else if(profile==3||profile==4)saturation=1.09;
 else if(profile==2||profile==6)saturation=1.025;
 float mid=smoothstep(.018,.12,y)*(1.0-smoothstep(.55,.95,y))*mix(.68,1.0,closeUp);
 vec3 delta=chroma*(saturation-1.0);
 if(profile==1){
  float green=smoothstep(.015,.16,c.g-max(c.r,c.b));
  delta+=vec3(.028,-.004,-.030)*green*y;
 }else if(profile==3||profile==4){
  float warm=smoothstep(.015,.18,c.r-c.b);
  delta+=vec3(.045,.006,-.060)*warm*y;
 }else if(profile==2){
  float neutral=1.0-smoothstep(.05,.22,max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)));
  delta+=vec3(.012,.004,-.025)*neutral*y;
 }
 delta-=vec3(tlsLuma(delta));
 c.rgb=max(vec3(0.0),c.rgb+delta*mid);
 return c;
}
`;
export function patchTexelShader(shader,profile,{cutout=false,relief=true}={}){
 let fs=shader.fragmentShader;
 if(!(profile in PROFILE)||!fs?.includes('#include <common>')||!fs.includes('#include <logdepthbuf_fragment>')||!fs.includes('#include <color_fragment>'))return false;
 let custom=0;
 const alpha=cutout?'true':'false';
 if(fs.includes('#include <map_fragment>')){
  fs=fs.replace('#include <map_fragment>',`#ifdef USE_MAP
   diffuseColor*=tlsSample(map,vMapUv,tlsDx,tlsDy,${PROFILE[profile]},${alpha});
  #endif`);
 }else{
  // Custom terrain maps have texture reads inside nonuniform biome branches.
  // Supply derivatives from before branching, including the road UV scale.
  fs=fs.replace(/texture2D\(\s*(map|shortMap|cloverMap|woodsMap|dryMap|trailMap|gravelMap|roadMap|dirt)\s*,\s*vMapUv(?:\s*\*\s*([\d.]+))?\s*\)/g,(_,name,scale)=>{
   custom++;const n=scale?'*'+(Number(scale).toFixed(5)):'';
   return `tlsSample(${name},vMapUv${n},tlsDx${n},tlsDy${n},${PROFILE[LAYERS[name]]},false)`;
  });
  if(!custom)return false;
 }
 fs=fs.replace('#include <common>','#include <common>\n'+helpers).replace('#include <logdepthbuf_fragment>',`#include <logdepthbuf_fragment>
 #ifdef USE_MAP
 vec2 tlsDx=dFdx(vMapUv),tlsDy=dFdy(vMapUv);
 #endif`);
 if(relief&&!cutout&&['terrain','masonry','earth','wood'].includes(profile)&&fs.includes('#include <normal_fragment_maps>')){
  fs=fs.replace('#include <color_fragment>',`float tlsHeight=tlsLuma(diffuseColor.rgb);
  vec2 tlsHeightD=vec2(dFdx(tlsHeight),dFdy(tlsHeight));
  #include <color_fragment>`);
  const strength=profile==='wood'?'.024':profile==='masonry'?'.018':'.012';
  fs=fs.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   vec3 tlsPx=dFdx(-vViewPosition),tlsPy=dFdy(-vViewPosition);
   vec3 tlsR1=cross(tlsPy,normal),tlsR2=cross(normal,tlsPx);
   float tlsDet=dot(tlsPx,tlsR1);
   vec3 tlsGradient=sign(tlsDet)*(tlsHeightD.x*tlsR1+tlsHeightD.y*tlsR2)/max(abs(tlsDet),1e-7);
   tlsGradient*=${strength}*(1.0-smoothstep(7.0,24.0,length(vViewPosition)));
   tlsGradient*=min(1.0,.18/max(length(tlsGradient),.0001));
   normal=normalize(normal-tlsGradient);`);
 }
 if(!cutout&&['terrain','masonry','earth','wood'].includes(profile)&&fs.includes('#include <roughnessmap_fragment>')){
  // Dry, matte micro-response only; respect authored glossy/metal materials.
  fs=fs.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  float tlsDryDetail=smoothstep(.08,.65,tlsLuma(diffuseColor.rgb));
  if(roughnessFactor>.78)roughnessFactor=clamp(roughnessFactor+(tlsDryDetail-.55)*.09,.78,1.0);`);
 }
 shader.fragmentShader=fs;return true;
}
export function createTexelDiorama({scene,terrain,actors=[]}){
 let enabled=false,records=null;
 function collect(){
  const actorMeshes=new Set(),selected=new Map(),excluded=new Set();
  for(const a of actors)a?.root?.traverse?.(o=>{if(o.isMesh)actorMeshes.add(o);});
  scene.traverse(mesh=>{
   if(!mesh.isMesh)return;
   for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
    if(!m)continue;const profile=textureProfile(mesh,m,terrain,actorMeshes);
    if(!profile){excluded.add(m);continue;}
    const prior=selected.get(m);
    if(!prior||profile==='terrain'||(profile==='foliage'&&prior!=='terrain'))selected.set(m,profile);
   }
  });
  return [...selected].filter(([m])=>!excluded.has(m)).map(([m,profile])=>({m,profile,cutout:m.alphaTest>0||m.alphaHash||!!m.alphaMap,relief:!m.normalMap&&!m.bumpMap,hook:m.onBeforeCompile,key:m.customProgramCacheKey,base:m.customProgramCacheKey?.call(m)||'',ownHook:Object.hasOwn(m,'onBeforeCompile'),ownKey:Object.hasOwn(m,'customProgramCacheKey')}));
 }
 function setEnabled(value){
  if(enabled===value)return;
  if(value&&!records)records=collect();
  enabled=value;
  for(const r of records||[]){
   const m=r.m;
   if(value){
    m.onBeforeCompile=function(shader,renderer){r.hook?.call(this,shader,renderer);patchTexelShader(shader,r.profile,{cutout:r.cutout,relief:r.relief});};
    m.customProgramCacheKey=()=>r.base+'|tls-texel-088:'+r.profile+':'+Number(r.cutout)+':'+Number(r.relief);
   }else{
    if(r.ownHook)m.onBeforeCompile=r.hook;else delete m.onBeforeCompile;
    if(r.ownKey)m.customProgramCacheKey=r.key;else delete m.customProgramCacheKey;
   }
   m.needsUpdate=true;
  }
 }
 function stats(){
  const profiles={};if(enabled)for(const r of records||[])profiles[r.profile]=(profiles[r.profile]||0)+1;
  return {enabled,materials:enabled?records?.length||0:0,profiles};
 }
 return {setEnabled,stats,dispose(){setEnabled(false);records=null;}};
}
