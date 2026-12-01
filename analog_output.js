// Display-space cinematic finishes for Three.js r170. The stock OutputPass still owns
// tone mapping / exposure / output color conversion; no extra full-screen draw.
export const GRAIN_SIZE=64;
// Deterministic periodic high-pass ranked noise (a cheap blue-noise-like tile).
// Rank mapping makes the threshold histogram uniform; generated only on style init.
export function bakeAnalogGrain(size=GRAIN_SIZE){
 const n=size*size,white=new Float32Array(n),score=new Float32Array(n),rank=Array.from({length:n},(_,i)=>i),out=new Uint8Array(n);
 let seed=0x6d2b79f5;
 for(let i=0;i<n;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;white[i]=(seed>>>0)/4294967296;}
 const at=(x,y)=>white[((y+size)%size)*size+(x+size)%size];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=y*size+x;
  score[i]=white[i]-(at(x-1,y)+at(x+1,y)+at(x,y-1)+at(x,y+1))*.18
    -(at(x-1,y-1)+at(x+1,y-1)+at(x-1,y+1)+at(x+1,y+1))*.07;
 }
 rank.sort((a,b)=>score[a]-score[b]||a-b);
 for(let i=0;i<n;i++)out[rank[i]]=Math.floor(i*256/n);
 return out;
}
const common=`
uniform sampler2D analogGrain;
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float grainAt(vec2 offset){
 vec2 uv=(mod(floor(gl_FragCoord.xy)+offset,64.0)+.5)/64.0;
 return texture2D(analogGrain,uv).r-.5;
}
vec3 suppressGreen(vec3 c,float strength){
 float mask=smoothstep(.015,.27,c.g-max(c.r,c.b))*smoothstep(.06,.24,c.g);
 float y=lum(c);
 // Olive and moss instead of neon green; leaves retain luminance and variation.
 return mix(c,vec3(y*1.04,y*.98,y*.60),mask*strength);
}
vec3 contrastCurve(vec3 c,float strength){
 float y=lum(c),k=y*y*(3.0-2.0*y);
 return c*mix(1.0,k/max(y,.001),strength);
}
float vignette(float strength){
 return 1.0-strength*smoothstep(.22,.74,length((vUv-.5)*vec2(1.0,.85)));
}
`;
const looks=Object.freeze({
 noir:`
 vec3 c=suppressGreen(clamp(color,0.0,1.0),.91);
 float y=lum(c);
 c=mix(vec3(y),c,.72);
 c=contrastCurve(c,.49);
 float s=1.0-smoothstep(.08,.58,y),h=smoothstep(.32,.90,y);
 c*=vec3(1.0)+s*vec3(-.26,.055,.17)+h*vec3(.24,.09,-.25);
 c+=vec3(.006,.013,.017)*s;
 c+=grainAt(vec2(0.0))*(.035+.035*(1.0-abs(2.0*y-1.0)));
 return clamp(c*vignette(.24),0.0,1.0);
 `,
 film:`
 vec3 c=suppressGreen(clamp(color,0.0,1.0),.82);
 float y=lum(c);
 c=mix(vec3(y),c,.82);
 c=contrastCurve(c,.38);
 float s=1.0-smoothstep(.05,.52,y),h=smoothstep(.28,.92,y);
 c*=vec3(1.0)+s*vec3(-.15,.035,.16)+h*vec3(.21,.065,-.25);
 c=c*.94+vec3(.023,.018,.014);
 float n=grainAt(vec2(0.0)),n2=grainAt(vec2(19.0,37.0));
 float amp=.035+.11*(1.0-abs(2.0*y-1.0));
 c+=vec3(n+n2*.32,n-n2*.22,n+n2*.55)*amp;
 c=mix(c,floor(clamp(c+n/31.0,0.0,1.0)*31.0+.5)/31.0,.53);
 return clamp(c*vignette(.25),0.0,1.0);
 `,
 paint:`
 vec3 c=suppressGreen(clamp(color,0.0,1.0),.96);
 float y=lum(c);
 c=mix(vec3(y),c,.84);
 float s=1.0-smoothstep(.07,.64,y),h=smoothstep(.25,.91,y);
 c*=vec3(1.0)+s*vec3(-.17,.04,.16)+h*vec3(.20,.08,-.21);
 // Dithered luminance steps, preserving the original hue instead of RGB bands.
 float n=grainAt(vec2(0.0));
 float value=lum(c),stepValue=floor(clamp(value+n*.045,0.0,1.0)*15.0+.5)/15.0;
 c*=mix(1.0,stepValue/max(value,.001),.69);
 c+=n*.031;
 return clamp(c*vignette(.15),0.0,1.0);
 `
});
export function cinematicShader(style){
 if(!Object.hasOwn(looks,style))throw Error('Unknown cinematic finish: '+style);
 return common+'\nvec3 analogFinish(vec3 color){\n'+looks[style]+'\n}\n';
}
export function injectAnalogFinish(shader,style){
 // OutputShader has one main at the end. Fail closed if its contract changes.
 const main=/void\s+main\s*\(\s*\)\s*\{/;
 if(!main.test(shader)||! /\}\s*$/.test(shader)||!shader.includes('gl_FragColor'))throw Error('Unsupported OutputShader layout');
 return shader.replace(main,m=>cinematicShader(style)+'\n'+m).replace(/\}\s*$/,'gl_FragColor.rgb = analogFinish(gl_FragColor.rgb);\n}');
}
export function createAnalogOutput(T,OutputPass,style){
 const pass=new OutputPass();
 let grain;
 try{
  pass.material.fragmentShader=injectAnalogFinish(pass.material.fragmentShader,style);
  grain=new T.DataTexture(bakeAnalogGrain(),GRAIN_SIZE,GRAIN_SIZE,T.RedFormat);
  grain.minFilter=grain.magFilter=T.NearestFilter;grain.generateMipmaps=false;grain.needsUpdate=true;
  pass.uniforms.analogGrain={value:grain};pass.material.needsUpdate=true;
  const dispose=pass.dispose.bind(pass);
  pass.dispose=()=>{grain.dispose();dispose();};
  pass.renderToScreen=true;
  return pass;
 }catch(error){grain?.dispose();pass.dispose();throw error;}
}
