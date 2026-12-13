import assert from 'node:assert/strict';
import {test} from 'node:test';
import {connect} from './client.mjs';
import {createGameServer} from '../../apps/server/src/main.js';
import {stepWorld} from '../../packages/engine/src/index.js';
import {batchFixture} from '../simulation-fixture.mjs';

test('v36.3.1 real WS gates resume, elimination, respawn reroll, results and rematch in all team modes',async t=>{
 const app=await createGameServer({port:0,hostSecret:'test-host'});
 t.after(()=>app.close());
 const host=await(await connect(app)).host(),room=app.manager.rooms.get(host.room.code);
 const players=[];
 for(let i=0;i<4;i++)players.push(await(await connect(app)).join(room.code,'Test '+i));
 const teams=Object.fromEntries(players.map((c,i)=>[c.session.playerId,1+i%2]));
 for(const mode of ['team-elim','team-respawn','team-capture']){
  const ok=async (cmd,payload)=>assert.equal((await host.command(cmd,payload)).accepted,true,cmd);
  await ok('CONFIGURE',{mode,teams,teamCount:2});await ok('START_QUIZ');await ok('BEGIN_DRAFT');
  const id=players[0].session.playerId;
  room.members.get(id).draft.abilityId='emoji-157';
  await ok('START_BATTLE');await players[0].phase('BATTLE');app.simulation.suspend();
  const w=room.world,g=w.game,p=w.byId.get(id),q=g.participants.find(a=>a.team!==p.team);
  const advance=n=>{for(let i=0;i<n;i++)batchFixture(room,()=>stepWorld(w));};
  if(mode==='team-capture'){
   const point=g.capture.points[0];
   p.pos=new w.Vec2(point.x,point.y);p.vel=new w.Vec2(0,0);p.spawnProtectionUntilFrame=0;
   g.rebuildSpatialGrid();advance(145);
   assert.ok(point.counts[p.team]>0);
  }
  p.spawnProtectionUntilFrame=0;p.cooldown=0;
  assert.ok(w.BRRework.cast(p,g,new w.Vec2(1,0)));
  const life=p.lifeSeq,b=p.rw.gates360,deadline=b.nextTick,original=p.hp;
  advance(59);assert.equal(b.paid,0);
  const token=players[0].session.token;
  await players[0].close();const a=players[0]=await connect(app);
  a.send('RESUME',{token,cursor:0},false);
  const full=(await a.next('FULL_STATE')).payload;
  assert.equal(full.self.id,id);assert.equal(full.self.lifeSeq,life);assert.equal(p.rw.gates360.nextTick,deadline);
  advance(1);assert.equal(p.hp,original-p.maxHp*.12);assert.equal(b.paid,1);
  p.takeDamage(5000,q,false,null,{actionKind:'attack'});
  assert.equal(p.alive,false);assert.equal(q.kills,1);
  app.simulation.resume();
  if(mode!=='team-elim'){
   await a.next('SNAPSHOT',s=>s.self.lifeSeq>life);
   for(let i=0;i<3;i++){
    const quiz=p.tkQuiz.question,answer=quiz.answers.find(a=>a.correct);
    assert.equal((await a.command('RESPAWN',{kind:'answer',questionId:quiz.id,answerId:answer.id})).accepted,true);
   }
   assert.equal((await a.command('RESPAWN',{kind:'reroll'})).accepted,true);
   assert.equal(p.alive,true);assert.equal(p.lifeSeq,life+1);
   assert.equal(p.rw?.gates360??null,null);assert.equal(p.hp,p.maxHp);
  }
  assert.equal(b.paid,1);
  const match=room.matchId;
  await ok('END');await host.next('ROOM_STATE',r=>r.phase==='RESULTS'&&r.matchId===match);
  for(const client of players){
   const end=(await client.next('ROOM_STATE',r=>r.phase==='RESULTS'&&r.matchId===match)).payload;
   assert.deepEqual(end.result.players,host.room.result.players);
  }
  await ok('REMATCH');await host.phase('LOBBY');
  assert.notEqual(room.matchId,match);assert.equal(room.world,null);assert.equal(w.disposed,true);
  assert.equal(room.students().filter(m=>m.connected).length,4);
 }
 assert.equal(app.metrics.overloads,0);
});
