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
// Restrained photographic finish. All asset-specific grading happens before lighting.
const finish=`
uniform sampler2D analogGrain;
vec3 analogFinish(vec3 color){
 vec3 c=clamp(color,0.0,1.0);
 float y=dot(c,vec3(.2126,.7152,.0722));
 // Soft highlight shoulder, preserving channel ratios instead of a yellow wash.
 float roll=y-.13*smoothstep(.55,1.0,y)*(y-.55);
 c*=roll/max(y,.0001);
 float shadow=1.0-smoothstep(.04,.44,y);
 float light=smoothstep(.40,.88,y);
 c*=vec3(1.0)+shadow*vec3(-.085,.025,.065)+light*vec3(.025,.008,-.035);
 c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,.94);
 vec2 uv=(mod(floor(gl_FragCoord.xy),64.0)+.5)/64.0;
 float n=texture2D(analogGrain,uv).r-.5;
 c+=n*(.014+.025*(1.0-abs(2.0*y-1.0)))*vec3(1.0,.93,1.06);
 float edge=smoothstep(.28,.76,length((vUv-.5)*vec2(1.0,.85)));
 return clamp(c*(1.0-.12*edge),0.0,1.0);
}
`;
export function cinematicShader(style){
 if(style!=='soviet')throw Error('Unknown cinematic finish: '+style);
 return finish;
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
