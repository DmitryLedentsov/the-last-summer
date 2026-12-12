import test from 'node:test';
import assert from 'node:assert/strict';
import {busTextureRole,VAEL_TEXTURES,applyDiffuseTexture} from '../lastbus_materials.js';
import {existsSync} from 'node:fs';
test('exact original FBX material and mesh names map to the correct atlas',()=>{
 assert.equal(busTextureRole('Bus','nambus_basecolor'),'body');
 for(const name of ['bus_wheel_rl','bus_wheel.fr','bus_wheel_fl','bus_wheel_rr'])assert.equal(busTextureRole(name,'nambus_wheel_basecolor'),'wheel');
 assert.equal(busTextureRole('not-a-bus','other'),null);
 assert.equal(VAEL_TEXTURES.vaelkor,'eye texture ground.png');
});
test('diffuse atlas binding replaces the incomplete FBX material state',()=>{
 const map={},material={color:{set(v){this.value=v;}},transparent:true,opacity:.2,alphaMap:{}};
 assert.equal(applyDiffuseTexture(material,map),true);assert.equal(material.map,map);assert.equal(material.color.value,0xffffff);assert.equal(material.opacity,1);assert.equal(material.transparent,false);assert.equal(material.alphaMap,null);assert.equal(material.needsUpdate,true);
});
test('if the optional asset pack is checked in, required texture files exist',()=>{
 const base=new URL('../assets/survival/lastbus/',import.meta.url);
 if(!existsSync(new URL('pack.json',base)))return;
 for(const p of ['bus/bus_basecolor.png','bus/nambus_wheel_basecolor.png','vael/'+VAEL_TEXTURES.vael,'vael/'+VAEL_TEXTURES.vaelkor])assert.ok(existsSync(new URL(p,base)),p);
});
