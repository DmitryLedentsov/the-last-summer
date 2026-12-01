// Photographic response for the existing HDR Legacy pipeline.
// Reference: Hable, Filmic Tonemapping Operators (2010), luminance-based adaptation.
// The gamut compression keeps hue and luminance without hard RGB clipping.
// Dither: Ulichney void-and-cluster rank texture, generated once and reused.
export const GRAIN_SIZE=64;
export const FILM=Object.freeze({exposure:1.55,white:5.0,levels:63});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function hable(x){
 return ((x*(.15*x+.05)+.004)/(x*(.15*x+.5)+.06))-.02/.3;
}
export function filmResponse(x){return clamp(hable(Math.max(0,x)*FILM.exposure)/hable(FILM.white),0,1);}
export function createGrainRanks(size=GRAIN_SIZE){
 // Periodic Gaussian density; swap the densest occupied pixel with the largest void.
 // Rank removal/addition from the optimized 50% pattern produces progressive dither.
 if(!Number.isInteger(size)||size<16||size>128||size%2)throw Error('Grain size must be even, 16–128');
 const count=size*size,occupied=new Uint8Array(count),energy=new Float64Array(count),ranks=new Uint16Array(count);
 let seed=0x9e3779b9;const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
 const order=Array.from({length:count},(_,i)=>i);
 for(let i=count-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
 const kernel=[];for(let y=-5;y<=5;y++)for(let x=-5;x<=5;x++)kernel.push([x,y,Math.exp(-(x*x+y*y)/(2*1.5*1.5))]);
 function change(i,v){
  occupied[i]=v===1?1:0;const x=i%size,y=Math.floor(i/size);
  for(const [dx,dy,w] of kernel)energy[((y+dy+size)%size)*size+(x+dx+size)%size]+=v*w;
 }
 function extreme(value){
  let best=-1,score=value?-Infinity:Infinity;
  for(let i=0;i<count;i++)if(occupied[i]===value&&(value?energy[i]>score:energy[i]<score)){best=i;score=energy[i];}
  return best;
 }
 const half=count/2;
 for(let i=0;i<half;i++)change(order[i],1);
 for(let n=0;n<count*2;n++){const a=extreme(1);change(a,-1);const b=extreme(0);change(b,1);if(a===b)break;}
 const saved=occupied.slice(),savedEnergy=energy.slice();
 for(let rank=half-1;rank>=0;rank--){const i=extreme(1);ranks[i]=rank;change(i,-1);}
 occupied.set(saved);energy.set(savedEnergy);
 for(let rank=half;rank<count;rank++){const i=extreme(0);ranks[i]=rank;change(i,1);}
 return ranks;
}
let grainBytes=null;
export function bakeGrain(){
 if(!grainBytes){
  const rank=createGrainRanks(),n=rank.length;grainBytes=new Uint8Array(n*4);
  for(let y=0;y<GRAIN_SIZE;y++)for(let x=0;x<GRAIN_SIZE;x++){
   const i=y*GRAIN_SIZE+x,at=(a,b)=>Math.floor(rank[((y+b)%GRAIN_SIZE)*GRAIN_SIZE+(x+a)%GRAIN_SIZE]*256/n);
   grainBytes.set([at(0,0),at(19,31),at(37,13),255],i*4);
  }
 }
 return grainBytes;
}
const responseGLSL=`
uniform sampler2D tlsGrain;
uniform float tlsGrainAmount;
float tlsLuma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float tlsHable(float x){return (x*(.15*x+.05)+.004)/(x*(.15*x+.5)+.06)-.02/.3;}
vec3 tlsFilm(vec3 src){
 src=max(src,vec3(0.0))*toneMappingExposure;
 float y=tlsLuma(src);
 float t=clamp(tlsHable(y*${FILM.exposure.toFixed(2)})/tlsHable(${FILM.white.toFixed(1)}),0.0,1.0);
 // Selective green compression in linear-light, preserving luminance. No global yellow cast.
 vec3 chroma=src/max(y,.00001)-vec3(1.0);
 float green=smoothstep(.12,.65,(src.g-max(src.r,src.b))/max(y,.0001));
 chroma=mix(chroma,chroma*vec3(.88,.72,1.0),green*.65);
 chroma-=vec3(tlsLuma(chroma));
 // A small cool shadow bias, disappearing at black and in the highlights.
 float shadow=(1.0-smoothstep(.035,.32,t))*smoothstep(.0,.018,t);
 chroma+=vec3(-.052,.008,.074)*shadow;
 chroma-=vec3(tlsLuma(chroma));
 // Preserve saturation through midtones; compress chroma only as the display gamut runs out.
 vec3 d=chroma*t*mix(1.09,.84,smoothstep(.52,.96,t));
 float hi=max(d.r,max(d.g,d.b)),lo=min(d.r,min(d.g,d.b));
 float k=min(1.0,min((1.0-t)/max(hi,.00001),t/max(-lo,.00001)));
 return clamp(vec3(t)+d*k,0.0,1.0);
}
vec3 tlsFinish(vec3 c){
 float y=tlsLuma(c);
 vec2 uv=(mod(floor(gl_FragCoord.xy),${GRAIN_SIZE.toFixed(1)})+.5)/${GRAIN_SIZE.toFixed(1)};
 vec3 n=texture2D(tlsGrain,uv).rgb;
 // Film grain follows exposure; blacks and bright surfaces stay clean.
 float signal=smoothstep(.025,.20,y)*(1.0-smoothstep(.55,.95,y));
 vec3 grain=(vec3(n.r-.5)*.032+(n-vec3(tlsLuma(n)))*.024)*signal*tlsGrainAmount;
 c=clamp(c+grain,0.0,1.0);
 // Stochastic RGB rounding, not posterization: each channel's expectation is unchanged.
 vec3 quant=floor(c*${FILM.levels.toFixed(1)}+n)/${FILM.levels.toFixed(1)};
 return clamp(mix(c,quant,.72*tlsGrainAmount),0.0,1.0);
}
`;
export function injectSovietOutput(source){
 const marker='varying vec2 vUv;',start=source.indexOf('#ifdef LINEAR_TONE_MAPPING'),end=source.indexOf('// color space',start),last=source.lastIndexOf('}');
 if(!source.includes(marker)||start<0||end<0||last<end)throw Error('Three r170 OutputShader contract changed');
 // Replace the stock tone mapping branch, not the output color transfer.
 let shader=source.slice(0,start)+'gl_FragColor.rgb = tlsFilm(gl_FragColor.rgb);\n'+source.slice(end);
 shader=shader.replace(marker,marker+'\n'+responseGLSL);
 const close=shader.lastIndexOf('}');
 return shader.slice(0,close)+'\n#ifdef SRGB_TRANSFER\n gl_FragColor.rgb = tlsFinish(gl_FragColor.rgb);\n#endif\n'+shader.slice(close);
}
export function createSovietOutput(T,OutputPass){
 const pass=new OutputPass();
 const texture=new T.DataTexture(bakeGrain(),GRAIN_SIZE,GRAIN_SIZE,T.RGBAFormat,T.UnsignedByteType);
 texture.minFilter=texture.magFilter=T.NearestFilter;texture.generateMipmaps=false;texture.needsUpdate=true;
 pass.uniforms.tlsGrain={value:texture};pass.uniforms.tlsGrainAmount={value:1};
 pass.material.fragmentShader=injectSovietOutput(pass.material.fragmentShader);pass.material.needsUpdate=true;pass.renderToScreen=true;
 const dispose=pass.dispose.bind(pass);pass.dispose=()=>{texture.dispose();dispose();};
 return pass;
}
