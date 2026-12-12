// Pooled night ambience: no per-particle lights, no per-puff meshes or allocations on update.
export function createLastBusEffects(T,{scene,camera,height,camp,fireAtlas,mushroomSites,rnd=Math.random,mistSites=[]}){
 const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
 const fireY=height(camp.x,camp.z),fireLight=new T.PointLight(0xffa34f,57,20,2);fireLight.position.set(camp.x,fireY+1.12,camp.z);scene.add(fireLight);
 function canvasTexture(w,h,paint){const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.magFilter=T.LinearFilter;t.minFilter=T.LinearFilter;t.generateMipmaps=false;return t;}
 const flameMap=fireAtlas||canvasTexture(96,128,(c,w,h)=>{
  const g=c.createLinearGradient(0,h,0,0);g.addColorStop(0,'rgba(255,230,138,0)');g.addColorStop(.17,'#fff0af');g.addColorStop(.48,'#ffb545');g.addColorStop(.75,'rgba(239,78,23,.85)');g.addColorStop(1,'rgba(255,87,20,0)');c.fillStyle=g;
  c.beginPath();c.moveTo(20,120);c.bezierCurveTo(2,81,39,76,33,45);c.bezierCurveTo(55,66,50,21,64,5);c.bezierCurveTo(56,50,88,60,78,77);c.bezierCurveTo(100,111,76,125,20,120);c.fill();
 });
 if(fireAtlas){flameMap.colorSpace=T.SRGBColorSpace;flameMap.magFilter=T.LinearFilter;flameMap.minFilter=T.LinearFilter;flameMap.generateMipmaps=false;flameMap.repeat.set(1/12,1/11);flameMap.offset.set(0,10/11);}
 const flame=new T.Sprite(new T.SpriteMaterial({map:flameMap,color:0xffffff,transparent:true,depthWrite:false,toneMapped:false}));flame.center.set(.5,.10);flame.position.set(camp.x,fireY+.20,camp.z);flame.scale.set(1.65,1.9,1);scene.add(flame);
 // Per-point radius in metres, perspective scaling and a soft, evolving opacity envelope.
 const vertex='attribute float aSize;attribute float aAlpha;attribute vec3 aTint;varying float vAlpha;varying vec3 vTint;uniform float viewport;void main(){vAlpha=aAlpha;vTint=aTint;vec4 p=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*p;gl_PointSize=clamp(aSize*viewport*projectionMatrix[1][1]/max(.1,-p.z),1.,96.);}';
 const fragment='varying float vAlpha;varying vec3 vTint;uniform float soft;void main(){vec2 p=gl_PointCoord*2.0-1.0;float r=length(p);float n=sin(p.x*8.3+p.y*5.7)*sin(p.y*10.4-p.x*4.1)*.075;float a=soft>0.5?pow(max(0.,1.-r+n),1.85):pow(max(0.,1.-r),2.6);if(a*vAlpha<.003)discard;gl_FragColor=vec4(vTint,a*vAlpha); #include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
 function pool(count,smoke=false){const positions=new Float32Array(count*3),sizes=new Float32Array(count),alpha=new Float32Array(count),tints=new Float32Array(count*3),geo=new T.BufferGeometry();
  for(const [name,data,size] of [['position',positions,3],['aSize',sizes,1],['aAlpha',alpha,1],['aTint',tints,3]])geo.setAttribute(name,new T.BufferAttribute(data,size).setUsage(T.DynamicDrawUsage));
  const m=new T.ShaderMaterial({uniforms:{viewport:{value:innerHeight*.45},soft:{value:smoke?1:0}},vertexShader:vertex,fragmentShader:fragment.replace('; #include',';\n#include'),transparent:true,depthWrite:false,blending:smoke?T.NormalBlending:T.AdditiveBlending,toneMapped:false});
  const points=new T.Points(geo,m);points.frustumCulled=false;scene.add(points);
  return {count,positions,sizes,alpha,tints,geo,m,points,mark(){for(const a of Object.values(geo.attributes))a.needsUpdate=true;m.uniforms.viewport.value=innerHeight*.45;}};
 }
 // A handful of soft, low sheets in actual terrain hollows. No full-screen haze.
 const mistGeo=new T.PlaneGeometry(1,1),mistMat=new T.ShaderMaterial({uniforms:{time:{value:0}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float time;varying vec2 vUv;void main(){vec2 p=(vUv-.5)*2.;float a=pow(max(0.,1.-dot(p,p)),2.3);float n=.66+.18*sin(p.x*8.+p.y*4.+time*.13)+.12*sin(p.x*15.-p.y*7.-time*.09);gl_FragColor=vec4(.17,.29,.39,a*n*.115);}',transparent:true,depthWrite:false,side:T.DoubleSide});
 for(const [x,z,r] of mistSites){for(let i=0;i<2;i++){const mist=new T.Mesh(mistGeo,mistMat);mist.rotation.x=-Math.PI/2;mist.rotation.z=.35*i;mist.scale.set(r*2,r*1.35,1);mist.position.set(x,height(x,z)+.42+i*.55,z);scene.add(mist);}}
 const smoke=pool(168,true),air=pool(280),embers=pool(48);let cursor=0,time=0,emberCursor=0,fireCarry=0,smokeCarry=0;
 const particles=Array.from({length:smoke.count},()=>({age:10,life:0,x:0,y:0,z:0,vx:0,vy:0,vz:0,size:0,spread:0,phase:0,warm:0,opacity:0}));
 const sparks=Array.from({length:embers.count},()=>({life:0,age:10,x:0,y:0,z:0,vx:0,vy:0,vz:0,phase:0}));
 const motes=Array.from({length:air.count},(_,i)=>{const site=mushroomSites[i%mushroomSites.length]||[0,0],spore=i<140,near=!spore&&i<215,x=spore?site[0]+(rnd()-.5)*6:near?camp.x+(rnd()-.5)*35:(rnd()-.5)*200,z=spore?site[1]+(rnd()-.5)*6:near?camp.z+(rnd()-.5)*35:(rnd()-.5)*200;return {x,z,y:height(x,z)+.4+rnd()*(spore?1.6:4.4),phase:rnd()*6.28,rate:.38+rnd()*.65,spore};});
 const write=(p,i,x,y,z,size,a,r,g,b)=>{p.positions.set([x,y,z],i*3);p.sizes[i]=size;p.alpha[i]=a;p.tints.set([r,g,b],i*3);};
 function emitSmoke(origin,dir=null,exhale=false,large=false){
  if(!origin||origin.distanceToSquared(camera.position)>55**2)return;
  const p=particles[cursor++%particles.length],warm=Math.max(0,1-Math.hypot(origin.x-camp.x,origin.z-camp.z)/10);
  Object.assign(p,{age:0,life:large?3.7+rnd()*2.2:exhale?1.9+rnd()*.8:2.5+rnd()*1.25,x:origin.x,y:origin.y,z:origin.z,
   vx:(dir?.x||0)*(exhale?.34:.035)+(rnd()-.5)*.045,vy:large?.43:exhale?.10:.19+rnd()*.075,vz:(dir?.z||0)*(exhale?.34:.035)+(rnd()-.5)*.045,
   size:large?.22:exhale?.10:.025,spread:large?.19:exhale?.13:.077,phase:rnd()*6.28,warm,opacity:large?.19:exhale?.29:.48});
 }
 function spark(){const p=sparks[emberCursor++%sparks.length];Object.assign(p,{age:0,life:1.6+rnd()*2.5,x:camp.x+(rnd()-.5)*.58,y:fireY+.35+rnd()*.5,z:camp.z+(rnd()-.5)*.58,vx:(rnd()-.5)*.38,vy:.6+rnd()*.85,vz:(rnd()-.5)*.38,phase:rnd()*6.28});}
 function update(dt){time+=dt;mistMat.uniforms.time.value=time;const frame=Math.floor(time*23)%132;if(fireAtlas)flameMap.offset.set(frame%12/12,(10-Math.floor(frame/12))/11);
  const wobble=Math.sin(time*8.3)*.035+Math.sin(time*13.7)*.025;flame.scale.set(1.64+wobble,1.92+wobble*2,1);flame.material.rotation=Math.sin(time*1.7)*.015;fireLight.intensity=54+Math.sin(time*9.1)*3+Math.sin(time*15.3)*1.5+Math.sin(time*3.1)*3;
  fireCarry+=dt*12;while(fireCarry>=1){fireCarry--;spark();}smokeCarry+=dt*3;while(smokeCarry>=1){smokeCarry--;emitSmoke(new T.Vector3(camp.x+(rnd()-.5)*.2,fireY+1.22,camp.z+(rnd()-.5)*.2),null,false,true);}
  for(let i=0;i<particles.length;i++){const p=particles[i];p.age+=dt;if(p.age>=p.life){smoke.alpha[i]=0;continue;}const a=p.age/p.life,drift=Math.sin(time*.7+p.phase)*.045;
   p.x+=(p.vx+.07+drift)*dt;p.y+=p.vy*dt;p.z+=(p.vz+Math.cos(time*.8+p.phase)*.047)*dt;p.vx*=Math.exp(-dt*.8);p.vz*=Math.exp(-dt*.8);
   const fade=clamp(p.age/.13)*(1-a)**1.5,w=p.warm;write(smoke,i,p.x,p.y,p.z,p.size+p.spread*p.age,fade*p.opacity,.47+w*.23,.57+w*.045,.68-w*.17);}
  for(let i=0;i<sparks.length;i++){const p=sparks[i];p.age+=dt;if(p.age>=p.life){embers.alpha[i]=0;continue;}p.x+=(p.vx+Math.sin(time*3+p.phase)*.18)*dt;p.y+=p.vy*dt;p.z+=(p.vz+Math.cos(time*2+p.phase)*.16)*dt;const a=1-p.age/p.life;write(embers,i,p.x,p.y,p.z,.042+a*.018,a*(.55+.45*Math.sin(time*6+p.phase)**2),1,.23+.5*a,.045);}
  for(let i=0;i<motes.length;i++){const p=motes[i],t=time*p.rate+p.phase,flicker=.15+.85*(.5+.5*Math.sin(t*2.2+Math.sin(t*.43)))**2;
   write(air,i,p.x+Math.sin(t)*.85,p.y+Math.cos(t*1.1)*.25,p.z+Math.cos(t*.8)*.8,p.spore?.11:.14,flicker*(p.spore?.44:.78),p.spore?.18:.82,p.spore?.62:.87,p.spore?1:.35);}
  smoke.mark();embers.mark();air.mark();
 }
 return {update,emitSmoke,fireLight};
}
