import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,stepWorld,getTeacherState,getParticipation,applyCommand,destroyWorld} from '../../packages/engine/src/index.js';
import {validParticipation} from '../../packages/protocol/src/participation.js';

function setup(id='emoji-154',n=5){
 const w=createWorld(undefined,{mode:'solo'},'legends360-new',Array.from({length:n},(_,i)=>({id:'p'+i,name:'Synthetic '+i,abilityId:i?'emoji-056':id}))),g=w.game,R=w.BRRework;
 g.walls=[];g.smokes=[];g.zones=[];w.brFarm.dispose(g);g.finalPhaseTriggered=true;
 for(const [i,p]of g.participants.entries()){p.pos=new w.Vec2(i*200,0);p.humanControlled=true;p.cooldown=0;p.spawnProtectionUntilFrame=0;p.hp=p.maxHp=10000;w.session.inputs[p.remoteId]={dx:0,dy:0,ax:1,ay:0,skillHeld:true,_receivedAt:w.timeMs};}
 g.rebuildSpatialGrid();return {w,g,R,p:g.participants[0],q:g.participants[1]};
}
const cast=f=>assert.equal(f.R.cast(f.p,f.g,new f.w.Vec2(1,0)),true);
function tick(f,n){for(let i=0;i<n;i++){f.g.frame++;f.w.timeMs+=1000/60;for(const p of f.g.participants)f.w.session.inputs[p.remoteId]._receivedAt=f.w.timeMs;f.g.rebuildSpatialGrid();f.R.tick(f.g);}}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);

test('a release behind a queued attack cancels a frozen hold immediately without replay',()=>{
 const f=setup('emoji-155');f.R.heldSkill(f.p,f.g,'PRESS',new f.w.Vec2(1,0),{seq:1});
 f.g.timeStop360={owner:f.q,ownerLife:f.R.life(f.q),start:0,end:120};
 for(const [kind,seq,skillPhase]of [['attack',2,undefined],['skill',3,'RELEASE']])assert.ok(applyCommand(f.w,{type:'ACTION',playerId:f.p.remoteId,lifeSeq:f.p.lifeSeq,kind,seq,skillPhase,aim:{x:1,y:0}}).accepted);
 const hp=f.q.hp;stepWorld(f.w);assert.equal(f.p.rw.held360,null);assert.equal(f.w.actionPending.has(f.p.remoteId),false);assert.equal(f.q.hp,hp);destroyWorld(f.w);
});

