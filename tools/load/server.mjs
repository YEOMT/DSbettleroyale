// Test harness only. Fixture controls use private IPC, never a production HTTP/WS route.
// Optional exact deploy bundle; fixtures/telemetry remain private IPC wrappers.
const {createGameServer}=await import(process.env.LOAD_BUILT==='1'?'../../dist/server/main.js':'../../apps/server/src/main.js');
import {manifest} from '../../packages/content/src/manifest.js';
import {sourceHash} from '../build-id.mjs';
import {getHeapSpaceStatistics,getHeapCodeStatistics} from 'node:v8';
import {loadTelemetry,ownership} from './telemetry.mjs';
const source=sourceHash();
const app=await createGameServer({port:0,hostSecret:'test-host'});
const transportProbe=process.env.POLISH_DIAGNOSTICS==='1'?(await import('../../tests/combat/transport-probe.mjs')).serverTransportProbe(app):null;
const memoryRefs=[];
if(process.env.LOAD_MEMORY_DIAGNOSTIC==='1'){const start=app.manager.startBattle;app.manager.startBattle=room=>{start(room);memoryRefs.push({world:new WeakRef(room.world),game:new WeakRef(room.world.game),actors:room.world.game.participants.map(p=>new WeakRef(p))});if(memoryRefs.length>64)memoryRefs.shift();};}
const telemetry=loadTelemetry(app,{onOverload:value=>process.send?.({type:'fixture-overload',value})});
process.send({ready:true,port:app.address.port});
process.on('message',async m=>{try{let value;const room=[...app.manager.rooms.values()][0];
 if(m.type.startsWith('diagnostic-356-'))value=await(await import('../../tests/combat/recovery356-profiler.mjs')).recovery356Profile(m.type);
 if(m.type.startsWith('polish-'))value=(await import('../../tests/combat/polish354-authority.mjs')).polishFixture(app,m);
 if(m.type.startsWith('classroom-'))value=(await import('../../tests/combat/classroom-authority.mjs')).classroomFixture(app,m);
 if(m.type.startsWith('stability362-'))value=(await import('../../tests/combat/stability362-authority.mjs')).stability362(app,room,m);
 if(m.type==='fixture-origin'){app.config.origins.push(m.origin);value=true;}
 if(m.type==='fixture-draft'){const ids=m.roster==='new'?[...manifest.roster.filter(a=>Number(a.id.slice(6))>=141),...manifest.roster.filter(a=>Number(a.id.slice(6))<141).slice(0,10)]:manifest.roster;room.students().forEach((p,i)=>p.draft.abilityId=ids[(i+(m.roster==='new'?0:m.round*m.players))%ids.length].id);value=true;}
 if(m.type==='fixture-stability-draft'){
  const ids=m.roster==='new'?['emoji-141','emoji-143','emoji-144','emoji-142','emoji-024','emoji-003']:['emoji-024','emoji-003','emoji-023','emoji-029','emoji-013','emoji-025'];
  room.students().forEach((p,i)=>p.draft.abilityId=ids[i%ids.length]);value=true;
 }
 if(m.type==='fixture-seed'){room.matchId='stability-fixture-'+m.round;app.manager.changed(room);value=true;}
 if(m.type==='fixture-stability'){
  // Keep real attack/cooldown/movement/ring rules running for ten minutes.
  // Only this private IPC fixture extends health and selects the survivor count.
  const g=room.world.game;g._loadAlive=m.alive;
  g.participants.forEach((p,i)=>{p.alive=i<m.alive;p.hp=p.alive?100000:0;if(p.alive)p.maxHp=100000;
   if(m.place){const angle=i*Math.PI*2/(m.dense?Math.min(6,g.participants.length):g.participants.length),radius=m.dense?180:Math.max(180,g.participants.length*20);p.pos.x=Math.cos(angle)*radius;p.pos.y=Math.sin(angle)*radius;}});
  if(!g._loadUpdate){g._loadUpdate=g.update.bind(g);g.update=()=>{g.participants.forEach((p,i)=>{if(i<g._loadAlive&&p.alive)p.hp=p.maxHp;});return g._loadUpdate();};}
  value=true;
 }
 if(m.type==='fixture-growth'){
  const w=room.world;
  for(const [i,p] of w.game.participants.entries()){
   if(process.env.CLASSROOM_FIXED_SEED==='1')p.run.rng=w.brHashRandom(room.matchId+'|build|synthetic-'+i);
   w.brProgression.awardXP(p,20,0);
  }
  value=true;
 }
 if(m.type==='fixture-memory-collect'){
  if(process.env.LOAD_MEMORY_DIAGNOSTIC!=='1'||!global.gc)throw Error('MEMORY_DIAGNOSTIC_ONLY');
  // Separate allocation/reference diagnostics, never used in performance samples.
  await new Promise(resolve=>setImmediate(resolve));global.gc();await new Promise(resolve=>setImmediate(resolve));global.gc();
  value={memory:process.memoryUsage(),heapSpaces:getHeapSpaceStatistics(),heapCode:getHeapCodeStatistics(),ownership:ownership(app),liveWorlds:memoryRefs.filter(r=>r.world.deref()).length,liveGames:memoryRefs.filter(r=>r.game.deref()).length,liveActors:memoryRefs.reduce((n,r)=>n+r.actors.filter(a=>a.deref()).length,0),observedWorlds:memoryRefs.length};
 }
 if(m.type==='status')value={transport:transportProbe?.(),...app.metrics.report(app.manager),sourceHash:source,phase:room?.phase,connected:room?.students().filter(p=>p.connected).length,fault:room?.lastFault,paused:!!room?.safePaused,eventLedgerBytes:[...(room?.members.values()||[])].reduce((n,p)=>n+p.eventBytes,0),window:telemetry.sample()};
 if(m.type==='close'){telemetry.close();await app.close();value={rooms:app.manager.rooms.size,tokens:app.manager.tokens.size,peers:app.peers.size};process.send({id:m.id,value});process.disconnect();return;}
 process.send({id:m.id,value});
 }catch(e){process.send({id:m.id,error:e.message});}});
process.on('disconnect',()=>app.close().catch(()=>{}));
