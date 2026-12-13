import {test} from 'node:test';
import {decodeClient,envelope} from '../../packages/protocol/src/index.js';
import assert from 'node:assert/strict';
import {createWorld,applyCommand,destroyWorld,stepWorld,getTeacherState,getVisibleState,finishGauntlets} from '../../packages/engine/src/index.js';
import {LEGENDARY as L,LEGENDARY_KINDS} from '../../packages/content/src/legendary-config.js';
import {giveLegendary} from '../../packages/engine/src/combat/legendary.js';
import {legendaryChance,scheduleSoloSupplies,updateSoloSupplies} from '../../packages/engine/src/farm/combat-supplies.js';
import {snapshotEncoder} from '../../apps/server/src/ws/snapshot.js';

function fixture(t,n=6,config={}) {
 const events=[], w=createWorld(undefined,{mapIndex:0,...config},'item',
    Array.from({length:n},(_,i)=>({id:'a'+i,name:'test',abilityId:'emoji-003'})),e=>events.push(e));
 t.after(()=>destroyWorld(w));
 const g=w.game,[p,q,z]=g.participants,v=(x=0,y=0)=>new w.Vec2(x,y);
 w.brFarm.dispose(g);g.walls=[];g.smokes=[];g.escape=null;
 for(const [i,a] of g.participants.entries()){
   a.pos=i?v(-1200,300*i-1200):v();a.vel=v();a.spawnProtectionUntilFrame=0;
   a.basicCooldown=a.cooldown=0;
 }
 const tick=(n=1)=>{for(let i=0;i<n;i++)stepWorld(w);};
 const use=(a,seq=1,distance=700,extra={})=>applyCommand(w,{type:'ACTION',kind:'legendary',playerId:a.remoteId,lifeSeq:a.lifeSeq,
   seq,instanceId:a.legendary?.id,aim:v(1),distance,...extra});
 const action=(kind,seq=1)=>use(p,seq,undefined,{kind,instanceId:undefined,distance:undefined});
 const give=(kind,a=p)=>assert.ok(giveLegendary(w,g,a,kind));
 const wave=()=>{g.frame=g.soloSupplies.nextCombat;scheduleSoloSupplies(w,g);return g.combatSupply;};
 g.rebuildSpatialGrid();
 return {w,g,p,q,z,v,tick,give,use,action,wave,events};
}

