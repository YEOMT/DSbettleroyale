import assert from 'node:assert/strict';import fs from 'node:fs';import {openFidelity,delay} from '../fidelity/harness.mjs';import {stepWorld} from '../../packages/engine/src/index.js';import {manifest} from '../../packages/content/src/manifest.js';import {openBaseline} from '../../tools/baseline/browser.mjs';
import {selectCases} from './selection.mjs';
import {selectCharacters} from '../../tools/ci/characters.mjs';
import {inputReceipts} from './input-receipts.mjs';
const started=Date.now(),roster=selectCharacters(manifest.roster,process.env.FIDELITY_CHARACTERS);
const renderers=selectCases(['canvas','pixi'],process.argv[2],'RENDERER'),qualities=selectCases(['low','balanced','high'],process.argv[3],'QUALITY');
if(process.argv.length>4)throw Error('UNEXPECTED_ARGUMENT');
fs.mkdirSync('artifacts/fidelity-v33-2',{recursive:true});const report=[];
for(const renderer of renderers)for(const quality of qualities){
 const h=await openFidelity({renderer}),ref=await openBaseline(),receipts=inputReceipts(h.room);try{const w=h.room.world;h.room.fixtureFrozen=true;h.room.config.graphicsPreset=quality;h.app.manager.changed(h.room);w.game.smokes=[];w.game.walls=[];w.game.zones=[];w.brFarm.dispose(w.game);
 // Physics and input leases are manually clocked below. A later UI refresh
 // legitimately re-enables controls, so enabled=false alone cannot stop its
 // wall-clock producer competing with this fixture's exact held intentions.
 for(const page of h.pages)await page.evaluate(async()=>{const a=fidelity.app;clearInterval(a.controls.timer);a.controls.neutral(false);a.controls.enabled=false;a.renderer.enabled=false;fidelity.matrix=[];fidelity.castEvents=[];a.net.addEventListener('event',e=>fidelity.castEvents.push(e.detail));});
 for(const ability of roster){
  w.BRRework.clearWorld(w.game,'matrix');w.game.projectiles=[];w.game.retiredShots=[];w.game.zones=[];w.actionPending.clear();w.inputPending.clear();w.brFarm.dispose(w.game);
  for(const [i,p]of h.players.entries()){const id=p.remoteId,life=p.lifeSeq+1,team=p.team,a=w.EMOJI_DB.find(a=>a.id===ability.id),fresh=new w.Participant(i+1,'Matrix'+i,a,new w.Vec2(i?260:0,0),team);Object.assign(p,fresh,{remoteId:id,sessionId:id,lifeSeq:life,team,alive:true,connected:true,humanControlled:true,spawnProtectionUntilFrame:0,applyPlayerInput:w.brApplyPlayerInput,basicCooldown:0,cooldown:0,lastAimDir:new w.Vec2(1,0),abilityId:a.id,abilityIndex:w.EMOJI_DB.indexOf(a)});w.brInitRun(p);p.aimProfileKey=null;p.rw=null;w.session.inputs[id]={};}
  h.staticState();h.publish();for(const [i,page]of h.pages.entries())await page.waitForFunction(life=>fidelity.app.net.lifeSeq===life&&fidelity.app.timeline.predicted?.lifeSeq===life,h.players[i].lifeSeq);for(const page of h.pages)await page.evaluate(()=>{const a=fidelity.app;a.timeline.effects=[];a.timeline.spawns.clear();a.timeline.terminals.clear();a.renderer.reset();fidelity.matrix=[];fidelity.castEvents=[];});
  for(const [kind,ticks]of [['attack',30],['skill',150]]){
   const held=kind==='skill'&&!!w.BRRework.defs[ability.id]?.skill?.holdMode;
   // This matrix already sends real WebSocket intentions while physics is
   // manually stepped. Held skills also need the normal input lease, otherwise
   // accelerating 150 ticks without input correctly trips the 250ms watchdog.
   let pendingLeases=[];
   async function lease(skillHeld){pendingLeases=[];for(const [i,page]of h.pages.entries()){
    const expected=await page.evaluate(({i,skillHeld})=>{const a=fidelity.app,c=a.controls,command={seq:++c.seq,clientTick:++c.clientTick,move:{x:0,y:0},aim:{x:i?-1:1,y:0},skillHeld};a.net.send('INPUT_BATCH',{commands:[command]});return {playerId:a.net.session.playerId,lifeSeq:a.net.lifeSeq,connectionEpoch:a.net.scope.connectionEpoch,matchId:a.net.scope.matchId,seq:command.seq,clientTick:command.clientTick,skillHeld,move:command.move,aim:command.aim};},{i,skillHeld});
    for(let n=0;n<40&&!receipts.receivedExact(expected);n++)await delay(10);
    receipts.assertPending(expected);pendingLeases.push(expected);
   }}
   for(const p of h.players){p.basicCooldown=0;p.cooldown=0;p.stunned=0;}
   h.publish();for(const [i,page]of h.pages.entries())await page.waitForFunction(life=>fidelity.app.net.lifeSeq===life,h.players[i].lifeSeq);
   for(const [i,page]of h.pages.entries()){const r=await page.evaluate(async({kind,i,held})=>{const a=fidelity.app;return a.net.command('ACTION',{kind,seq:++a.controls.actions[kind],aim:{x:i?-1:1,y:0},aimPower:1,...(held?{skillPhase:'PRESS'}:{})});},{kind,i,held});assert.equal(r.accepted,true,ability.id+' '+kind+' accepted');}
   for(let tick=0;tick<ticks;tick++){
    if(held&&tick<120&&tick%6===0)await lease(true);
    if(held&&tick===120){await lease(false);for(const [i,page]of h.pages.entries()){const r=await page.evaluate(i=>{const a=fidelity.app;return a.net.command('ACTION',{kind:'skill',seq:++a.controls.actions.skill,skillPhase:'RELEASE',aim:{x:i?-1:1,y:0},aimPower:1});},i);assert.equal(r.accepted,true,ability.id+' release accepted');}}
    for(const p of h.players){p.hp=p.maxHp;p.stunned=0;}stepWorld(w);for(const expected of pendingLeases)receipts.assertApplied(expected);pendingLeases=[];if(tick%15===0||tick===ticks-1){h.publish();await delay(25);for(const page of h.pages)await page.evaluate(()=>{const a=fidelity.app,v=a.timeline.frame();a.renderer.draw(v,performance.now());fidelity.matrix.push({view:structuredClone(v),pose:a.renderer.cameraPose,pixi:!!a.renderer.pixi});});}}
   if(held)for(const p of h.players){assert.ok(p.firedSkillSeq>0,ability.id+' press actually executes');assert.equal(p.rw.held360,null,ability.id+' release clears held state');}
  }
  const data=await h.pages[0].evaluate(()=>({frames:fidelity.matrix,events:fidelity.castEvents}));assert.ok(data.frames.length>=12);assert.ok(data.frames.every(f=>f.pixi===(renderer==='pixi')));assert.ok(data.frames.every(f=>f.view.actors.every(a=>Number.isFinite(a.x)&&Number.isFinite(a.y))));
  // Compare the exact RW/status painter raster on sampled authoritative data, separately from full scene appearance.
  const sample=data.frames.findLast(f=>f.view.shots.length||f.view.effects.length)||data.frames[0];const source=sample.view;
  // v35.5 explicitly replaces Pan's circular guard with a 240-degree parry.
  // Keep strict raster equality, with an independent approved reference for
  // that one shape. Every other entity/status still uses the offline original.
  if(ability.id==='emoji-092')for(const f of data.frames)for(const e of f.view.shots.filter(e=>e.kind==='guard')){assert.equal(e.shape,'cone');assert.equal(e.halfAngle,2*Math.PI/3);}
  // The offline painter takes a single clock. A WS actor may still carry
  // the left sample's status while its position interpolates towards the
  // right sample. Check both the live path and the original single-clock
  // path whenever those clocks differ (e.g. Moai's orbiting stun dots).
  const splitClock=source.actors.some(a=>Number.isFinite(a.rw?.sourceTick)&&a.rw.sourceTick<(a.statusTick??source.renderTick));
  for(const legacyClock of splitClock?[false,true]:[false]){
  const input=legacyClock?structuredClone(source):source;
  if(legacyClock)for(const a of input.actors)if(a.rw)delete a.rw.sourceTick;
  const reference=await ref.page.evaluate(({v,quality,id})=>{
   const b=__baseline;b.BRMP.roomMeta={graphicsPreset:quality};const c=document.createElement('canvas');c.width=1000;c.height=700;const ctx=c.getContext('2d');ctx.translate(300,350);const p=brCombatPainter(ctx,false),glyph=(emoji,x,y,d)=>ctx.drawImage(b.brGetEmojiSprite(emoji),x-d/2,y-d/2,d,d);
   for(const e of v.shots.filter(s=>!s.native)){
    if(id==='emoji-092'&&e.kind==='guard'){
     if(v.renderTick>=e.end)continue;const r=Math.max(1,e.radius||12),a=Math.atan2(e.dy||0,e.dx||0),half=2*Math.PI/3;
     p.arc(e.x,e.y,r,a-half,a+half,e.color||'#a5b4fc',.85,2.25);
     p.line(e.x+e.dx*r*.5,e.y+e.dy*r*.5,e.x+e.dx*r*.78,e.y+e.dy*r*.78,'#fff',.95,4.5);
    }else brPaintReworkEntities(p,[e],v.renderTick,1,glyph);
   }
   for(const a of v.actors){
    const display=a.statusTick??v.renderTick,authority=a.rw?.sourceTick;
    brPaintReworkStatus(p,a.x,a.y,a.radius,1,a.rw,authority<display?authority:display,a.maxHp);
   }
   return c.toDataURL();
  },{v:input,quality,id:ability.id});
  const current=await h.pages[0].evaluate(v=>{const r=fidelity.app.renderer,c=document.createElement('canvas');c.width=1000;c.height=700;const ctx=c.getContext('2d');ctx.translate(300,350);const p=r.paint.brCombatPainter(ctx,false);r.paint.brPaintReworkEntities(p,v.shots.filter(s=>!s.native),v.renderTick,1,(emoji,x,y,d)=>ctx.drawImage(r.paint.brGetEmojiSprite(emoji),x-d/2,y-d/2,d,d));for(const a of v.actors)r.paint.brPaintReworkStatus(p,a.x,a.y,a.radius,1,a.rw,a.statusTick??v.renderTick,a.maxHp);return c.toDataURL();},input);assert.equal(current,reference,ability.id+' original RW/status raster'+(legacyClock?' legacy clock':' live clock'));
  }
  if(quality==='balanced'&&['emoji-000','emoji-001','emoji-023','emoji-039','emoji-132','emoji-140'].includes(ability.id))await h.pages[0].screenshot({path:`artifacts/fidelity-v33-2/matrix-${renderer}-${ability.id}.png`});
  report.push({renderer,quality,id:ability.id,frames:data.frames.length,actions:['attack','skill'],effectKinds:[...new Set(data.frames.flatMap(f=>f.view.effects.map(e=>e.kind)))],shotKinds:[...new Set(data.frames.flatMap(f=>f.view.shots.map(e=>e.kind)))],serverEvents:data.events.length,rwStatusRaster:'PASS',...(ability.id==='emoji-092'?{approvedRasterDelta:'v35.5 Pan 240-degree guard; all other entities/status use original'}:{}),finitePositions:true,status:'PASS'});
 }
 assert.deepEqual(h.errors,[]);console.log('all77',renderer,quality,'PASS');
 }finally{fs.writeFileSync(`artifacts/fidelity-v33-2/input-${renderer}-${quality}.json`,JSON.stringify({received:receipts.received,applied:receipts.applied},null,2));receipts.close();fs.writeFileSync('artifacts/fidelity-v33-2/all77.json',JSON.stringify({ms:Date.now()-started,scope:roster.length+' characters x '+qualities.length+' qualities x '+renderers.length+' backend(s). Actual WS actions and renderer frames; accelerated 180 physics ticks per character, not real-time combat or pixel equality of full scenes.',renderers,qualities,characters:roster.map(a=>a.id),expectedCases:roster.length*renderers.length*qualities.length,cases:report},null,2));await h.close();await ref.browser.close();}}
assert.equal(report.length,roster.length*renderers.length*qualities.length,'all selected roster cases completed');
