import test from 'node:test';
import assert from 'node:assert/strict';
import {bayer4,triangleWeights,retroDimensions,patchRetroMaterial,patchRetroOutput,createRetroMaterials} from '../retro_studies.js';
test('Bayer thresholds are unique, centered, periodic; triangle weights sum to one',()=>{
 const b=Array.from({length:16},(_,i)=>bayer4(i%4,Math.floor(i/4)));
 assert.equal(new Set(b).size,16);assert.equal(b.reduce((a,x)=>a+x,0)/16,.5);assert.equal(bayer4(-1,0),bayer4(3,0));
 for(const x of [0,.25,.5,.75,1])for(const y of [0,.25,.5,.75,1]){
  const w=triangleWeights(x,y);assert.ok(w.every(v=>v>=0));assert.equal(w.reduce((a,v)=>a+v,0),1);assert.equal(w.filter(v=>v>0).length<=3,true);
 }
});
test('integer blocks use true reduced render target',()=>{
 assert.deepEqual(retroDimensions(1920,1080,360),{width:640,height:360,block:3});
 assert.deepEqual(retroDimensions(1001,701,300),{width:501,height:351,block:2});
 assert.deepEqual(retroDimensions(1001,701,0),{width:1001,height:701,block:1});
});
const key='lights_physical_pars_fragment';
const library={[key]:'float dotNL=1.0; reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );'};
const source='#include <common>\n#include <'+key+'>\n#include <logdepthbuf_fragment>\n#include <map_fragment>\n#include <normal_fragment_maps>';
test('dither modifies direct diffuse, palette uses normal snapping and three-point sampling',()=>{
 const d={fragmentShader:source};assert.ok(patchRetroMaterial(d,'dither',library));assert.ok(d.fragmentShader.includes('tlsLit(dotNL) * directLight.color'));assert.ok(!d.fragmentShader.includes('tlsSnapNormal'));
 const p={fragmentShader:source};assert.ok(patchRetroMaterial(p,'palette',library));assert.ok(p.fragmentShader.includes('normal=tlsSnapNormal'));assert.ok(p.fragmentShader.includes('diffuseColor*=tlsTriangle'));
 const terrain={fragmentShader:source.replace('#include <map_fragment>','diffuseColor*=texture2D(roadMap,vMapUv*.27);')};assert.ok(patchRetroMaterial(terrain,'palette',library));assert.ok(terrain.fragmentShader.includes('tlsTriangle(roadMap,vMapUv*0.27000,tlsUVdx*0.27000,tlsUVdy*0.27000)'));
});
test('quantize after sRGB and sample integer blocks only in PSX',()=>{
 const s=patchRetroOutput('varying vec2 vUv; void main(){gl_FragColor = texture2D( tDiffuse, vUv ); gl_FragColor=sRGBTransferOETF(gl_FragColor); }');
 assert.ok(s.includes('tlsMode==3 ?'));assert.ok(s.indexOf('floor(c*levels+bias)')>s.indexOf('sRGBTransferOETF'));
});
test('all original material hooks restored on style change',()=>{
 const proto={onBeforeCompile(){},customProgramCacheKey(){return 'old'}};
 const m=Object.assign(Object.create(proto),{isMeshStandardMaterial:true});
 const scene={traverse(fn){fn({isMesh:true,material:m});}};
 const a=createRetroMaterials({ShaderChunk:library},scene);a.setMode('dither');assert.ok(m.customProgramCacheKey().includes('dither'));
 a.setMode('palette');assert.ok(m.customProgramCacheKey().includes('palette'));a.setMode('psx');
 assert.equal(m.onBeforeCompile,proto.onBeforeCompile);assert.equal(m.customProgramCacheKey,proto.customProgramCacheKey);assert.equal(Object.hasOwn(m,'onBeforeCompile'),false);a.dispose();
});
