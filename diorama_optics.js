// Each mode extends the exact Legacy composite. No color grade or exposure changes.
function patch(source,from,to){if(!source.includes(from))throw Error('Legacy composite contract changed: '+from);return source.replace(from,to);}
export function macroComposite(source){
 let s=patch(source,'amount,glow,grade;','amount,glow,grade,focusDepth,macro; uniform vec2 pixel;');
 s=patch(s,'float b=smoothstep(focusEnd,blurEnd,z)*amount;',`
 float safeNear=max(.55,focusDepth*.66);
 float safeFar=max(focusDepth+3.0,focusDepth*1.55);
 float nearCoc=1.0-smoothstep(safeNear*.32,safeNear,z);
 float farCoc=smoothstep(safeFar,max(safeFar+10.0,focusDepth*3.1),z);
 float coc=max(nearCoc,farCoc)*macro;
 float b=smoothstep(focusEnd,blurEnd,z)*amount*(1.0-macro*.65);
 `);
 return patch(s,'vec3 col=mix(c,blurred,clamp(b,0.,1.));',`
 vec3 col=mix(c,blurred,clamp(b,0.,1.));
 // Disc gather with depth rejection: nearby foreground cannot bleed across the player.
 vec3 lensSum=c;float lensWeight=1.0;
 float radius=1.0+coc*8.0;
 for(int i=0;i<8;i++){
  float angle=float(i)*2.39996323;
  vec2 offset=vec2(cos(angle),sin(angle))*sqrt((float(i)+1.0)/8.0)*pixel*radius;
  vec2 uv=clamp(vUv+offset,vec2(0.0),vec2(1.0));
  float sampleZ=linearDepth(texture2D(depth,uv).r);
  float weight=1.0-smoothstep(max(.25,z*.035),max(.65,z*.12),abs(sampleZ-z));
  lensSum+=texture2D(sharp,uv).rgb*weight;lensWeight+=weight;
 }
 col=mix(col,lensSum/lensWeight,coc);
 `);
}
export function lightComposite(source){
 let s=patch(source,'amount,glow,grade;','amount,glow,grade,shafts; uniform vec2 sunUV;');
 return patch(s,'vec3 col=mix(c,blurred,clamp(b,0.,1.));',`
 vec3 col=mix(c,blurred,clamp(b,0.,1.));
 // Screen-space sunlight scattering through sky gaps. No ray marching in world space.
 // Depth occlusion and a narrow angular envelope prevent a whole-screen veil.
 if(shafts>0.0){
  vec2 delta=sunUV-vUv;float radial=length(delta);
  float lightMask=0.0;
  for(int i=0;i<8;i++){
   vec2 uv=vUv+delta*((float(i)+.5)/8.0)*.92;
   float inside=step(0.0,uv.x)*step(uv.x,1.0)*step(0.0,uv.y)*step(uv.y,1.0);
   vec2 sampleUV=clamp(uv,vec2(0.0),vec2(1.0));
   float sky=step(.99998,texture2D(depth,sampleUV).r);
   float lum=dot(texture2D(sharp,sampleUV).rgb,vec3(.2126,.7152,.0722));
   lightMask+=inside*sky*smoothstep(.22,.85,lum);
  }
  float beam=lightMask/8.0*(1.0-smoothstep(.08,.72,radial));
  float sceneMask=1.0-step(.99998,texture2D(depth,vUv).r);
  col+=vec3(beam*shafts*sceneMask);
 }
 `);
}
