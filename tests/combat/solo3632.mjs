// Two student pages and a teacher. The third student is an ordinary socket
// allowing a giant and two spheres in one match. All grants are test fixtures.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {auditHarness,delay} from '../fidelity-v33-2/harness.mjs';
import {batchFixture} from '../simulation-fixture.mjs';
import {applyCommand,stepWorld} from '../../packages/engine/src/index.js';
import {giveLegendary} from '../../packages/engine/src/combat/legendary.js';
import {manifest} from '../../packages/content/src/manifest.js';
const renderer=process.argv[2]||'canvas',dir='artifacts/solo3632-'+renderer;
fs.mkdirSync(dir,{recursive:true});
const h=await auditHarness({players:2,renderer,quality:'low',viewport:{width:1024,height:700},studentContext:{hasTouch:true}});
const {room,host,student}=h,log={renderer,status:'FAIL',seed:'solo-3632',hits:[]};
async function until(fn){
 for(let i=0;i<150&&!fn();i++)await delay(10);
 assert.ok(fn());
}
function record({source,target,after}){
 const {renderer:r,timeline:t}=auditApp,draw=r.draw.bind(r),paint=r.paint.brPaintAttack,body=r.image.bind(r);
 window.strikes=[];window.bursts=new Set();window.captures={};
 const hurts=new Set();
 r.image=(...args)=>{
  const pose=r.poses.hurts.get(target);
  if(args[4]==='actor-'+target&&args[8]?.hurt&&pose?.shownAt!=null)hurts.add(pose.tick);
  return body(...args);
 };
 r.paint.brPaintAttack=(p,row,...args)=>{
  const ok=paint(p,row,...args);
  if(ok&&row[1]==='hit'&&row[13]?.confirmed){
   const fx=t.effects.find(e=>e.geometry===row[13]);
   if(fx?.tick>after&&fx.sourceId===source&&fx.targetId===target&&!strikes.some(s=>s.id===fx.id)){
    strikes.push({id:fx.id,tick:fx.tick,life:fx.geometry.lifeSeq,victim:fx.geometry.targetLife,pose:false});
   }
  }
  return ok;
 };
 const keep=key=>{if(!captures[key])captures[key]=r.canvas.toDataURL('image/jpeg',.91);};
 r.draw=(v,now)=>{
  draw(v,now);
  for(const strike of strikes)if(hurts.has(strike.tick))strike.pose=true;
  if(strikes.length===2&&strikes[1].pose)keep('second');
  if(v.spheres?.length===2&&v.actors.some(a=>a.legendary?.kind==='giant'&&a.legendary.phase==='active'))keep('overlap');
  for(const e of v.effects)if(e.tick>after&&e.style==='shinra-burst'&&v.renderTick>e.tick&&v.renderTick<e.tick+18)bursts.add(e.id);
  if(bursts.size===2)keep('burst');
 };
}
try{
 const peer=await (await h.browser.newContext({viewport:{width:1024,height:700}})).newPage();
 peer.on('pageerror',e=>h.errors.push(e.message));await peer.route(/dropbox/,r=>r.abort());
 await peer.goto(h.url+'/?renderer='+renderer+'&room='+room.code);
 await peer.fill('#br-player-name','Target');await peer.click('#br-join-btn');await peer.locator('#br-student-wait').waitFor();
 await peer.evaluate(async()=>{window.auditApp=await import('/src/main.js');});
 const pages=[host,student,peer],all=fn=>Promise.all(pages.map(fn));
 room.matchId=log.seed;room.round++;room.revision++;h.app.manager.changed(room);
 await all(p=>p.waitForFunction(m=>auditApp.ui.room.matchId===m,log.seed));
 await h.command('CONFIGURE',{mapIndex:0,quizText:manifest.questions.map(row=>row.join('|')).join('\n')});
 await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');
 for(const [i,m] of room.students().entries())m.draft.abilityId=i?'emoji-001':'emoji-025';
 room.fixtureFrozen=true;await h.command('START_BATTLE');
 const w=room.world,g=w.game,[a,b,c]=room.students().map(m=>w.byId.get(m.id));
 w.brFarm.dispose(g);g.walls=[];g.smokes=[];g.finalPhaseTriggered=true;
 // This three-player fixture grants each legendary explicitly. Start after
 // the final drop was resolved: otherwise an automatic pickup can occupy
 // one of the three slots before the overlap at tick 483. The independent
 // broadcast and natural classroom tests run the real drop scheduler.
 assert.equal(g.soloSupplies.final.state,'waiting');
 g.soloSupplies.final.state='resolved';g.soloSupplies.final.reason='EXPIRED';
 const step=n=>{for(let i=0;i<n;i++)batchFixture(room,()=>stepWorld(w));};
 const place=(p,x,y=0)=>{p.pos=new w.Vec2(x,y);p.vel=new w.Vec2(0,0);p.spawnProtectionUntilFrame=0;p.warpSeq=(p.warpSeq||0)+1;};
 for(const p of [a,b,c])p.hp=p.maxHp=3000;
 const publish=async()=>{g.rebuildSpatialGrid();h.publish();await all(p=>p.waitForFunction(tick=>auditApp.renderer.cameraPose&&auditApp.timeline.renderTick>=tick,g.frame));};
 place(a,0);place(b,550,200);place(c,580);g.rebuildSpatialGrid();h.staticState();
 assert.ok(giveLegendary(w,g,a,'shinra'));step(6);await publish();
 const intents=[];room.students()[0].peer.socket.on('message',data=>{
  const packet=JSON.parse(data.toString());if(packet.type==='ACTION')intents.push(packet.payload.kind);
 });
 await student.mouse.move(670,320);await student.keyboard.down('f');await student.keyboard.down('d');
 await until(()=>w.inputPending.get(a.remoteId)?.move.x>0);step(5);await publish();
 assert.ok(a.pos.x>0);
 await student.waitForFunction(()=>auditApp.renderer.aimGuide?.shinra);
 await student.screenshot({path:dir+'/moving.png'});await student.keyboard.up('f');await student.keyboard.up('d');
 await until(()=>a.legendary.phase==='active');assert.deepEqual(intents,['legendary']);
 assert.equal(a.firedLegendarySeq,1);log.point=a.legendary.point;step(184);
 assert.equal(a.legendary,null);await publish();
 await all(p=>p.evaluate(record,{source:a.remoteId,target:c.remoteId,after:g.frame}));
 for(let seq=1;seq<=2;seq++){
  step(90);place(a,0);place(c,95);place(b,-440);g.rebuildSpatialGrid();step(6);await publish();
  const before=c.hp,actionTick=g.frame;await student.locator('#br-attack').tap();
  await until(()=>w.actionPending.get(a.remoteId)?.length===1);
  step(3);h.publish();assert.equal(a.firedAttackSeq,seq);assert.ok(before>c.hp);
  const rows=await all(async p=>{
   await p.waitForFunction(n=>strikes[n-1]?.pose,seq,{timeout:7000});
   return p.evaluate(n=>strikes[n-1],seq);
  });
  assert.ok(rows.every(s=>s.tick>actionTick&&s.tick<=g.frame&&s.tick===rows[0].tick&&s.life===a.lifeSeq&&s.victim===c.lifeSeq));
  log.hits.push({seq,tick:rows[0].tick,damage:before-c.hp,poseAndContact:rows.length});
  if(seq===2)assert.ok(rows[0].tick>log.hits[0].tick);
 }
 step(90);place(a,0);place(b,-470);place(c,470);g.rebuildSpatialGrid();
 for(const [p,kind,x] of [[a,'giant',1],[b,'shinra',1],[c,'shinra',-1]]){
  assert.ok(p.alive&&!p.legendary,'overlap requires three live, empty slots');
  assert.ok(giveLegendary(w,g,p,kind));
  assert.ok(applyCommand(w,{type:'ACTION',kind:'legendary',playerId:p.remoteId,seq:(p.receivedLegendarySeq||0)+1,
   instanceId:p.legendary.id,aim:{x,y:0},distance:410,lifeSeq:p.lifeSeq}).accepted);
 }
 step(140);await publish();await all(p=>p.waitForFunction(()=>!!captures.overlap));
 step(39);await publish();step(3);await publish();
 await all(async(p,i)=>{
  await p.waitForFunction(()=>!!captures.burst,{},{timeout:7000});
  const images=await p.evaluate(()=>captures);
  for(const k of ['second','overlap','burst'])fs.writeFileSync(dir+'/'+k+'-'+i+'.jpg',Buffer.from(images[k].split(',')[1],'base64'));
 });
 step(310);await publish();assert.equal(g.spheres.size,0);assert.ok([a,b,c].every(p=>!p.legendary));
 await all(async(p,i)=>{
  await p.waitForFunction(()=>!auditApp.renderer.sandSource&&!auditApp.renderer.legendaryStarts?.size);
  assert.equal(await p.evaluate(()=>auditApp.renderer.pixi?'pixi':'canvas'),renderer);
  await p.screenshot({path:dir+'/expired-'+i+'.jpg'});
 });
 for(const victim of [b,c])victim.takeDamage(5000,a,false,null,{actionKind:'attack'});
 room.fixtureFrozen=false;
 await all(p=>p.locator('#br-results').waitFor());
 const result=room.result;assert.equal(result.winnerId,a.remoteId);assert.equal(result.players[0].kills,2);
 const tables=await all(async p=>{
  const [rows,table]=await p.evaluate(()=>[auditApp.ui.room.result.players,
   [...document.querySelectorAll('#br-ranking tr')].map(r=>[...r.cells].map(c=>c.textContent))]);
  assert.deepEqual(rows,result.players);assert.equal(table.length,4);return table;
 });
 for(const table of tables)assert.deepEqual(table,tables[0]);log.table=tables[0];
 await host.screenshot({path:dir+'/results.jpg'});await h.command('REMATCH');
 await all(async p=>{
  await p.waitForFunction(()=>auditApp.ui.room.phase==='LOBBY');
  assert.ok(await p.evaluate(()=>{const {renderer:r,controls:c,timeline:t}=auditApp;
   return !r.sprites.size&&!r.textures.size&&!r.legendaryStarts?.size&&!c.legendary.drag&&!c.keys.size&&!t.effects.length&&!t.pendingInputs.size;}));
 });
 assert.equal(room.world,null);assert.deepEqual(h.errors,[]);assert.equal(h.app.metrics.overloads,0);log.status='PASS';
}finally{
 console.log(JSON.stringify(log));fs.writeFileSync(dir+'/report.json',JSON.stringify(log,null,2));await h.close();
}
