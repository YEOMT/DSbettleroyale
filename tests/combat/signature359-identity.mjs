// Existing exact-contact fixture: real UI intentions -> server engine -> WS ->
// actual Canvas/Pixi image output. This is NOT a continuous performance test.
import fs from 'node:fs';import assert from 'node:assert/strict';
import {auditHarness,delay} from '../fidelity-v33-2/harness.mjs';
import {batchFixture} from '../simulation-fixture.mjs';
import {stepWorld} from '../../packages/engine/src/index.js';
import {selectedSignatureScenes,signatureLaunchEvidence,finalizeSignatureMedia} from './signature359-scenes.mjs';
import {installSignatureObserver} from './signature359-observer.mjs';
const renderer=process.argv[2]||'canvas',quality=process.argv[3]||'low',group=process.argv[4]||'all',label=process.env.SIGNATURE_LABEL||'candidate',capture=process.env.SIGNATURE_CAPTURE==='1',lag=process.env.SIGNATURE_LAG==='1',started=performance.now();
const selected=selectedSignatureScenes(group),focus=process.env.SIGNATURE_SCENE_IDS?.split(','),scenes=focus?selected.filter(s=>focus.includes(s.id)):selected;
if(focus&&scenes.length!==focus.length)throw Error('INVALID_SIGNATURE_FOCUS');
const dir=`artifacts/v35-9/identity-${label}-${renderer}-${quality}-${group}${lag?'-lag':''}`;fs.mkdirSync(dir,{recursive:true});
const desktop={width:1024,height:720},mobile={width:800,height:520};
if(capture){process.env.COMBAT_VIDEO_DIR=dir+'/video';fs.mkdirSync(process.env.COMBAT_VIDEO_DIR,{recursive:true});}
const report={status:'FAIL',label,renderer,quality,group,selected:scenes.map(s=>s.id),rows:[],environment:{browser:process.env.PLAYWRIGHT_CHANNEL||'chromium',built:process.env.LOAD_BUILT==='1',desktop,mobile,physicalDevices:false,cpuThrottle:lag?6:1,orderedReceiveDelay:lag?[25,110,40,160]:[],captureAddsReadbackCost:capture},scope:'manually stepped exact-contact real-browser fixture; continuous30-player performance is a separate suite'};
const h=await auditHarness({players:2,renderer,quality,mode:'solo',viewport:desktop,studentContext:{viewport:mobile,hasTouch:true,isMobile:true}});
report.environment.browserVersion=h.browser.version();
report.environment.browserMode=process.env.PLAYWRIGHT_CHANNEL==='chromium'?'chromium-new-headless':process.env.PLAYWRIGHT_CHANNEL||'chromium-headless-shell';
let pages=[],authority=()=>null;
try{
 const bot=h.clients.shift(),context=await h.browser.newContext({viewport:desktop,hasTouch:true,...(capture?{recordVideo:{dir:dir+'/video',size:desktop}}:{})});h.contexts.push(context);
 await context.addInitScript(token=>sessionStorage.setItem('dsbr-resume',token),bot.session.token);await context.route(/dropbox/,r=>r.abort());const other=await context.newPage();other.on('pageerror',e=>h.errors.push(e.message));
 await other.goto(h.url+'/?renderer='+renderer);await other.locator('#br-student-wait').waitFor();await bot.close();pages=[h.student,other,h.host];
 await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');h.room.students().forEach(p=>p.draft.abilityId='emoji-114');h.room.fixtureFrozen=true;await h.command('START_BATTLE');
 const w=h.room.world,g=w.game,R=w.BRRework,ps=g.participants,v=(x,y=1200)=>new w.Vec2(x,y);
 // The fixture suspends the snapshot pump before START_BATTLE. Publish its
 // initial authority row explicitly instead of waiting for a suspended timer.
 h.publish();
 authority=()=>({tick:g.frame,actors:ps.map((p,index)=>({index,abilityId:p.ability.id,x:p.pos.x,y:p.pos.y,hp:p.hp,life:p.lifeSeq,stun:p.stunned,firedAttack:p.firedAttackSeq,firedSkill:p.firedSkillSeq})),entities:g.rw?.entities?.map(e=>({kind:e.kind,dead:e.dead})),fault:h.room.lastFault});
 for(const page of pages){await page.evaluate(async()=>{window.auditApp=await import('/src/main.js');});await page.waitForFunction(()=>{const a=window.auditApp;return a.renderer.enabled&&a.timeline.samples.length>0;});await installSignatureObserver(page,{capture,lag});assert.equal(await page.evaluate(()=>!!m.renderer.pixi),renderer==='pixi','no fallback renderer');}
 report.environment.graphics=await Promise.all(pages.map(page=>page.evaluate(()=>{const r=m.renderer,gl=r.app?.renderer?.gl,e=gl?.getExtension('WEBGL_debug_renderer_info');return {size:[r.canvas.width,r.canvas.height],renderer:e&&gl.getParameter(e.UNMASKED_RENDERER_WEBGL),attributes:gl?.getContextAttributes()};})));
 async function ticks(n){for(let i=0;i<n;i++){
  batchFixture(h.room,()=>stepWorld(w));if(i%3!==2&&i!==n-1)continue;h.publish();await delay(55);
  // Identical to the existing exact-contact identity harness. Do not consume
  // an entire short cue before this explicitly stepped fixture has drawn it.
  await Promise.all(pages.map(page=>page.waitForFunction(t=>m.timeline.samples.at(-1)?.state.serverTick>=t&&signatureObserved.frames.some(f=>f.sourceTick>=t),g.frame)));
 }}
 async function reset(scene,kind){
  R.clearWorld(g,'identity359');g.projectiles=[];g.zones=[];g.smokes=[];g.walls=[];w.brFarm.dispose(g);g.finalPhaseTriggered=true;w.actionPending.clear();w.inputPending.clear();
  for(const [i,p]of ps.entries()){
   const a=w.EMOJI_DB.find(a=>a.id===scene.id),id=p.remoteId,life=p.lifeSeq+1;
   Object.assign(p,new w.Participant(i+1,'Synthetic '+i,a,v(1200+i*(kind==='attack'?100:scene.distance)),0),{remoteId:id,sessionId:id,lifeSeq:life,abilityId:a.id,abilityIndex:w.EMOJI_DB.indexOf(a),humanControlled:true,connected:true,applyPlayerInput:w.brApplyPlayerInput,aimProfileKey:null,rw:null,cooldown:0,basicCooldown:0,spawnProtectionUntilFrame:0,hp:10000,maxHp:10000});
   w.brInitRun(p);w.session.inputs[id]={};
  }
  g.rebuildSpatialGrid();h.staticState();await ticks(6);
  for(const page of pages)await page.evaluate(async({key,id})=>{await signatureCaptureQueue.drain();const o=signatureObserved;o.events=[];o.draws=[];o.contacts=[];o.frames=[];o.accepted=[];o.captures=[];o.captureErrors=[];o.effectTrace=[];o.caseKey=key;o.captureActor=id;o.captureBins=[];o.capturePending=null;},{key:scene.id+'-'+kind,id:ps[0].remoteId});
 }
 async function saveEvidence(key,data){
  for(const [role,row]of data.entries())for(const [i,c]of row.captures.entries()){
   const file=`${key}-${['attacker','opponent','host'][role]}-${i}.png`;fs.writeFileSync(dir+'/'+file,Buffer.from(c.png.split(',')[1],'base64'));c.file=file;delete c.png;
  }
 }
 for(const scene of scenes)for(const kind of ['attack','skill']){
  await reset(scene,kind);const [a,b]=ps,tick=g.frame,hp=b.hp,heldCast=kind==='skill'&&scene.id==='emoji-152'&&R.defs[scene.id]?.skill?.holdMode==='channel',nonDamaging=scene.nonDamaging&&!heldCast;
  await h.student.waitForFunction(k=>m.controls.state(k).canFire,kind);if(heldCast){const button=await h.student.locator('#br-skill').boundingBox();await h.student.mouse.move(button.x+button.width/2,button.y+button.height/2);await h.student.mouse.down();}else await h.student.locator('#br-'+kind).tap();
  const seq=await h.student.evaluate(k=>m.controls.actions[k],kind);
  for(let i=0;i<80&&!w.actionPending.get(a.remoteId)?.length;i++)await delay(10);
  assert.ok(w.actionPending.get(a.remoteId)?.length,'one browser release reaches server');
  if(heldCast){await ticks(scene.ticks-3);await h.student.mouse.up();for(let i=0;i<80&&!w.actionPending.get(a.remoteId)?.some(c=>c.skillPhase==='RELEASE');i++)await delay(10);assert.ok(w.actionPending.get(a.remoteId)?.some(c=>c.skillPhase==='RELEASE'),'real held skill release reaches authority');await ticks(3);assert.equal(a.rw.held360,null,'channel ends on release');assert.equal(b.stunned,0,'v36 channel has no stun');}else await ticks(kind==='attack'?42:scene.ticks);
  assert.equal(a[kind==='attack'?'firedAttackSeq':'firedSkillSeq'],seq,'authority executes exact submitted sequence');
  const data=await Promise.all(pages.map(p=>p.evaluate(async()=>{await signatureCaptureQueue.drain();return signatureObserved;})));
  await saveEvidence(scene.id+'-'+kind,data);
  const rows=data.map((r,role)=>{
   assert.deepEqual(r.captureErrors,[],'actual frame encoding succeeds');
   assert.ok(r.contacts.every(c=>!c.painted||c.submittedAt>=c.at),scene.id+' contacts reach the completed render role'+role);
   for(const d of r.draws){
    assert.ok(d.submittedAt>=d.at,scene.id+' body reaches completed render role'+role);
    if(renderer==='pixi')assert.ok(d.surface?.visible&&d.surface.renderable&&d.surface.alpha>0&&d.surface.transform.every(Number.isFinite),scene.id+' visible finite Pixi body role'+role);
   }
   const draws=r.draws.filter(d=>d.id===a.remoteId&&d.life===a.lifeSeq&&d.channel==='active'&&d.seq===seq&&d.kind===kind);
   assert.ok(draws.some(d=>Math.abs(d.squash)+Math.abs(d.angle)+Math.hypot(d.dxCss,d.dyCss)>1e-5),`${scene.id} ${kind}: real body output role${role}`);
   // Native dash/channel launches use the existing authoritative snapshot
   // shot route (AttackPoses.snapshot), not a separate net.event dispatch.
   // Require the same life, kind, sequence and post-input start tick there.
   const launch=signatureLaunchEvidence(r,{id:a.remoteId,life:a.lifeSeq,kind,seq,tick});
   assert.ok(launch,`${scene.id} ${kind}: exact authority event/snapshot role${role}`);
   if(label!=='baseline')assert.ok(draws.every(d=>d.signatureId===scene.id&&d.signatureKind===kind),`${scene.id} ${kind}: correct signature applied on actual drawing path`);
   for(const d of r.draws){assert.ok(Number.isFinite(d.dxCss+d.dyCss+d.angle+d.squash));assert.ok(Math.abs(d.angle)<=.4);assert.ok(Math.abs(d.squash)<=.4);}
   const hits=r.events.filter(e=>e.type==='FX'&&e.data.kind==='hit'&&e.data.geometry?.confirmed&&e.data.targetId===b.remoteId&&e.data.geometry?.targetLife===b.lifeSeq&&e.data.amount>0&&!e.data.geometry.periodic);
   const hurt=r.draws.filter(d=>d.id===b.remoteId&&d.life===b.lifeSeq&&d.hurt);
   if(kind==='attack'){assert.ok(hits.length,'actual non-periodic basic hit event');assert.ok(hurt.length,'confirmed basic victim body on all3 surfaces');assert.ok(r.contacts.some(c=>c.painted===true&&c.alpha>0&&c.life===a.lifeSeq&&c.targetLife===b.lifeSeq&&!c.periodic),'confirmed contact actually painted');if(label!=='baseline')assert.ok(r.contacts.some(c=>c.painted===true&&c.alpha>0&&c.life===a.lifeSeq&&c.targetLife===b.lifeSeq&&c.signatureId===scene.id&&c.signatureKind==='attack'),'correct signature contact on actual painting path');}
   if(kind==='skill'&&!nonDamaging){
    if(scene.id==='emoji-006'||heldCast){
     assert.ok(r.events.some(e=>e.type==='FX'&&e.data.kind==='hit'&&e.data.targetId===b.remoteId&&e.data.geometry?.periodic&&e.data.amount>0),heldCast?'real channel pulse damage':'real periodic orbit damage before its finisher');
     assert.equal(hurt.length,0,'periodic hits do not repeatedly shake the whole body');
    }else{
     assert.ok(hits.length,`${scene.id}: real non-periodic skill hit`);assert.ok(hurt.length,`${scene.id}: skill victim body on all3 surfaces`);
     assert.ok(r.contacts.some(c=>c.painted===true&&c.alpha>0&&c.life===a.lifeSeq&&c.targetLife===b.lifeSeq&&!c.periodic),`${scene.id}: real skill contact painted`);
     if(label!=='baseline')assert.ok(r.contacts.some(c=>c.painted===true&&c.alpha>0&&c.life===a.lifeSeq&&c.targetLife===b.lifeSeq&&!c.periodic&&c.signatureId===scene.id&&c.signatureKind==='skill'),`${scene.id}: correct skill contact profile on actual paint`);
    }
   }
   if(kind==='skill'&&nonDamaging){assert.equal(hits.length,0,'non-damaging utility never invents HP hurt');assert.equal(hurt.length,0);}
   return {role,launch,draws,contacts:r.contacts,accepted:r.accepted,effectTrace:r.effectTrace,
    confirmedHits:hits.map(e=>({tick:e.serverTick,receivedAt:e.receivedAt,amount:e.data.amount,absorbed:e.data.geometry.absorbed,style:e.data.style,life:e.data.geometry.lifeSeq,targetLife:e.data.geometry.targetLife})),hurt,received:r.events.length,frames:r.frames.length,captures:r.captures,scheduling:r.scheduling,longTasks:r.longTasks,shots:r.frames.flatMap(f=>f.shots).filter(s=>s.owner===a.remoteId).slice(0,150)};
  });
  if(kind==='attack')assert.ok(b.hp<hp,'basic attack really damages victim');
  if(kind==='skill'&&!nonDamaging)assert.ok(b.hp<hp,`${scene.id}: real skill damage`);
  if(kind==='skill'&&nonDamaging){assert.equal(b.hp,hp);assert.ok(b.stunned>0,'real spotlight CC persists; no fake damage');}
  if(kind==='skill'&&scene.id==='emoji-023')assert.ok(rows.every(r=>r.shots.length||r.confirmedHits.length),'real fired sniper projectile/contact evidence');
  report.rows.push({id:scene.id,name:scene.name,kind,status:'PASS',seq,life:a.lifeSeq,serverTicks:g.frame-tick,actualDamage:hp-b.hp,stun:b.stunned,screens:rows});
 }
 await h.command('END');await h.command('REMATCH');
 report.rematch=[];for(const page of pages){await page.waitForFunction(()=>m.ui.room.phase==='LOBBY'&&!m.renderer.enabled);const resources=await page.evaluate(()=>({poses:['active','hurts','walls','contacts','fired','hurtLedger','wallLedger','contactLedger','outputs'].reduce((n,k)=>n+(m.renderer.poses[k]?.size||0),0),sprites:m.renderer.sprites.size,textures:m.renderer.textures.size,effects:m.timeline.effects.length,samples:m.timeline.samples.length,pool:m.renderer.transientSprites.free.length}));assert.ok(Object.values(resources).every(n=>n===0),JSON.stringify(resources));report.rematch.push(resources);}
 assert.deepEqual(h.errors,[]);assert.equal(report.rows.length,scenes.length*2);report.status='PASS';
}catch(error){report.error=error.stack;report.authority=authority();report.failedViews=await Promise.all(pages.map(p=>p.evaluate(()=>({events:signatureObserved.events.slice(-30),draws:signatureObserved.draws.slice(-30),accepted:signatureObserved.accepted.slice(-20),contacts:signatureObserved.contacts,captureErrors:signatureObserved.captureErrors,effectTrace:signatureObserved.effectTrace,frames:signatureObserved.frames.slice(-20),scheduling:signatureObserved.scheduling,longTasks:signatureObserved.longTasks})).catch(()=>null)));process.exitCode=1;}
finally{
 report.functionalStatus=report.status;report.errors=h.errors;
 const videos=pages.flatMap((page,role)=>page.video()?[{role:['attacker','opponent','host'][role],video:page.video()}]:[]);
 report.videos=videos.map(v=>'video/'+v.role+'.webm');report.mediaErrors=await finalizeSignatureMedia(h.contexts,videos.map(v=>({...v,path:dir+'/video/'+v.role+'.webm'})),()=>h.close());
 report.mediaStatus=report.mediaErrors.length?'INFRA_FAILURE':'PASS';if(report.mediaErrors.length){if(report.status==='PASS')report.status='INFRA_FAILURE';process.exitCode=1;}
 report.ms=performance.now()-started;fs.writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify({status:report.status,rows:report.rows.length,ms:report.ms,dir}));
}
