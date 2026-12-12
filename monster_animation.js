// Explicit mappings to the authored animation names. Do not invent a run
// animation for Vael or use MycoCrawler's idle as a fabricated attack clip.
const leaf=name=>String(name).split('|').at(-1).trim().toLowerCase();
export function monsterClipRoles(kind,clips){
 const names=clips.filter(c=>c.duration>0&&c.tracks?.length).map(c=>c.name);
 const pick=(...wanted)=>wanted.map(k=>names.find(n=>leaf(n)===k)).find(Boolean)||null;
 if(kind==='vael'){
  const gaze=pick('turning eye','idle move eye'),alert=pick('turning','alert','armatureaction');
  return {idle:gaze,walk:gaze,run:gaze,attack:alert,blink:pick('blinking')};
 }
 if(kind==='vaelkor')return {idle:pick('idle move eye'),walk:pick('walk'),run:pick('run'),attack:pick('alert'),blink:pick('blinking')};
 if(kind==='myco')return {idle:pick('idle'),walk:pick('walk'),run:pick('run'),attack:null,blink:null};
 return null;
}
export function monsterMotionRole(kind,motion,blink=false){
 if(motion==='attack')return kind==='myco'?'run':'attack';
 if(blink&&(kind==='vael'||kind==='vaelkor'&&motion==='idle'))return 'blink';
 return motion;
}
// Match a one-shot authored alert to the attack window, without truncating
// the second half of a 1.8 s clip at the common 0.91 s melee timeout.
export function attackAnimationRate(duration,window=.91){return duration>0&&window>0?duration/window:1;}
export function eyeBodyMotion(age,move,attackProgress){
 const speed=Math.max(0,Math.min(1,move/1.9)),p=Math.max(0,Math.min(1,attackProgress));
 return {lift:.065+.045*Math.sin(age*3.6)+.045*speed*Math.sin(age*7.2)+.09*Math.sin(Math.PI*p),
  pitch:.055*Math.sin(age*2.7)+.13*Math.sin(Math.PI*p),roll:.045*Math.sin(age*2.1)};
}
