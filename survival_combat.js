import {colliderTop,createCollisionDebug} from './collision_debug.js?v=089';
import {disposeResources} from './resource_lifecycle.js?v=081';
import {createActorGrid} from './actor_grid.js?v=081';
import {physicalMuzzle} from './physical_weapon.js?v=081';
import {bakeCorpse,disposeCorpse} from './corpse_mesh.js?v=081';
import {createSpatialGrid} from './spatial_grid.js?v=068';
import {spawnScale} from './map_registry.js?v=063';
import {inflateSync} from 'three/addons/libs/fflate.module.js';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {VAEL_TEXTURES,applyDiffuseTexture} from './lastbus_materials.js?v=094';
import {monsterClipRoles,monsterMotionRole,attackAnimationRate,eyeBodyMotion} from './monster_animation.js?v=093';
import {prepareMalorian, socketPoint, MALORIAN} from './malorian_weapon.js?v=062';
import {clone as cloneRig} from 'three/addons/utils/SkeletonUtils.js';
import {hitsCollider,hitsTreeRay} from './tree_collision.js?v=061';
import {RULES as R,newCombat,canFire,fire,roll,reload,tickCombat,rollProgress,spread,sphereHit} from './duel_rules.js?v=073';
import {createCombatFX} from './duel_fx.js?v=081';
import {IMPACT_TIME,impactMotion,recoilMotion,fallMotion,fallDirection,impactSurface} from './combat_presentation.js?v=078';
import {makeSightCache,createHitFeedback,createProfiler,steeringChoice,takePoseDelta} from './duel_perf.js?v=081';
import {createPlayerInput,keyCode,playerMotion,reticleDiameter} from './player_input.js?v=047';
import {analogSpeed,approach,strideLength,gaitStride,movementFacing,sprintAvailable,createPoseLayer,locomotionMode,legacyLocomotion} from './character_motion.js?v=061';
import {createLegSolver} from './leg_ik.js?v=061';
import {botAimProfile,botAimError,botReadyToShoot} from './bot_aim.js?v=079';
import {IDLE_DELAY,idleActivity,advanceIdle,makeQuietIdle} from './idle_animation.js?v=092';
import {weaponPoseState,boundedAim,poseReach,reloadMotion} from './weapon_pose.js?v=073';
import {createGraphicsMenu} from './graphics_menu.js?v=090';
import {createGraphics} from './graphics_presets.js?v=091';
import {createRenderPose} from './render_pose.js?v=048';
import {smokingFrame,smokeHeal,isEnemy} from './lastbus_incident.js?v=092';
import {predictedPosition} from './network_tracks.js?v=100';
import {createOnlineSmoke} from './online_smoke.js?v=100';
import {createTouchControls,mergeMotion} from './touch_controls.js?v=081';

