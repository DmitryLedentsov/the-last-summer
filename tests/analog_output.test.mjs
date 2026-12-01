import test from 'node:test';
import assert from 'node:assert/strict';
import {bakeAnalogGrain,GRAIN_SIZE,injectAnalogFinish,createAnalogOutput,cinematicShader} from '../analog_output.js';
test('periodic grain is deterministic, balanced and high-frequency',()=>{
 const a=bakeAnalogGrain(),b=bakeAnalogGrain();assert.deepEqual(a,b);assert.equal(a.length,GRAIN_SIZE**2);
 const hist=new Array(256).fill(0);for(const n of a)hist[n]++;assert.ok(hist.every(n=>n===16));
 let cov=0;for(let y=0;y<GRAIN_SIZE;y++)for(let x=0;x<GRAIN_SIZE;x++)cov+=(a[y*GRAIN_SIZE+x]-127.5)*(a[y*GRAIN_SIZE+(x+1)%GRAIN_SIZE]-127.5);
 assert.ok(cov<0);
});
test('analog finish is appended after stock output conversion and releases resources',()=>{
 const source='varying vec2 vUv; void main(){ gl_FragColor = vec4(1.); }';
 const shader=injectAnalogFinish(source,'film');assert.ok(shader.indexOf('gl_FragColor.rgb = analogFinish')>shader.indexOf('gl_FragColor = vec4'));
 assert.throws(()=>injectAnalogFinish('invalid','film'));
 class Pass{constructor(){this.uniforms={};this.material={fragmentShader:source,uniforms:this.uniforms};}dispose(){this.disposed=true;}}
 class DataTexture{dispose(){this.disposed=true;}}
 const p=createAnalogOutput({DataTexture,RedFormat:1,NearestFilter:2},Pass,'film');
 assert.equal(p.renderToScreen,true);assert.ok(p.material.needsUpdate);assert.equal(p.uniforms.analogGrain.value.minFilter,2);
 p.dispose();assert.equal(p.disposed,true);assert.equal(p.uniforms.analogGrain.value.disposed,true);
});

test('three distinct cinematic shaders, removed Analog rejected',()=>{const shaders=['noir','film','paint'].map(cinematicShader);assert.equal(new Set(shaders).size,3);assert.throws(()=>cinematicShader('analog'));for(const s of shaders)assert.ok(s.includes('suppressGreen'));});
