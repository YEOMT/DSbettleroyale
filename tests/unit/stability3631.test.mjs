import {classroomContract} from '../combat/classroom-contracts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,applyCommand,stepWorld,destroyWorld,exportResult,getPrivateSelfState} from '../../packages/engine/src/index.js';
import {giveLegendary} from '../../packages/engine/src/combat/legendary.js';

function fixture(t,id='emoji-157',n=5){
 const w=createWorld(undefined,{mode:'solo',mapIndex:0,matchId:'stability:1'},'gates',
  Array.from({length:n},(_,i)=>({id:'p'+i,name:'Test '+i,abilityId:i?'emoji-003':id})));
 t.after(()=>destroyWorld(w));
 const g=w.game,R=w.BRRework,[p,q]=g.participants,v=(x=0,y=0)=>new w.Vec2(x,y);
 w.brFarm.dispose(g);g.walls=[];g.smokes=[];g.finalPhaseTriggered=true;
 for(const [i,a] of g.participants.entries()){
  a.pos=i?v(-1100,i*300-900):v();a.vel=v();a.cooldown=a.basicCooldown=a.spawnProtectionUntilFrame=0;
 }
 g.rebuildSpatialGrid();
 const use=kind=>{
  assert.ok(giveLegendary(w,g,p,kind));
  assert.deepEqual(applyCommand(w,{type:'ACTION',kind:'legendary',seq:1,playerId:p.remoteId,lifeSeq:p.lifeSeq,
   instanceId:p.legendary.id,aim:v(1),distance:700}),{accepted:true});
 };
 const cast=()=>assert.ok(R.cast(p,g,v(1)));
 const tick=n=>{for(let i=0;i<n;i++)stepWorld(w);};
 return {w,g,R,p,q,v,use,cast,tick};
}
for(const [label,delay]of [['solo',null],['giant first',0],['7.5s late',450],['gates first',-1]]){
 test('v36.3.1 eight gates / '+label+' pays exactly 5 live maximum fractions',t=>{
  const {p,g,use,cast,tick,w,R}=fixture(t);
  assert.equal(p.maxHp,400);
  R.shield(R.context(p,g,p.lastAimDir),p,90,1000);
  if(delay>=0&&delay!==null){use('giant');tick(delay);}
  cast();const start=g.frame,b=p.rw.gates360;
  if(delay===-1)use('giant');
  for(let f=1;f<=Math.max(300,480-start);f++){
   tick(1);
   const paid=Math.min(5,Math.floor(f/60)),max=delay!==null&&g.frame<480?1000:400;
   assert.equal(p.alive,true,'death at '+g.frame);
   assert.equal(p.maxHp,max,'max at '+g.frame);
   assert.equal(b.paid,paid,'payments at '+f);
   assert.ok(Math.abs(p.hp-max*(1-.12*paid))<1e-6,'HP at '+f+' = '+p.hp);
   if(f===59||f===119||f===299||f===479)getPrivateSelfState(w,p.remoteId,undefined,true);
  }
  assert.equal(p.hp,160);assert.equal(p.maxHp,400);assert.equal(p.rw.gates360,null);
  assert.equal(p.rw.shields[0].amount,90);assert.equal(p.damageTaken||0,0);
 });
}
test('v36.3.1 TITAN, time freeze and restored private snapshots preserve one cost deadline',t=>{
 const {w,p,q,g,tick,cast}=fixture(t);
 cast();tick(59);g.timeStop360={owner:q,ownerLife:q.lifeSeq,start:59,end:90};
 tick(30);assert.equal(p.hp,400);assert.equal(p.rw.gates360.nextTick,90);
 tick(1);assert.equal(p.hp,352);p.run.paths.titan=1;w.brRecomputeRun(p);
 assert.ok(p.maxHp>400);
 const hp=p.hp,max=p.maxHp;
 p.connected=false;tick(59);p.connected=true;
 getPrivateSelfState(w,p.remoteId,undefined,true);
 assert.equal(p.hp,hp);tick(1);assert.equal(p.hp,hp-max*.12);
 tick(180);assert.ok(Math.abs(p.hp-(hp-max*.48))<1e-6);assert.equal(p.rw.gates360,null);
});
for(const first of ['cost','hit','reroll','destroy']){
 test('v36.3.1 gates cleanup once on '+first,t=>{
  const {w,p,q,g,R,tick,cast}=fixture(t);
  let count=0;const eliminate=g.recordElimination.bind(g);
  g.recordElimination=(...args)=>{count++;return eliminate(...args);};
  p.hp=48;cast();tick(59);
  if(first==='destroy'){destroyWorld(w);assert.equal(p.rw?.gates360??null,null);return;}
  if(first==='reroll'){R.cleanup(p,g,'reroll');tick(61);assert.equal(p.hp,48);assert.equal(p.rw?.gates360??null,null);return;}
  if(first==='hit')p.takeDamage(1000,q,false,null,{actionKind:'attack'});
  tick(70);
  assert.equal(count,1);assert.equal(p.alive,false);assert.equal(p.rw.gates360,null);
  assert.equal(q.kills,first==='hit'?1:0);
  assert.equal(p.lastDeathCause.skill,first==='hit'?'기본 공격':'eight-gates');
 });
}
for(const lethal of [true,false])test('v36.3.1 gauntlet direct hit receipt / lethal '+lethal,t=>{
 const {w,p,q,g,v,use,tick}=fixture(t);
 q.pos=v(300);q.hp=lethal?80:200;g.rebuildSpatialGrid();
 use('gauntlet');tick(25);
 assert.equal(q.hp,lethal?0:200-classroomContract().damage);assert.equal(p.kills,lethal?1:0);
 if(!lethal){assert.ok(!q.lastDeathCause);return;}
 const r=q.lastDeathCause;
 assert.equal(r.skill,'인피니티 건틀렛');assert.equal(r.damage,80);assert.equal(r.source,p.remoteId);
 assert.equal(r.v,1);assert.equal(r.life,q.lifeSeq);assert.equal(r.ability,p.ability.id);assert.equal(r.lethal,true);
 assert.equal(exportResult(w).players.find(a=>a.id===p.remoteId).damage,80);
});
test('v36.3.1 three Shinra receipts and capped 3K / 240 victory',t=>{
 const {w,p,g,v,use,tick}=fixture(t,'emoji-003',4);
 const victims=g.participants.slice(1);
 victims.forEach((a,i)=>{a.pos=v(700,(i-1)*250);a.hp=80;});
 g.rebuildSpatialGrid();use('shinra');tick(180);
 const result=exportResult(w);
 assert.equal(p.kills,3);assert.equal(p.damageDealt,240);assert.equal(result.winnerId,p.remoteId);
 for(const a of victims){
  const r=a.lastDeathCause;
  assert.equal(r.skill,'신라천정');assert.equal(r.damage,80);assert.equal(r.lethal,true);
  assert.equal(r.source,p.remoteId);assert.equal(a.deaths,1);
 }
});
test('v36.3.1 carried gauntlet cannot rename a ranged basic, ordinary skill or zone',t=>{
 const {w,g,p,q,v,tick,R}=fixture(t,'emoji-023');
 assert.ok(giveLegendary(w,g,p,'gauntlet'));q.pos=v(280);q.hp=1;g.rebuildSpatialGrid();
 assert.ok(w.brBasicAttack(p,g,v(1)));tick(32);assert.equal(q.lastDeathCause.skill,'기본 공격');
 const [,,s,z]=g.participants;
 s.takeDamage(5000,p,false,v(1),{actionKind:'skill'});
 assert.equal(s.lastDeathCause.skill,R.defs[p.ability.id]?.skill?.label||p.ability.n);
 z.takeDamage(5000,null,false,null,{attackKind:'zone'});
 assert.equal(z.lastDeathCause.kind,'zone');assert.equal(z.lastDeathCause.skill,'');
});
