import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,destroyWorld,stepWorld,applyCommand,getTeacherState,getVisibleState} from '../../packages/engine/src/index.js';
import {giveLegendary} from '../../packages/engine/src/combat/legendary.js';
import {scheduleSoloSupplies,updateSoloSupplies} from '../../packages/engine/src/farm/combat-supplies.js';
import {snapshotEncoder} from '../../apps/server/src/ws/snapshot.js';
import {createGameServer} from '../../apps/server/src/main.js';
import {connect} from './client.mjs';
function scenario(t,id='emoji-056'){
 const w=createWorld(undefined,{mode:'solo',mapIndex:0,matchId:'gauntlet:bounds'},'gauntlet-bounds',
 Array.from({length:6},(_,i)=>({id:'p'+i,name:'P'+i,abilityId:i?'emoji-003':id})));
 t.after(()=>destroyWorld(w));
 const g=w.game,[p,q]=g.participants,v=(x,y=0)=>new w.Vec2(x,y),R=w.BRRework;
 for(const [i,a] of g.participants.entries()){
  a.spawnProtectionUntilFrame=0;a.cooldown=a.basicCooldown=0;
  a.pos=i?v(-1100,i*160):v(0);a.vel=v(0);
 }
 g.walls=[];g.smokes=[];g.rebuildSpatialGrid();
 const tick=n=>{for(let i=0;i<n;i++)stepWorld(w);};
 const fire=(seq,kind='attack',glove=true)=>applyCommand(w,{type:'ACTION',kind,seq,playerId:p.remoteId,lifeSeq:p.lifeSeq,aim:v(1),...(kind==='attack'?glove?{kind:'legendary',instanceId:p.legendary?.id}:{}:{})});
 const update=f=>{g.frame=f;updateSoloSupplies(w,g);};
 const warn=()=>{
  g.soloSupplies.roll=()=>g.frame===3000?0:.99;g.soloSupplies.type=()=>0;
  for(const at of [1500,3000]){
   g.frame=at;scheduleSoloSupplies(w,g);
   if(at===1500)update(2400);
  }
  assert.equal(g.combatSupply?.kind,'gauntlet');return g.combatSupply;
 };
 return {w,g,p,q,R,v,fire,tick,update,warn};
}
for(const tick of [3030,3300,3330])test('new wall at announced position cancels drop '+tick,t=>{
 const {w,g,warn,update}=scenario(t),d=warn();
 if(tick>3300){update(3300);assert.equal(d.landed,true);}
 g.walls=[new w.Wall(d.pos.x,d.pos.y,16,300,0)];
 update(tick);assert.equal(g.combatSupply,null);assert.equal(g.soloSupplies.nextCombat,4500);
});
for(const sharedSmoke of [false,true])test('ghost still hides picker id, shared smoke='+sharedSmoke,t=>{
 const {w,g,p,q,v,R,warn,update}=scenario(t,'emoji-008'),d=warn();
 update(3300);
 p.pos=v(d.pos.x,d.pos.y);q.pos=v(p.pos.x+380,p.pos.y);
 if(sharedSmoke)g.smokes=[new w.SmokeCover(p.pos.x+190,p.pos.y,300,8)];
 g.rebuildSpatialGrid();
 assert.equal(R.cast(p,g,v(1)),true);assert.equal(p.invisible,true);
 update(3301);assert.equal(p.legendary?.kind,'gauntlet');
 const teacher=getTeacherState(w),encode=snapshotEncoder(teacher,14,0);
 const observer=JSON.parse(encode(getVisibleState(w,q.remoteId,undefined,teacher),{})).payload;
 assert.ok(!observer.actors.some(a=>a.id===p.remoteId));
 const notice=observer.announcements.events.at(-1);
 assert.equal(notice.kind,'supply-claimed');assert.ok(!('playerId' in notice));
 assert.equal(JSON.parse(encode(teacher,{})).payload.announcements.events.at(-1).playerId,p.remoteId);
 assert.equal(getVisibleState(w,p.remoteId).self.legendary.phase,'held');
 // Same view without invisibility is close enough to see the player.
 p.invisible=false;assert.ok(getVisibleState(w,q.remoteId).actors.some(a=>a.id===p.remoteId));
});
test('last charge accepted on tick 419 resolves exactly once after expiry',t=>{
 const {w,g,p,q,v,tick,fire}=scenario(t);w.brFarm.dispose(g);
 giveLegendary(w,g,p,'gauntlet');
 assert.ok(fire(1).accepted);tick(72);assert.ok(fire(2).accepted);tick(347);
 assert.equal(g.frame,419);assert.equal(p.legendary.charges,1);
 // The previous punches can reach the seeded portal. Place the last
 // test contact on its own lane, away from any earlier exit crowd.
 p.pos=v(0);p.vel=v(0);q.pos=v(170);q.vel=v(0);g.rebuildSpatialGrid();
 const hp=q.hp,others=g.participants.slice(2).map(a=>a.hp);
 assert.ok(fire(3).accepted);tick(1);assert.equal(p.legendary.charges,0);
 assert.equal(p.legendary.shield,0);tick(36);
 assert.equal(hp-q.hp,111);assert.equal(p.legendary,null);assert.equal(p.firedLegendarySeq,3);
 assert.equal(fire(4).reason,'STALE_ITEM');tick(80);assert.equal(hp-q.hp,111);
 assert.deepEqual(g.participants.slice(2).map(a=>a.hp),others);
});
test('normal shot and skill execute again after natural 420-tick expiry',t=>{
 const {w,g,p,tick,fire}=scenario(t);w.brFarm.dispose(g);
 giveLegendary(w,g,p,'gauntlet');tick(720);assert.equal(p.legendary,null);
 assert.ok(fire(1,'attack',false).accepted);tick(1);assert.equal(p.firedAttackSeq,1);
 assert.ok(g.projectiles.length>0);
 tick(100);assert.ok(fire(1,'skill').accepted);tick(1);assert.equal(p.firedSkillSeq,1);
});
test('real ws eliminated wearer resumes without equipment or combat inputs',async t=>{
 const app=await createGameServer({port:0,hostSecret:'test-host'});t.after(()=>app.close());
 const host=await(await connect(app)).host(),clients=[];
 for(let i=0;i<6;i++)clients.push(await(await connect(app)).join(host.room.code,'Test '+i));
 const a=clients[0],room=app.manager.rooms.get(host.room.code);
 await host.command('START_QUIZ');await host.command('BEGIN_DRAFT');
 for(const member of room.students())member.draft.abilityId='emoji-056';
 await host.command('START_BATTLE');await a.next('SNAPSHOT');
 const w=room.world,g=w.game,p=w.byId.get(a.session.playerId),q=w.byId.get(clients[1].session.playerId);
 app.simulation.suspend();p.spawnProtectionUntilFrame=0;giveLegendary(w,g,p,'gauntlet');app.simulation.resume();
 await a.next('SNAPSHOT',s=>s.self?.legendary?.phase==='held');
 app.simulation.suspend();p.takeDamage(999999,q);stepWorld(w);app.simulation.resume();
 await new Promise(resolve=>setTimeout(resolve,180));assert.equal(p.alive,false);
 assert.equal(room.members.get(a.session.playerId).combatStopped,true);
 assert.ok(!p.legendary);await a.close();
 const resume=await connect(app);resume.send('RESUME',{token:a.session.token,cursor:0},false);await resume.next('SESSION');
 const full=(await resume.next('FULL_STATE')).payload;
 assert.equal(full.room.self.participation.state,'eliminated');assert.equal(full.self,null);assert.equal(full.snapshot,null);
 resume.lifeSeq=room.members.get(a.session.playerId).lifeSeq||0;
 const outcome=await resume.command('ACTION',{kind:'legendary',instanceId:'l1',seq:1,aim:{x:1,y:0}});
 assert.equal(outcome.reason,'PLAYER_ELIMINATED');
});
