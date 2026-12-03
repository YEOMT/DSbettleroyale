import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createGameServer} from '../../apps/server/src/main.js';
import {stepWorld} from '../../packages/engine/src/index.js';
import {connect} from './client.mjs';
import {freezeableFixture} from '../simulation-fixture.mjs';

test('moonlight channels, guided reflection and overlapping fields retain bounded live WS entities', {timeout:60000},async t=>{
 const app=await createGameServer({port:0,hostSecret:'test-host'});t.after(()=>app.close());
 const host=await(await connect(app)).host(),room=freezeableFixture(app,app.manager.rooms.get(host.room.code)),clients=[];
 for(let i=0;i<22;i++)clients.push(await(await connect(app)).join(room.code,'Bench '+i));
 const report=[];
 for(const scenario of ['spotlight','reflection','fields']){
  t.diagnostic('start '+scenario);
  await host.command('CONFIGURE',{mode:'team-elim'});await host.command('START_QUIZ');await host.command('BEGIN_DRAFT');
  room.students().forEach((m,i)=>m.draft.abilityId=i<20?(scenario==='spotlight'?'emoji-152':scenario==='fields'?(i<10?'emoji-010':'emoji-152'):'emoji-036'):(i===20?'emoji-153':'emoji-028'));
  room.fixtureFrozen=true;await host.command('START_BATTLE');await Promise.all(clients.map(c=>c.phase('BATTLE')));
  const w=room.world,g=w.game,actors=clients.map(c=>w.byId.get(c.session.playerId));
  w.brFarm.dispose(g);g.walls=[];g.smokes=[];g.finalPhaseTriggered=true;
  const peers=[...room.members.values()].map(m=>m.peer);
  for(const [i,p] of actors.entries()){
   p.team=i<20?1:2;p.spawnProtectionUntilFrame=0;p.cooldown=p.basicCooldown=0;p.maxHp=p.hp=20000;
   const x=i<20?-(300+(i%5)*45):150,y=scenario!=='reflection'?(i%3)*20:(i%2?600:-600)+(i<20?(i%5-2)*15:0);
   p.pos=new w.Vec2(x,y);p.vel=new w.Vec2(0,0);
  }
  g.rebuildSpatialGrid();
  const held=new Set(),inputSeq=clients.map(()=>0);
  async function ticks(n){
   for(let i=0;i<n;i++){
    if(i%6===0&&held.size){for(const index of held)clients[index].send('INPUT_BATCH',{commands:[{seq:++inputSeq[index],clientTick:g.frame,move:{x:0,y:0},aim:{x:1,y:0},skillHeld:true}]});await new Promise(resolve=>setImmediate(resolve));}
    for(const peer of peers)peer.beginBatch();
    try{stepWorld(w);}finally{for(const peer of peers)peer.endBatch();}
    if(i%3===2)await new Promise(resolve=>setImmediate(resolve));
   }
  }
  const cast=async(c,kind,seq,dx,power=1)=>{
   const index=clients.indexOf(c),isHeld=kind==='skill'&&actors[index].ability.id==='emoji-152';if(isHeld)held.add(index);
   const result=await c.command('ACTION',{kind,seq,aim:{x:dx,y:0},aimPower:power,...(isHeld?{skillPhase:'PRESS'}:{})});
   assert.equal(result.accepted,true,result.reason);
  };
  if(scenario==='spotlight'){
   await Promise.all(clients.slice(0,20).map(c=>cast(c,'skill',1,1)));await ticks(1);
   assert.equal(actors.filter(p=>p.rw?.held360?.kind==='channel').length,20);
   host.send('RESYNC');const visible=(await host.next('FULL_STATE')).payload.snapshot.actors;
   assert.equal(visible.filter(p=>p.rw?.hold?.kind==='channel').length,20,'every held channel reaches host receiver');
   for(const p of actors.slice(20))p.pos=new w.Vec2(0,0);g.rebuildSpatialGrid();await ticks(59);
   for(const p of actors.slice(20)){assert.ok(p.hp<20000,'actual channel pulses damage hostile targets');assert.equal(p.stunned,0,'new MJ does not stun');}
   assert.ok(actors.slice(0,20).every(p=>p.rw.held360.pulses===2));
   await ticks(120);assert.equal(actors.filter(p=>p.rw?.held360).length,0,'exact180tick channel expiry');
   report.push({scenario:'moonlight',casts:20,peakChannels:20,pulsesPerCaster:6,damaged:2,stunned:0});
  }else if(scenario==='fields'){
   await Promise.all(clients.slice(0,20).map(c=>cast(c,'skill',1,1,.5)));await ticks(1);
   assert.equal(g.rw.entities.filter(e=>e.kind==='gravity').length,10);
   assert.equal(actors.filter(p=>p.rw?.held360?.kind==='channel').length,10);
   host.send('RESYNC');const visible=(await host.next('FULL_STATE')).payload.snapshot;
   assert.equal(visible.shots.filter(e=>e.kind==='gravity').length,10,'all fields reach actual snapshot receiver');
   assert.equal(visible.actors.filter(p=>p.rw?.hold?.kind==='channel').length,10,'all channel tells reach actual snapshot receiver');
   for(const p of actors.slice(20))p.pos=new w.Vec2(0,0);g.rebuildSpatialGrid();await ticks(60);
   assert.ok(actors.slice(20).every(p=>p.hp<20000),'actual overlapping periodic damage');
   assert.ok(actors.slice(10,20).every(p=>p.rw.held360.pulses===2),'each held caster executes two authority pulses');
   const damage=actors.slice(20).map(p=>20000-p.hp),stun=actors.slice(20).map(p=>p.stunned);
   assert.deepEqual(stun,[0,0]);await ticks(211);
   assert.equal(g.rw.entities.filter(e=>e.kind==='gravity').length,0,'natural expiry releases every gravity field');
   assert.equal(actors.filter(p=>p.rw?.held360).length,0,'natural expiry releases every channel');
   report.push({scenario,casts:20,peakFields:10,peakChannels:10,damage,stun,remaining:0,fixture:'geometry/high target HP; real WS hold lease, authorized MJ pulses replace old spotlight'});
  }else{
   await Promise.all(clients.slice(20).map(c=>cast(c,'skill',1,-1)));await ticks(1);
   const turns=new Set(),notify=w.publishTurn;
   w.publishTurn=(q,native)=>{const id=native?q._brNetId:q.id;assert.ok(!turns.has(id),'one turn per projectile');turns.add(id);notify(q,native);};
   const cpu=process.cpuUsage(),bytes=app.metrics.sentBytes;
   await Promise.all(clients.slice(0,20).map(c=>cast(c,'attack',1,1)));await ticks(3);
   await Promise.all(clients.slice(0,20).map(c=>cast(c,'skill',1,1)));await ticks(115);
   assert.ok(turns.size>=10,'real native/homing fire reached both defenses');
   await host.next('EVENT',e=>e.type==='SHOT_TURN');
   const spent=process.cpuUsage(cpu);
   report.push({scenario,shooters:20,turns:turns.size,reliableBytes:app.metrics.sentBytes-bytes,cpuMs:(spent.user+spent.system)/1000});
  }
  t.diagnostic('combat complete '+scenario);
  assert.equal(room.students().filter(m=>m.connected).length,22);
  await host.command('END');await host.command('REMATCH');await Promise.all(clients.map(c=>c.phase('LOBBY')));
  assert.equal(room.world,null);assert.equal(app.metrics.overloads,0);
 }
 fs.mkdirSync('artifacts/v35',{recursive:true});fs.writeFileSync('artifacts/v35/ws-stress.json',JSON.stringify(report,null,2));
 for(const c of clients)await c.close();await host.close();t.diagnostic(JSON.stringify(report));
});