test('25s schedule, exact thresholds, 4 announcements including cancellations, unlimited consecutive haste',t=>{
 const {g,w,wave}=fixture(t);
 for(const [i,chance] of [.1,.25,.4,.55,.7,.85,.85].entries()){
  assert.equal(legendaryChance((i+1)*1500-1),[0,.1,.25,.4,.55,.7,.85][i]);
  assert.equal(legendaryChance((i+1)*1500),chance);
 }
 const s=g.soloSupplies;
 s.roll=()=>legendaryChance(g.frame);
 assert.equal(wave().kind,'haste');assert.equal(s.count,0);
 s.roll=()=>0;
 const first=g.combatSupply;
 assert.equal(wave(),first);assert.equal(s.count,0);
 g.combatSupply=null;
 for(const [i,kind] of LEGENDARY_KINDS.entries()){
   s.type=()=>i*.25;
   const d=wave();assert.equal(d.kind,kind);assert.equal(d.landAt,g.frame+300);assert.equal(d.expires,g.frame+1020);
   assert.equal(s.count,i+1);
   g.walls=[new w.Wall(d.pos.x,d.pos.y,50,300,0)];
   updateSoloSupplies(w,g);assert.equal(g.combatSupply,null);g.walls=[];
 }
 for(let i=0;i<3;i++){
   const d=wave();assert.equal(d.kind,'haste');assert.equal(d.landAt,g.frame+180);
   g.frame=d.expires;updateSoloSupplies(w,g);
 }
 assert.equal(s.count,4);
});
test('restricted modes, disabled slots and failed ground do not spend the budget',t=>{
 for(const n of [3,4]){
   const {g,wave}=fixture(t,n,{gauntletEnabled:false});
   const s=g.soloSupplies;s.type=()=>0;s.roll=()=>0;
   assert.equal(wave().kind,n===3?'haste':'hourglass');
 }
 const {g,wave,p,v}=fixture(t);p.pos=v();
 const s=g.soloSupplies;s.roll=()=>0;s.location=()=>0;
 assert.equal(wave().kind,'haste');assert.equal(s.count,0);
});
test('occupied slot skipped, no theft, exact hold expiry and stale instance fence',t=>{
 const {w,g,p,q,z,v,give,tick,use}=fixture(t);give('shinra');
 const old=p.legendary.id;
 q.pos=v(70);z.pos=v(65);g.rebuildSpatialGrid();
 g.combatSupply={kind:'giant',landAt:0,expires:720,pos:v()};
 updateSoloSupplies(w,g);
 assert.equal(p.legendary.kind,'shinra');assert.equal(z.legendary.kind,'giant');assert.ok(!q.legendary);
 p.combatBuff={life:p.lifeSeq,kind:'haste',end:600};
 assert.equal(getVisibleState(w,p.remoteId).self.supply,'haste');
 g.frame=719;tick();assert.equal(p.legendary,null);
 give('hourglass');assert.equal(use(p,1,0,{instanceId:old}).reason,'STALE_ITEM');
 assert.equal(use(p,1).reason,'OLD_ACTION');assert.equal(use(p,2,0,{lifeSeq:1}).reason,'LIFE_MISMATCH');
 assert.ok(use(p,2).accepted);assert.equal(p.legendary.end,1020);
});
test('ordinary actions while held or between punches, conflict in either order, haste never stacks',t=>{
 const {w,g,p,q,v,give,tick,use,action}=fixture(t);const base=w.brHumanMoveSpeed(p);
 give('gauntlet');assert.ok(action('attack').accepted);tick();assert.equal(p.firedAttackSeq,1);
 tick(60);assert.ok(action('skill').accepted);assert.ok(use(p).accepted);assert.equal(action('attack',2).reason,'LOCKED');
 assert.equal(p.legendary.charges,2);assert.equal(p.firedSkillSeq||0,0);
 p.combatBuff={kind:'haste',life:p.lifeSeq,end:600};assert.equal(w.brHumanMoveSpeed(p),base*1.45);
 tick(36);assert.ok(action('skill',2).accepted);tick();assert.equal(p.firedSkillSeq,2);
 assert.equal(g.frame,98);assert.ok(p.legendary.ready>g.frame);
});
test('hourglass blocks damage, control, ring and queued attacks while walking; ends at 300',t=>{
 const {w,g,p,q,v,give,tick,use,action}=fixture(t);
 const R=w.BRRework,c=R.context(q,g,v(1)),hp=p.hp;
 R.shield(R.context(p,g,v(1)),p,70,500);p.counterFrames=60;
 give('hourglass');assert.ok(action('attack').accepted);assert.ok(use(p).accepted);
 assert.equal(use(p).reason,'OLD_ACTION');
 assert.ok(applyCommand(w,{type:'INPUT',playerId:p.remoteId,lifeSeq:p.lifeSeq,seq:1,move:v(1),aim:v(1)}).accepted);
 tick(6);assert.ok(p.pos.x>0);tick(293);
 assert.equal(g.frame,299);assert.equal(action('attack',2).reason,'LOCKED');assert.equal(action('skill').reason,'LOCKED');
 assert.equal(p.takeDamage(100,q,false,null,{periodic:true}),0);
 assert.equal(p.takeDamage(100,q),0);assert.equal(p.takeDamage(100,null,false,null,{attackKind:'zone'}),0);
 assert.equal(R.applyStun(c,p,10,10),false);assert.equal(R.impulse(c,p,v(1),30),false);
 assert.equal(p.hp,hp);assert.equal(p.rw.shields[0].amount,70);assert.equal(q.hp,q.maxHp);
 tick();assert.ok(!p.legendary);assert.equal(p.takeDamage(80,q),10);
 assert.equal(p.firedAttackSeq||0,0);assert.equal(p.firedSkillSeq||0,0);
 assert.equal(action('attack',2).reason,'OLD_ACTION');assert.ok(action('attack',3).accepted);tick();assert.equal(p.firedAttackSeq,3);
});
test('Shinra LOS at commit, fixed root, 23/24/167/168/179/180, 156 pulls, exact tangent and late entry',t=>{
 const {w,g,p,q,z,v,tick,give,use,events}=fixture(t);
 give('shinra');g.walls=[new w.Wall(300,0,5,300,0)];
 assert.equal(use(p).reason,'INVALID_TARGET');assert.equal(p.legendary.end,720);
 g.walls=[];p.pos=v(g.worldRadius-300);assert.equal(use(p,2).reason,'INVALID_TARGET');p.pos=v();
 assert.equal(use(p,3,0).reason,'INVALID_TARGET');
 q.pos=v(700+987+q.radius);z.pos=v(700,300);const hp=q.hp,initial=q.pos.x;
 Object.assign(p.run.mods,{skillDamage:4,wangguiPower:7.2,basicDamage:5,skillControl:3});
 assert.ok(use(p,4,1200).accepted);
 assert.equal(p.legendary.point.x,700);assert.equal(w.BRRework.inputLocks(p,g).move,true);
 applyCommand(w,{type:'INPUT',playerId:p.remoteId,lifeSeq:p.lifeSeq,seq:1,move:v(-1),aim:v(1)});
 tick(23);assert.equal(q.pos.x,initial);assert.equal(p.takeDamage(120,q),0);
 tick();assert.equal(q.pos.x,initial-2);tick(143);assert.equal(q.pos.x,initial-288);
 tick();assert.equal(q.pos.x,initial-290);tick(11);assert.equal(q.pos.x,initial-312);
 assert.equal(q.hp,hp);assert.equal(p.pos.x,0);assert.equal(p.pos.y,0);
 z.pos=v(700,1100);const late=g.participants[3];late.pos=v(700,-400);
 tick();assert.equal(g.frame,180);assert.equal(q.hp,hp-100);assert.equal(z.hp,z.maxHp);assert.equal(late.hp,late.maxHp-100);
 assert.equal(q.stunned,0);assert.ok(!q.rw.impulse);assert.ok(!p.legendary);
 tick(20);assert.equal(q.hp,hp-100);
 const burst=events.filter(e=>e.data.style==='shinra-burst');assert.equal(burst.length,1);
 assert.equal(burst[0].serverTick,180);assert.ok(!burst[0].data.sourceId);
});
test('anonymous hazard survives concealed source, pauses with caster, no hits through walls or immunity',t=>{
 const {w,g,p,q,z,v,tick,give,use,events}=fixture(t);
 give('shinra');assert.ok(use(p).accepted);
 q.pos=v(1400);z.pos=v(700,400);
 g.walls=[new w.Wall(1100,0,15,400,0)];g.smokes=[{x:0,y:0,radius:120,update(){}}];
 give('hourglass',z);assert.ok(use(z).accepted);
 tick(20);g.timeStop360={owner:q,ownerLife:q.lifeSeq,start:20,end:31};
 tick(10);assert.equal(p.legendary.end,190);assert.equal(p.legendary.start,10);assert.equal(z.legendary.end,310);
 const teacher=getTeacherState(w),view=getVisibleState(w,q.remoteId,undefined,teacher);
 const wire=JSON.parse(snapshotEncoder(teacher,2,0)(view,{})).payload;
 assert.ok(!wire.actors.some(a=>a.id===p.remoteId));assert.equal(wire.spheres.length,1);
 assert.deepEqual(Object.keys(wire.spheres[0]).sort(),['end','id','start','x','y']);
 tick(159);assert.equal(q.pos.x,1400);assert.equal(z.pos.y,400);
 tick();assert.equal(q.hp,q.maxHp);assert.equal(z.hp,z.maxHp);
 assert.equal(events.filter(e=>e.data.style==='shinra-burst').length,1);
});
test('simultaneous independent casts, forced cleanup and no delayed explosions',t=>{
 const {w,g,p,q,z,tick,give,use,events}=fixture(t);
 for(const a of [p,q,z]){give('shinra',a);assert.ok(use(a).accepted);}
 assert.equal(getTeacherState(w).spheres.length,3);
 p.alive=false;tick();assert.equal(g.spheres.size,2);
 finishGauntlets(w);assert.equal(g.spheres.size,0);tick(200);
 assert.ok(!events.some(e=>e.data.style==='shinra-burst'));
});

