// Big-endian binary map format TLS2. The exported collider shapes and height
// samples originate in the actual browser world, not independently regenerated.
export function encodePhysics(data){
 const chunks=[],number=(v)=>typeof v==='number'&&Number.isFinite(v),f64=v=>{const b=Buffer.allocUnsafe(8);b.writeDoubleBE(number(v)?v:NaN);chunks.push(b);},i32=v=>{const b=Buffer.allocUnsafe(4);b.writeInt32BE(v);chunks.push(b);};
 function bounds(c){return {x0:c.x0??c.x-c.r,x1:c.x1??c.x+c.r,z0:c.z0??c.z-c.r,z1:c.z1??c.z+c.r};}
 function shape(c){const b=bounds(c);for(const v of [b.x0,b.x1,b.z0,b.z1,c.x??0,c.z??0,c.r??-1,c.bottom,c.top])f64(v);
  const poly=c.poly||[];i32(poly.length);for(const [x,z] of poly){f64(x);f64(z);}
  const slices=c.raySlices||[];i32(slices.length);for(const s of slices)shape(s);
 }
 i32(0x544c5332);const name=Buffer.from(data.id,'utf8'),len=Buffer.alloc(2);len.writeUInt16BE(name.length);chunks.push(len,name);
 for(const n of [data.limit,data.half,data.step,...data.spawn])f64(n);i32(data.side);
 const heights=Buffer.allocUnsafe(data.heights.length*4);for(let i=0;i<data.heights.length;i++)heights.writeFloatBE(data.heights[i],i*4);chunks.push(heights,Buffer.from(data.access));
 i32(data.colliders.length);for(const c of data.colliders){shape(c);const b=c.rayBounds||bounds(c);for(const n of [b.x0,b.x1,b.z0,b.z1]){if(!number(n))throw Error('Invalid collider bound: '+JSON.stringify(c).slice(0,150));f64(n);}}
 return Buffer.concat(chunks);
}