test('time stop keeps authority clock running, preserves other shots/status deadlines and ends at120',()=>{
 const f=setup(),{w,g,R,p,q}=f;const c=R.context(q,g,new w.Vec2(1,0)),shot=R.projectile(c,{range:1000,speed:10,damage:4}),buff=R.buff(c,q,'moveHaste',1.2,180),end=buff.end;
 q.cooldown=100;q.stunned=20;cast(f);const x=shot.pos.x,px=q.pos.x;tick(f,119);assert.equal(g.frame,119);near(shot.pos.x,x);near(q.pos.x,px);assert.equal(buff.end,end+119);assert.equal(q.cooldown,100);assert.equal(q.stunned,20);assert.equal(R.wirePlayer(q,g).frozen,true);assert.equal(R.cast(q,g,new w.Vec2(1,0)),false);
 const hp=q.hp;R.hit(R.context(p,g,new w.Vec2(1,0)),q,25);assert.ok(q.hp<hp,'damage during stop is real');tick(f,1);assert.equal(g.timeStop360,null);assert.ok(shot.pos.x>x);assert.equal(R.wirePlayer(q,g).frozen,undefined);destroyWorld(w);
});
test('time stop native movement/projectiles remain frozen while caster moves and body contact cannot push frozen target',()=>{
 const f=setup(),{w,g,R,p,q}=f;const shot=new w.Projectile(q,q.pos,new w.Vec2(4,0),5,'#fff','bullet');g.projectiles.push(shot);q.pos=new w.Vec2(100,0);p.pos=new w.Vec2(50,0);g.rebuildSpatialGrid();cast(f);const before={x:q.pos.x,y:q.pos.y,shot:shot.pos.x,life:shot.life};
 for(let i=0;i<10;i++){w.lastInputAt.set(p.remoteId,w.timeMs);w.session.inputs[p.remoteId]={dx:1,dy:0,ax:1,ay:0,_receivedAt:w.timeMs};stepWorld(w);}
 near(q.pos.x,before.x);near(q.pos.y,before.y);near(shot.pos.x,before.shot);assert.equal(shot.life,before.life);assert.equal(g.frame,10);assert.equal(getTeacherState(w).actors.find(a=>a.id===q.remoteId).rw.frozen,true);destroyWorld(w);
});
test('time stop cannot extend, disconnect releases; dead victims do not revive',()=>{
 const f=setup(),{w,g,R,p,q}=f;cast(f);const end=g.timeStop360.end;p.cooldown=0;cast(f);assert.equal(g.timeStop360.end,end);R.hit(R.context(p,g,new w.Vec2(1,0)),q,1e9);assert.equal(q.alive,false);p.connected=false;tick(f,1);assert.equal(g.timeStop360,null);assert.equal(q.alive,false);destroyWorld(w);assert.equal(g.timeStop360,null);
});
test('Nika uses server hold duration, targetcap and exactly one release; stale/stun cancel',()=>{
 for(const charge of [0,60,120]){const f=setup('emoji-155',8),{w,g,R,p}=f;assert.equal(R.heldSkill(p,g,'PRESS',new w.Vec2(1,0),{seq:1}),true);assert.equal(R.heldSkill(p,g,'PRESS',new w.Vec2(1,0),{seq:2}),false);tick(f,charge);{const h=R.wirePlayer(p,g).hold;near(h.range,280+570*charge/120);assert.equal(R.heldSkill(p,g,'RELEASE',new w.Vec2(1,0)),true);}assert.equal(R.heldSkill(p,g,'RELEASE',new w.Vec2(1,0)),false);assert.ok(g.participants.filter(q=>q!==p&&q.hp<q.maxHp).length<=5);assert.equal(p.rw.held360,null);destroyWorld(w);}
 for(const reason of ['stun','stale','forced','disconnect']){const f=setup('emoji-155'),{w,g,R,p,q}=f;R.heldSkill(p,g,'PRESS',new w.Vec2(1,0),{seq:1});if(reason==='stun')p.stunned=1;if(reason==='forced')p.rw.impulse={hard:true};if(reason==='disconnect')p.connected=false;if(reason==='stale')w.session.inputs[p.remoteId].skillHeld=false;tick(f,reason==='stale'?16:1);assert.ok(!p.rw.held360,reason);assert.equal(q.hp,q.maxHp);destroyWorld(w);}
});
test('Kira no-damage indefinite single mark; countdown follows target and cooldown begins after explosion',()=>{
 const f=setup('emoji-156'),{w,g,R,p,q}=f;q.pos=new w.Vec2(140,0);g.rebuildSpatialGrid();cast(f);assert.equal(q.hp,q.maxHp);assert.equal(p.cooldown,0);assert.equal(q.lastDamageFrame,undefined);const castId=p.rw.recast.ctx.castId;tick(f,800);assert.ok(p.rw.mark360);assert.equal(R.wirePlayer(p,g).recast.indefinite,true);assert.equal(R.recast(p,g,new w.Vec2(1,0),castId),true);assert.equal(R.recast(p,g,new w.Vec2(1,0),castId),false);assert.equal(p.cooldown,0);q.pos=new w.Vec2(1000,0);tick(f,179);assert.equal(q.hp,q.maxHp);tick(f,1);assert.ok(q.hp<q.maxHp);assert.equal(p.rw.mark360,null);assert.equal(q.rw.bombMark360,null);assert.ok(p.cooldown>0);destroyWorld(w);
});
test('Kira target death/life change and owner death clean mark/recast without explosion',()=>{
 for(const target of [true,false]){const f=setup('emoji-156'),{w,g,R,p,q}=f;q.pos=new w.Vec2(140,0);g.rebuildSpatialGrid();cast(f);const dead=target?q:p;dead.alive=false;R.cleanup(dead,g,'death');assert.equal(p.rw.mark360,null);assert.equal(p.rw.recast,null);assert.equal(q.rw.bombMark360,null);destroyWorld(w);}
});
test('Gates spends exact60% maxHP through shields, no enemy damage/kill credit, stops atdeath',()=>{
 const f=setup('emoji-157'),{w,g,R,p,q}=f;R.shield(R.context(p,g,p.lastAimDir),p,1000,1000);cast(f);const base=p.hp,shield=R.wirePlayer(p,g).shield;for(let i=1;i<=5;i++){tick(f,60);near(p.hp,base-p.maxHp*.12*i);}near(R.wirePlayer(p,g).shield,shield);assert.equal(p.rw.gates360,null);assert.equal(q.kills,0);near(p.damageTaken||0,0);destroyWorld(w);
 const f2=setup('emoji-157');f2.p.hp=10;cast(f2);tick(f2,60);assert.equal(f2.p.alive,false);assert.deepEqual(f2.p.lastDeathCause,{kind:'skill-cost',source:'',ability:'emoji-157',skill:'eight-gates'});assert.equal(f2.q.kills,0);assert.equal(f2.p.rw.gates360,null);stepWorld(f2.w);assert.ok(validParticipation(getParticipation(f2.w,f2.p.remoteId)),'skill cost death publishes a valid elimination receipt');destroyWorld(f2.w);
});
test('Crescent is one wall-blocked projectile, max3 unique victims, no stun',()=>{
 const f=setup('emoji-158',6),{w,g,R,p}=f;cast(f);assert.equal(g.rw.entities.filter(e=>e.kind==='projectile').length,1);tick(f,60);const hits=g.participants.slice(1).filter(q=>q.hp<q.maxHp);assert.equal(hits.length,3);assert.ok(hits.every(q=>q.stunned===0));destroyWorld(w);
 const f2=setup('emoji-158');f2.g.walls=[new f2.w.Wall(110,0,20,600,0,'wall')];cast(f2);tick(f2,60);near(f2.q.hp,f2.q.maxHp);destroyWorld(f2.w);
});

