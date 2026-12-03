import test from 'node:test';import assert from 'node:assert/strict';
import {createGameServer} from '../../apps/server/src/main.js';
import {stepWorld} from '../../packages/engine/src/index.js';
import {envelope} from '../../packages/protocol/src/index.js';
import {connect} from './client.mjs';import {freezeableFixture} from '../simulation-fixture.mjs';
const turn=()=>new Promise(r=>setTimeout(r,8));
test('held skill uses real WS seq/life/connection guards, resume cancels and same-room rematch clears state',{timeout:45000},async t=>{
 const app=await createGameServer({port:0,hostSecret:'test-host'});t.after(()=>app.close());const host=await(await connect(app)).host(),room=freezeableFixture(app,app.manager.rooms.get(host.room.code));let a=await(await connect(app)).join(room.code,'Synthetic holder');const b=await(await connect(app)).join(room.code,'Synthetic target');
 for(const ability of ['emoji-155','emoji-152']){
  room.fixtureFrozen=false;await host.command('CONFIGURE',{mode:'team-capture'});await host.command('START_QUIZ');await host.command('BEGIN_DRAFT');room.members.get(a.session.playerId).draft.abilityId=ability;room.members.get(b.session.playerId).draft.abilityId='emoji-114';
  await host.command('START_BATTLE');await a.phase('BATTLE');await a.next('SNAPSHOT');room.fixtureFrozen=true;const w=room.world,g=w.game,p=w.byId.get(a.session.playerId),q=w.byId.get(b.session.playerId);w.brFarm.dispose(g);g.walls=[];g.smokes=[];p.pos=new w.Vec2(0,0);q.pos=new w.Vec2(200,0);p.team=1;q.team=2;p.cooldown=p.basicCooldown=0;p.spawnProtectionUntilFrame=q.spawnProtectionUntilFrame=0;q.hp=q.maxHp=10000;
  const action=(seq,skillPhase)=>({kind:'skill',seq,skillPhase,aim:{x:1,y:0}});
  a.send('INPUT_BATCH',{commands:[{seq:10,clientTick:10,move:{x:0,y:0},aim:{x:1,y:0},skillHeld:true}]});await turn();
  assert.equal((await a.command('ACTION',action(11,'PRESS'),'held-start-'+ability)).accepted,true);stepWorld(w);assert.ok(p.rw.held360);const cast=p.rw.held360.ctx.castId;
  assert.equal((await a.command('ACTION',action(11,'PRESS'),'held-start-'+ability)).accepted,true);stepWorld(w);assert.equal(p.rw.held360.ctx.castId,cast);assert.equal(p.firedSkillSeq,11);
  assert.equal((await a.command('ACTION',action(11,'PRESS'))).accepted,false,'new requestId cannot replay same action sequence');
  for(let i=0;i<5;i++)stepWorld(w);const token=a.session.token,identity=p.remoteId,oldScope={...a.scope};await a.close();await turn();assert.ok(!p.rw.held360,'disconnect releases held state');
  a=await connect(app);a.send('RESUME',{token,cursor:0},false);const full=(await a.next('FULL_STATE')).payload;assert.equal(full.self.id,identity);assert.equal(full.self.rw.hold,undefined);assert.ok(a.scope.connectionEpoch>oldScope.connectionEpoch);
  a.ws.send(JSON.stringify(envelope('ACTION',action(12,'RELEASE'),{...oldScope,lifeSeq:p.lifeSeq})));assert.equal((await a.next('ERROR')).payload.code,'SCOPE_MISMATCH');assert.ok(!p.rw.held360);
  a.lifeSeq=p.lifeSeq+1;const rejected=await a.command('ACTION',action(13,'PRESS'));assert.equal(rejected.accepted,false);a.lifeSeq=p.lifeSeq;
  p.cooldown=0;a.send('INPUT_BATCH',{commands:[{seq:20,clientTick:20,move:{x:1,y:0},aim:{x:1,y:0},skillHeld:true}]});await turn();const x=p.pos.x;for(let i=0;i<5;i++)stepWorld(w);assert.ok(p.pos.x>x);
  assert.equal((await a.command('ACTION',{kind:'attack',seq:21,aim:{x:1,y:0}})).accepted,true);stepWorld(w);assert.equal(p.firedAttackSeq,21);
  assert.equal((await a.command('ACTION',action(22,'PRESS'))).accepted,true);stepWorld(w);assert.ok(p.rw.held360);
  for(let i=0;i<5;i++)stepWorld(w);assert.equal((await a.command('ACTION',action(23,'RELEASE'))).accepted,true);stepWorld(w);assert.ok(!p.rw.held360);assert.equal(p.firedSkillSeq,ability==='emoji-155'?23:22);
  await host.command('END');await a.phase('RESULTS');await host.command('REMATCH');await a.phase('LOBBY');assert.equal(room.world,null);assert.equal(room.students().length,2);assert.ok(!p.rw?.held360);
 }
 await a.close();await b.close();await host.close();
});
