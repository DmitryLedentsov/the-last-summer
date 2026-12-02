import test from 'node:test';
import assert from 'node:assert/strict';
import {wetProfile,patchWetShader,createWetDiorama} from '../wet_diorama.js';
const vertex='#include <common>\nvoid main(){\n#include <project_vertex>\n}';
const fragment='#include <common>\nvarying float vTrail; varying float vRoad;\nvoid main(){\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_begin>\n#include <opaque_fragment>\n}';
const m={isMeshStandardMaterial:true,map:{name:'concrete'},userData:{}};
test('profile separates terrain, vegetation, actors and opaque surfaces',()=>{
 const mesh={isMesh:true,material:m},ground={...mesh,geometry:{attributes:{trailWeight:{}}}};
 assert.equal(wetProfile(mesh,m,null,new Set()),'masonry');
 assert.equal(wetProfile(ground,m,null,new Set()),'terrain');
 assert.equal(wetProfile({...mesh,name:'ground-cover'},m,null,new Set()),'foliage');
 assert.equal(wetProfile(mesh,m,null,new Set([mesh])),null);
 assert.equal(wetProfile(mesh,{...m,transparent:true},null,new Set()),null);
 assert.equal(wetProfile(mesh,{...m,map:{isCanvasTexture:true}},null,new Set()),null);
});
test('wet patch composes with map shader and retains the original opaque chunk',()=>{
 const s={vertexShader:vertex,fragmentShader:fragment,uniforms:{}};
 assert.ok(patchWetShader(s,'terrain',{sky:true}));
 assert.ok(s.fragmentShader.includes('smoothstep(.25,.85,vRoad)'));
 assert.ok(s.fragmentShader.includes('roughnessFactor=mix'));
 assert.ok(s.fragmentShader.includes('tlsSky(tlsR)'));
 assert.ok(s.vertexShader.includes('instanceMatrix*tlsWP'));
 assert.equal(s.fragmentShader.match(/#include <opaque_fragment>/g).length,1);
 const leaves={vertexShader:vertex,fragmentShader:fragment,uniforms:{}};
 assert.ok(patchWetShader(leaves,'foliage'));assert.ok(!leaves.fragmentShader.includes('tlsReflect='));
 assert.equal(patchWetShader({vertexShader:'',fragmentShader:''},'terrain'),false);
});
test('switching style restores hooks and excludes actor-shared material',()=>{
 class Color{clone(){return new Color()}multiplyScalar(){return this}}
 const hook=s=>{s.fragmentShader+='\n// authored';},key=()=> 'old';
 const material={...m,onBeforeCompile:hook,customProgramCacheKey:key};
 const shared={...material};
 const a={isMesh:true,material},b={isMesh:true,material:shared},actor={isMesh:true,material:shared};
 const scene={children:[],userData:{},traverse:fn=>[a,b,actor].forEach(fn)};
 const wet=createWetDiorama({Color},{scene,terrain:null,actors:[{root:{traverse:fn=>fn(actor)}}]});
 wet.setEnabled(true);const s={vertexShader:vertex,fragmentShader:fragment,uniforms:{}};material.onBeforeCompile(s);
 assert.ok(s.fragmentShader.includes('// authored'));assert.ok(s.fragmentShader.includes('tlsReflect'));
 assert.equal(shared.onBeforeCompile,hook);assert.equal(wet.stats().materials,1);
 wet.setEnabled(false);assert.equal(material.onBeforeCompile,hook);assert.equal(material.customProgramCacheKey,key);wet.dispose();
});