test('time stop pauses source-owned damage on caster and preserves zero-start held charge until physical release',()=>{
 const f=setup(),{w,g,R,p,q}=f;const c=R.context(q,g,new w.Vec2(1,0));R.dot(c,p,{damage:5,duration:180,tickEvery:10});p.poisonOwner=q;p.poisonFrames=180;p.poisonOwnerLife=q.lifeSeq;p.poisonAbilityId=q.ability.id;const hp=p.hp;cast(f);for(let i=0;i<30;i++)stepWorld(w);assert.equal(p.hp,hp);assert.equal(p.poisonFrames,180);g.timeStop360=null;for(let i=0;i<20;i++)stepWorld(w);assert.ok(p.hp<hp);destroyWorld(w);
 const f2=setup('emoji-155'),{w:w2,g:g2,R:R2,p:nika,q:world}=f2;R2.heldSkill(nika,g2,'PRESS',new w2.Vec2(1,0),{seq:1});g2.timeStop360={owner:world,ownerLife:world.lifeSeq,start:0,end:120};tick(f2,119);assert.equal(nika.rw.held360.start,119);assert.equal(nika.rw.held360.end,239);assert.equal(R2.heldSkill(nika,g2,'RELEASE',new w2.Vec2(1,0)),true);assert.ok(!nika.rw.held360);assert.equal(world.hp,world.maxHp);destroyWorld(w2);
 const f3=setup('emoji-155');f3.R.heldSkill(f3.p,f3.g,'PRESS',new f3.w.Vec2(1,0),{seq:1});tick(f3,180);assert.ok(f3.p.rw.held360,'full charge does not auto-fire while still held');assert.ok(f3.g.participants.every(p=>p.hp===p.maxHp));assert.equal(f3.R.heldSkill(f3.p,f3.g,'RELEASE',new f3.w.Vec2(1,0)),true);destroyWorld(f3.w);
});

