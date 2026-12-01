import test from 'node:test';
import assert from 'node:assert/strict';
import {createSovietMaterials,patchSovietShader,classifySovietMaterial} from '../soviet_materials.js';
import {normalizeGraphics} from '../graphics_settings.js';
const source=()=>({vertexShader:'#include <common>\nvoid main(){\n#include <begin_vertex>\n}',fragmentShader:'#include <common>\nvoid main(){\n#include <color_fragment>\n#include <opaque_fragment>\n}'});
test('ground cover profile composes with authored hook and restores it exactly',()=>{
 const hook=s=>{s.fragmentShader+='\n// authored';},key=()=> 'old';
 const material={isMeshStandardMaterial:true,map:{},onBeforeCompile:hook,customProgramCacheKey:key};
 const geometry={boundingBox:{min:{y:-.1},max:{y:.5}},computeBoundingBox(){}};
 const mesh={isMesh:true,isInstancedMesh:true,name:'ground-cover',material,geometry};
 const styles=createSovietMaterials({traverse:fn=>fn(mesh)},null,[]);
 assert.equal(classifySovietMaterial(mesh,material,null,new Set()),'grass');
 styles.setEnabled(true);const shader=source();material.onBeforeCompile(shader);
 assert.ok(shader.fragmentShader.includes('// authored'));assert.ok(shader.fragmentShader.includes('tlsPlant'));
 assert.ok(shader.vertexShader.includes('instanceMatrix[3].xz'));assert.ok(material.customProgramCacheKey().includes('old|tls-soviet'));
 styles.setEnabled(false);assert.equal(material.onBeforeCompile,hook);assert.equal(material.customProgramCacheKey,key);
 styles.setEnabled(true);styles.dispose();assert.equal(material.onBeforeCompile,hook);
});
test('actor rim opt-in, transparent and shader materials excluded',()=>{
 const shader=source();assert.ok(patchSovietShader(shader,'actor',{rim:true}));assert.ok(shader.fragmentShader.includes('tlsRim'));
 assert.equal(classifySovietMaterial({isMesh:true},{transparent:true,isMeshStandardMaterial:true},null,new Set()),null);
 assert.equal(normalizeGraphics({style:7}).style,6);assert.equal(normalizeGraphics({style:8}).style,6);assert.equal(normalizeGraphics().style,1);
});