test('dedicated wire format excludes fabricated effects, attack substitution and old weapon requests',()=>{
 const payload={kind:'legendary',instanceId:'l1',seq:7,aim:{x:1,y:0},distance:850,aimPower:1};
 const read=patch=>decodeClient(JSON.stringify(envelope('ACTION',{...payload,...patch})));
 assert.deepEqual(read({}).payload,payload);
 for (const patch of [{seq:0},{seq:.5},{instanceId:''},{aim:{x:2,y:0}},{distance:-1},
   {distance:Infinity},{aimPower:1.1},{kind:'attack'},{kind:'skill'},{castId:'x'},{skillPhase:'PRESS'},
   {gauntlet:true},{damage:1000},{charges:4},{end:9999},{life:8},{point:{x:0,y:0}}])
   assert.throws(()=>read(patch),/INVALID_MESSAGE/);
 assert.throws(()=>decodeClient(JSON.stringify(envelope('ACTION',{kind:'attack',seq:1,gauntlet:true,aim:{x:1,y:0}}))),/INVALID_MESSAGE/);
});

test('stop and hard motion cannot activate; frozen hold and approval deadline cannot be replayed',t=>{
 const {p,q,g,w,give,tick,use}=fixture(t);
 give('hourglass');g.timeStop360={owner:q,ownerLife:q.lifeSeq,start:0,end:11};
 assert.equal(use(p).reason,'LOCKED');tick(10);assert.equal(p.legendary.end,730);
 g.paused=true;tick(3);assert.equal(g.frame,10);g.paused=false;tick();
 p.playerDash={remaining:50};assert.equal(use(p,2).reason,'LOCKED');p.playerDash=null;
 assert.equal(use(p,2).reason,'OLD_ACTION');
 g.frame=729;assert.ok(use(p,3).accepted);assert.equal(p.legendary.end,1029);
 assert.equal(w.BRRework.inputLocks(p,g).move,false);
});
