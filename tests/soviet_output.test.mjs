import test from 'node:test';
import assert from 'node:assert/strict';
import {filmResponse,createGrainRanks,bakeGrain,GRAIN_SIZE,injectSovietOutput,createSovietOutput} from '../soviet_output.js';
import {normalizeGraphics} from '../graphics_settings.js';
test('film response has a monotonic toe and soft shoulder, preserves black',()=>{
 assert.ok(filmResponse(0)<1e-8);
 let old=0;for(let i=0;i<=4000;i++){const y=filmResponse(i/1000);assert.ok(y>=old-1e-9&&y<=1);old=y;}
 assert.ok(filmResponse(.18)>.08&&filmResponse(.18)<.22);
 assert.ok(filmResponse(2)-filmResponse(1)<filmResponse(1)-filmResponse(0));
});
test('periodic void-and-cluster ranks are deterministic and repel neighbors',()=>{
 const size=32,r=createGrainRanks(size);assert.deepEqual(r,createGrainRanks(size));assert.equal(new Set(r).size,size*size);
 let adjacent=0;for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(r[y*size+x]<size*size/2&&r[y*size+(x+1)%size]<size*size/2)adjacent++;
 assert.ok(adjacent<size*size*.22);
 const bytes=bakeGrain();assert.equal(bytes.length,GRAIN_SIZE**2*4);
 for(let c=0;c<3;c++){const hist=new Uint16Array(256);for(let i=c;i<bytes.length;i+=4)hist[bytes[i]]++;assert.ok(hist.every(x=>x===16));}
});
const source='precision highp float;\nuniform float toneMappingExposure;\nvarying vec2 vUv;\nvoid main(){\n#ifdef LINEAR_TONE_MAPPING\ngl_FragColor.rgb=vec3(1.);\n#endif\n// color space\n#ifdef SRGB_TRANSFER\ngl_FragColor=sRGBTransferOETF(gl_FragColor);\n#endif\n}';
test('one response before sRGB, dither after sRGB; output pass owns texture',()=>{
 const shader=injectSovietOutput(source);
 assert.ok(!shader.includes('#ifdef LINEAR_TONE_MAPPING'));assert.ok(shader.indexOf('gl_FragColor.rgb = tlsFilm')<shader.indexOf('gl_FragColor=sRGBTransferOETF'));
 assert.ok(shader.indexOf('gl_FragColor.rgb = tlsFinish')>shader.indexOf('gl_FragColor=sRGBTransferOETF'));assert.throws(()=>injectSovietOutput('invalid'));
 class Pass{constructor(){this.uniforms={};this.material={fragmentShader:source};}dispose(){this.disposed=true;}}
 class DataTexture{dispose(){this.disposed=true;}}
 const p=createSovietOutput({DataTexture,NearestFilter:1,RGBAFormat:2,UnsignedByteType:3},Pass);assert.equal(p.renderToScreen,true);p.dispose();assert.ok(p.disposed&&p.uniforms.tlsGrain.value.disposed);
 assert.equal(normalizeGraphics({style:7}).style,6);assert.equal(normalizeGraphics({style:8}).style,6);assert.equal(normalizeGraphics().style,1);
});
