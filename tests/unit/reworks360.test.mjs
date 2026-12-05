import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,destroyWorld,stepWorld} from '../../packages/engine/src/index.js';
import {applyReworks360} from '../../packages/engine/src/abilities/reworks360.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
function fixture(t,id){
 const w=createWorld(undefined,{mode:'solo',mapIndex:0},'rework360',[{id:'p',name:'Synthetic P',abilityId:'emoji-'+id},{id:'q',name:'Synthetic Q',abilityId:'emoji-137'}]);
 if(w.BRRework.defs['emoji-152'].skill.kind!=='moonlight-channel')applyReworks360(w);
 t.after(()=>destroyWorld(w));const g=w.game,R=w.BRRework,[p,q]=g.participants,v=(x,y=0)=>new w.Vec2(x,y);
 w.brFarm.dispose(g);g.finalPhaseTriggered=true;g.walls=[];g.zones=[];g.smokes=[];
 for(const a of [p,q]){a.hp=a.maxHp=10000;a.spawnProtectionUntilFrame=0;a.cooldown=a.basicCooldown=0;a.damageMult=1;}
 const place=(a,x,y=0)=>{a.pos=v(x,y);a.vel=v(0);a.combatPreviousX=x;a.combatPreviousY=y;};place(p,0);place(q,1000);g.rebuildSpatialGrid();
 return {w,g,R,p,q,v,place,tick(n){for(let i=0;i<n;i++){g.frame++;w.timeMs+=1000/60;g.rebuildSpatialGrid();R.tick(g);}},cast(){return w.brCastPlayerSkill(p,g,v(1),1);},basic(){p.basicCooldown=0;g.rebuildSpatialGrid();return w.brBasicAttack(p,g,v(1));}};
}
test('hammer three real basics on one life: 1/1/1.6 damage, no stun; miss resets',t=>{
 const f=fixture(t,'042'),{p,q,R,g,place}=f,damages=[];
 for(let n=0;n<3;n++){place(p,0);place(q,80);q.vel=f.v(0);const before=q.hp;assert.equal(f.basic(),true);damages.push(before-q.hp);assert.equal(q.stunned,0);}
 near(damages[2],damages[0]*1.6);near(damages[1],damages[0]);assert.equal(p.rw.rework360.hammer,null);
 place(p,0);place(q,80);f.basic();assert.equal(p.rw.rework360.hammer.count,1);place(q,1000);f.basic();assert.equal(p.rw.rework360.hammer,null);
 place(p,0);place(q,80);f.basic();g.frame+=241;place(p,0);f.basic();assert.equal(p.rw.rework360.hammer.count,1);
 R.cleanup(p,g,'death');assert.equal(p.rw.rework360,undefined);
});
test('hammer third reach expands only for the earned action and resolves actual cone hit',t=>{
 const f=fixture(t,'042'),{p,q,place,w}=f;for(let i=0;i<2;i++){place(p,0);place(q,80);f.basic();}
 const b=w.brRunBasicProfile(p.ability,p.run.mods),normal=(p.radius+b.rangeBonus)*(p.run.mods.basicRange||1),x=normal+q.radius+12;
 place(p,0);place(q,x);const before=q.hp;f.basic();assert.ok(q.hp<before);assert.equal(q.stunned,0);
});
test('dart target-life/action ledger: third adds capped5% and repeat contacts do not double-stack',t=>{
 const {p,q,R,g,v}=fixture(t,'070');q.maxHp=10000;
 function hit(){const snap=R.basicAttempt(p,g,v(1));q.takeDamage(10,p,false,v(1),{basic:true,basicSnapshot:snap});return snap;}
 const first=hit();R.basicHit(p,q,{valid:true,hpDamage:10},first);assert.equal(p.rw.rework360.darts.get('q:0').count,1);
 hit();const hp=q.hp;hit();near(hp-q.hp,70);assert.equal(p.rw.rework360.darts.size,0);
 hit();q.lifeSeq++;hit();assert.equal(p.rw.rework360.darts.get('q:1').count,1);g.frame+=241;hit();assert.equal(p.rw.rework360.darts.size,1);assert.equal(p.rw.rework360.darts.get('q:1').count,1);
});
test('crayon third action colors and enlarges each real basic shot without changing skill palette',t=>{
 const f=fixture(t,'094'),{g,p,q,w}=f;const shots=[];
 for(let i=0;i<3;i++){f.basic();shots.push(g.projectiles.at(-1));}
 near(shots[2].size,shots[0].size*1.5);assert.equal(shots[2].color,'#c084fc');assert.equal(shots[2].weaponStyle,'crayon-purple');assert.notEqual(shots[1].color,'#c084fc');
 assert.equal(shots[2].vel.mag(),shots[0].vel.mag());near(shots[2].basicSnapshot.mult,1.2);
 const counter=p.rw.rework360.crayon;w.brCastPlayerSkill(p,g,f.v(1),1);assert.equal(p.rw.rework360.crayon,counter);
});
for(const id of ['039','072'])test(`${id} manual bomb resolves once at current location and starts original cooldown`,t=>{
 const f=fixture(t,id),{p,q,R,g,place,v}=f;assert.equal(f.cast(),true);const e=g.rw.entities.find(e=>['lob','projectile'].includes(e.kind));assert.ok(e);const cast=p.rw.recast.ctx.castId;
 f.tick(5);place(q,e.pos.x+40,e.pos.y);g.rebuildSpatialGrid();const hp=q.hp;assert.equal(R.recast(p,g,v(1),cast),true);assert.ok(q.hp<hp);const after=q.hp;assert.equal(e.dead,true);assert.equal(R.recast(p,g,v(1),cast),false);f.tick(100);near(q.hp,after);assert.ok(p.cooldown>0);
});
test('dynamite retains42tick flight, rests42ticks, and dead-owner cleanup is nonexplosive',t=>{
 const f=fixture(t,'039'),{p,q,R,g,place}=f;f.cast();const e=g.rw.entities.find(e=>e.kind==='lob');place(q,e.targetPos.x,e.targetPos.y);g.rebuildSpatialGrid();const hp=q.hp;f.tick(41);near(q.hp,hp);f.tick(1);near(e.pos.x,e.targetPos.x);near(e.height,0);near(q.hp,hp);f.tick(41);near(q.hp,hp);f.tick(1);assert.ok(q.hp<hp);assert.equal(p.rw.recast,null);
 p.cooldown=0;f.cast();const hp2=q.hp;R.cleanup(p,g,'death');f.tick(50);near(q.hp,hp2);
});
test('brick exactly120ticks blocks direct/DOT/ring damage, keeps CC and permits walking',t=>{
 const f=fixture(t,'052'),{p,q,R,g,w,v}=f;f.cast();const hp=p.hp;for(const context of [{},{periodic:true},{attackKind:'zone'}]){p.takeDamage(100,context.attackKind?null:q,false,v(1),context);near(p.hp,hp);assert.equal(p._lastDamageResult.valid,true);}
 R.applyStun(R.context(q,g,v(1)),p,20,20);assert.equal(p.stunned,20);p.stunned=0;assert.equal(R.inputLocks(p,g).move,false);
 g.frame=119;p.takeDamage(100,q);near(p.hp,hp);g.frame=120;p.takeDamage(100,q);assert.ok(p.hp<hp);assert.equal(q.stunned,0);
});
test('crab six timed8-coefficient pulses,125%move,no shield/control; cleanup removes spin',t=>{
 const f=fixture(t,'113'),{p,q,R,g,place}=f;place(q,100);g.rebuildSpatialGrid();f.cast();near(R.moveRate(p),1.25);assert.equal(p.rw.shields.length,0);const hp=q.hp;f.tick(23);near(q.hp,hp);f.tick(1);const one=hp-q.hp;assert.ok(one>0);f.tick(126);near(hp-q.hp,one*6);near(R.moveRate(p),1);assert.equal(q.stunned,0);assert.equal(p.rw.rework360.crab,null);
});
test('supernova travels160without damage then emits original6x2 from fixed landing21ticks apart',t=>{
 const f=fixture(t,'020'),{p,q,R,g,place}=f;place(q,1500);g.rebuildSpatialGrid();f.cast();assert.equal(g.rw.entities.filter(e=>e.kind==='projectile').length,0);f.tick(6);assert.equal(g.rw.entities.filter(e=>e.kind==='projectile').length,0);f.tick(2);const first=g.rw.entities.filter(e=>e.kind==='projectile');assert.equal(first.length,6);near(p.pos.x,160);const origin=first.map(e=>[e.origin.x,e.origin.y]);assert.ok(origin.every(([x,y])=>Math.abs(x-160)<1e-6&&y===0));const start=first[0].start;
 place(p,400);while(g.frame<start+21)f.tick(1);const second=g.rw.entities.filter(e=>e.kind==='projectile'&&e.start>start);assert.equal(second.length,6);assert.ok(second.every(e=>e.start-start===21&&e.origin.x===160));
});
test('supernova stun during travel cancels all later waves',t=>{
 const f=fixture(t,'020'),{p,q,R,g,v}=f;f.cast();f.tick(2);R.applyStun(R.context(q,g,v(-1)),p,30,30);f.tick(40);assert.equal(g.rw.entities.filter(e=>e.kind==='projectile').length,0);
});
for(const id of ['004','038'])test(`${id} only direct lethal skill earns one life-scoped recast; miss uses cooldown`,t=>{
 const f=fixture(t,id),{p,q,R,g,place,w,v}=f;const reach=w.brAimSpec(p.ability,'skill',p.radius,1,p.run.mods).range;place(q,reach);q.hp=1;g.rebuildSpatialGrid();f.cast();assert.equal(q.alive,false);assert.ok(p.rw.recast);assert.equal(p.rw.recast.left,1);const cast=p.rw.recast.ctx.castId;
 place(q,2000);q.alive=true;q.hp=10000;q.lifeSeq++;assert.equal(R.recast(p,g,v(1),cast),true);assert.equal(p.rw.recast,null);assert.ok(p.cooldown>0);assert.equal(R.recast(p,g,v(1),cast),false);
});
test('MJ actual held dispatch: exactly6 pulses, zero stun, half walking speed; RELEASE and stale lease cancel',t=>{
 const f=fixture(t,'152'),{p,q,R,g,w,v,place}=f;place(q,100);g.rebuildSpatialGrid();assert.equal(R.heldSkill(p,g,'PRESS',v(1),{seq:1}),true);assert.equal(R.heldSkill(p,g,'PRESS',v(1),{seq:2}),false);near(R.moveRate(p),.5);
 const held=n=>{for(let i=0;i<n;i++){w.session.inputs.p={skillHeld:true,_receivedAt:w.timeMs};f.tick(1);}};
 const hp=q.hp;held(29);near(q.hp,hp);held(1);const one=hp-q.hp;assert.ok(one>0);assert.equal(R.wirePlayer(p,g).rework360.moonlight.pulses,1);held(150);near(hp-q.hp,one*6);assert.equal(p.rw.held360,null);near(R.moveRate(p),1);assert.equal(q.stunned,0);
 p.cooldown=0;assert.equal(R.heldSkill(p,g,'PRESS',v(1),{seq:3}),true);held(60);assert.equal(R.heldSkill(p,g,'RELEASE',v(1),{seq:4}),true);const released=q.hp;held(120);near(q.hp,released);
 p.cooldown=0;R.heldSkill(p,g,'PRESS',v(1),{seq:5});w.session.inputs.p=null;f.tick(16);assert.equal(p.rw.held360,null);near(R.moveRate(p),1);
});
test('MJ hard control and life cleanup cancel without queued damage or lingering speed penalty',t=>{
 const f=fixture(t,'152'),{p,q,R,g,v,w}=f;R.heldSkill(p,g,'PRESS',v(1),{seq:1});R.applyStun(R.context(q,g,v(-1)),p,30,30);f.tick(1);assert.equal(p.rw.held360,null);near(R.moveRate(p),1);
 p.stunned=0;p.cooldown=0;R.heldSkill(p,g,'PRESS',v(1),{seq:2});R.cleanup(p,g,'rematch');assert.equal(p.rw.held360,null);assert.equal(p.rw.rework360,undefined);
});
test('assassin basic/periodic kills never grant a reset; elapsed reset window is bounded',t=>{
 const f=fixture(t,'004'),{p,q,R,g,v}=f;q.hp=1;q.takeDamage(10,p,false,v(1),{basic:true});assert.equal(p.rw?.recast,undefined);
 q.alive=true;q.hp=1;q.lifeSeq++;q.takeDamage(10,p,false,v(1),{ctx:R.context(p,g,v(1)),periodic:true});assert.equal(p.rw?.recast,undefined);
 q.alive=true;q.hp=1;q.lifeSeq++;f.place(p,0);f.place(q,680);g.rebuildSpatialGrid();f.cast();assert.ok(p.rw.recast);f.tick(180);assert.equal(p.rw.recast,null);assert.ok(p.cooldown>0);
});
test('confirmed shield contacts still earn hammer/dart marks, once per action',t=>{
 for(const id of ['042','070']){const {p,q,R,g,v}=fixture(t,id);R.shield(R.context(q,g,v(-1)),q,300,180);const snap=R.basicAttempt(p,g,v(1));q.takeDamage(10,p,false,v(1),{basic:true,basicSnapshot:snap});assert.equal(q.hp,q.maxHp);
  assert.equal(id==='042'?p.rw.rework360.hammer.count:p.rw.rework360.darts.get('q:0').count,1);
  R.basicHit(p,q,{valid:true,shieldAbsorbed:10,hpDamage:0},snap);assert.equal(id==='042'?p.rw.rework360.hammer.count:p.rw.rework360.darts.get('q:0').count,1);
 }
});
test('brick retains720tick cooldown and its exact immunity clock pauses during time stop',t=>{
 const f=fixture(t,'052'),{p,q,R,g,v}=f;f.cast();assert.equal(p.cooldown,720);g.timeStop360={owner:q,ownerLife:R.life(q),start:0,end:120};f.tick(30);assert.equal(p.rw.rework360.brickEnd,150);g.timeStop360=null;
 f.tick(119);const hp=p.hp;p.takeDamage(10,q,false,v(1));near(p.hp,hp);f.tick(1);p.takeDamage(10,q,false,v(1));assert.ok(p.hp<hp);
});
test('crab framezero start and all6 pulses pause; cleanup never recreates deleted match state',t=>{
 const f=fixture(t,'113'),{p,q,R,g,place}=f;place(q,100);g.rebuildSpatialGrid();f.cast();g.timeStop360={owner:q,ownerLife:R.life(q),start:0,end:120};const hp=q.hp;f.tick(30);near(q.hp,hp);assert.equal(p.rw.rework360.crab.start,30);assert.equal(p.rw.rework360.crab.end,180);g.timeStop360=null;
 f.tick(23);near(q.hp,hp);f.tick(1);const one=hp-q.hp;assert.ok(one>0);f.tick(126);near(hp-q.hp,one*6);assert.equal(p.rw.rework360.crab,null);
 p.cooldown=0;f.cast();f.tick(10);R.cleanup(p,g,'rematch');assert.equal(p.rw.rework360,undefined);assert.equal(g.rw.entities.filter(e=>!e.dead&&e.kind==='orbit').length,0);near(R.moveRate(p),1);
});
test('MJ held channel clock pauses while live held-input lease stays fresh, then resumes all6 pulses',t=>{
 const f=fixture(t,'152'),{p,q,R,g,w,v,place}=f;place(q,100);g.rebuildSpatialGrid();R.heldSkill(p,g,'PRESS',v(1),{seq:1});g.timeStop360={owner:q,ownerLife:R.life(q),start:0,end:120};const hp=q.hp;
 const held=n=>{for(let i=0;i<n;i++){w.session.inputs.p={skillHeld:true,_receivedAt:w.timeMs};f.tick(1);}};
 held(30);near(q.hp,hp);assert.equal(p.rw.held360.start,30);assert.equal(p.rw.held360.end,210);g.timeStop360=null;held(30);const one=hp-q.hp;assert.ok(one>0);held(150);near(hp-q.hp,one*6);assert.equal(p.rw.held360,null);
});
