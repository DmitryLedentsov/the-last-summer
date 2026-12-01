// Legacy is a frozen v0.5.2 reference; all experimental looks preserve authored assets.
// Legacy variants retain the frozen v0.5.2 renderer; new looks are opt-in.
// Every variation is an explicit delta over the original v0.5.2 Diorama.
export const LEGACY_STYLE=Object.freeze({name:'DIORAMA LEGACY',retro:false,blur:1,bloom:0,grade:0,legacy:true,nearOffset:0,farOffset:0});
const variation=(name,delta)=>Object.freeze({...LEGACY_STYLE,...delta,name});
export const STYLES=Object.freeze([
 Object.freeze({name:'RETRO',retro:true,blur:0,bloom:0,grade:0}),
 LEGACY_STYLE,
 variation('DIORAMA LEGACY CLEAR',{blur:.82,nearOffset:8,farOffset:20}),
 variation('DIORAMA LEGACY SOFT',{bloom:.12}),
 variation('DIORAMA LEGACY VOLUME',{}),
 variation('DIORAMA LEGACY AIR',{}),
 variation('DIORAMA NOIR',{finish:'noir',blur:.92,glow:.17,micro:.18,ao:true}),
 variation('DIORAMA 35MM',{finish:'film',blur:1.16,nearOffset:-5,farOffset:-12,glow:.39,micro:.08}),
 variation('DIORAMA PAINTED',{finish:'paint',blur:.78,glow:.09,micro:.24})
]);
export const QUALITIES=Object.freeze([
 {name:'LOW',scale:.7,shadow:512,aa:0,blur:0,bloom:0,anisotropy:2,dpr:1},
 {name:'MEDIUM',scale:.9,shadow:1024,aa:1,blur:.58,bloom:0,anisotropy:4,dpr:1},
 {name:'HIGH',scale:1,shadow:2048,aa:1,blur:.9,bloom:.65,anisotropy:8,dpr:1},
 {name:'ULTRA',scale:1,shadow:4096,aa:1,blur:1,bloom:1,anisotropy:16,dpr:1.5}
]);
export function graphicsSettings(styleIndex,qualityIndex,{mode=1,zoom=false}={}){
 const s=STYLES[styleIndex],q=QUALITIES[qualityIndex],top=mode===2;
 return {s,q,legacy:!!s.legacy,scale:s.retro?[.5,.65,.8,1][qualityIndex]:q.scale,
  aa:s.retro?0:q.aa,blur:Math.min(1,s.blur*q.blur*(top?1.25:zoom?.35:.85)),
  bloom:s.bloom*q.bloom,grade:q.aa?s.grade:0,ao:!!s.ao&&qualityIndex>=1,
  ...(s.finish?{finish:s.finish,halation:qualityIndex>0?s.glow:0,micro:qualityIndex>0?s.micro:0,paint:qualityIndex>0&&s.finish==='paint'?.42:0,foreground:qualityIndex>0&&s.finish==='film'&&!top&&!zoom?2.8:0}:{}),
  near:(top?23:zoom?42:25)+(s.nearOffset||0),far:(top?53:zoom?115:85)+(s.farOffset||0),
  lens:1};
}
export function findStyle(name){
 const key=String(name||'').toUpperCase();
 const aliases={'DIORAMA':'DIORAMA LEGACY','DIORAMA MINIATURE':'DIORAMA LEGACY CLEAR','DIORAMA CONTRAST':'DIORAMA LEGACY VOLUME','DIORAMA DREAM':'DIORAMA LEGACY SOFT','DIORAMA TOYBOX':'DIORAMA LEGACY AIR','LEGACY CLEAR':'DIORAMA LEGACY CLEAR','LEGACY SOFT':'DIORAMA LEGACY SOFT','LEGACY VOLUME':'DIORAMA LEGACY VOLUME','LEGACY AIR':'DIORAMA LEGACY AIR'};
 return STYLES.findIndex(s=>s.name===(aliases[key]||key));
}
export function collectTextures(scene,extras=[]){
 const textures=new Set(extras.filter(t=>t?.isTexture));
 scene.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:[o.material]){
  if(!m)continue;for(const value of Object.values(m))if(value?.isTexture)textures.add(value);
 }});
 if(scene.background?.isTexture)textures.add(scene.background);
 if(scene.environment?.isTexture)textures.add(scene.environment);
 return textures;
}
export function createTextureProfiles(T,textures,maxAnisotropy){
 const original=new Map([...textures].map(t=>[t,{magFilter:t.magFilter,minFilter:t.minFilter,anisotropy:t.anisotropy}]));
 return (retro,anisotropy)=>{
  for(const [t,o] of original){
   const pixel=retro||t.userData?.lockPixelFilter;
   const mag=pixel?o.magFilter:T.LinearFilter;
   const min=pixel?o.minFilter:(!t.generateMipmaps&&!(t.mipmaps?.length)?T.LinearFilter:T.LinearMipmapLinearFilter);
   const aniso=pixel?o.anisotropy:Math.min(maxAnisotropy,anisotropy);
   if(t.magFilter!==mag||t.minFilter!==min||t.anisotropy!==aniso){
    t.magFilter=mag;t.minFilter=min;t.anisotropy=aniso;t.needsUpdate=true;
   }
  }
 };
}


export const DEFAULT_GRAPHICS=Object.freeze({style:1,quality:1,grassDistance:52,simpleBlood:false,advancedMuzzle:true});
export function normalizeGraphics(input={}){const bounded=(x,n,d)=>Number.isInteger(x)&&x>=0&&x<n?x:d;return {style:bounded(input?.style,STYLES.length,DEFAULT_GRAPHICS.style),quality:bounded(input?.quality,QUALITIES.length,DEFAULT_GRAPHICS.quality),grassDistance:Number.isFinite(input?.grassDistance)?Math.max(15,Math.min(80,Math.round(input.grassDistance))):DEFAULT_GRAPHICS.grassDistance,simpleBlood:typeof input?.simpleBlood==='boolean'?input.simpleBlood:DEFAULT_GRAPHICS.simpleBlood,advancedMuzzle:typeof input?.advancedMuzzle==='boolean'?input.advancedMuzzle:DEFAULT_GRAPHICS.advancedMuzzle};}
