import test from 'node:test';
import assert from 'node:assert/strict';
import {monsterClipRoles,monsterMotionRole,attackAnimationRate,eyeBodyMotion} from '../monster_animation.js';
const clips=names=>names.map(name=>({name,duration:1,tracks:[{}]}));
test('Vael GLB uses genuine gaze, blink and turning; no invented walking clips',()=>{
 const r=monsterClipRoles('vael',clips(['ArmatureAction','blinking','turning','turning eye']));
 assert.deepEqual(r,{idle:'turning eye',walk:'turning eye',run:'turning eye',attack:'turning',blink:'blinking'});
 assert.equal(monsterMotionRole('vael','run',true),'blink');
 assert.equal(monsterMotionRole('vael','attack',true),'attack');
});
test('Vael FBX fallback and VaelKor use precise source clip names',()=>{
 const source=['alert','ArmatureAction','blinking','idle move eye'].map(n=>'Armature|'+n);
 assert.equal(monsterClipRoles('vael',clips(source)).run,'Armature|idle move eye');
 const r=monsterClipRoles('vaelkor',clips([...source,'Armature|run','Armature|walk']));
 assert.equal(r.run,'Armature|run');assert.equal(r.walk,'Armature|walk');assert.equal(r.attack,'Armature|alert');
 assert.equal(monsterMotionRole('vaelkor','run',true),'run');assert.equal(monsterMotionRole('vaelkor','idle',true),'blink');
});
test('Myco uses native locomotion and procedural attack',()=>{
 const r=monsterClipRoles('myco',clips(['MycoCrawler_Rig|Idle','MycoCrawler_Rig|Run','MycoCrawler_Rig|Walk']));
 assert.equal(r.attack,null);assert.equal(r.run,'MycoCrawler_Rig|Run');assert.equal(monsterMotionRole('myco','attack'),'run');
 assert.ok(Math.abs(1.817/attackAnimationRate(1.817)-.91)<1e-8);
 assert.notEqual(eyeBodyMotion(0,1,0).lift,eyeBodyMotion(.4,1,0).lift);
});
