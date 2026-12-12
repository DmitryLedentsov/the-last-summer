// Independent GLSL adaptation of the techniques examined in Symm's Super Retro Shader.
// No Unity source, assets or licensed package contents are redistributed.
// Ordered dithering (Bayer), triangle interpolation and derivative-based normal snapping.
// Three r170 / WebGL2; retain existing shadow, ambient, texture and fog pipelines.
export function bayer4(x,y){
 const b=(a,c)=>2*a+3*c-4*a*c;
 x=((x%4)+4)%4;y=((y%4)+4)%4;
 return (4*b(x%2,y%2)+b(Math.floor(x/2),Math.floor(y/2))+.5)/16;
}
export function retroDimensions(w,h,goal){
 const block=goal>0?Math.max(1,Math.round(h/goal)):1;
 return {width:Math.ceil(w/block),height:Math.ceil(h/block),block};
}
export function triangleWeights(x,y){
 return x+y<=1?[1-x-y,x,y,0]:[0,1-y,1-x,x+y-1];
}
const ordered=`
float tlsB2(vec2 p){return 2.0*p.x+3.0*p.y-4.0*p.x*p.y;}
float tlsB4(vec2 p){
 p=mod(floor(p),4.0);
 return (4.0*tlsB2(mod(p,2.0))+tlsB2(floor(p*.5))+.5)/16.0;
}
`;
const lighting=`
float tlsLit(float x){
 #ifdef TLS_DITHER_LIGHT
 // The threshold acts on N dot L before multiplying the actual light color.
 // Preserve a fraction of smooth lighting to avoid solid black/white noise.
 return mix(x,step(tlsB4(gl_FragCoord.xy),x),.62);
 #else
 return mix(x,floor(x*4.0+.5)/4.0,.90);
 #endif
}
`;
const triangle=`
vec4 tlsTriangle(sampler2D tex,vec2 uv,vec2 dx,vec2 dy){
 vec2 size=max(vec2(textureSize(tex,0)),vec2(1.0));
 float footprint=max(length(dx*size),length(dy*size));
 vec4 base=textureGrad(tex,uv,dx,dy);
 // At distance use the authored anisotropic mip sampling instead of crossing atlas seams.
 if(footprint>=1.15)return base;
 vec2 p=uv*size-.5,i=floor(p),q=fract(p);
 vec2 center=(i+.5)/size;
 vec2 sx=vec2(1.0/size.x,0.0),sy=vec2(0.0,1.0/size.y);
 vec3 a,b,c;vec3 weights;
 if(q.x+q.y<=1.0){
  a=textureLod(tex,center,0.0).rgb;
  b=textureLod(tex,center+sx,0.0).rgb;
  c=textureLod(tex,center+sy,0.0).rgb;
  weights=vec3(1.0-q.x-q.y,q.x,q.y);
 }else{
  a=textureLod(tex,center+sx+sy,0.0).rgb;
  b=textureLod(tex,center+sy,0.0).rgb;
  c=textureLod(tex,center+sx,0.0).rgb;
  weights=vec3(q.x+q.y-1.0,1.0-q.x,1.0-q.y);
 }
 base.rgb=mix(a*weights.x+b*weights.y+c*weights.z,base.rgb,smoothstep(.55,1.15,footprint));
 return base; // Preserve original alpha for cutout/shadow consistency.
}
vec3 tlsSnapNormal(vec3 n,vec2 uv,vec2 size){
 vec2 dx=dFdx(uv),dy=dFdy(uv);
 vec3 nx=dFdx(n),ny=dFdy(n);
 float det=dx.x*dy.y-dx.y*dy.x;
 float footprint=max(length(dx*size),length(dy*size));
 if(abs(det)<1e-10||footprint>1.3)return n;
 vec2 delta=(floor(uv*size)+.5)/size-uv;
 vec2 screenDelta=vec2(delta.x*dy.y-delta.y*dy.x,dx.x*delta.y-dx.y*delta.x)/det;
 screenDelta=clamp(screenDelta,vec2(-24.0),vec2(24.0));
 vec3 offset=nx*screenDelta.x+ny*screenDelta.y;
 offset*=min(1.0,.45/max(length(offset),.0001));
 return normalize(n+offset*(1.0-smoothstep(.55,1.3,footprint)));
}
`;
const chunks=['lights_physical_pars_fragment','lights_phong_pars_fragment','lights_lambert_pars_fragment'];
export function patchRetroMaterial(shader,mode,library,{triangleFilter=true}={}){
 let fs=shader.fragmentShader;
 if(!['dither','palette'].includes(mode)||!fs?.includes('#include <common>'))return false;
 const key=chunks.find(k=>fs.includes('#include <'+k+'>'));
 const chunk=key&&library[key];
 const direct='reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
 if(!chunk?.includes(direct))return false;
 // Modify diffuse only, leaving shadow attenuation, specular and indirect lights intact.
 fs=fs.replace('#include <'+key+'>',chunk.replace(direct,'reflectedLight.directDiffuse += tlsLit(dotNL) * directLight.color * BRDF_Lambert( material.diffuseColor );'));
 const palette=mode==='palette';
 fs=fs.replace('#include <common>','#include <common>\n'+(palette?'':'#define TLS_DITHER_LIGHT\n')+ordered+lighting+(palette?triangle:''));
 if(palette&&fs.includes('#include <normal_fragment_maps>')){
  fs=fs.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   #ifdef USE_MAP
    normal=tlsSnapNormal(normal,vMapUv,vec2(textureSize(map,0)));
   #endif`);
 }
 if(palette&&triangleFilter&&fs.includes('#include <logdepthbuf_fragment>')){
  let custom=false;
  if(fs.includes('#include <map_fragment>')){
   custom=true;
   fs=fs.replace('#include <map_fragment>',`#ifdef USE_MAP
    diffuseColor*=tlsTriangle(map,vMapUv,tlsUVdx,tlsUVdy);
   #endif`);
  }else{
   // Preserve the terrain's custom biome weights, including its scaled road UV.
   fs=fs.replace(/texture2D\(\s*(map|shortMap|cloverMap|woodsMap|dryMap|trailMap|gravelMap|roadMap|dirt)\s*,\s*vMapUv(?:\s*\*\s*([\d.]+))?\s*\)/g,(_,name,scale)=>{
    custom=true;const m=scale?'*'+Number(scale).toFixed(5):'';
    return 'tlsTriangle('+name+',vMapUv'+m+',tlsUVdx'+m+',tlsUVdy'+m+')';
   });
  }
  if(custom)fs=fs.replace('#include <logdepthbuf_fragment>',`#include <logdepthbuf_fragment>
   #ifdef USE_MAP
    vec2 tlsUVdx=dFdx(vMapUv),tlsUVdy=dFdy(vMapUv);
   #endif`);
 }
 shader.fragmentShader=fs;return true;
}
export function createRetroMaterials(T,scene){
 let mode=null,records=[];
 function restore(){
  for(const {m,hook,key,ownHook,ownKey} of records){
   if(ownHook)m.onBeforeCompile=hook;else delete m.onBeforeCompile;
   if(ownKey)m.customProgramCacheKey=key;else delete m.customProgramCacheKey;
   m.needsUpdate=true;
  }
  records=[];
 }
 function setMode(next){
  if(mode===next)return;
  restore();mode=next;
  if(!['dither','palette'].includes(mode))return;
  const seen=new Set(),active=mode;
  scene.traverse(o=>{
   if(!o.isMesh)return;
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
    if(!m||seen.has(m)||m.transparent||!(m.isMeshStandardMaterial||m.isMeshPhongMaterial||m.isMeshLambertMaterial))continue;
    seen.add(m);
    const hook=m.onBeforeCompile,key=m.customProgramCacheKey,base=key?.call(m)||'';
    const triangleFilter=!m.map?.isVideoTexture&&!m.map?.isCanvasTexture&&!m.map?.userData?.lockPixelFilter;
    records.push({m,hook,key,ownHook:Object.hasOwn(m,'onBeforeCompile'),ownKey:Object.hasOwn(m,'customProgramCacheKey')});
    m.onBeforeCompile=function(shader,renderer){hook?.call(this,shader,renderer);patchRetroMaterial(shader,active,T.ShaderChunk,{triangleFilter});};
    m.customProgramCacheKey=()=>base+'|tls-retro-090:'+active+':'+Number(triangleFilter);
    m.needsUpdate=true;
   }
  });
 }
 return {setMode,stats:()=>({mode,materials:records.length}),dispose(){restore();mode=null;}};
}
export function patchRetroOutput(source){
 const marker='varying vec2 vUv;',read='texture2D( tDiffuse, vUv )',last=source.lastIndexOf('}');
 if(!source.includes(marker)||!source.includes(read)||last<0)throw Error('Three r170 OutputShader contract changed');
 let s=source.replace(marker,marker+'\nuniform int tlsMode; uniform vec2 tlsGrid; uniform float tlsBlock;\n'+ordered);
 s=s.replace(read,'texture2D(tDiffuse, tlsMode==3 ? (min(floor(gl_FragCoord.xy/tlsBlock),tlsGrid-1.0)+.5)/tlsGrid : vUv)');
 const end=s.lastIndexOf('}');
 return s.slice(0,end)+`
 #ifdef SRGB_TRANSFER
  // In display space: quantize each color channel, no global brightness or color cast.
  vec3 c=clamp(gl_FragColor.rgb,0.0,1.0);
  vec2 pixel=floor(gl_FragCoord.xy/max(tlsBlock,1.0));
  float threshold=tlsB4(pixel+vec2(1.0,2.0));
  float levels=tlsMode==1?15.0:tlsMode==2?23.0:31.0;
  float bias=tlsMode==2?.5:threshold;
  vec3 q=floor(c*levels+bias)/levels;
  gl_FragColor.rgb=mix(c,q,tlsMode==1?.86:1.0);
 #endif
 `+s.slice(end);
}
export function createRetroOutput(T,OutputPass){
 const pass=new OutputPass();
 pass.uniforms.tlsMode={value:1};pass.uniforms.tlsGrid={value:new T.Vector2(1,1)};pass.uniforms.tlsBlock={value:1};
 pass.material.fragmentShader=patchRetroOutput(pass.material.fragmentShader);
 pass.material.needsUpdate=true;pass.renderToScreen=true;return pass;
}
