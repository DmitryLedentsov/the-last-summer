import test from 'node:test';
import assert from 'node:assert/strict';
import {textureProfile,patchTexelShader,reconstructAxis,createTexelDiorama} from '../texel_diorama.js';
const prefix='#include <common>\n#include <logdepthbuf_fragment>\n',suffix='\n#include <color_fragment>\n#include <normal_fragment_maps>';
const regular=prefix+'#include <map_fragment>'+suffix+'\n#include <roughnessmap_fragment>';
test('texel interiors stay sharp and minified coordinates are unchanged',()=>{
 const size=128;
 assert.equal(reconstructAxis(4.25/size,size,.1),4.5/size);
 assert.equal(reconstructAxis(4.75/size,size,.1),4.5/size);
 assert.equal(reconstructAxis(5/size,size,.1),5/size);
 assert.equal(reconstructAxis(4.25/size,size,2),4.25/size);
 assert.equal(reconstructAxis(-.75/size,size,.1),-.5/size);
});
test('classification uses texture names and avoids actors, labels and glass',()=>{
 const m={isMeshStandardMaterial:true,map:{name:'PSX_Bark2_128px.png'}},mesh={isMesh:true};
 assert.equal(textureProfile(mesh,m,null),'wood');
 assert.equal(textureProfile(mesh,{...m,map:{name:'PSX_TreeCrown1_128px.png'}},null),'foliage');
 assert.equal(textureProfile(mesh,{...m,map:{image:{src:'assets/curated/houses/1h.png'}}},null),'atlas');
 assert.equal(textureProfile(mesh,m,mesh),'terrain');
 assert.equal(textureProfile(mesh,m,null,new Set([mesh])),null);
 assert.equal(textureProfile(mesh,{...m,map:{isCanvasTexture:true}},null),null);
});
test('original gradients and alpha; custom terrain including scaled road UV',()=>{
 const s={fragmentShader:regular};assert.ok(patchTexelShader(s,'foliage',{cutout:true}));
 assert.ok(s.fragmentShader.includes('textureSize(tex,0)'));assert.ok(s.fragmentShader.includes('tlsSample(map,vMapUv,tlsDx,tlsDy,1,true)'));
 assert.ok(s.fragmentShader.includes('c.a=original.a'));assert.ok(!s.fragmentShader.includes('tlsGradient*='));
 const terrain={fragmentShader:prefix+'diffuseColor*=mix(texture2D(map,vMapUv),texture2D(trailMap,vMapUv),.5);\nif(vRoad>.1)diffuseColor*=texture2D(roadMap,vMapUv*.27);'+suffix};
 assert.ok(patchTexelShader(terrain,'terrain'));
 assert.ok(terrain.fragmentShader.includes('tlsSample(trailMap,vMapUv,tlsDx,tlsDy,3,false)'));
 assert.ok(terrain.fragmentShader.includes('tlsSample(roadMap,vMapUv*0.27000,tlsDx*0.27000,tlsDy*0.27000,2,false)'));
 assert.ok(terrain.fragmentShader.includes('tlsGradient*='));
 const existingNormal={fragmentShader:regular};patchTexelShader(existingNormal,'masonry',{relief:false});assert.ok(!existingNormal.fragmentShader.includes('tlsGradient*='));assert.ok(existingNormal.fragmentShader.includes('roughnessFactor=clamp'));
});
test('switching restores exact inherited hooks; shared actor material excluded',()=>{
 const proto={onBeforeCompile(){},customProgramCacheKey(){return 'base';}};
 const m=Object.assign(Object.create(proto),{isMeshStandardMaterial:true,map:{name:'stone.JPG'}});
 const hook=s=>{s.fragmentShader+='\n// map hook';},key=()=> 'authored';
 const shared={...m,onBeforeCompile:hook,customProgramCacheKey:key};
 const mesh={isMesh:true,material:m},prop={isMesh:true,material:shared},actor={isMesh:true,material:shared};
 const scene={traverse:fn=>[mesh,prop,actor].forEach(fn)};
 const mode=createTexelDiorama({scene,actors:[{root:{traverse:fn=>fn(actor)}}]});
 mode.setEnabled(true);assert.equal(mode.stats().materials,1);assert.equal(mode.stats().profiles.masonry,1);
 const shader={fragmentShader:regular};m.onBeforeCompile(shader);assert.ok(shader.fragmentShader.includes('tlsSample'));assert.equal(shared.onBeforeCompile,hook);
 mode.setEnabled(false);assert.equal(m.onBeforeCompile,proto.onBeforeCompile);assert.equal(m.customProgramCacheKey,proto.customProgramCacheKey);assert.equal(Object.hasOwn(m,'onBeforeCompile'),false);assert.equal(mode.stats().materials,0);
 mode.setEnabled(true);mode.dispose();assert.equal(m.onBeforeCompile,proto.onBeforeCompile);
});
