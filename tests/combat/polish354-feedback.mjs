// Bounded authority-clock visual probe; not a continuous-play/performance result.
import fs from 'node:fs';import assert from 'node:assert/strict';
import {auditHarness,delay} from '../fidelity-v33-2/harness.mjs';import {stepWorld} from '../../packages/engine/src/index.js';
const renderer=process.argv[2]||'canvas',start=performance.now(),dir='artifacts/v35-4/feedback-'+renderer;fs.mkdirSync(dir,{recursive:true});
const h=await auditHarness({players:6,renderer,quality:'low'});const report={status:'FAIL',renderer,delayMs:Number(process.env.POLISH_FEEDBACK_DELAY_MS||0),rows:[],receipts:[]};
try{
 await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');const ids=['emoji-028','emoji-153','emoji-131','emoji-147','emoji-000','emoji-025'];h.room.students().forEach((p,i)=>p.draft.abilityId=ids[i]);h.room.fixtureFrozen=true;await h.command('START_BATTLE');const w=h.room.world,g=w.game,R=w.BRRework,ps=g.participants;
 g.finalPhaseTriggered=true;g.walls=[];g.smokes=[];for(const [i,p]of ps.entries()){p.pos=new w.Vec2((i%3)*180,Math.floor(i/3)*200);p.hp=p.maxHp=10000;p.spawnProtectionUntilFrame=0;}g.rebuildSpatialGrid();h.staticState();
 const tick=async n=>{for(let i=0;i<n;i++)stepWorld(w);const expected=g.frame;h.publish();const before=await h.student.evaluate(()=>auditApp.timeline.samples.at(-1)?.state.serverTick);for(const page of [h.host,h.student])await page.waitForFunction(t=>auditApp.timeline.samples.at(-1)?.state.serverTick>=t,expected);report.receipts.push({expected,before,received:await h.student.evaluate(()=>auditApp.timeline.samples.at(-1)?.state.serverTick)});},cast=p=>{p.cooldown=0;assert.ok(R.cast(p,g,new w.Vec2(1,0),1));};
 for(const p of [h.host,h.student])await p.evaluate(delayMs=>{const m=window.auditApp;if(delayMs){const receive=m.net.receive.bind(m.net);m.net.receive=packet=>{if(packet.type==='SNAPSHOT')setTimeout(()=>receive(packet),delayMs);else receive(packet);};}window.visualTicks=[];const draw=m.renderer.draw.bind(m.renderer);m.renderer.draw=(v,t)=>{visualTicks.push({effect:v.effectTick,render:v.renderTick});if(visualTicks.length>50)visualTicks.shift();return draw(v,t);};},report.delayMs);
 cast(ps[0]);cast(ps[1]);const iron=ps[0].rw.buffs.find(b=>b.kind==='ironReflect'),mirror=g.rw.entities.find(e=>e.kind==='mirror');assert.ok(iron&&mirror);const end=Math.min(iron.end,mirror.end);await tick(end-g.frame-1);await delay(400);
 const observed=await h.student.evaluate(()=>{const m=auditApp,v=m.timeline.frame(performance.now());return {end:m.timeline.predicted.rw.buffs.find(b=>b.kind==='ironReflect')?.end,tick:v.effectTick,render:v.renderTick,hud:document.getElementById('br-battle-status').textContent};});assert.ok(observed.end>observed.tick);assert.ok(observed.hud.includes('반사'));assert.ok(observed.render>observed.tick);await h.host.screenshot({path:dir+'/active-before-expiry.png'});await tick(2);await delay(220);assert.equal(await h.student.evaluate(()=>auditApp.timeline.predicted.rw.buffs.some(b=>b.kind==='ironReflect')),false);await h.host.screenshot({path:dir+'/expired.png'});report.rows.push({name:'iron/mirror authority expiry after wall-clock hold',status:'PASS',observed});
 // A held legendary expires at its authority deadline, including between snapshots.
 for(const offset of [2,3,4]){
  ps[0].legendary={kind:'giant',id:'test-'+offset,life:ps[0].lifeSeq,start:g.frame,phase:'held',end:g.frame+offset};
  await tick(1);await delay(200);
  const text=await h.student.locator('#br-legendary-remaining').textContent();
  assert.ok(text.endsWith('보유 · '+((offset-1)/60).toFixed(1)+'초'),text);
  assert.equal(await h.student.evaluate(()=>auditApp.timeline.predicted.legendary.kind),'giant');
  await tick(offset);await delay(150);
  assert.equal(await h.student.evaluate(()=>auditApp.timeline.predicted.legendary),undefined);
  report.rows.push({name:'held giant expiry '+offset,status:'PASS'});
 }
 ps[0].stunned=3;await tick(1);await delay(200);assert.equal(await h.student.locator('#br-skill').getAttribute('data-action-state'),'STUNNED');await tick(3);await delay(180);assert.notEqual(await h.student.locator('#br-skill').getAttribute('data-action-state'),'STUNNED');report.rows.push({name:'stun HUD and input expiry',status:'PASS'});
 assert.deepEqual(h.errors,[]);report.status='PASS';
}catch(e){report.error=e.stack;throw e;}finally{report.ms=performance.now()-start;fs.writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));await h.close();console.log(JSON.stringify(report));}