test('paused reflection buffs retain broad-phase deadlines and actual projectile reflection after resume',()=>{
 for(const [id,kind,cache]of [['emoji-028','ironReflect','ironUntil'],['emoji-092','panParry','parryUntil']]){const f=setup(id),{w,g,R,p,q}=f;cast(f);const buff=p.rw.buffs.find(b=>b.kind===kind),end=buff.end;g.timeStop360={owner:q,ownerLife:q.lifeSeq,start:0,end:120};tick(f,119);assert.equal(buff.end,end+119);assert.equal(g.rw[cache],buff.end);tick(f,1);const shot=R.projectile(R.context(q,g,new w.Vec2(-1,0)),{range:1000,speed:25,radius:10,damage:10}),hp=p.hp;tick(f,12);assert.equal(shot.reflectedOnce,true,id);assert.equal(p.hp,hp);destroyWorld(w);}
});

test('time stop holds bounded orbit/native repeat-hit ledgers and red-light display deadline',()=>{
 const f=setup(),{w,g,R,p,q}=f,c=R.context(q,g,new w.Vec2(1,0));q.pos=new w.Vec2(100,0);g.rebuildSpatialGrid();const orbit=R.orbit(c,{radius:100,bladeRadius:25,damage:1,duration:180,count:1});orbit.nextHits.set(R.pid(p)+':'+p.lifeSeq,50);R.state(q).trafficSlowUntil=60;const native=new w.Projectile(q,q.pos,new w.Vec2(1,0),1,'#fff','ORBIT');native.hitMemory[p.id]=2;native.nextHomingRefresh=0;g.projectiles.push(native);cast(f);for(let i=0;i<30;i++)stepWorld(w);assert.equal(orbit.nextHits.get(R.pid(p)+':'+p.lifeSeq),80);assert.equal(orbit.nextHits.size,1);assert.equal(native.hitMemory[p.id],32);assert.equal(native.nextHomingRefresh,30);assert.equal(R.wirePlayer(q,g).trafficSlowUntil,90);destroyWorld(w);
});

test('Nika authoritative release FX and execution confirmation use release seq after press presentation expires',()=>{
 const f=setup('emoji-155'),{w,g,R,p,q}=f,events=[];w.eventSink=event=>events.push(event);R.heldSkill(p,g,'PRESS',new w.Vec2(1,0),{seq:101});const castId=p.rw.held360.ctx.castId;assert.equal(p.firedSkillSeq,101);assert.equal(p.abilityUses,1);tick(f,120);assert.equal(events.filter(e=>e.type==='FX'&&e.data.geometry?.shape==='front-impact').length,0);assert.equal(R.heldSkill(p,g,'RELEASE',new w.Vec2(1,0),{seq:102}),true);assert.equal(p.firedSkillSeq,102);assert.equal(p.resolvedSkillSeq,102);assert.equal(p.abilityUses,1);const shot=events.find(e=>e.type==='FX'&&e.data.geometry?.shape==='front-impact');assert.ok(shot);assert.equal(shot.data.geometry.seq,102);assert.equal(shot.data.geometry.castId,castId);assert.equal(shot.data.geometry.lifeSeq,p.lifeSeq);assert.equal(shot.serverTick,120);assert.ok(q.hp<q.maxHp);const count=events.length;assert.equal(R.heldSkill(p,g,'RELEASE',new w.Vec2(1,0),{seq:102}),false);assert.equal(events.length,count);destroyWorld(w);
});
