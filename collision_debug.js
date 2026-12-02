// Debug only: same data consumed by movement, camera, bullets and LOS.
export function colliderTop(c,ground){
 return c.top??(ground+(!c.poly&&c.x0!==undefined&&c.x1-c.x0>15&&c.z1-c.z0>10?48:c.poly?3.3:'r'in c?1.3:2.8));
}
export function outline(c){
 if(c.poly)return c.poly;
 if('r'in c)return Array.from({length:16},(_,i)=>[c.x+c.r*Math.cos(i*Math.PI/8),c.z+c.r*Math.sin(i*Math.PI/8)]);
 return [[c.x0,c.z0],[c.x1,c.z0],[c.x1,c.z1],[c.x0,c.z1]];
}
export function collisionDebugLines(colliders,height){
 const movement=[],rays=[];
 function line(arr,a,b){arr.push(...a,...b);}
 function ring(arr,poly,y){
  for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];line(arr,[a[0],y(a),a[1]],[b[0],y(b),b[1]]);}
 }
 function volume(poly,bottom,top){ring(rays,poly,bottom);ring(rays,poly,top);for(const p of poly)line(rays,[p[0],bottom(p),p[1]],[p[0],top(p),p[1]]);}
 for(const c of colliders){const poly=outline(c),ground=p=>height(p[0],p[1]);
  ring(movement,poly,p=>ground(p)+.075);
  if(c.raySlices){for(const slice of c.raySlices)volume(outline(slice),()=>slice.bottom,()=>slice.top);}
  else volume(poly,p=>ground(p)-.1,p=>colliderTop(c,ground(p)));
 }
 return {movement,rays};
}
export function createCollisionDebug(T,scene,colliders,height){
 const {movement,rays}=collisionDebugLines(colliders,height),root=new T.Group();
 root.name='collision-debug';root.renderOrder=100;
 for(const [data,color] of [[movement,0xffae35],[rays,0x3de8f4]]){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(data,3));g.computeBoundingSphere();
  const lines=new T.LineSegments(g,new T.LineBasicMaterial({color,depthTest:false,depthWrite:false,transparent:true,opacity:.75,toneMapped:false}));lines.renderOrder=100;root.add(lines);
 }
 scene.add(root);return root;
}
