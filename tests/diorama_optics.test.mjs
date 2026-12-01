import test from 'node:test';
import assert from 'node:assert/strict';
import {macroComposite,lightComposite} from '../diorama_optics.js';
import {createReliefMaterials,patchReliefShader,isReliefSurface} from '../relief_materials.js';
import {readFileSync} from 'node:fs';
test('both optics patch the actual Legacy composite contract',()=>{
 const file=readFileSync(new URL('../graphics_pipeline_legacy.js',import.meta.url),'utf8');
 const block=file.match(/const composite=\[([\s\S]*?)\]\.join/)[1];
 const source=block.split('\n').map(line=>line.trim()).filter(line=>line.startsWith("'")).map(line=>line.slice(1,line.lastIndexOf("'"))).join('\n');
 const macro=macroComposite(source),light=lightComposite(source);
 assert.ok(macro.includes('lensSum/lensWeight'));assert.ok(macro.includes('sampleZ-z'));
 assert.ok(light.includes('lightMask/8.0'));assert.ok(light.includes('sceneMask'));
 assert.ok(!source.includes('lensSum'));assert.throws(()=>macroComposite('invalid'));
});
test('relief preserves existing shader hooks and shared excluded materials',()=>{
 const hook=s=>{s.fragmentShader+='\n// authored';},key=()=> 'old';
 const material={isMeshStandardMaterial:true,map:{name:'concrete'},onBeforeCompile:hook,customProgramCacheKey:key};
 const mesh={isMesh:true,material};
 const shared={...material},other={isMesh:true,material:shared},leaf={isMesh:true,name:'leaf',material:shared};
 const styles=createReliefMaterials({traverse:fn=>[mesh,other,leaf].forEach(fn)},null,[]);
 styles.setEnabled(true);
 const shader={fragmentShader:'#include <color_fragment>\n#include <normal_fragment_maps>'};material.onBeforeCompile(shader);
 assert.ok(shader.fragmentShader.includes('tlsGrad'));assert.ok(shader.fragmentShader.includes('// authored'));assert.equal(shared.onBeforeCompile,hook);
 assert.ok(material.customProgramCacheKey().includes('old|tls-relief'));
 styles.setEnabled(false);assert.equal(material.onBeforeCompile,hook);assert.equal(material.customProgramCacheKey,key);
 assert.equal(patchReliefShader({fragmentShader:'invalid'},.05),false);
 assert.equal(isReliefSurface({isMesh:true},{...material,alphaTest:.42},null,new Set()),false);
 styles.dispose();
});