export async function startSurvival({THREE:T,scene,camera,renderer,level,height,free,colliders,terrain,treeBatches,sun,extraTextures=[],vegetation=null,physics=null,localShadowRadius=0,waterLevel=null,staticBatchStats=null,canEnter=()=>true,interactions=[],updateEnvironment=()=>{},incident=null,network=null,population={bots:R.botCount,monsters:R.monsterCount}}){
 const restEnabled=!!incident||!!network,cooperative=!!incident&&(!network||network.mode==='siege');
 const lifetime=new AbortController(),listen=(target,type,fn,capture=false)=>target.addEventListener(type,fn,{capture,signal:lifetime.signal});
 const $=s=>document.querySelector(s), menu=$('#menu'), start=$('#start'), status=$('#status'), dot=$('#dot'), hud=$('#hud'), hint=$('#hint');
 const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), up=V(0,1,0), clamp=T.MathUtils.clamp;
 const dir=a=>V(Math.sin(a),0,Math.cos(a)), world=o=>o.getWorldPosition(V());
 const base=new URL('./assets/survival/',import.meta.url), url=p=>new URL(p,base).href;
 const paths=new Map();for(const n of ['body radition guy (1).png','guantelets radiation.png','mask radition (1).png','shoes radiation guy.png'])paths.set(n.toLowerCase(),url('hero/'+n));paths.set('monsterpsx_diffuse.png',url('monster/MonsterPSX_Diffuse.png'));
 const mgr=new T.LoadingManager();mgr.setURLModifier(p=>{if(p.startsWith('data:')||p.startsWith('blob:'))return p;let n=p.split(/[\\/]/).pop();try{n=decodeURIComponent(n)}catch{}return paths.get(n.toLowerCase())||p;});
 const fbx=new FBXLoader(mgr), tx=new T.TextureLoader(mgr);
 function tune(t){if(t){t.colorSpace=T.SRGBColorSpace;t.magFilter=T.NearestFilter;t.minFilter=T.NearestMipmapLinearFilter;}return t;}
 status.textContent='Загрузка скелетов и оружия…';
 const [heroSrc,monsterSrc,gunSrc,gunTex,monsterTex,...heroTex]=await Promise.all([(async()=>{const response=await fetch(url('hero/light hazmat suit.fbx.deflate'));if(!response.ok)throw Error('Hero asset: '+response.status);const bytes=inflateSync(new Uint8Array(await response.arrayBuffer()));return fbx.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),url('hero/'));})(),fbx.loadAsync(url('monster/MonsterPSX.fbx')),fbx.loadAsync(url('malorian/Malorian.fbx')),tx.loadAsync(url('malorian/Textures/Malorian_Base.png')),tx.loadAsync(url('monster/MonsterPSX_Diffuse.png')),...['body radition guy (1).png','shoes radiation guy.png','mask radition (1).png','guantelets radiation.png'].map(n=>tx.loadAsync(url('hero/'+n)))]);
 function prepare(o,monster=false){o.traverse(n=>{if(!n.isMesh)return;if(/^WGT_/i.test(n.name)){n.visible=false;return;}n.castShadow=true;n.receiveShadow=true;n.frustumCulled=false;for(const m of Array.isArray(n.material)?n.material:[n.material]){if(!m)continue;if(monster)m.map=monsterTex;else{const i=[/body/i,/pies|shoe/i,/mask/i,/mano|glove/i].findIndex(re=>re.test(m.name));if(i>=0)m.map=heroTex[i];}tune(m.map);m.color?.set(0xffffff);m.transparent=false;m.opacity=1;m.alphaTest=0;m.specular?.setScalar(.035);m.needsUpdate=true;}});return o;}
 prepare(heroSrc);prepare(monsterSrc,true);
 let heavySrc=null,cigSrc=null;const additionalMonsters=[],extraSources=[];
 const hasExtra=incident?.hasPack||!!network&&await fetch(url('lastbus/pack.json')).then(r=>r.ok).catch(()=>false);
 if(hasExtra){
  const root='lastbus/';
  function loader(folder,names,aliases={}){const lm=new T.LoadingManager(),lookup=new Map(names.map(n=>[n.toLowerCase(),url(root+folder+'/'+n)]));for(const [name,target] of Object.entries(aliases))lookup.set(name.toLowerCase(),url(root+folder+'/'+target));lm.setURLModifier(p=>{if(/^(blob:|data:)/.test(p))return p;let n=p.split(/[\\/]/).pop();try{n=decodeURIComponent(n);}catch{}return lookup.get(n.toLowerCase())||p;});return new FBXLoader(lm);}
  async function optional(label,fn){try{return await fn();}catch(e){console.warn('Last Bus asset fallback:',label,e);return null;}}
  function prepareExtra(src,map=null){if(!src)return null;const remove=[];src.traverse(o=>{if(o.isCamera||o.isLight||/^WGT_/i.test(o.name))remove.push(o);if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;for(const m of Array.isArray(o.material)?o.material:[o.material]){if(!m)continue;if(map)m.map=map;tune(m.map);if(m.map)m.color?.set(0xffffff);m.specular?.setScalar(.035);m.needsUpdate=true;}});remove.forEach(o=>o.removeFromParent());extraSources.push(src);return src;}
  const heavyLoader=loader('heavy',['body radition guy.png','body radition guy(1).png','guantelets radiation.png','guantelets radiation(1).png','shoes radiation guy.png','shoes radiation guy(1).png']);
  const cigLoader=loader('cigarette',['CigaretteTexture.png','packFrontTexture.png','packFrontTextureLowPoly.png']);
  const mycoLoader=loader('myco',['MycoCrawler_PSX_BaseColor.png']);
  const vaelLoader=loader('vael',['eye texture 1.png','eye texture 2.png','eye texture 3.png','eye texture ground.png'],{'eye texture.png':VAEL_TEXTURES.vaelkor});
  const [heavy,cig,myco,vael,kor]=await Promise.all([
   optional('Heavy',async()=>{const res=await fetch(url(root+'heavy/heavy.fbx.deflate'));if(!res.ok)throw Error('Missing Heavy');const bytes=inflateSync(new Uint8Array(await res.arrayBuffer()));const src=heavyLoader.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),url(root+'heavy/'));const body=await tx.loadAsync(url(root+'heavy/body radition guy.png'));src.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){if(!m)continue;if(/body|mask/i.test(m.name))m.map=body;else if(/pies|shoe/i.test(m.name))m.map=heroTex[1];else if(/mano|glove/i.test(m.name))m.map=heroTex[3];}});return prepareExtra(src);}),
   optional('Cigarette',async()=>{const [src,map]=await Promise.all([cigLoader.loadAsync(url(root+'cigarette/CigaretteFull.fbx')),tx.loadAsync(url(root+'cigarette/CigaretteTexture.png'))]);return prepareExtra(src,map);}),
   optional('MycoCrawler',async()=>{const [src,map]=await Promise.all([mycoLoader.loadAsync(url(root+'myco/MycoCrawler_PSX.fbx')),tx.loadAsync(url(root+'myco/MycoCrawler_PSX_BaseColor.png'))]);return prepareExtra(src,map);}),
   optional('Vael',async()=>{
    // This GLB contains only Vael's own rig, embedded texture and the short
    // authored blink. VaelKor's GLB contains two separate rigs; retain its FBX.
    try{const g=await new GLTFLoader().loadAsync(url(root+'vael/Vael.glb'));g.scene.animations=g.animations;return prepareExtra(g.scene);}
    catch(e){console.warn('Vael GLB fallback',e);const [src,map]=await Promise.all([vaelLoader.loadAsync(url(root+'vael/Vael.fbx')),tx.loadAsync(url(root+'vael/'+VAEL_TEXTURES.vael))]);src.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])applyDiffuseTexture(m,map);});return prepareExtra(src,map);}
   }),
   optional('VaelKor',async()=>{
    // The FBX requests eye texture.png; the source archive actually calls it
    // eye texture ground.png. It is pixel-identical to the embedded GLB image.
    const [src,map]=await Promise.all([vaelLoader.loadAsync(url(root+'vael/VaelKor.fbx')),tx.loadAsync(url(root+'vael/'+VAEL_TEXTURES.vaelkor))]);
    src.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){applyDiffuseTexture(m,map);}});
    return prepareExtra(src,map);
   })
  ]);
  if(heavy?.animations?.some(c=>/idle/i.test(c.name))&&heavy.animations.some(c=>/run/i.test(c.name)))heavySrc=heavy;
  if(cig)cigSrc=cig;
  for(const [src,kind,h,hp,speed,damage] of [[myco,'myco',.83,65,3.55,16],[vael,'vael',1.18,65,1.9,15],[kor,'vaelkor',2.45,175,2.1,34]])if(src?.animations?.length){
   const roles=monsterClipRoles(kind,src.animations);
   if(!roles?.idle||!roles.walk||!roles.run||(kind!=='myco'&&!roles.attack)){console.warn('Incomplete authored monster animation set',kind,src.animations.map(x=>x.name));continue;}
   additionalMonsters.push({src,kind,h,hp,speed,damage,roles});
   console.info('Last Bus animation mapping',kind,roles);

  }
 }
 const cigaretteTemplate=restEnabled?new T.Group():null;
 if(cigaretteTemplate){
  let loaded=false;
  if(cigSrc)try{
   const pivot=new T.Group();pivot.add(cigSrc);pivot.updateMatrixWorld(true);let b=new T.Box3().setFromObject(pivot,true),size=b.getSize(V());
   if(size.y>=size.x&&size.y>=size.z)pivot.rotation.z=-Math.PI/2;else if(size.z>=size.x)pivot.rotation.y=Math.PI/2;
   pivot.updateMatrixWorld(true);b=new T.Box3().setFromObject(pivot,true);size=b.getSize(V());const factor=.085/size.x;
   if(Number.isFinite(factor)&&factor>0){const g=new T.Group();g.add(pivot);g.scale.setScalar(factor);const mid=b.getCenter(V());g.position.set(-b.min.x*factor,-mid.y*factor,-mid.z*factor);cigaretteTemplate.add(g);loaded=true;}
  }catch(e){console.warn('Cigarette proxy',e);}
  if(!loaded){const make=(length,x,color)=>{const m=new T.Mesh(new T.CylinderGeometry(.004,.004,length,7),new T.MeshStandardMaterial({color,roughness:.9}));m.rotation.z=-Math.PI/2;m.position.x=x;cigaretteTemplate.add(m);};make(.022,.011,0xb39363);make(.063,.0535,0xe3dfcd);}
 }

 for(const source of [heroSrc,monsterSrc]){const extra=[];source.traverse(o=>{if(o.isCamera||o.isLight)extra.push(o);});extra.forEach(o=>o.removeFromParent());}
 // WGT geometry is the author's Blender rig UI, not a part of the creature.
 const widgets=[];monsterSrc.traverse(o=>{if(o.isMesh&&/^WGT_/i.test(o.name))widgets.push(o)});widgets.forEach(o=>o.removeFromParent());
 function findBone(o,name){let result;const k=name.toLowerCase().replace(/[^a-z0-9]/g,'');o.traverse(n=>{if(n.isBone&&n.name.toLowerCase().replace(/[^a-z0-9]/g,'').endsWith(k))result=n;});return result;}
 function actor(src,h,kind){const model=cloneRig(src),root=new T.Group(),inner=new T.Group();root.add(inner);inner.add(model);root.updateMatrixWorld(true);const bounds=new T.Box3();model.traverse(o=>{if(!o.isMesh||!o.visible)return;o.geometry.computeBoundingBox();bounds.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));});const size=bounds.getSize(V()),center=bounds.getCenter(V());if(!Number.isFinite(size.y)||size.y<.0001)throw Error('Invalid character geometry');const scale=h/size.y;inner.scale.setScalar(scale);inner.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);root.updateMatrixWorld(true);
 const mixer=new T.AnimationMixer(model),actions={};const clips=src.animations||[];
 // Lock horizontal root translation to the source rig. Gameplay controls actual movement.
 const rootBone=findBone(model,kind==='hero'?'hips':'root');const localUp=rootBone?up.clone().applyQuaternion(rootBone.parent.getWorldQuaternion(new T.Quaternion()).invert()).normalize():up;
 for(const c of clips){const clip=c.clone();for(const t of clip.tracks){if(t.name.endsWith('.position')&&rootBone&&t.name.slice(0,-9)===rootBone.name){for(let i=0;i<t.values.length;i+=3){const original=V(t.values[i],t.values[i+1],t.values[i+2]);const p=rootBone.position.clone().addScaledVector(localUp,original.sub(rootBone.position).dot(localUp));t.values[i]=p.x;t.values[i+1]=p.y;t.values[i+2]=p.z;}}}actions[c.name.toLowerCase()]=mixer.clipAction(clip);}
 if(kind==='hero'){const idle=Object.entries(actions).find(([k])=>k.includes('idle'))?.[1];if(idle)actions.__quiet=mixer.clipAction(makeQuietIdle(T,idle.getClip(),model));}
 const findAction=keyword=>actions[keyword]? [keyword,actions[keyword]]:Object.entries(actions).find(([k])=>k.includes(keyword));
 let active=null,fading=null,fadeUntil=0;function play(keyword,once=false,fade=.13){const entry=findAction(keyword);if(!entry)return null;const a=entry[1];if(fading&&(fade===0||mixer.time>=fadeUntil)){fading.stop();fading=null;}if(a!==active){if(fading){fading.stop();fading=null;}if(active){if(fade>0){active.setEffectiveWeight(1).fadeOut(fade);fading=active;fadeUntil=mixer.time+fade;}else active.stop();}a.reset().setEffectiveTimeScale(1).setEffectiveWeight(1);a.setLoop(once?T.LoopOnce:T.LoopRepeat,once?1:Infinity);a.clampWhenFinished=once;if(active&&fade>0)a.fadeIn(fade);a.play();active=a;}return a;}
 const pivot=new T.Group();root.remove(inner);pivot.position.y=.88;inner.position.y-=.88;pivot.add(inner);root.add(pivot);return {root,model,inner,pivot,mixer,play,actions,hasClip:keyword=>!!findAction(keyword),resetAnimation(){active=null;fading=null;fadeUntil=0;}};}
 if(!heroSrc.animations.some(c=>/idle/i.test(c.name))||!heroSrc.animations.some(c=>/run/i.test(c.name)))throw Error('Анимации героя не прочитались');if(!monsterSrc.animations.some(c=>/attack/i.test(c.name))||!monsterSrc.animations.some(c=>/run/i.test(c.name)))throw Error('Анимации монстра не прочитались');
 const gunTemplate=prepareMalorian(T,gunSrc,tune(gunTex));

 function armed(source=heroSrc){const hero=actor(source,1.78,'hero');hero.play('__quiet');hero.mixer.update(.001);
 const arm=findBone(hero.model,'rightarm'),fore=findBone(hero.model,'rightforearm'),hand=findBone(hero.model,'righthand'),index=findBone(hero.model,'righthandindex1'),thumb=findBone(hero.model,'righthandthumb1');if(!arm||!fore||!hand)throw Error('Right arm rig missing');
 const socket=new T.Group();hand.add(socket);const gun=new T.Group();socket.add(gun);const weapon=gunTemplate.clone(true);gun.add(weapon);const muzzle=new T.Object3D();muzzle.position.set(...socketPoint(MALORIAN.muzzle));socket.add(muzzle);
 const la=findBone(hero.model,'leftarm'),lf=findBone(hero.model,'leftforearm'),lh=findBone(hero.model,'lefthand');const poseBones=[arm,fore,hand,...[la,lf,lh].filter(Boolean)];const poseBase=poseBones.map(b=>b.quaternion.clone());
 function setWorldQ(b,q){const pq=b.parent.getWorldQuaternion(new T.Quaternion());b.quaternion.copy(pq.invert().multiply(q));b.updateMatrixWorld(true);}
 function pointBone(b,child,goal){const a=world(b),d=world(child).sub(a).normalize(),w=goal.clone().sub(a).normalize();if(d.lengthSq()&&w.lengthSq()){const q=new T.Quaternion().setFromUnitVectors(d,w).multiply(b.getWorldQuaternion(new T.Quaternion()));setWorldQ(b,q);}}
 // The gun is calibrated in right-hand space once; it is not reattached every tick.
 function handBasis(finger,thumb,fallback){const x=finger?finger.position.clone().normalize():fallback.clone();
  if(x.lengthSq()<.1)x.copy(fallback);let y=thumb?thumb.position.clone():V(1,0,0);
  y.addScaledVector(x,-y.dot(x));if(y.lengthSq()<1e-6){y=Math.abs(x.y)<.8?V(0,1,0):V(0,0,1);y.addScaledVector(x,-y.dot(x));}y.normalize();
  return new T.Matrix4().makeBasis(x,y,x.clone().cross(y).normalize());}
 const gripBasis=handBasis(index,thumb,V(0,1,0)),gripInverse=gripBasis.clone().invert();
 const leftBasis=lh?handBasis(findBone(hero.model,'lefthandindex1'),findBone(hero.model,'lefthandthumb1'),V(0,1,0)).invert():null;
 const gripScale=hand.getWorldScale(V());
 socket.quaternion.setFromRotationMatrix(gripBasis);
 socket.position.copy(V(.055,-.015,0).applyMatrix4(gripBasis)).divide(gripScale);
 socket.scale.set(1/gripScale.x,1/gripScale.y,1/gripScale.z);
 const secondaryGrip=new T.Object3D();secondaryGrip.position.set(-.020,-.050,-.055);socket.add(secondaryGrip);
 // Malorian is a single pistol body mesh. Use a small PSX magazine proxy only while it is being handled.
 const magazine=new T.Mesh(new T.BoxGeometry(.033,.092,.026),new T.MeshStandardMaterial({color:0x373a38,roughness:.88,metalness:.08}));
 const magBase=V(-.020,-.087,.004);magazine.position.copy(magBase);magazine.visible=false;socket.add(magazine);
 function solveArm(upper,lower,wrist,target,hint){
  const origin=world(upper),middle=world(lower),tip=world(wrist),l=origin.distanceTo(middle),m=middle.distanceTo(tip);
  const delta=target.clone().sub(origin);if(l<.001||m<.001||delta.lengthSq()<1e-8)return;
  const len=clamp(delta.length(),Math.abs(l-m)+.001,l+m-.001);delta.normalize();
  const along=(l*l-m*m+len*len)/(2*len),bend=Math.sqrt(Math.max(0,l*l-along*along));
  const pole=hint.clone().addScaledVector(delta,-hint.dot(delta));
  if(pole.lengthSq()<1e-6){pole.copy(middle).sub(origin).addScaledVector(delta,-middle.clone().sub(origin).dot(delta));}
  if(pole.lengthSq()<1e-6){pole.copy(Math.abs(delta.y)<.8?up:V(1,0,0)).addScaledVector(delta,-(Math.abs(delta.y)<.8?up:V(1,0,0)).dot(delta));}
  pole.normalize();pointBone(upper,lower,origin.clone().addScaledVector(delta,along).addScaledVector(pole,bend));
  pointBone(lower,wrist,origin.clone().addScaledVector(delta,len));
 }
 function poseGun(aim,recoil,pose={state:'aim',raise:1,support:0}){
  hero.root.updateMatrixWorld(true);
  const bodyQ=hero.pivot.getWorldQuaternion(new T.Quaternion()),bodyUp=V(0,1,0).applyQuaternion(bodyQ),bodyForward=V(0,0,1).applyQuaternion(bodyQ);
  const shoulder=world(arm),l1=shoulder.distanceTo(world(fore)),l2=world(fore).distanceTo(world(hand));
  const outward=la?shoulder.clone().sub(world(la)).normalize():bodyForward.clone().cross(bodyUp).normalize();
  const compact=pose.state==='roll'||pose.state==='recover'||pose.state==='reload';
  const exchange=pose.state==='reload'?reloadMotion(1-hero.c.reload/R.reloadTime):null;
  magazine.visible=!!exchange?.visible;magazine.position.copy(magBase);if(exchange)magazine.position.y-=exchange.offset;
  // Low ready and recovery are body-relative, not world-space targets at the player's feet.
  const low=bodyForward.clone().addScaledVector(bodyUp,compact?-.26:-.58).normalize();
  let aimDir=aim.clone().sub(shoulder);if(aimDir.lengthSq()<1e-6)aimDir.copy(bodyForward);else aimDir.normalize();
  if(!pose.fireNow&&!compact){
   const angle=boundedAim(hero.root.rotation.y,Math.atan2(aimDir.x,aimDir.z));
   const y=clamp(aimDir.y,-.85,.85),horizontal=Math.sqrt(1-y*y);aimDir.set(Math.sin(angle)*horizontal,y,Math.cos(angle)*horizontal);
  }
  const raise=compact?0:pose.raise,forward=low.clone().lerp(aimDir,raise);
  if(forward.lengthSq()<1e-6)forward.copy(bodyForward);forward.normalize();
  const target=shoulder.clone().addScaledVector(forward,Math.min(.50,(l1+l2)*poseReach(raise,pose.state))-recoil*.035)
   .addScaledVector(outward,.025*(1-raise)-(exchange?.tilt||0)*.05).addScaledVector(bodyUp,-.065+recoil*.06+(exchange?.tilt||0)*.05);
  solveArm(arm,fore,hand,target,bodyUp.clone().negate().addScaledVector(outward,.42));
  let handAim=aim.clone().sub(world(hand));if(handAim.lengthSq()<1e-6)handAim.copy(bodyForward);else handAim.normalize();
  if(!pose.fireNow&&!compact){const angle=boundedAim(hero.root.rotation.y,Math.atan2(handAim.x,handAim.z));const y=clamp(handAim.y,-.85,.85),horizontal=Math.sqrt(1-y*y);handAim.set(Math.sin(angle)*horizontal,y,Math.cos(angle)*horizontal);}
  const barrel=low.clone().lerp(handAim,raise);
  if(barrel.lengthSq()<1e-6)barrel.copy(bodyForward);
  barrel.addScaledVector(bodyUp,recoil*.16+(exchange?.tilt||0)*.42).addScaledVector(outward,-(exchange?.tilt||0)*.18).normalize();
  let vertical=bodyUp.clone().addScaledVector(barrel,-bodyUp.dot(barrel));
  if(vertical.lengthSq()<1e-6)vertical=outward.clone().addScaledVector(barrel,-outward.dot(barrel));
  vertical.normalize();const side=barrel.clone().cross(vertical).normalize();
  const basis=new T.Matrix4().makeBasis(barrel,vertical,side);
  setWorldQ(hand,new T.Quaternion().setFromRotationMatrix(basis.clone().multiply(gripInverse)));
  socket.updateWorldMatrix(true,true);
  const support=compact?0:pose.support;
  if(exchange&&la&&lf&&lh){
   const oldQ=lh.getWorldQuaternion(new T.Quaternion());
   const magGoal=socket.localToWorld(magazine.position.clone());
   const hipGoal=world(la).addScaledVector(bodyUp,-.52).addScaledVector(bodyForward,.10).addScaledVector(outward,-.10);
   const goal=world(lh).lerp(magGoal.lerp(hipGoal,exchange.hip),exchange.hand);
   solveArm(la,lf,lh,goal,bodyUp.clone().negate().addScaledVector(outward,-.42));
   const gripQ=new T.Quaternion().setFromRotationMatrix(basis.clone().multiply(leftBasis));
   setWorldQ(lh,oldQ.slerp(gripQ,.75*exchange.hand*(1-exchange.hip)));
  }
  if(support>.001&&la&&lf&&lh){
   const oldQ=lh.getWorldQuaternion(new T.Quaternion()),goal=world(lh).lerp(world(secondaryGrip),support);
   solveArm(la,lf,lh,goal,bodyUp.clone().negate().addScaledVector(outward,-.42));
   const gripQ=new T.Quaternion().setFromRotationMatrix(basis.clone().multiply(leftBasis));
   setWorldQ(lh,oldQ.slerp(gripQ,.75*support));
  }
 }


 const legs=['left','right'].map(side=>[findBone(hero.model,side+'upleg'),findBone(hero.model,side+'leg'),findBone(hero.model,side+'foot')]).filter(a=>a.every(Boolean));const legBones=legs.flat(),legBase=legBones.map(b=>b.quaternion.clone());
 const legSolver=createLegSolver(T,hero.root,legs),restFeet=legSolver.entries.map(e=>e.rest);
 const centerX=restFeet.reduce((sum,p)=>sum+p.x,0)/Math.max(1,restFeet.length),gaitDirection=V();
 function resetGait(){gaitDirection.set(0,0,0);}
 function locomotionPose(walkWeight,stanceWeight,phase,actual,speed,dt){
  const weight=Math.max(walkWeight,stanceWeight);if(weight<.001||!legs.length){resetGait();return;}
  hero.root.updateMatrixWorld(true);
  const bodyQ=hero.root.getWorldQuaternion(new T.Quaternion()),forward=dir(hero.root.rotation.y);
  const localMove=actual.clone().applyQuaternion(bodyQ.clone().invert());localMove.y=0;
  if(localMove.lengthSq()<1e-6)localMove.set(0,0,0);else localMove.normalize();
  // Keep the stride direction continuous through a body turn / reversal.
  localMove.x=clamp(localMove.x,-.30,.30);gaitDirection.lerp(localMove,1-Math.exp(-dt*12));
  const feet=legs.map(([, ,foot],i)=>{
   const current=world(foot),q=foot.getWorldQuaternion(new T.Quaternion()),step=gaitStride(phase+i*.5,strideLength(speed));
   const rest=restFeet[i],side=Math.sign(rest.x-centerX)|| (i===0?-1:1);
   const target=rest.clone().addScaledVector(gaitDirection,step.offset*walkWeight);
   target.x+=side*.045*stanceWeight;target.z+=(i===0?.065:-.065)*stanceWeight;
   target.x=side<0?Math.min(centerX-.035,target.x):Math.max(centerX+.035,target.x);
   const p=hero.root.localToWorld(target);
   p.y=height(p.x,p.z)+rest.y+step.lift*Math.min(1,speed/.75)*walkWeight;
   // Blend the target exactly once, before solving the chain.
   p.lerp(current,1-weight);
   return {p,q};
  });
  hero.pivot.position.y-=.11*stanceWeight+.025*walkWeight*(1-stanceWeight);hero.root.updateMatrixWorld(true);
  for(let i=0;i<legs.length;i++)legSolver.solve(i,feet[i].p,feet[i].q,bodyQ,weight);
  if(spine&&stanceWeight>.001){const side=dir(hero.root.rotation.y-Math.PI/2),q=new T.Quaternion().setFromAxisAngle(side,-.15*stanceWeight).multiply(spine.getWorldQuaternion(new T.Quaternion()));setWorldQ(spine,q);}
 }
 function tuckLegs(t){if(t<=0)return;const q=hero.pivot.getWorldQuaternion(new T.Quaternion());for(const [hip,knee,foot] of legs){const a=world(hip),b=world(knee),c=world(foot),l=a.distanceTo(b),m=b.distanceTo(c);const k=a.clone().addScaledVector(V(0,-.35,.94).normalize().applyQuaternion(q),l);pointBone(hip,knee,b.clone().lerp(k,t));const now=world(knee),old=world(foot),f=now.clone().addScaledVector(V(0,-.55,-.84).normalize().applyQuaternion(q),m);pointBone(knee,foot,old.lerp(f,t));}}
 // Preserve the animated foot positions, lower the pelvis, then solve the two-bone legs.
 const spine=findBone(hero.model,'spine'),spineBase=spine?.quaternion.clone();
 const quietHead=[];hero.model.traverse(b=>{if(b.isBone&&/(head|neck)\d*$/i.test(b.name.replace(/[^a-z0-9]/gi,'')))quietHead.push([b,b.quaternion.clone()]);});
 function stabilizeHead(){for(const [bone,q] of quietHead)bone.quaternion.copy(q);}
 const poseLayer=createPoseLayer([...poseBones,...legBones,spine,...quietHead.map(([b])=>b)]);
 const headBone=findBone(hero.model,'head'),smokeSocket=restEnabled&&lh&&la&&lf?new T.Group():null;
 const cigBody=smokeSocket?cigaretteTemplate.clone(true):null,ember=smokeSocket?new T.Mesh(new T.SphereGeometry(.0047,7,5),new T.MeshBasicMaterial({color:0xff783b,toneMapped:false})):null,smokeTip=smokeSocket?new T.Object3D():null;
 if(smokeSocket){
  const basis=leftBasis.clone().invert(),scale=lh.getWorldScale(V());
  smokeSocket.quaternion.setFromRotationMatrix(basis);
  smokeSocket.position.copy(V(.085,.012,.008).applyMatrix4(basis)).divide(scale);
  smokeSocket.scale.set(1/scale.x,1/scale.y,1/scale.z);lh.add(smokeSocket);smokeSocket.add(cigBody,ember,smokeTip);smokeSocket.visible=false;
 }
 function poseRest(seatWeight,smokeFrame,elapsed){
  if(seatWeight>.001){
   hero.root.updateMatrixWorld(true);const bodyQ=hero.root.getWorldQuaternion(new T.Quaternion()),feet=legs.map(([, ,foot],i)=>{const local=restFeet[i].clone();local.z+=.39*seatWeight;local.x+=(i===0?-.035:.035)*seatWeight;const p=hero.root.localToWorld(local);p.y=height(p.x,p.z)+restFeet[i].y;return {p,q:foot.getWorldQuaternion(new T.Quaternion())};});
   hero.pivot.position.y-=.40*seatWeight;hero.root.updateMatrixWorld(true);
   for(let i=0;i<legs.length;i++)legSolver.solve(i,feet[i].p,feet[i].q,bodyQ,seatWeight);
   if(spine){const side=dir(hero.root.rotation.y-Math.PI/2),q=new T.Quaternion().setFromAxisAngle(side,-.09*seatWeight).multiply(spine.getWorldQuaternion(new T.Quaternion()));setWorldQ(spine,q);}
  }
  if(!smokeSocket)return;const w=smokeFrame?.weight||0;smokeSocket.visible=w>.025;
  if(w<=.001)return;
  hero.root.updateMatrixWorld(true);const bodyForward=dir(hero.root.rotation.y),outward=world(la).sub(world(arm)).normalize(),bodyUp=V(0,1,0);
  const mouth=headBone?world(headBone).addScaledVector(bodyForward,.16).addScaledVector(bodyUp,-.075):hero.root.position.clone().add(V(0,1.52-.40*seatWeight,0)).addScaledVector(bodyForward,.16);
  const lowered=world(la).addScaledVector(bodyUp,-.38+.10*seatWeight).addScaledVector(bodyForward,.19+.10*seatWeight).addScaledVector(outward,.10);
  const atMask=mouth.clone().addScaledVector(outward,.12).addScaledVector(bodyForward,.025);
  const goal=world(lh).lerp(lowered.lerp(atMask,smokeFrame.puff),w);const old=lh.getWorldQuaternion(new T.Quaternion());
  solveArm(la,lf,lh,goal,bodyUp.clone().negate().addScaledVector(outward,.8));
  const barrel=bodyForward.clone().addScaledVector(outward,.30).addScaledVector(bodyUp,.08+.14*smokeFrame.puff).normalize();
  const vertical=bodyUp.clone().addScaledVector(barrel,-bodyUp.dot(barrel)).normalize(),side=barrel.clone().cross(vertical).normalize();
  const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(barrel,vertical,side).multiply(leftBasis));
  setWorldQ(lh,old.slerp(q,w));
  const length=1-.40*clamp(elapsed/15,0,1);cigBody.scale.x=length;smokeTip.position.set(.085*length,0,0);ember.position.copy(smokeTip.position);ember.scale.setScalar(1+.36*smokeFrame.puff);
  smokeSocket.updateWorldMatrix(true,true);
 }

 return Object.assign(hero,{muzzle,poseGun,poseBones,poseBase,socket,legBones,legBase,tuckLegs,locomotionPose,resetGait,stabilizeHead,spine,spineBase,poseLayer,poseRest,smokeSocket,smokeTip,headBone});}

 const fx=createCombatFX(T,scene,height,camera),smokeFx=incident?.effects||(network?createOnlineSmoke(T,scene,camera):null);
 const initialSelf=network?.world?.actors?.find(v=>v.id===network.ownId);
 function humanRig(variant){if(variant==='heavy'&&heavySrc)try{return armed(heavySrc);}catch(e){console.warn('Heavy rig fallback',e);}return armed();}
 const hero=humanRig(initialSelf?.variant),pos=hero.root.position,actors=[],projectiles=[],corpses=[],noises=[];
 const onlineActors=new Map(),onlinePools=new Map();let onlineSerial=-1,onlineCorrection=V(),onlinePhase='',lastOwn=null,onlineUI=null,onlineUIKey='',onlineResult=false;
 const input=createPlayerInput(),keys=input.keys,vel=V(),targetVel=V();
 const feedback=createHitFeedback(T,camera,$('#hitfeed')), profiler=createProfiler(renderer,$('#perfstats')), cachedSight=makeSightCache();
 let lastHUD=-Infinity;
 function cycleQuality(){graphics.cycleQuality();}
 function cycleStyle(){graphics.cycleStyle();}
 let locked=false,mode=1,yaw=level.yaw,pitch=-.12,retX=.5,retY=.5,aiming=false,trigger=false,fireBuffer=0,damage=0,kills=0,deaths=0,clock=0,camKick=0,seed=9293;
 const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const flatDist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z), wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 // Grid broadphase: bullets, visibility and navigation share the map collision geometry.
 const grid=createSpatialGrid(5,.75),cell=grid.cell,actorGrid=createActorGrid(5);
 function actorCandidates(x0,z0,x1,z1){return actors.length<=24?actors:actorGrid.query(x0,z0,x1,z1);}
 const physicalColliders=physics?.colliders||colliders;for(const c of physicalColliders)grid.insert(c);
 if(new URLSearchParams(location.search).get('colliders')==='1')createCollisionDebug(T,scene,physicalColliders,height);
 function allowed(x,z,r=.32){return Math.abs(x)<level.limit-.35&&Math.abs(z)<level.limit-.35&&canEnter(x,z,r)&&!grid.at(x,z).some(c=>hitsCollider(c,x,z,r));}
 function move(a,dx,dz,r=.32){
 if(dx===0&&dz===0)return 0;
 const p=a.root.position,oldX=p.x,oldZ=p.z,rr=(r+.30)**2;
 const ok=(x,z)=>{if(!allowed(x,z,r)||Math.abs(height(x,z)-height(p.x,p.z))>=Math.hypot(x-p.x,z-p.z)*1.7+.13)return false;
  for(const b of actorCandidates(x-r-.3,z-r-.3,x+r+.3,z+r+.3)){if(b===a||!b.alive)continue;const q=b.root.position,n=(x-q.x)**2+(z-q.z)**2;if(n<rr&&(p.x-q.x)**2+(p.z-q.z)**2>n)return false;}return true;};
 if(dx!==0&&ok(p.x+dx,p.z))p.x+=dx;if(dz!==0&&ok(p.x,p.z+dz))p.z+=dz;p.y=height(p.x,p.z);actorGrid.update(a,p);return Math.hypot(oldX-p.x,oldZ-p.z);
 }
 function obstruction(o,d,max,step=.14,contact=null){
 const steps=Math.max(1,Math.ceil(max/step)),stride=max/steps;
 let ix=Infinity,iz=Infinity,bucket=[];
 for(let i=0;i<=steps;i++){
  const t=Math.min(max,Math.max(.015,i*stride)),x=o.x+d.x*t,y=o.y+d.y*t,z=o.z+d.z*t,g=height(x,z);
  if(y<g+.025){if(contact)contact.surface=Number.isFinite(waterLevel)&&g<waterLevel-.02?'water':'ground';return Math.max(0,Math.min(t,max-.0002));}
  const gx=Math.floor(x/cell),gz=Math.floor(z/cell);
  if(gx!==ix||gz!==iz){ix=gx;iz=gz;bucket=grid.atCell(gx,gz);}
  for(const c of bucket){if(c.raySlices){if(hitsTreeRay(c,x,y,z,.035)){if(contact)contact.surface=impactSurface(c);return Math.max(0,Math.min(t,max-.0002));}continue;}const top=colliderTop(c,g);if(y<top&&y>g-.1&&hitsCollider(c,x,z,.035)){if(contact)contact.surface=impactSurface(c);return Math.max(0,Math.min(t,max-.0002));}}
 }
 return max;
}
 function clearLine(from,to){const d=to.clone().sub(from),l=d.length();return l<.12||obstruction(from,d.normalize(),l,.32)>=l-.15;}
 function sees(a,b){return !!b?.alive&&cachedSight(a,b,chest(a),chest(b),clock,clearLine);}
 function chest(a){return a.root.position.clone().add(V(0,a.c.roll>0?.56:a.kind==='monster'?(a.variantHeight||1.83)*.52:1.15-.14*(a.stanceWeight||0)-.36*(a.seatWeight||0),0));}
 const aimCaster=new T.Raycaster(),aimNdc=new T.Vector2();
 function aimRay(){aimNdc.set(mode===1?0:retX*2-1,mode===1?0:1-retY*2);aimCaster.setFromCamera(aimNdc,camera);return aimCaster.ray;}
 function targetHit(o,d,max,owner){let target=null,t=max;const ex=o.x+d.x*max,ez=o.z+d.z*max;for(const a of actorCandidates(Math.min(o.x,ex)-.4,Math.min(o.z,ez)-.4,Math.max(o.x,ex)+.4,Math.max(o.z,ez)+.4)){if(a===owner||!a.alive||(cooperative&&!isEnemy(owner,a,true)))continue;const p=a.root.position, rolling=a.c.roll>0;const crouch=a.stanceWeight||0,shapes=rolling?[[.42,.38],[.72,.29]]:[[.43,.29],[.94-.10*crouch,.34],[1.42-.14*crouch,.30]];for(const [y,r] of shapes){const yHit=a.kind==='monster'?y*(a.variantHeight||1.83)/1.83:Math.max(.20,y-.36*(a.seatWeight||0));const z=sphereHit(o.x,o.y,o.z,d.x,d.y,d.z,p.x,p.y+yHit,p.z,a.kind==='monster'?r*Math.max(.65,(a.variantHeight||1.83)/1.83):r,t);if(z<t){target=a;t=z;}}}return {target,t};}
 function getAim(){const ray=aimRay(),wall=obstruction(ray.origin,ray.direction,85,.22),hit=targetHit(ray.origin,ray.direction,wall,hero);return ray.at(hit.t,V());}
 const spacing=spawnScale(level.limit);
 function groundSpawn(a,initial=false){
 if(incident){
  if(a.kind==='bot'&&initial){const seat=incident.seats[a.slot%incident.seats.length];if(allowed(seat.x,seat.z,.35))return V(seat.x,height(seat.x,seat.z),seat.z);}
  if(a.kind==='monster'){for(let i=0;i<160;i++){const angle=rnd()*6.28,dist=30+rnd()*24,x=incident.camp.x+Math.sin(angle)*dist,z=incident.camp.z+Math.cos(angle)*dist;if(!allowed(x,z,.55)||flatDist(pos,V(x,0,z))<14||actors.some(b=>b!==a&&b.alive&&flatDist(b.root.position,V(x,0,z))<2.1))continue;return V(x,height(x,z),z);}return null;}
 }
 let best=null,bestScore=-Infinity;for(let i=0;i<240;i++){let x,z;if(initial&&a===hero&&i===0){[x,z]=level.spawn;}else if(initial&&a.kind==='bot'&&i<80){const angle=a.slot*1.047+rnd()*.45,r=(12+rnd()*19)*spacing;x=level.spawn[0]+Math.sin(angle)*r;z=level.spawn[1]+Math.cos(angle)*r;}else if(a.kind==='monster'&&i<150){const angle=rnd()*6.28,r=(25+rnd()*38)*spacing;x=pos.x+Math.sin(angle)*r;z=pos.z+Math.cos(angle)*r;}else{x=(rnd()-.5)*(level.limit*2-5);z=(rnd()-.5)*(level.limit*2-5);}if(!allowed(x,z,.48))continue;const p=V(x,height(x,z),z);let min=100;for(const b of actors)if(b!==a&&b.alive)min=Math.min(min,flatDist(p,b.root.position));if(min<Math.max(1.8,3*spacing))continue;let score=initial?-(a===hero?flatDist(p,V(level.spawn[0],0,level.spawn[1])):Math.abs(min-(a.kind==='monster'?17*spacing:9*spacing))):min;if(!initial){const d=flatDist(p,pos);score=Math.min(min,22*spacing)-Math.abs(d-((a===hero?30:a.kind==='monster'?36:29)*spacing))*.7;if(d<15*spacing)score-=45;}if(!initial&&a!==hero&&flatDist(p,pos)<18*spacing)score-=45;if(!initial&&a!==hero&&clearLine(pos.clone().add(V(0,1.4,0)),p.clone().add(V(0,1,0))))score-=12;if(score>bestScore){best=p;bestScore=score;}if(initial&&a===hero&&i===0)break;}return best;}
 function reset(a,initial=false,serverSpawn=null){const p=serverSpawn?V(serverSpawn.x,serverSpawn.y,serverSpawn.z):groundSpawn(a,initial);if(!p){a.alive=false;a.root.visible=false;a.respawn=1;return false;}a.generation=(a.generation||0)+1;a.poseElapsed=0;a.poseKey=null;a.c=newCombat();a.alive=true;a.respawn=0;a.root.visible=true;a.root.position.copy(p);a.root.rotation.y=a===hero?yaw+Math.PI:incident&&a.kind==='bot'?incident.seats[a.slot%incident.seats.length].yaw:rnd()*6.28;a.pivot.rotation.set(0,0,0);a.pivot.scale.setScalar(1);a.pivot.position.y=.88;a.poseLayer?.restore();a.mixer.stopAllAction();a.resetAnimation?.();a.monsterMotion='idle';a.monsterAge=0;a.nextBlink=3.1+(a.slot||0)*.37%3;a.blinkRemaining=0;a.currentMonsterClip=null;if(a.restInnerY!==undefined)a.inner.position.y=a.restInnerY;a.play(a.kind==='monster'?(a.monsterClips?.idle?.toLowerCase()||'idle'):'__quiet');a.mixer.update(.001);a.poseLayer?.capture();a.resetGait?.();a.sprintExhausted=false;a.idleSeconds=0;a.scanning=false;a.target=null;a.goal=null;a.think=0;a.attack=0;a.hitDone=false;a.alert=0;a.heard=null;a.turn=rnd()<.5?-1:1;a.stuck=0;a.velocity=V();a.rollYaw=0;a.aimPoint=p.clone().add(dir(a.root.rotation.y).multiplyScalar(10)).add(V(0,1.2,0));a.wantAim=false;a.stanceWeight=0;a.walkWeight=0;a.gaitPhase=0;a.gait='idle';a.weaponPose={state:'ready',raise:0,support:0};a.actualSpeed=0;a.actualMove=V();a.inv=0;a.lastAim=null;a.hitTime=0;a.impactAt=-Infinity;a.shotAt=-Infinity;a.hitDir=null;a.lastNoise=clock;a.lastSeen=null;a.botAimTarget=null;a.botAimSample=null;a.botAimPoint=null;a.botSeenFor=0;a.botSampleTime=0;a.botProfile=botAimProfile(.25+.55*((a.slot||0)%5)/4);a.goalTime=0;a.wanderUntil=0;a.seated=!!(incident&&a.kind==='bot'&&a.slot%3!==0);a.seat=incident&&a.kind==='bot'?incident.seats[a.slot%incident.seats.length]:null;a.seatWeight=0;a.smokeElapsed=-1;a.smokeVisual=smokingFrame(-1);a.smokeEmit=0;a.evacuated=false;if(a.kind==='monster')a.c.hp=a.variantHP||85;actorGrid.update(a,p);return true;}
 function register(a,kind,slot,serverSpawn=null){if(kind==='bot'&&!incident&&!network){const shades=[0xc2c1a0,0xb8c3b2,0xd1b8a6,0xb0c1ce,0xcac5b4,0xb6ba9d];a.model.traverse(o=>{if(!o.isMesh||!o.visible)return;const tint=m=>{if(!m||!/body/i.test(m.name))return m;const copy=m.clone();copy.color.set(shades[slot%shades.length]);return copy;};o.material=Array.isArray(o.material)?o.material.map(tint):tint(o.material);});}a.kind=kind;a.slot=slot;a.alive=false;a.respawn=0;a.gridOrder=actors.length;actors.push(a);scene.add(a.root);if(!reset(a,true,serverSpawn)&&a===hero)throw Error('No safe player spawn: '+level.title);return a;}
 register(hero,'player',0,initialSelf);
 if(network){hero.netId=network.ownId;onlineActors.set(network.ownId,hero);if(initialSelf){hero.root.rotation.y=initialSelf.yaw;yaw=initialSelf.yaw-Math.PI;}}
 for(let i=0;!network&&i<population.bots;i++){
  let b;if(incident&&heavySrc&&i%2===0)try{b=armed(heavySrc);}catch(e){console.warn('Heavy rig fallback',e);}register(b||armed(),'bot',i);
 }
 for(let i=0;!network&&i<population.monsters;i++){
  const variants=[{src:monsterSrc,kind:'wrapper',h:1.83,hp:85,speed:2.65,damage:21},...additionalMonsters];
  const spec=incident&&i%3!==0?variants[1+((Math.floor(i/3)*2+i%3-1)%Math.max(1,variants.length-1))]||variants[0]:variants[0];
  let m;try{m=actor(spec.src,spec.h,'monster');Object.assign(m,{variant:spec.kind,variantHeight:spec.h,variantHP:spec.hp,variantSpeed:spec.speed,variantDamage:spec.damage,monsterClips:spec.roles||null,restInnerY:m.inner.position.y});}catch(e){console.warn('Creature rig fallback',e);m=actor(monsterSrc,1.83,'monster');}
  register(m,'monster',i);if(incident){m.alive=false;m.root.visible=false;m.respawn=Infinity;m.spawnCount=0;actorGrid.remove(m);}
 }
 function ensureOnlineActor(v){
  let a=onlineActors.get(v.id);if(a)return a;
  const pool=onlinePools.get(v.variant);a=pool?.pop();
  if(!a){
   if(v.kind==='monster'){
    const spec=additionalMonsters.find(m=>m.kind===v.variant)||{src:monsterSrc,kind:'wrapper',h:1.83,hp:85,speed:2.65,damage:21,roles:null};
    try{a=actor(spec.src,spec.h,'monster');Object.assign(a,{variant:spec.kind,variantHeight:spec.h,variantHP:spec.hp,variantSpeed:spec.speed,variantDamage:spec.damage,monsterClips:spec.roles,restInnerY:a.inner.position.y});}
    catch(e){console.warn('Creature rig fallback',e);a=actor(monsterSrc,1.83,'monster');}
   }else a=humanRig(v.variant);
  }
  a.netId=v.id;a.netVariant=v.variant;a.netSeen=false;a.netView=null;register(a,v.kind==='monster'?'monster':'bot',actors.length,v);
  onlineActors.set(v.id,a);return a;
 }
 function syncActorValues(a,v,local=false){
  const was=a.netSeen&&a.alive,oldHp=a.c.hp,oldSeat=a.seated;
  a.netSeen=true;a.netView=v;a.evacuated=v.evacuated;a.alive=v.alive;a.root.visible=v.alive;
  for(const key of ['hp','ammo','stamina','focus','cd','reload','roll','rollSide','recover'])if(Number.isFinite(v[key]))a.c[key]=v[key];
  a.c.reserve=Infinity;a.smokeElapsed=v.smoke;a.smokeVisual=smokingFrame(v.smoke);
  a.seated=v.seat>=0;a.seat=incident?.seats[v.seat]||null;a.wantAim=v.aim;a.attack=v.attack;
  if(!local||!was||oldSeat!==a.seated||!v.alive){
   a.root.position.set(v.x,v.y,v.z);a.root.rotation.y=v.yaw;
   a.velocity.set(v.vx,0,v.vz);
  }
  if(v.roll>0&&(!a.rollDir||a.rollDir.lengthSq()<.01))a.rollDir=dir(v.yaw-Math.PI/2).multiplyScalar(v.rollSide);
  if(a.alive)actorGrid.update(a,a.root.position);else{
   actorGrid.remove(a);if(a.smokeSocket)a.smokeSocket.visible=false;
   if(was&&!v.evacuated){leaveCorpse(a,a.velocity.lengthSq()>.1?a.velocity:dir(a.root.rotation.y));fx.sound('death',a.root.position);}
  }
  if(oldHp>v.hp&&local&&was)damage=1;
 }
 function syncOnlineWorld(){
  const state=network?.world;if(!state||network.serial===onlineSerial)return;
  onlineSerial=network.serial;
  const own=state.actors.find(v=>v.id===network.ownId),present=new Set(state.actors.map(v=>v.id));
  if(own){
   network.inputs.ack(own.ack);
   const first=!hero.netSeen||onlinePhase!==state.phase||hero.alive!==own.alive||hero.seated!==(own.seat>=0);
   syncActorValues(hero,own,true);lastOwn=own;
   if(first||state.phase!=='RUNNING'||!own.alive){
    hero.root.position.set(own.x,own.y,own.z);hero.root.rotation.y=own.yaw;hero.velocity.set(own.vx,0,own.vz);onlineCorrection.set(0,0,0);
    actorGrid.update(hero,hero.root.position);if(first&&own.alive){yaw=own.yaw-Math.PI;hero.generation++;}
   }else{
    const p=predictedPosition(own,network.inputs.pending,(x,z,ox,oz)=>allowed(x,z,.32)&&Math.abs(height(x,z)-height(ox,oz))<Math.hypot(x-ox,z-oz)*1.7+.13);
    onlineCorrection.set(p.x-pos.x,0,p.z-pos.z);
    if(onlineCorrection.length()>2){pos.set(own.x,own.y,own.z);hero.velocity.set(own.vx,0,own.vz);actorGrid.update(hero,pos);onlineCorrection.set(0,0,0);hero.generation++;}
   }
  }else{hero.alive=false;hero.root.visible=false;actorGrid.remove(hero);}
  for(const v of state.actors)if(v.id!==network.ownId){
   const a=ensureOnlineActor(v);
   // Pose/position for remote actors comes from the buffered timeline, not
   // the newest packet. New actors need an initial transform immediately.
   if(!a.netSeen)syncActorValues(a,v);
  }
  for(const [id,a] of onlineActors)if(a!==hero&&!present.has(id)){
   onlineActors.delete(id);actorGrid.remove(a);const i=actors.indexOf(a);if(i>=0)actors.splice(i,1);
   a.root.visible=false;a.alive=false;a.mixer.stopAllAction();scene.remove(a.root);
   let pool=onlinePools.get(a.netVariant);if(!pool)onlinePools.set(a.netVariant,pool=[]);if(pool.length<8)pool.push(a);else a.mixer.uncacheRoot(a.model);
  }
  onlinePhase=state.phase;
 }
 if(network)syncOnlineWorld();
 const graphics=createGraphics(T,{renderer,scene,camera,sun,terrain,actors,height,extraTextures,vegetation,vegetationOrigin:pos,localShadowRadius,onEffectsChange:fx.setPreferences,onChange:label=>{$('#graphicsstatus').textContent=label;}});
 function cameraUpdate(dt,snap=false){if(incident&&hero.evacuated&&incident.bus.visible){const bus=incident.bus,forward=dir(bus.rotation.y),side=V(forward.z,0,-forward.x),look=bus.position.clone().add(V(0,1.45,0)),desired=look.clone().addScaledVector(forward,-8.5).addScaledVector(side,-5.3).add(V(0,3.8,0));desired.y=Math.max(desired.y,height(desired.x,desired.z)+.6);if(snap)camera.position.copy(desired);else camera.position.lerp(desired,1-Math.exp(-dt*3.5));camera.fov=T.MathUtils.lerp(camera.fov,67,Math.min(1,dt*4));camera.lookAt(look);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);return;}const f=dir(yaw),right=f.clone().cross(up),anchor=pos.clone().add(V(0,1.45-.36*(hero.seatWeight||0),0));let desired,look;
 if(mode===1){const distance=aiming?2.7:4.1;const shoulder=aiming?.53:.72;const sight=V(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));desired=anchor.clone().addScaledVector(sight,-distance).addScaledVector(right,-shoulder);desired.y+=.32;look=desired.clone().addScaledVector(sight,20);camera.fov=T.MathUtils.lerp(camera.fov,aiming?55:70,Math.min(1,dt*12));}else{const lens=graphics.overheadLens;look=pos.clone().addScaledVector(f,-1.8).add(V(0,.6,0));desired=look.clone().addScaledVector(f,11.6*lens).add(V(0,12.9*lens,0));const fov=2*Math.atan(Math.tan(47*Math.PI/360)/lens)*180/Math.PI;camera.fov=T.MathUtils.lerp(camera.fov,fov,Math.min(1,dt*10));}
 if(mode===1){const v=desired.clone().sub(anchor),len=v.length();v.normalize();const block=obstruction(anchor,v,len,.13);if(block<len){desired=anchor.clone().addScaledVector(v,Math.max(.7,block-.2));look=desired.clone().add(V(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(20));}}else{const big=colliders.filter(c=>!c.poly&&c.x0!==undefined&&c.x1-c.x0>15&&c.z1-c.z0>10);const inside=(x,z)=>big.some(c=>x>c.x0-1&&x<c.x1+1&&z>c.z0-1&&z<c.z1+1);while(inside(desired.x,desired.z)&&Math.hypot(desired.x-pos.x,desired.z-pos.z)>1){desired.x=T.MathUtils.lerp(desired.x,pos.x,.35);desired.z=T.MathUtils.lerp(desired.z,pos.z,.35);}}
 desired.y=Math.max(desired.y,height(desired.x,desired.z)+.45);if(snap)camera.position.copy(desired);else camera.position.lerp(desired,1-Math.exp(-dt*18));camera.lookAt(look);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);}
 const treeState=(treeBatches||[]).map(({mesh,points})=>({mesh,points,hidden:new Set(),matrices:points.map((_,i)=>{const m=new T.Matrix4();mesh.getMatrixAt(i,m);return m;})}));
 const zero=new T.Matrix4().makeTranslation(0,-1000,0);
 function overheadVisibility(){if(mode!==2&&!treeState.some(g=>g.hidden.size))return;const delta=camera.position.clone().sub(pos);const denom=delta.x*delta.x+delta.z*delta.z||1;for(const g of treeState){let dirty=false;for(let i=0;i<g.points.length;i++){const [x,z,s]=g.points[i],t=clamp(((x-pos.x)*delta.x+(z-pos.z)*delta.z)/denom,0,1),distance=Math.hypot(x-pos.x-delta.x*t,z-pos.z-delta.z*t),lineY=pos.y+1.1+(delta.y-1.1)*t;const hide=mode===2&&distance<2.6*s+.5&&lineY<height(x,z)+8.6*s&&lineY>height(x,z)+1.7;if(hide!==g.hidden.has(i)){if(hide){g.mesh.setMatrixAt(i,zero);g.hidden.add(i);}else{g.mesh.setMatrixAt(i,g.matrices[i]);g.hidden.delete(i);}dirty=true;}}if(dirty)g.mesh.instanceMatrix.needsUpdate=true;}}
 const tracerPool=[];
 const tracerGeo=new T.CylinderGeometry(1,1,1,5),tracerMat=new T.MeshBasicMaterial({color:0xffd79a,transparent:true,opacity:.91}),tailMat=new T.MeshBasicMaterial({color:0xe9a65c,transparent:true,opacity:.25,depthWrite:false}),tipGeo=new T.IcosahedronGeometry(.034,0),tipMat=new T.MeshBasicMaterial({color:0xfff4d2});
 function emitNoise(p,source,radius){noises.push({p:p.clone(),source,radius,t:clock});if(noises.length>80)noises.shift();}
 function spawnBullet(a){if(!canFire(a.c))return false;const m=physicalMuzzle(a.root.position,a.root.rotation.y,a.aimPoint,a.stanceWeight),origin=V(m.x,m.y,m.z),toward=a.aimPoint.clone().sub(origin);if(toward.lengthSq()<.02)return false;toward.normalize();const focus=fire(a.c);if(focus===null)return false;const cone=spread(focus,a.wantAim,a.velocity.length()),theta=rnd()*Math.PI*2,r=Math.sqrt(rnd())*cone;const side=toward.clone().cross(up).normalize();if(side.lengthSq()<.1)side.set(1,0,0);const vertical=side.clone().cross(toward).normalize(),d=toward.clone().addScaledVector(side,Math.cos(theta)*r).addScaledVector(vertical,Math.sin(theta)*r).normalize();
 a.shotAt=clock;fx.muzzle(world(a.muzzle),d);if(a===hero)camKick=1;if(network){a.predictedShotAt=clock;return true;}emitNoise(origin,a,47);
 // Prevent shots through a nearby wall when the gun model clips into it.
 const chestPoint=chest(a),muzzleDir=origin.clone().sub(chestPoint),muzzleDist=muzzleDir.length();if(muzzleDist>.1){const contact={},wall=obstruction(chestPoint,muzzleDir.normalize(),muzzleDist,.065,contact);if(wall<muzzleDist-.03){fx.impact(chestPoint.addScaledVector(muzzleDir,wall),d,false,contact.surface);return true;}}
 let item=tracerPool.pop();if(!item){const g=new T.Group(),core=new T.Mesh(tracerGeo,tracerMat),tail=new T.Mesh(tracerGeo,tailMat),tip=new T.Mesh(tipGeo,tipMat);g.add(tail,core,tip);item={g,core,tail,tip};}const {g,core,tail}=item;g.position.copy(origin);g.quaternion.setFromUnitVectors(up,d);core.visible=tail.visible=false;scene.add(g);projectiles.push(Object.assign(item,{p:origin,d,owner:a,left:R.bulletRange,traveled:0}));return true;}
 function removeBullet(i){const item=projectiles[i];scene.remove(item.g);projectiles.splice(i,1);item.owner=null;if(tracerPool.length<32)tracerPool.push(item);}
 function leaveCorpse(a,d){a.root.updateMatrixWorld(true);const body=cloneRig(a.root);body.visible=true;const pivot=body.children[0],heading=a.root.rotation.y;
 const direction=fallDirection(d.x,d.z,a.velocity.x,a.velocity.z,heading),lx=direction.x*Math.cos(heading)-direction.z*Math.sin(heading),lz=direction.x*Math.sin(heading)+direction.z*Math.cos(heading);
 const axis=V(lz,0,-lx).normalize(),endQ=new T.Quaternion().setFromAxisAngle(axis,Math.PI*.48);
 // Roll/stance at death remains in the first pose. The final pose is driven by the hit and momentum.
 const speed=Math.hypot(a.velocity.x,a.velocity.z),duration=.60+Math.min(.18,speed*.035);
 scene.add(body);corpses.push({root:body,pivot,t:0,direction,origin:body.position.clone(),startQ:pivot.quaternion.clone(),endQ,startY:pivot.position.y,startScale:pivot.scale.x,duration,travel:.24+Math.min(.45,speed*.08),moved:0});if(corpses.length>22){const old=corpses.shift();disposeCorpse(old.root);}}
 function kill(a,attacker,d){if(!a.alive)return;a.alive=false;actorGrid.remove(a);a.c.hp=0;a.respawn=incident?Infinity:a===hero?5:a.kind==='bot'?10:20+rnd()*20;if(a.smokeSocket)a.smokeSocket.visible=false;leaveCorpse(a,d);fx.stain(a.root.position,.46);fx.sound('death',a.root.position);a.root.visible=false;if(attacker===hero&&a!==hero)kills++;if(a===hero){deaths++;trigger=false;fireBuffer=0;aiming=false;reloadRequested=false;touch.reset();input.clear();vel.set(0,0,0);}}
 function hurt(a,amount,d,attacker,point){if(!a.alive||a.inv>0||(incident&&attacker&&!isEnemy(attacker,a,true)))return;if(incident){a.smokeElapsed=-1;a.seated=false;if(a.smokeSocket)a.smokeSocket.visible=false;}a.c.hp=Math.max(0,a.c.hp-amount);a.c.focus=0;a.c.reload=0;a.c.stagger=a.kind==='monster'?.22:.16;a.hitDir=d.clone();a.hitTime=.28;a.impactAt=clock;a.impactHeight=point.y-a.root.position.y;a.think=0;if(a.kind==='monster'){a.alert=8;a.target=attacker?.alive?attacker:null;a.heard=attacker?.root.position.clone()||point.clone();a.attack=0;}else if(a.kind==='bot'&&attacker?.alive){a.target=attacker;a.alert=6;}
 if(a===hero)damage=1;if(attacker===hero&&a!==hero)feedback.show(a.root.position.clone().add(V(0,a.kind==='monster'?1.95:a.c.roll>0?1.05:1.88-.14*(a.stanceWeight||0),0)),a.c.hp===0);fx.impact(point,d,true);if(a.c.hp===0)kill(a,attacker,d);else if(a.c.roll<=0)move(a,d.x*.12,d.z*.12,.32);}
 function updateBullets(dt){for(let i=projectiles.length-1;i>=0;i--){const b=projectiles[i],dist=Math.min(b.left,R.bulletSpeed*dt),contact={},wall=obstruction(b.p,b.d,dist,.075,contact),hit=targetHit(b.p,b.d,wall,b.owner);if(hit.target){const p=b.p.clone().addScaledVector(b.d,hit.t);hurt(hit.target,R.damage,b.d,b.owner,p);removeBullet(i);continue;}if(wall<dist-.0001){fx.impact(b.p.clone().addScaledVector(b.d,wall),b.d,false,contact.surface);removeBullet(i);continue;}b.p.addScaledVector(b.d,dist);b.left-=dist;b.traveled+=dist;if(b.left<=0){removeBullet(i);continue;}b.g.position.copy(b.p);const len=Math.min(1.25,b.traveled);b.core.visible=b.tail.visible=true;b.core.scale.set(.018,len*.48,.018);b.core.position.y=-len*.24;b.tail.scale.set(.033,len,.033);b.tail.position.y=-len*.5;}}
 function startRoll(a,side){if(!roll(a.c,side))return false;a.rollYaw=a.root.rotation.y;a.rollDir=dir(a.rollYaw-Math.PI/2).multiplyScalar(side);a.velocity.set(0,0,0);fx.sound('roll',a.root.position);return true;}
 function advanceArmed(a,dt,cmd){
 if(restEnabled){
  const moving=cmd.move.length()>.12,combat=cmd.fire||cmd.aim||cmd.roll||cmd.sprint||cmd.reload||a.c.stagger>0||a.c.roll>0;
  if(combat||moving)a.seated=false;
  if(combat)a.smokeElapsed=-1;
  if(a.seated&&a.seat){cmd={...cmd,move:V(),faceYaw:a.seat.yaw,aim:false,fire:false,sprint:false,roll:0};}
  a.seatWeight=approach(a.seatWeight||0,a.seated?1:0,dt,3.3);
  if(a.smokeElapsed>=0){a.smokeElapsed+=dt;a.smokeVisual=smokingFrame(a.smokeElapsed);a.c.hp=smokeHeal(a.c.hp,dt,a.smokeVisual.active);if(!a.smokeVisual.active)a.smokeElapsed=-1;}
  else a.smokeVisual=smokingFrame(-1);
  if(a.smokeElapsed>=0){cmd={...cmd,aim:false,fire:false,sprint:false,roll:0};if(cmd.move.length()>1.1)cmd.move=cmd.move.clone().setLength(1.1);}
  if(!a.smokeVisual.active&&a.smokeSocket)a.smokeSocket.visible=false;
 }
 const c=a.c,oldYaw=a.root.rotation.y;let desired=cmd.aimPoint||a.aimPoint;const delta=desired.clone().sub(a.root.position);if(c.roll<=0&&c.recover<=0&&(Number.isFinite(cmd.faceYaw)||delta.x*delta.x+delta.z*delta.z>.03)){const angle=cmd.faceYaw??Math.atan2(delta.x,delta.z);a.root.rotation.y+=clamp(wrap(angle-oldYaw),-dt*8,dt*8);}a.aimPoint.copy(desired);if(cmd.roll&&(a!==hero||Math.abs(wrap((cmd.faceYaw??Math.atan2(delta.x,delta.z))-a.root.rotation.y))<.4)&&startRoll(a,cmd.roll)&&a===hero)input.consumeRoll();a.wantAim=!!cmd.aim&&!cmd.sprint&&!c.roll&&!c.recover;
 const blocked=c.roll>0||c.recover>0;const target=blocked?V():cmd.move.clone().multiplyScalar(c.stagger>0?.3:c.cd>.47?.52:1);if(a.wantAim&&target.length()>1.12)target.setLength(1.12);a.velocity.lerp(target,1-Math.exp(-dt*16));if(blocked)a.velocity.set(0,0,0);
 const aimDir=a.aimPoint.clone().sub(chest(a)).normalize(),turn=a.lastAim?Math.acos(clamp(a.lastAim.dot(aimDir),-1,1))/dt:0;a.lastAim=aimDir;
  const aimTurn=a===hero?cmd.turn:Math.max(turn,Math.abs(wrap(a.root.rotation.y-oldYaw))/dt);
 const beforeMove=a.root.position.clone();const {travel,loaded}=tickCombat(c,dt,{aim:a.wantAim,speed:a.velocity.length(),turn:aimTurn,sprint:cmd.sprint&&!blocked});if(travel>0){const moved=move(a,a.rollDir.x*travel,a.rollDir.z*travel,.33);/* A blocked step limits travel, not the roll animation or its recovery. */}else if(!blocked)move(a,a.velocity.x*dt,a.velocity.z*dt,.32);if(loaded)fx.sound('reload',a.root.position);if(cmd.reload&&reload(c))fx.sound('reload',a.root.position);
 const rolling=c.roll>0,progress=rollProgress(c),tuck=rolling?Math.sin(progress*Math.PI):0;
  const actual=a.actualMove.copy(a.root.position).sub(beforeMove);actual.y=0;const measured=actual.length()/dt;a.actualSpeed=approach(a.actualSpeed,blocked?0:measured,dt,18);
  const desiredStance=a.wantAim&&!rolling&&!c.recover?1:0;a.stanceWeight=rolling?0:approach(a.stanceWeight,desiredStance,dt,15);
  const gait=locomotionMode(measured>.04?a.actualSpeed:0,a.wantAim,blocked,!!cmd.sprint);
  a.gait=gait;
  const motion=legacyLocomotion(gait,a.actualSpeed);
  a.walkWeight=a.wantAim&&!blocked&&!rolling?approach(a.walkWeight,motion.procedural?1:0,dt,12):0;
  if(motion.procedural)a.gaitPhase=(a.gaitPhase+.6*measured*dt/strideLength(a.actualSpeed))%1;
  if(!a.wantAim)a.resetGait();
  const activity=idleActivity({commandSpeed:cmd.move.length(),actualSpeed:measured,turnRate:Math.max(Math.abs(aimTurn),Math.abs(wrap(a.root.rotation.y-oldYaw))/dt),ignoreTurn:a===hero,
   smoking:!!a.smokeVisual?.active,aim:cmd.aim,zoom:a===hero&&aiming,fire:cmd.fire||c.cd>0,reload:cmd.reload||c.reload>0,roll:rolling||!!cmd.roll,recover:blocked||c.recover>0,hit:c.stagger>0||a.hitTime>0});
  a.idleSeconds=advanceIdle(a.idleSeconds,dt,activity);
  const smoking=!!a.smokeVisual?.active,scanning=!smoking&&a.idleSeconds>=IDLE_DELAY&&!activity,wasScanning=a.scanning;
  a.scanning=scanning;
  const idle=scanning?'idle':'__quiet';
  a.hitTime=Math.max(0,(a.hitTime||0)-dt);
  const poseKey=motion.clip+':'+idle+':'+rolling+':'+blocked+':'+a.wantAim+':'+(c.reload>0)+':'+!!a.seated+':'+!!a.smokeVisual?.active;const poseDt=takePoseDelta(a,dt,a.root.position.distanceToSquared(pos),a.poseKey!==poseKey||cmd.fire||rolling||a.hitTime>0,a===hero);a.poseKey=poseKey;
  a.weaponPose=weaponPoseState(c,a.wantAim,a.weaponPose,dt,cmd.fire&&canFire(c)&&!blocked);
  if(poseDt>0){framePerf.poses++;a.poseLayer.restore();
  // Walk/run use the original run action. Sneak uses the v0.5.7 procedural gait over quiet idle.
  const action=a.play(smoking?'__quiet':motion.clip==='run'?'run':idle,false,smoking||wasScanning&&!scanning?0:.13);
  if(action)action.timeScale=motion.rate;
 {
 a.pivot.rotation.set(0,0,rolling?c.rollSide*progress*Math.PI*2:0);a.pivot.scale.setScalar(1-.27*tuck);a.pivot.position.y=.88-.33*tuck;
 if(a.hitTime&& !rolling){a.pivot.rotation.x=Math.sin(a.hitTime/.28*Math.PI)*.12;a.pivot.rotation.z=Math.sin(a.hitTime/.28*Math.PI)*.09;}
 a.mixer.update(poseDt);a.poseLayer.capture();if(!scanning&&!rolling)a.stabilizeHead();a.tuckLegs(tuck);if(!rolling&&!blocked&&a.wantAim)a.locomotionPose(a.walkWeight,a.stanceWeight,a.gaitPhase,actual,a.actualSpeed,poseDt);
 a.poseGun(a.aimPoint,c.recoil,a.weaponPose);if(restEnabled)a.poseRest(a.seatWeight,a.smokeVisual,a.smokeElapsed);}}
 if(smokeFx&&a.smokeVisual?.active&&a.smokeSocket?.visible&&a.smokeTip){a.smokeEmit=(a.smokeEmit||0)+dt*(a.smokeVisual.puff>.25?8:5.5);while(a.smokeEmit>=1){a.smokeEmit--;smokeFx.emitSmoke(world(a.smokeTip),dir(a.root.rotation.y),false);if(a.smokeVisual.exhale>.25&&a.headBone){const origin=world(a.headBone).addScaledVector(dir(a.root.rotation.y),.19).add(V(0,-.08,0));smokeFx.emitSmoke(origin,dir(a.root.rotation.y),true);}}}

 if(cmd.fire&&!blocked){if(c.ammo>0){if(spawnBullet(a)&&a===hero)fireBuffer=0;}else{if(reload(c))fx.sound('reload',a.root.position);if(a===hero)fireBuffer=0;}}}
 function nearestTarget(a,max,requireLOS=true){let best=null,dist=max;const p=chest(a);for(const b of actorCandidates(p.x-max,p.z-max,p.x+max,p.z+max)){if(!b.alive||b===a||(a.kind==='monster'&&b.kind==='monster')||(incident&&!isEnemy(a,b,true)))continue;const d=flatDist(a.root.position,b.root.position);if(d<dist&&(!requireLOS||sees(a,b))){best=b;dist=d;}}return best;}
 function randomGoal(a){const p=a.root.position;for(let i=0;i<36;i++){const angle=rnd()*6.28,r=(7+rnd()*19)*spacing,x=p.x+Math.sin(angle)*r,z=p.z+Math.cos(angle)*r;if(allowed(x,z,.45))return V(x,height(x,z),z);}return p.clone();}
 // Local obstacle steering. Re-evaluate heading to move around trunks, fences, houses.
 function steer(a,goal,speed,dt){if(!goal)return V();const p=a.root.position,dx=goal.x-p.x,dz=goal.z-p.z;if(dx*dx+dz*dz<.45**2)return V();
 const best=steeringChoice(Math.atan2(dx,dz),a.turn,a.stuck,a.velocity,Math.max(.6,speed*.55),p,a,actors,allowed);
 if(!best){a.stuck+=dt;return V();}return V(best.x*speed,0,best.z*speed);
 }
 function botCommand(a,dt){const c=a.c,p=a.root.position;a.think-=dt;a.alert=Math.max(0,a.alert-dt);a.goalTime=(a.goalTime||0)-dt;let target=a.target;
 if(a.think<=0){a.think=.18+rnd()*.14;const seen=nearestTarget(a,33);if(seen&&(!target?.alive||!sees(a,target)||flatDist(p,seen.root.position)<flatDist(p,target.root.position)*.72))target=a.target=seen;if(target?.alive&&sees(a,target)){a.lastSeen=target.root.position.clone();a.alert=4;}else if(!a.alert||!target?.alive)target=a.target=null;}
 const visible=target?.alive&&flatDist(p,target.root.position)<40&&sees(a,target);let motion=V(),aimPoint=p.clone().addScaledVector(dir(a.root.rotation.y),8).add(V(0,1.1,0)),wantAim=false,wantFire=false,wantReload=c.ammo===0,rollSide=0,sprint=false;
 if(incident&&incident.phase()==='boarding'){
  a.seated=false;a.smokeElapsed=-1;const g=incident.boarding;motion=steer(a,V(g.x,height(g.x,g.z),g.z),3.1,dt);if(motion.lengthSq()>.02)aimPoint=p.clone().addScaledVector(motion.clone().normalize(),9).add(V(0,1.05,0));
  return {move:motion,aimPoint,aim:false,fire:false,reload:false,roll:0,sprint:true};
 }
 if(incident&&!visible&&(!target?.alive||a.alert<=0||flatDist(p,target.root.position)>35)){
  const seat=incident.seats[a.slot%incident.seats.length],occupied=actors.some(b=>b!==a&&b.alive&&b.seated&&b.seat===seat);
  const rest=a.slot%3!==0||c.hp<72;
  if(rest&&!occupied){
   const d=Math.hypot(p.x-seat.x,p.z-seat.z);if(d<.58){if(!a.seated){p.set(seat.x,height(seat.x,seat.z),seat.z);actorGrid.update(a,p);a.seated=true;a.seat=seat;}if(a.smokeElapsed<0&&(c.hp<99||rnd()<dt*.035)){a.smokeElapsed=0;a.smokeEmit=0;}aimPoint=p.clone().addScaledVector(dir(seat.yaw),8).add(V(0,1.05,0));return {move:V(),aimPoint,faceYaw:seat.yaw,aim:false,fire:false,reload:c.ammo<R.capacity&&a.smokeElapsed<0,roll:0,sprint:false};}
   a.seated=false;motion=steer(a,V(seat.x,height(seat.x,seat.z),seat.z),1.85,dt);
  }else{
   a.seated=false;if(!a.goal||a.goalTime<=0||flatDist(p,a.goal)<1.4||flatDist(a.goal,V(incident.camp.x,0,incident.camp.z))>16){const angle=rnd()*6.28,r=8+rnd()*6,x=incident.camp.x+Math.sin(angle)*r,z=incident.camp.z+Math.cos(angle)*r;a.goal=V(x,height(x,z),z);a.goalTime=6+rnd()*6;}
   motion=steer(a,a.goal,1.65,dt);
   if(c.hp<100&&a.smokeElapsed<0&&motion.lengthSq()<.1&&rnd()<dt*.3)a.smokeElapsed=0;
  }
  if(motion.lengthSq()>.03)aimPoint=p.clone().addScaledVector(motion.clone().normalize(),9).add(V(0,1.05,0));
  return {move:motion,aimPoint,aim:false,fire:false,reload:c.ammo<R.capacity&&a.smokeElapsed<0,roll:0,sprint:false};
 }
 if(visible){const range=flatDist(p,target.root.position),lead=target.velocity||V(),profile=a.botProfile;
 if(a.botAimTarget!==target){a.botAimTarget=target;a.botSeenFor=0;a.botSampleTime=0;a.botAimPoint=null;a.botAimSample=null;}
 a.botSeenFor+=dt;a.botSampleTime-=dt;
 if(a.botSampleTime<=0||!a.botAimSample){a.botSampleTime=profile.sample*(.8+rnd()*.4);
 const e=botAimError(profile,range,lead.length()>1,rnd),side=dir(Math.atan2(target.root.position.x-p.x,target.root.position.z-p.z)+Math.PI/2);
 a.botAimSample=chest(target).addScaledVector(lead,range/R.bulletSpeed*profile.lead).addScaledVector(side,e.side).add(V(0,e.up,0));}
 if(!a.botAimPoint)a.botAimPoint=a.botAimSample.clone();else a.botAimPoint.lerp(a.botAimSample,1-Math.exp(-dt*profile.tracking));
 aimPoint=a.botAimPoint.clone();wantAim=true;
 // Dodge an observed shot or threatening windup, never read input or teleport.
 if(c.roll<=0&&c.recover<=0&&c.stamina>=R.rollCost&&target.kind!=='monster'&&range<22&&target.c.flash>0&&rnd()<dt*16){rollSide=rnd()<.5?-1:1;}
 if(target.kind==='monster'&&range<5){motion=p.clone().sub(target.root.position);motion.y=0;wantAim=range>=3.5&&c.cd<=.26&&c.reload<=0&&c.ammo>0;motion.normalize().multiplyScalar(wantAim?1.0:2.2);if(target.attack>0&&range<2.4&&rnd()<dt*9)rollSide=rnd()<.5?-1:1;}
 else if(range>21){motion=steer(a,target.root.position,2.3,dt);wantAim=false;}else if(range<6){motion=p.clone().sub(target.root.position);motion.y=0;motion.normalize().multiplyScalar(1.0);}else if(c.cd>.26||c.reload>0){if(a.goalTime<=0){a.goal=p.clone().addScaledVector(dir(a.root.rotation.y+Math.PI/2),a.turn*(3+rnd()*4));a.goalTime=1.1;a.turn=rnd()<.5?-1:1;}motion=steer(a,a.goal,1.65,dt);wantAim=false;}
 const aligned=Math.abs(wrap(Math.atan2(aimPoint.x-p.x,aimPoint.z-p.z)-a.root.rotation.y))<.24;wantFire=c.cd<=0&&c.reload<=0&&botReadyToShoot({seenFor:a.botSeenFor,reaction:profile.reaction,focus:c.focus,range,aligned})&&rnd()<dt*(range<6?8:4.5)&&clearLine(chest(a),chest(target));if(c.ammo<=2&&range>10&&c.cd<=0&&rnd()<dt*.55)wantReload=true;
 }else{a.botAimTarget=null;a.botSeenFor=0;if(target?.alive&&a.lastSeen&&a.alert>0){motion=steer(a,a.lastSeen,2.3,dt);}else{if(!a.goal||a.goalTime<=0||flatDist(p,a.goal)<1.4){a.goal=randomGoal(a);a.goalTime=6+rnd()*7;}motion=steer(a,a.goal,1.8,dt);}if(motion.lengthSq()>.1)aimPoint=p.clone().addScaledVector(motion.clone().normalize(),10).add(V(0,1.05,0));wantReload=c.ammo<R.capacity;}
 if(a.stuck>1.3){a.turn*=-1;a.goal=randomGoal(a);a.goalTime=2;a.stuck=0;}if(rollSide)wantAim=true;return {move:motion,aimPoint,aim:wantAim,fire:wantFire,reload:wantReload,roll:rollSide,sprint};}
 function updateMonster(a,dt){const c=a.c,p=a.root.position;a.think-=dt;a.alert=Math.max(0,a.alert-dt);c.stagger=Math.max(0,c.stagger-dt);a.hitTime=Math.max(0,(a.hitTime||0)-dt);if(incident&&!a.target?.alive){a.alert=13;a.heard=V(incident.camp.x,height(incident.camp.x,incident.camp.z),incident.camp.z);}if(a.think<=0){a.think=.23+rnd()*.15;const heard=noises.filter(n=>clock-n.t<2&&n.t>(a.lastNoise??-1)&&flatDist(p,n.p)<n.radius).sort((x,y)=>flatDist(p,x.p)-flatDist(p,y.p))[0];if(heard){a.lastNoise=heard.t;a.heard=heard.p.clone();a.alert=13;}const seen=nearestTarget(a,a.alert>0?18:5.5);if(seen){a.target=seen;a.alert=9;a.heard=seen.root.position.clone();}else if(!a.target?.alive||!a.alert)a.target=null;}
 let target=a.target,dist=target?.alive?flatDist(p,target.root.position):Infinity;const see=target?.alive&&dist<25&&sees(a,target);if(see)a.heard=target.root.position.clone();if(!a.alert){a.target=null;target=null;}const goal=see?target.root.position:a.alert>0?a.heard:null;
 if(c.stagger>0){a.attack=0;a.monsterMotion='idle';a.velocity.set(0,0,0);}else if(a.attack>0){a.attack-=dt;a.velocity.set(0,0,0);if(a.attack<.43&&!a.hitDone){a.hitDone=true;if(target?.alive&&dist<1.9&&clearLine(chest(a),chest(target))){const d=target.root.position.clone().sub(p).normalize();hurt(target,a.variantDamage||21,d,a,chest(target));}}if(a.attack<=0)a.monsterMotion='idle';}else if(see&&dist<1.45&&clearLine(chest(a),chest(target))){a.attack=.91;a.hitDone=false;a.root.rotation.y=Math.atan2(target.root.position.x-p.x,target.root.position.z-p.z);a.monsterMotion='attack';fx.sound('monster',p);}else{if(!goal||flatDist(p,goal)<1.3){if(!a.goal||flatDist(p,a.goal)<1.5||clock>(a.wanderUntil||0)){a.goal=randomGoal(a);a.wanderUntil=clock+6+rnd()*7;}}const dest=goal&&flatDist(p,goal)>1.3?goal:a.goal;const speed=goal?(a.variantSpeed||2.65):.80,v=steer(a,dest,speed,dt);a.velocity.copy(v);const moved=move(a,v.x*dt,v.z*dt,.34);if(moved<.008&&v.length()>.1)a.stuck+=dt;else a.stuck=Math.max(0,a.stuck-dt);if(a.stuck>1.2){a.turn*=-1;a.stuck=0;a.goal=randomGoal(a);}if(v.lengthSq()>.1)a.root.rotation.y+=clamp(wrap(Math.atan2(v.x,v.z)-a.root.rotation.y),-dt*7,dt*7);a.monsterMotion=moved>.003?(goal?'run':'walk'):'idle';}
 presentMonster(a,dt);
 }
 function presentMonster(a,dt){const c=a.c;
 const custom=a.monsterClips,kind=a.variant;
 if(custom){
  a.monsterAge+=dt;
  const motion=a.monsterMotion||'idle';
  if(motion==='attack'||c.stagger>0){a.blinkRemaining=0;}
  else if(a.blinkRemaining>0)a.blinkRemaining=Math.max(0,a.blinkRemaining-dt);
  else if(a.monsterAge>=a.nextBlink&&custom.blink&&(kind==='vael'||kind==='vaelkor'&&motion==='idle')){
   const clip=a.actions[custom.blink.toLowerCase()]?.getClip();
   a.blinkRemaining=clip?.duration||0;
   a.nextBlink=a.monsterAge+a.blinkRemaining+3.4+rnd()*3.5;
  }
  const role=monsterMotionRole(kind,motion,a.blinkRemaining>0),key=(custom[role]||custom.idle).toLowerCase(),changed=a.currentMonsterClip!==key;
  const action=a.play(key,role==='attack'||role==='blink',role==='blink'||a.currentMonsterRole==='blink'?.045:.11);
  if(action){
   const attackRate=role==='attack'?attackAnimationRate(action.getClip().duration):1;
   const locomotionRate=kind==='vaelkor'&&role==='run'?.85:1;
   action.setEffectiveTimeScale(attackRate*locomotionRate);
  }
  a.currentMonsterClip=key;a.currentMonsterRole=role;
  const progress=a.attack>0?clamp((.91-a.attack)/.91,0,1):0,hit=a.hitTime?Math.sin(a.hitTime/.28*Math.PI)*.12:0;
  if(kind==='vael'){
   const body=eyeBodyMotion(a.monsterAge,a.velocity.length(),progress);
   a.inner.position.y=a.restInnerY+body.lift;
   a.pivot.rotation.set(body.pitch+hit,0,body.roll);
  }else{
   // Myco has no authored attack: keep actual leg/tentacle motion and add a
   // bounded body lunge. VaelKor uses its real alert clip instead.
   const lunge=kind==='myco'?Math.sin(progress*Math.PI):0;
   a.inner.position.y=a.restInnerY+.055*lunge;
   a.pivot.rotation.set(hit+.29*lunge,0,0);
  }
  const poseDt=takePoseDelta(a,dt,a.root.position.distanceToSquared(pos),changed||role==='blink'||a.attack>0||a.hitTime>0);
  if(poseDt>0){a.mixer.update(poseDt);framePerf.poses++;}
 }else{
  const motion=a.monsterMotion||'idle';a.play(motion,motion==='attack');
  a.pivot.rotation.set(a.hitTime?Math.sin(a.hitTime/.28*Math.PI)*.12:0,0,0);
  const poseDt=takePoseDelta(a,dt,a.root.position.distanceToSquared(pos),a.attack>0||a.hitTime>0);
  if(poseDt>0){a.mixer.update(poseDt);framePerf.poses++;}
 }
 }

 let reloadRequested=false;
 function playerCommand(dt){const mobile=touch.active?touch.state:null,k=mobile?{stance:false,f:0,r:0,sprintKey:false}:playerMotion(keys),stance=mobile?mobile.stance:k.stance,rotate=mode===2?(Number(keys.has('KeyQ'))-Number(keys.has('KeyE'))+(mobile?.rotate||0))*1.45:0;yaw+=rotate*dt;const {f,r}=mergeMotion(k.f,k.r,mobile,stance),c=hero.c,energy=sprintAvailable(c.stamina,hero.sprintExhausted);hero.sprintExhausted=energy.exhausted;const canSprint=!stance&&energy.available&&fireBuffer<=0,magnitude=Math.hypot(f,r),sprint=canSprint&&k.sprintKey&&magnitude>0,speed=mobile?analogSpeed(magnitude,{stance,canSprint}):(sprint?4.7:stance?1.12:2.65)*magnitude;const scale=magnitude>0?speed/magnitude:0;targetVel.set((-Math.sin(yaw)*f+Math.cos(yaw)*r)*scale,0,(-Math.cos(yaw)*f-Math.sin(yaw)*r)*scale);if(!stance)input.consumeRoll();const req=input.rollAt(clock),turn=input.turnRate(dt,rotate),wantsFire=fireBuffer>0,wantsReload=keys.has('KeyR')||reloadRequested;fireBuffer=Math.max(0,fireBuffer-dt);if(wantsReload&&c.cd<=0&&c.roll<=0&&c.recover<=0&&c.stagger<=0)reloadRequested=false;return {move:targetVel,aimPoint:getAim(),faceYaw:mode===1?movementFacing(hero.root.rotation.y,targetVel.x,targetVel.z,stance||wantsFire||c.cd>.20||!!req,yaw+Math.PI):stance||wantsFire||c.cd>.20||req?undefined:movementFacing(hero.root.rotation.y,targetVel.x,targetVel.z,false,0),turn,aim:stance,fire:wantsFire,reload:wantsReload,roll:req,sprint:!!sprint||!!(mobile&&canSprint&&speed>2.65)};}
 function hudUpdate(){const c=hero.c;$('#hp').textContent=Math.ceil(c.hp)+'%';$('#hpfill').style.width=c.hp+'%';$('#staminafill').style.width=c.stamina+'%';$('#ammo').textContent=c.ammo+' / '+(Number.isFinite(c.reserve)?c.reserve:'∞');$('#rounds').textContent=Array.from({length:R.capacity},(_,i)=>i<c.ammo?'●':'○').join(' ');$('#score').textContent='Устранено '+kills+' · Смертей '+deaths;$('#wave').textContent='СВОБОДНЫЙ БОЙ / '+actors.filter(a=>a.kind==='bot'&&a.alive).length+' БОТОВ / '+actors.filter(a=>a.kind==='monster'&&a.alive).length+' СУЩЕСТВ';$('#mode').textContent=mode===1?'01 / ИЗ-ЗА ПЛЕЧА':'02 / СВЕРХУ · Q/E';$('#action').textContent=!hero.alive?'':c.roll>0?'УКЛОНЕНИЕ':c.recover>0?'ВОССТАНОВЛЕНИЕ':c.reload>0?'СМЕНА МАГАЗИНА…':c.cd>.1?'ОТДАЧА':hero.wantAim?(c.focus>.98?'ПРИЦЕЛ СВЕДЁН':'СВЕДЕНИЕ '+Math.round(c.focus*100)+'%'):'НАВСКИДКУ';$('#damage').style.opacity=damage*.72;dot.hidden=!locked||!hero.alive;dot.style.left=(mode===1?50:retX*100)+'%';dot.style.top=(mode===1?50:retY*100)+'%';const diameter=reticleDiameter(c,hero.wantAim,hero.velocity.length(),innerHeight,camera.fov);dot.style.width=dot.style.height=diameter+'px';dot.classList.toggle('focused',hero.wantAim&&c.focus>.96);dot.classList.toggle('aiming',hero.wantAim);$('#inputstate').textContent='08.9 · '+(hero.gait||'idle').toUpperCase()+' · '+((touch.active?touch.state.stance:keys.has('Space'))?'СТОЙКА ':hero.sprintExhausted?'ВОССТ. СИЛ ':'ХОДЬБА ')+(keys.has('ArrowLeft')||keys.has('KeyA')?'← ':keys.has('ArrowRight')||keys.has('KeyD')?'→ ':'')+' · '+Math.round(c.focus*100)+'% · '+(c.roll>0?'ПЕРЕКАТ':c.recover>0?'ВОССТ.':input.rollAt(clock)?'ОЖИДАНИЕ':'ГОТОВ');dot.style.setProperty('--focus',c.focus.toFixed(3));$('#respawn').hidden=hero.alive||!locked||!!hero.evacuated;if(incident){$('#wave').textContent=incident.hud();$('#score').textContent='СПАСЛОСЬ '+actors.filter(a=>a.evacuated).length+' · ЖИВЫХ '+actors.filter(a=>a.kind!=='monster'&&a.alive).length;if(hero.smokeElapsed>=0)$('#action').textContent='КУРЕНИЕ · '+Math.ceil(15-hero.smokeElapsed)+' с';else if(hero.seated)$('#action').textContent='У КОСТРА';}else $('#respawnTime').textContent=Math.ceil(Math.max(0,hero.respawn));}
 let notice='',noticeUntil=0;
 function nearby(){return interactions.filter(i=>Math.hypot(i.x-pos.x,i.z-pos.z)<(i.radius||2.8)).sort((a,b)=>Math.hypot(a.x-pos.x,a.z-pos.z)-Math.hypot(b.x-pos.x,b.z-pos.z))[0];}
 function smokeToggle(a=hero){if(!restEnabled||!a.alive||a.c.roll>0||a.c.recover>0||a.c.reload>0||a.c.stagger>0)return false;if(network&&(!network.connected||onlinePhase!=='RUNNING'||!network.action('SMOKE')))return false;a.smokeElapsed=a.smokeElapsed>=0?-1:0;a.idleSeconds=0;a.scanning=false;a.smokeEmit=0;return true;}
 function board(a){if(!incident?.canBoard(a.root.position)||!a.alive)return false;a.evacuated=true;a.alive=false;a.root.visible=false;a.respawn=Infinity;a.smokeElapsed=-1;if(a.smokeSocket)a.smokeSocket.visible=false;actorGrid.remove(a);return true;}
 function openSeat(a=hero){if(!incident)return null;return incident.seats.filter(s=>Math.hypot(s.x-a.root.position.x,s.z-a.root.position.z)<1.65&&!actors.some(b=>b!==a&&b.alive&&b.seated&&b.seat===s)).sort((s,t)=>Math.hypot(s.x-a.root.position.x,s.z-a.root.position.z)-Math.hypot(t.x-a.root.position.x,t.z-a.root.position.z))[0];}
 function interact(){
  if(network){if(cooperative&&onlinePhase==='RUNNING'&&(hero.seated||openSeat()||incident.canBoard(pos))){network.action('INTERACT');return;}const i=nearby();if(i){notice=i.message;noticeUntil=performance.now()+3600;}return;}
  if(incident){if(board(hero)){notice='Вы в автобусе.';noticeUntil=performance.now()+3500;return;}
   if(hero.seated){hero.seated=false;return;}
   const seat=openSeat();if(seat){hero.seat=seat;hero.seated=true;hero.root.position.set(seat.x,height(seat.x,seat.z),seat.z);actorGrid.update(hero,hero.root.position);hero.velocity.set(0,0,0);return;}
  }
  const i=nearby();if(i){notice=i.message;noticeUntil=performance.now()+3600;}
 }
 function updateHint(now){if(cooperative&&hero.alive){const msg=incident.canBoard(pos)?'Сесть в автобус':hero.seated?'Встать · C — закурить':openSeat()?'Сесть у костра · C — закурить':null;if(msg){hint.hidden=false;hint.textContent=(touch.active?'ДЕЙСТВИЕ — ':'F — ')+msg;return;}}const i=hero.alive?nearby():null;hint.hidden=!hero.alive||(!i&&now>=noticeUntil);hint.textContent=now<noticeUntil?notice:i?.prompt?.replace(/^E\s*[—–-]/,touch.active?'ДЕЙСТВИЕ —':'F —')||'';}
 function pause(){if(network)network.inputs.neutral();if(smokeButton)smokeButton.hidden=true;hint.hidden=true;noticeUntil=0;hero.idleSeconds=0;locked=false;touch.stop();reloadRequested=false;feedback.clear();input.clear();trigger=aiming=false;fireBuffer=0;menu.hidden=false;hud.hidden=true;dot.hidden=true;$('#respawn').hidden=true;start.textContent='Продолжить';}
 start.onclick=()=>{if(incident?.ended||network&&(!network.connected||onlinePhase!=='RUNNING'||onlineResult))return;fx.initAudio();if(touch.selected){if(document.pointerLockElement)document.exitPointerLock();input.clear();touch.start();touch.setView(mode);locked=true;menu.hidden=true;hud.hidden=false;dot.hidden=!hero.alive;return;}try{renderer.domElement.requestPointerLock()?.catch?.(()=>status.textContent='Не удалось захватить мышь.');}catch{status.textContent='Захват мыши недоступен.';}};
 listen(document,'pointerlockchange',()=>{if(touch.active)return;locked=document.pointerLockElement===renderer.domElement;if(locked){menu.hidden=true;hud.hidden=false;dot.hidden=!hero.alive;}else pause();});listen(document,'pointerlockerror',()=>status.textContent='Браузер не разрешил захват мыши.');
 function lookBy(mx,my){if(!locked||!hero.alive)return;input.lookBy(mode===1?Math.hypot(mx,my)*.0021:Math.hypot(mx/innerWidth,my/innerHeight)*1.8);if(mode===1){yaw-=mx*.0021;pitch=clamp(pitch-my*.0021,-.8,.55);}else{retX=clamp(retX+mx/innerWidth,.025,.975);retY=clamp(retY+my/innerHeight,.025,.975);}}
 function setCamera(next){hero.idleSeconds=0;mode=next;retX=retY=.5;hero.c.focus=0;touch.setView(mode);cameraUpdate(.1,true);overheadVisibility();}
 const graphicsMenu=createGraphicsMenu(graphics,{onOpen:()=>{if(locked)pause();if(document.pointerLockElement)document.exitPointerLock();}});
 $('#open-settings').onclick=()=>graphicsMenu.open();
 const touch=createTouchControls({menu,combat:true,interactions:interactions.length>0||cooperative,onLook:(x,y)=>lookBy(x*1.8,y*1.8),onAction:(name,state)=>{if(name==='pause'){pause();return;}if(name==='camera'){setCamera(3-mode);return;}if(name==='settings'){graphicsMenu.open();return;}if(name==='quality'){cycleQuality();return;}if(name==='style'){cycleStyle();return;}if(name==='stats'){profiler.toggle();return;}if(!locked||!hero.alive)return;if(name==='interact'){interact();return;}if(name==='fire')fireBuffer=.20;else if(name==='reload')reloadRequested=true;else if(name==='zoom')aiming=state.zoom;else if(name==='roll')input.requestRoll(state.rollSide,clock);}});
 listen(document,'mousemove',e=>{if(!touch.active)lookBy(e.movementX||0,e.movementY||0);});
 listen(document,'mousedown',e=>{if(touch.active||!locked||!hero.alive)return;if(e.button===0){trigger=true;fireBuffer=.20;}if(e.button===2){e.preventDefault();aiming=true;}});listen(document,'mouseup',e=>{if(touch.active)return;if(e.button===0)trigger=false;if(e.button===2)aiming=false;});listen(document,'contextmenu',e=>e.preventDefault());
 listen(document,'keydown',e=>{const code=keyCode(e);if(graphicsMenu.visible)return;if(code==='KeyG'&&!e.repeat){e.preventDefault();graphicsMenu.open();return;}if(!locked)return;if(code==='Escape'&&touch.active){pause();return;}if(['KeyW','KeyA','KeyS','KeyD','Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyQ','KeyE'].includes(code))e.preventDefault();if(code==='F2'||code==='F3'||code==='F4'){e.preventDefault();if(!e.repeat){if(code==='F3'){if(e.shiftKey)profiler.toggleDetail();else profiler.toggle();}else if(code==='F2')cycleStyle();else cycleQuality();}return;}if(!hero.alive)return;if(code==='KeyF'&&!e.repeat){e.preventDefault();interact();return;}if(restEnabled&&code==='KeyC'&&!e.repeat){e.preventDefault();smokeToggle();return;}input.down(code,clock,e.repeat);if(e.repeat)return;if(code==='KeyV'||code==='Digit1'||code==='Digit2'){setCamera(code==='Digit1'?1:code==='Digit2'?2:3-mode);}},true);
 listen(document,'keyup',e=>input.up(keyCode(e)),true);listen(window,'blur',()=>{if(document.pointerLockElement)document.exitPointerLock();pause();});listen(window,'resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();graphics.resize();});
 // Last Bus HUD is isolated from the sandbox controls.
 let incidentResult=null,smokeButton=null;
 if(restEnabled){
  const deathText=$('#respawn p');if(deathText)deathText.textContent=network?'Вы выбыли. Матч продолжается.':'Вы погибли. Остальные ещё ждут последний рейс.';
  smokeButton=document.createElement('button');smokeButton.textContent='СИГАРЕТА';smokeButton.hidden=true;
  Object.assign(smokeButton.style,{position:'fixed',left:'50%',bottom:'13%',transform:'translateX(-50%)',zIndex:'5',padding:'8px 14px',font:'12px monospace',pointerEvents:'auto',touchAction:'manipulation'});
  document.body.append(smokeButton);listen(smokeButton,'click',()=>{if(locked)smokeToggle();});
  incidentResult=document.createElement('div');incidentResult.hidden=true;
  Object.assign(incidentResult.style,{position:'fixed',inset:'0',zIndex:'20',display:'grid',placeContent:'center',textAlign:'center',padding:'22px',background:'rgba(12,21,28,.88)',color:'#f5dfb6'});
  incidentResult.innerHTML='<small>THE LAST SUMMER / INCIDENT 01</small><h1></h1><p></p><div><button type="button">Ещё раз</button> <a href="./index.html">Выбор места</a></div>';
  document.body.append(incidentResult);listen(incidentResult.querySelector('button'),'click',()=>{if(network)location.assign('./index.html');else location.reload();});if(network)incidentResult.querySelector('button').textContent='В комнаты';else incidentResult.querySelector('a').href='./offline.html';
 }
 function incidentTick(){
  if(!incident||incident.ended)return;
  incident.tick(clock);
  let count=incident.nextWave(clock);if(count){
   const pool=actors.filter(a=>a.kind==='monster'&&!a.alive).sort((a,b)=>(a.spawnCount||0)-(b.spawnCount||0));
   for(const a of pool){if(count<=0)break;if(reset(a)){count--;a.spawnCount=(a.spawnCount||0)+1;a.alert=13;a.heard=V(incident.camp.x,height(incident.camp.x,incident.camp.z),incident.camp.z);}}
  }
  if(incident.phase()==='boarding')for(const a of actors)if(a.kind==='bot'&&a.alive&&incident.canBoard(a.root.position))board(a);
  const humans=actors.filter(a=>a.kind!=='monster'),survivors=humans.filter(a=>a.evacuated).length;
  if(incident.phase()!=='complete'&&(humans.some(a=>a.alive)||survivors))return;
  incident.finish(hero.evacuated?'escaped':'lost');incidentResult.querySelector('h1').textContent=hero.evacuated?'Последний рейс.':'Лес остался.';
  incidentResult.querySelector('p').textContent=(hero.evacuated?'Вы уехали.':hero.alive?'Автобус ушёл без вас.':'Вы не пережили ночь.')+' Спаслось '+survivors+' из '+humans.length+'.';
  incidentResult.hidden=false;locked=false;touch.stop();if(document.pointerLockElement)document.exitPointerLock();if(smokeButton)smokeButton.hidden=true;
 }
 if(network){
  onlineUI=document.createElement('div');onlineUI.id='online-room';
  Object.assign(onlineUI.style,{position:'fixed',top:'12px',left:'12px',zIndex:'5',maxWidth:'min(360px,90vw)',background:'#162125e8',border:'1px solid #aab5a05c',padding:'10px 14px',color:'#e9dfc7',font:'12px/1.45 monospace'});
  onlineUI.innerHTML='<div data-net-status></div><div data-net-roster></div><button data-net-start hidden type="button">Начать матч</button>';
  document.body.append(onlineUI);listen(onlineUI.querySelector('[data-net-start]'),'click',()=>network.action('START_MATCH'));
 }
 function updateOnlineUI(){
  if(!network||!onlineUI)return;
  const w=network.world,people=(w?.actors||[]).filter(a=>a.kind!=='monster'),owner=network.descriptor.ownerId===network.ownId,waiting=w?.phase==='WAITING';
  const phase=network.connected?(waiting?'ОЖИДАНИЕ':w?.phase==='FINISHED'?'МАТЧ ЗАВЕРШЁН':'В БОЮ'):'СВЯЗЬ: '+network.connection;
  const roster=people.map(a=>a.name+(a.bot?' [бот]':'')).join(' · '),key=phase+'|'+(waiting?roster:'')+'|'+locked;
  if(key!==onlineUIKey){onlineUIKey=key;
   onlineUI.querySelector('[data-net-status]').textContent=phase+' · '+people.length+'/'+network.descriptor.maxPlayers;
   onlineUI.querySelector('[data-net-roster]').textContent=waiting?roster:'';
   const button=onlineUI.querySelector('[data-net-start]');button.hidden=!waiting||!owner||!network.connected;
   onlineUI.hidden=locked&&network.connected&&!waiting;
   start.disabled=!network.connected||w?.phase!=='RUNNING'||!lastOwn?.alive;status.textContent=waiting?(owner?'Запусти матч, когда все готовы.':'Ожидаем владельца комнаты.'):network.problem||phase;
  }
  if(w?.phase==='FINISHED'&&!onlineResult){
   onlineResult=true;incidentResult.querySelector('h1').textContent=network.mode==='siege'?(hero.evacuated?'Последний рейс.':'Лес остался.'):w.winner===network.ownId?'Последний выживший.':'Elimination';
   incidentResult.querySelector('p').textContent=network.mode==='siege'?'Спаслось '+w.escaped+' из '+people.length+'.':w.winner?'Победитель: '+(people.find(a=>a.id===w.winner)?.name||w.winner):'Ничья.';
   incidentResult.hidden=false;locked=false;touch.stop();if(document.pointerLockElement)document.exitPointerLock();if(smokeButton)smokeButton.hidden=true;
  }
 }
 function onlineHud(){
  if(!network)return;
  const w=network.world;if(!w)return;
  const count=w.actors.filter(a=>a.kind!=='monster'&&a.alive).length;
  $('#wave').textContent=network.mode==='siege'&&incident?incident.hud():'ELIMINATION · '+count+' ЖИВЫХ';
  $('#score').textContent='УСТРАНЕНО '+(lastOwn?.kills||0)+(network.mode==='siege'?' · СПАСЛОСЬ '+w.escaped:'');
  if(hero.smokeElapsed>=0)$('#action').textContent='КУРЕНИЕ · '+Math.ceil(15-hero.smokeElapsed)+' с';
  else if(hero.seated)$('#action').textContent='У КОСТРА';
 }
 function applyOnlineRemote(a,v,dt){
  const old=a.root.position.clone(),oldHp=a.c.hp;
  syncActorValues(a,v,false);
  if(!a.alive)return;
  a.hitTime=Math.max(0,a.hitTime-dt);if(oldHp>v.hp)a.hitTime=.28;
  a.aimPoint.set(v.ax,v.ay,v.az);
  const actual=a.actualMove.copy(a.root.position).sub(old);actual.y=0;
  const speed=Math.min(5,actual.length()/Math.max(dt,.001));
  if(a.kind==='monster'){
   a.monsterMotion=v.attack>0?'attack':speed>.12?'run':'idle';
   presentMonster(a,dt);return;
  }
  a.seatWeight=approach(a.seatWeight||0,a.seated?1:0,dt,3.3);
  a.actualSpeed=approach(a.actualSpeed,speed,dt,18);
  const blocked=v.roll>0||v.recover>0,rolling=v.roll>0,progress=rollProgress(a.c),tuck=rolling?Math.sin(progress*Math.PI):0;
  a.stanceWeight=rolling?0:approach(a.stanceWeight,a.wantAim&&!blocked?1:0,dt,15);
  a.gait=locomotionMode(speed,a.wantAim,blocked,v.sprint);
  const motion=legacyLocomotion(a.gait,a.actualSpeed);
  a.walkWeight=a.wantAim&&!blocked?approach(a.walkWeight,motion.procedural?1:0,dt,12):0;
  if(motion.procedural)a.gaitPhase=(a.gaitPhase+.6*speed*dt/strideLength(a.actualSpeed))%1;
  if(!a.wantAim)a.resetGait();
  const smoking=v.smoke>=0,activity=idleActivity({actualSpeed:speed,aim:v.aim,fire:v.cd>0,reload:v.reload>0,roll:rolling,recover:blocked,smoking});
  a.idleSeconds=advanceIdle(a.idleSeconds,dt,activity);const scanning=!smoking&&a.idleSeconds>=IDLE_DELAY&&!activity,was=a.scanning;a.scanning=scanning;
  const clip=smoking?'__quiet':motion.clip==='run'?'run':scanning?'idle':'__quiet',key=clip+':'+rolling+':'+v.aim+':'+(v.reload>0)+':'+a.seated;
  const poseDt=takePoseDelta(a,dt,Math.max(18**2,a.root.position.distanceToSquared(pos)),a.poseKey!==key||a.hitTime>0);a.poseKey=key;
  a.c.recoil=Math.max(0,a.c.recoil-dt*4.1);a.weaponPose=weaponPoseState(a.c,a.wantAim,a.weaponPose,dt,false);
  if(poseDt>0){framePerf.poses++;a.poseLayer.restore();
   const action=a.play(clip,false,smoking||was&&!scanning?0:.13);if(action)action.timeScale=motion.rate;
   a.pivot.rotation.set(0,0,rolling?v.rollSide*progress*Math.PI*2:0);a.pivot.scale.setScalar(1-.27*tuck);a.pivot.position.y=.88-.33*tuck;
   a.mixer.update(poseDt);a.poseLayer.capture();if(!scanning&&!rolling)a.stabilizeHead();a.tuckLegs(tuck);
   if(a.wantAim&&!blocked)a.locomotionPose(a.walkWeight,a.stanceWeight,a.gaitPhase,actual,a.actualSpeed,poseDt);
   a.poseGun(a.aimPoint,a.c.recoil,a.weaponPose);a.poseRest(a.seatWeight,a.smokeVisual,a.smokeElapsed);
  }
  if(smoking&&a.smokeSocket?.visible&&a.smokeTip&&smokeFx){a.smokeEmit+=dt*6;while(a.smokeEmit>=1){a.smokeEmit--;smokeFx.emitSmoke(world(a.smokeTip),dir(a.root.rotation.y),false);if(a.smokeVisual.exhale>.25&&a.headBone)smokeFx.emitSmoke(world(a.headBone).addScaledVector(dir(a.root.rotation.y),.19),dir(a.root.rotation.y),true);}}
 }
 function onlineEvents(){
  for(const {name,value:v} of network.drainEvents()){
   if(name==='SHOT'){
    const a=onlineActors.get(v.owner),p=V(v.x,v.y,v.z),d=V(v.dx,v.dy,v.dz);
    if(a){a.shotAt=clock;a.c.recoil=1;}
    if(a!==hero||clock-(hero.predictedShotAt??-100)>.4)fx.muzzle(p,d);
    if(a===hero)camKick=1;
    let item=tracerPool.pop();if(!item){const g=new T.Group(),core=new T.Mesh(tracerGeo,tracerMat),tail=new T.Mesh(tracerGeo,tailMat),tip=new T.Mesh(tipGeo,tipMat);g.add(tail,core,tip);item={g,core,tail,tip};}
    item.g.position.copy(p);item.g.quaternion.setFromUnitVectors(up,d);item.core.visible=item.tail.visible=false;scene.add(item.g);projectiles.push(Object.assign(item,{p,d,owner:a,left:85,traveled:0,netId:v.id}));
   }else if(name==='IMPACT'){
    const i=projectiles.findIndex(b=>b.netId===v.id);if(i>=0)removeBullet(i);
    const p=V(v.x,v.y,v.z),d=V(v.dx,v.dy,v.dz);fx.impact(p,d,!!v.target);
    if(v.target===network.ownId)damage=1;
   }else if(name==='REJECTED'){notice=v.message;noticeUntil=performance.now()+3000;status.textContent=v.message;}
  }
 }
 function onlineTracers(dt){
  for(let i=projectiles.length-1;i>=0;i--){const b=projectiles[i],dist=Math.min(b.left,82*dt);b.p.addScaledVector(b.d,dist);b.left-=dist;b.traveled+=dist;if(b.left<=0){removeBullet(i);continue;}b.g.position.copy(b.p);const len=Math.min(1.25,b.traveled);b.core.visible=b.tail.visible=true;b.core.scale.set(.018,len*.48,.018);b.core.position.y=-len*.24;b.tail.scale.set(.033,len,.033);b.tail.position.y=-len*.5;}
 }
 function simulateOnline(dt,interactive){
  clock+=dt;damage=Math.max(0,damage-dt*2.7);camKick=Math.max(0,camKick-dt*4.8);
  syncOnlineWorld();const w=network.world;if(!w)return;
  if(cooperative)incident.tick(w.clock);
  for(const v of network.sample()){const a=onlineActors.get(v.id);if(a)applyOnlineRemote(a,v,dt);}
  if(hero.alive&&network.connected&&w.phase==='RUNNING'&&interactive){
   const alpha=1-Math.exp(-dt*9),dx=onlineCorrection.x*alpha,dz=onlineCorrection.z*alpha;
   if(allowed(pos.x+dx,pos.z+dz,.32)){pos.x+=dx;pos.z+=dz;pos.y=height(pos.x,pos.z);actorGrid.update(hero,pos);}onlineCorrection.multiplyScalar(1-alpha);
   const cmd=playerCommand(dt),aim=cmd.aimPoint,face=cmd.faceYaw??Math.atan2(aim.x-pos.x,aim.z-pos.z);
   network.inputs.tick(dt,{mx:cmd.move.x,mz:cmd.move.z,ax:aim.x,ay:aim.y,az:aim.z,yaw:face,aim:!!cmd.aim,sprint:!!cmd.sprint,fire:!!cmd.fire,reload:!!cmd.reload,roll:cmd.roll||0});
   // Predict only the local presentation and movement. Bullet damage is
   // never calculated here; authoritative state corrects HP/ammo/reload.
   advanceArmed(hero,dt,cmd);
  }else if(hero.alive&&lastOwn){
   if(w.phase!=='RUNNING'||!interactive){hero.root.position.set(lastOwn.x,lastOwn.y,lastOwn.z);hero.root.rotation.y=lastOwn.yaw;hero.velocity.set(0,0,0);actorGrid.update(hero,pos);}
   applyOnlineRemote(hero,{...lastOwn,x:pos.x,y:pos.y,z:pos.z,vx:0,vz:0},dt);
  }
  onlineEvents();onlineTracers(dt);updateCorpsePresentation(dt);if(smokeFx&&!incident)smokeFx.update(dt);updateOnlineUI();
 }
 // A fixed simulation step keeps hit detection and action timings consistent across frame rates.
 const framePerf={poses:0,steps:0,player:0,botAI:0,botMove:0,monster:0,respawn:0,fx:0,sim:0};
 function simulate(dt){if(network){simulateOnline(dt,true);return;}const detailed=profiler.detailed;clock+=dt;if(incident)incidentTick();if(incident?.ended)return;damage=Math.max(0,damage-dt*2.7);camKick=Math.max(0,camKick-dt*4.8);while(noises.length&&clock-noises[0].t>3)noises.shift();for(const a of actors){const actorStart=detailed?performance.now():0;if(!a.alive){if(incident)continue;a.respawn-=dt;if(a.respawn<=0&&reset(a)){a.inv=1.5;if(a===hero){yaw=a.root.rotation.y-Math.PI;retX=retY=.5;cameraUpdate(.1,true);}}if(detailed)framePerf.respawn+=performance.now()-actorStart;continue;}a.inv=Math.max(0,a.inv-dt);if(a.kind==='monster'){updateMonster(a,dt);if(detailed)framePerf.monster+=performance.now()-actorStart;}else{const old=a.root.position.clone(),cmd=a===hero?playerCommand(dt):botCommand(a,dt),commandEnd=detailed?performance.now():0;advanceArmed(a,dt,cmd);if(detailed){if(a===hero)framePerf.player+=performance.now()-actorStart;else{framePerf.botAI+=commandEnd-actorStart;framePerf.botMove+=performance.now()-commandEnd;}}if(a!==hero){if(flatDist(old,a.root.position)<.005&&cmd.move.length()>.1)a.stuck+=dt;else a.stuck=Math.max(0,a.stuck-dt);}}}
 const fxStart=detailed?performance.now():0;updateBullets(dt);updateCorpsePresentation(dt);if(detailed)framePerf.fx+=performance.now()-fxStart;}
 function updateCorpsePresentation(dt){for(let i=corpses.length-1;i>=0;i--){const b=corpses[i];b.t+=dt;if(!b.settled){const m=fallMotion(b.t,b.duration);b.pivot.quaternion.copy(b.startQ).slerp(b.endQ,m.tilt);b.pivot.position.y=b.startY+(.24-b.startY)*m.drop+m.bounce;b.pivot.scale.setScalar(b.startScale+(1-b.startScale)*m.drop);const travel=b.travel*m.drop,step=travel-b.moved,x=b.root.position.x+b.direction.x*step,z=b.root.position.z+b.direction.z*step;if(allowed(x,z,.35)&&Math.abs(height(x,z)-b.root.position.y)<.22){b.root.position.x=x;b.root.position.z=z;b.root.position.y=height(x,z);}b.moved=travel;if(m.settled){fx.sound('fall',b.root.position);bakeCorpse(T,b.root);b.root.updateMatrixWorld(true);b.root.traverse(o=>{o.matrixAutoUpdate=false;});b.settled=true;}}if(b.t>65){disposeCorpse(b.root);corpses.splice(i,1);}}fx.update(dt);}
 const preview=new URLSearchParams(location.search).get('preview')==='1';if(preview&&new URLSearchParams(location.search).get('view')==='top')mode=2;
 cameraUpdate(.1,true);for(const a of actors)if(a.alive&&a.kind!=='monster')a.poseGun(a.aimPoint,0,a.weaponPose);status.textContent='Готово · сборка 08.9 · V — сменить камеру';start.disabled=false;hudUpdate();if(network){onlineUIKey='';updateOnlineUI();onlineHud();}if(preview&&!network){menu.hidden=true;hud.hidden=false;dot.hidden=true;overheadVisibility();}
 // Presentation transforms are applied after authoritative simulation/interpolation and restored even on render error.
 const visualUndo=[];
 function addLocalVisualRotation(node,root,rx,ry,rz){
  if(!node||Math.abs(rx)+Math.abs(ry)+Math.abs(rz)<1e-5)return;
  visualUndo.push([node,node.quaternion.clone()]);
  const rootQ=root.getWorldQuaternion(new T.Quaternion()),parentQ=node.parent.getWorldQuaternion(new T.Quaternion());
  const local=parentQ.clone().invert().multiply(rootQ),delta=new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'XYZ'));
  node.quaternion.premultiply(local.clone().multiply(delta).multiply(local.clone().invert()));node.updateMatrixWorld(true);
 }
 function applyCombatPresentation(){
  for(const a of actors){if(!a.alive)continue;
   if(a.hitDir&&clock-a.impactAt<IMPACT_TIME&&a.c.roll<=0){const y=a.root.rotation.y,d=a.hitDir,lx=d.x*Math.cos(y)-d.z*Math.sin(y),lz=d.x*Math.sin(y)+d.z*Math.cos(y),m=impactMotion(clock-a.impactAt,lx,lz,a.impactHeight);
    addLocalVisualRotation(a.spine||a.pivot,a.root,m.pitch,m.twist,m.roll);
   }
   if(a.socket&&a.c.roll<=0&&a.c.reload<=0&&a.c.recover<=0){const k=recoilMotion(clock-a.shotAt);
    // Rotate the complete right-hand grip around the socket's side axis; keep the pistol attached.
    if(k>0.001){const hand=a.socket.parent,axis=V(0,0,1).applyQuaternion(a.socket.getWorldQuaternion(new T.Quaternion())).applyQuaternion(hand.parent.getWorldQuaternion(new T.Quaternion()).invert());visualUndo.push([hand,hand.quaternion.clone()]);hand.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(axis,k*.14));hand.updateMatrixWorld(true);}
   }
  }
 }
 function restoreCombatPresentation(){for(let i=visualUndo.length-1;i>=0;i--){const [node,q]=visualUndo[i];node.quaternion.copy(q);node.updateMatrixWorld(true);}visualUndo.length=0;}
 const playerRenderPose=createRenderPose(hero.root);
 let last=performance.now(),acc=0;
 renderer.setAnimationLoop(now=>{
  const realDt=Math.max(0,(now-last)/1000),dt=Math.min(.10,realDt);last=now;
  const startSim=performance.now();
  for(const key in framePerf)framePerf[key]=0;
  if(locked){
   acc+=dt;cameraUpdate(dt);while(acc>=1/60&&locked){
    playerRenderPose.capturePrevious();const generation=hero.generation;
    const tickStart=profiler.detailed?performance.now():0;simulate(1/60);if(profiler.detailed)framePerf.sim+=performance.now()-tickStart;framePerf.steps++;acc-=1/60;
    if(hero.generation!==generation)playerRenderPose.capturePrevious();
   }
   const restorePose=hero.alive;if(restorePose)playerRenderPose.apply(acc*60);
   try {
   cameraUpdate(dt);overheadVisibility();updateEnvironment(dt,now);updateHint(now);
   if(now-lastHUD>=50){hudUpdate();onlineHud();if(smokeButton){smokeButton.hidden=!touch.active||!hero.alive||!!incident?.ended||onlineResult;smokeButton.textContent=hero.smokeElapsed>=0?'УБРАТЬ СИГАРЕТУ':'СИГАРЕТА';}lastHUD=now;}
   // Reticle stays responsive even while the text HUD updates at 20 Hz.
   const c=hero.c;dot.style.left=(mode===1?50:retX*100)+'%';dot.style.top=(mode===1?50:retY*100)+'%';
   dot.style.width=dot.style.height=reticleDiameter(c,hero.wantAim,hero.velocity.length(),innerHeight,camera.fov)+'px';
   dot.classList.toggle('aiming',hero.wantAim);dot.classList.toggle('focused',hero.wantAim&&c.focus>.96);dot.hidden=!hero.alive;
   $('#damage').style.opacity=damage*.72;
   const q=camera.quaternion.clone(),shake=camKick*camKick;
   camera.rotateX(shake*(mode===1?.042:.012));camera.rotateZ(Math.sin(now*.07)*shake*.009);camera.updateMatrixWorld(true);
   const corpseRange=[35,50,65,85][graphics.preferences().quality]**2;for(const b of corpses)b.root.visible=b.root.position.distanceToSquared(camera.position)<corpseRange;
   feedback.render(dt);fx.present(dt);applyCombatPresentation();
   const beforeRender=performance.now();profiler.beforeRender();try{graphics.render(mode,aiming,profiler.detailed);}finally{profiler.afterRender();camera.quaternion.copy(q);camera.updateMatrixWorld(true);}profiler.sample(realDt,beforeRender-startSim,performance.now()-beforeRender,graphics.label,profiler.detailed?{...framePerf,graphics:graphics.diagnostics(),effects:fx.stats(),actors:actors.filter(a=>a.alive).length,corpses:corpses.length,bullets:projectiles.length,colliders:colliders.length,staticBatchStats,map:level.title,view:mode,zoom:aiming}:null);
   } finally {restoreCombatPresentation();if(restorePose)playerRenderPose.restore();}
  }else{acc=0;if(network&&dt>0){simulateOnline(dt,false);cameraUpdate(dt);if(now-lastHUD>=50){onlineHud();lastHUD=now;}}playerRenderPose.capturePrevious();updateEnvironment(dt,now);fx.present(dt);graphics.render(mode,aiming);}
 });
 let disposed=false;
 function dispose(){if(disposed)return;disposed=true;incidentResult?.remove();smokeButton?.remove();onlineUI?.remove();if(network)void network.close();if(smokeFx&&!incident)smokeFx.dispose();for(const pool of onlinePools.values())for(const a of pool){a.mixer.stopAllAction();a.mixer.uncacheRoot(a.model);}renderer.setAnimationLoop(null);lifetime.abort();if(document.pointerLockElement===renderer.domElement)document.exitPointerLock();touch.dispose();graphicsMenu.dispose();profiler.dispose();feedback.dispose();fx.dispose();start.onclick=null;$('#open-settings').onclick=null;graphics.dispose();for(const a of actors){a.mixer.stopAllAction();a.mixer.uncacheRoot(a.model);}disposeResources([scene,heroSrc,monsterSrc,gunSrc,gunTemplate,...extraSources,...tracerPool.map(t=>t.g)],extraTextures);renderer.dispose();renderer.domElement.remove();scene.clear();}
 return {dispose};
}
