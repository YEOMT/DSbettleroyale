// Three independent render surfaces, actual student key presses, uninterrupted 60/20 Hz authority.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {installDeliveryProbe} from './delivery-probe.mjs';
import {auditHarness,delay} from '../fidelity-v33-2/harness.mjs';
const renderer=process.argv[2]||'canvas',viewport={width:800,height:520},started=Date.now();
const pixiRole=process.env.COMBAT_PIXI_ROLE||'',roles=['attacker','opponent','host'];
if(pixiRole&&(renderer!=='pixi'||!roles.includes(pixiRole)))throw Error('INVALID_PIXI_ROLE');
// Default/local execution still renders all three roles with the same engine.
// CI partitions Pixi roles to avoid three software WebGL surfaces contending
// for one GPU process. Every run retains all three real clients/assertions.
const modeFor=role=>pixiRole&&pixiRole!==role?'canvas':renderer;
const h=await auditHarness({renderer,hostRenderer:modeFor('host'),studentRenderer:modeFor('attacker'),quality:'low',players:1,mode:'team-elim',viewport,studentContext:{hasTouch:true,isMobile:true}});
const checks=[],metrics=[],videoPages=[],serverTrace=[];
const label=process.env.COMBAT_LABEL||'candidate';
// A timeout on a disabled button must not be confused with a missed contact.
// Keep the runner, debt threshold and the original pause/exception path intact.
const pause=h.room.pause.bind(h.room);
h.room.pause=(...args)=>{
 const point={stage:'pause',tick:h.room.world?.game.frame,debt:h.room.debt,
  overloads:h.app.metrics.overloads,exception:!!args[0],heapUsed:process.memoryUsage().heapUsed};
 serverTrace.push(point);console.error('Fixture pause',JSON.stringify(point));
 return pause(...args);
};
try{
 const ctx=await h.browser.newContext({viewport,hasTouch:true,isMobile:true});h.contexts.push(ctx);await ctx.route(/dropbox/,r=>r.abort());
 const rival=await ctx.newPage();rival.on('pageerror',e=>h.errors.push(e.message));
 await rival.goto(h.url+'/?renderer='+modeFor('opponent')+'&room='+h.room.code);await rival.locator('#br-player-name').fill('Target');await rival.locator('#br-join-btn').click();await rival.locator('#br-student-wait').waitFor();
 videoPages.push(['attacker',h.student],['opponent',rival],['host',h.host]);
 await h.battle();const pages=[h.student,rival,h.host],w=h.room.world,[a,b]=h.room.students().map(m=>w.byId.get(m.id));
 for(const [alias,member]of [...h.room.members.values()].entries()){
  const peer=member.peer,send=peer.send.bind(peer),wire=peer.socket.send.bind(peer.socket);
  const record=(stage,e)=>{if(!e||!['FX','SHOT_SPAWN','SHOT_TURN'].includes(e.type))return;serverTrace.push({stage,alias,wall:Date.now(),tick:e.serverTick,type:e.type,eventId:e.eventId,source:e.data?.sourceId,target:e.data?.targetId,contact:e.data?.kind==='hit'&&e.data?.geometry?.confirmed,kind:e.data?.geometry?.kind,seq:e.data?.geometry?.seq||e.data?.actionSeq,life:e.data?.geometry?.lifeSeq||e.data?.life,targetLife:e.data?.geometry?.targetLife});if(serverTrace.length>256)serverTrace.shift();};
  peer.send=(type,payload,...rest)=>{if(type==='EVENT')record('enqueue',payload);return send(type,payload,...rest);};
  peer.socket.send=(data,...rest)=>{try{const packet=JSON.parse(data.toString());for(const message of packet.type==='EVENT_BATCH'?packet.payload.messages:[packet])if(message.type==='EVENT')record('wire',message.payload);}catch{}return wire(data,...rest);};
 }
 const steps=[],step=w.brMoveBasicStep;w.brMoveBasicStep=(pos,aim,distance,...rest)=>{
  const x=pos.x,y=pos.y,end=step(pos,aim,distance,...rest);steps.push({requested:distance,actual:Math.hypot(end.x-x,end.y-y)});return end;
 };
 w.brFarm.dispose(w.game);w.game.walls=[];w.game.smokes=[];h.staticState();
 for(const page of pages){
  if(process.env.COMBAT_CLOSURE_LAG==='1'){const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:6});}
  await page.evaluate(async injected=>{
   window.m=await import('/src/main.js');window.closureTrace=[];window.closureWire={received:0,lastAt:0,delayed:injected};if(injected){const receive=m.net.receive.bind(m.net);let due=0;const gaps=[25,110,40,160];m.net.receive=message=>{const now=performance.now();due=Math.max(due+1,now+gaps[closureWire.received++%gaps.length]);setTimeout(()=>{closureWire.lastAt=performance.now();receive(message);},due-now);};}const r=m.renderer,body=r.actorBody.bind(r),image=r.image.bind(r);
   const objects=()=>[...r.sprites.values(),...r.textures.values()];let previous=new Set(objects());window.objectCounts={created:0,removed:0};
   window.drawMs=[];window.bodyPeak={};const draw=r.draw.bind(r);r.draw=(view,now)=>{const start=performance.now();window.closureClipRecord?.('view',{renderTick:view.renderTick,effects:view.effects.filter(e=>e.kind==='hit').slice(-12).map(e=>({tick:e.tick,receivedAt:e.receivedAt,displayTick:e.displayTick,life:e.geometry?.lifeSeq,targetLife:e.geometry?.targetLife}))});draw(view,now);drawMs.push(performance.now()-start);if(drawMs.length>1800)drawMs.shift();const next=new Set(objects());for(const o of next)if(!previous.has(o))objectCounts.created++;for(const o of previous)if(!next.has(o))objectCounts.removed++;previous=next;};
   window.contactDraws=[];window.sfxCalls=[];const attack=r.paint.brPaintAttack,fx=m.audio.controller.sfx;m.audio.controller.sfx=(kind,level)=>{sfxCalls.push({kind,level,tick:m.timeline.samples.at(-1)?.state.serverTick});if(sfxCalls.length>80)sfxCalls.shift();return fx(kind,level);};r.paint.brPaintAttack=(p,row,...args)=>{const out=attack(p,row,...args);if(row[1]==='hit')window.closureClipRecord?.('paint-hit',{painted:!!out,life:row[13]?.lifeSeq,targetLife:row[13]?.targetLife,confirmed:!!row[13]?.confirmed});if(out&&row[1]==='hit'&&row[13]?.confirmed){const effect=m.timeline.effects.find(e=>e.geometry===row[13]);contactDraws.push({eventId:effect?.id,source:effect?.sourceId,target:effect?.targetId,tick:effect?.tick,receivedAt:effect?.receivedAt,waitingAt:effect?.waitingAt,displayAt:effect?.firstVisibleAt,paintedAt:performance.now(),renderTick:m.timeline.renderTick,x:row[2],y:row[3],level:row[12],life:row[13].lifeSeq,targetLife:row[13].targetLife,cast:row[13].castId});if(contactDraws.length>80)contactDraws.shift();}return out;};
   window.bodyDraws=[];window.castEvents=[];window.poseSamples=[];let current=null;
   const channels=['active','hurts','walls'];
   const update=r.poses.update.bind(r.poses);r.poses.update=(...args)=>{const [map,actor,z,tick,now]=args,before=map.get(actor.id),shown=before?.shownAt,out=update(...args);if(before&&(before.life!==actor.lifeSeq||shown==null&&before.shownAt!=null||!map.has(actor.id))){closureTrace.push({kind:'sample',at:now,tick,eventTick:before.tick,id:actor.id,actorLife:actor.lifeSeq,poseLife:before.life,family:before.family,age:now-before.born,shown:before.shownAt??null,kept:map.has(actor.id),output:!!out});if(closureTrace.length>128)closureTrace.shift();}return out;};
   const accept=r.poses.accept.bind(r.poses);r.poses.accept=(e,actors,now)=>{accept(e,actors,now);if(['SHOT_SPAWN','FX'].includes(e.type))castEvents.push([e.type,e.data.kind,e.data.geometry?.seq,e.data.actionSeq,e.serverTick,channels.flatMap(k=>[...(r.poses[k]?.values()||[])].map(s=>[s.family,s.tick,s.id])),{wall:Date.now(),receivedAt:performance.now(),authorityTick:m.timeline.samples.at(-1)?.state.serverTick}]);if(castEvents.length>32)castEvents.shift();};
   // Forward host LOD and every future argument. Observer wrappers must not
   // change the production transform or hide v35.6's independent hurt channel.
   const sample=r.poses.sample.bind(r.poses);r.poses.sample=(...args)=>{const [a,z,t,n,rm]=args,out=sample(...args);for(const key of channels){const s=r.poses[key]?.get(a.id);if(s){poseSamples.push([s.family,a.lifeSeq,s.life,s.tick,t,Math.round(n-s.born),rm,!!out]);if(poseSamples.length>24)poseSamples.shift();}}return out;};
   r.actorBody=(src,actor,...args)=>{current=actor;try{return body(src,actor,...args);}finally{current=null;}};
   r.image=(...args)=>{
    image(...args);const [src,x,y,radius,key,angle,alpha,squash,axis]=args;
    if(!current||(!angle&&!squash))return;
    for(const channel of channels){
     const pose=r.poses[channel]?.get(current.id);
     if(!pose||pose.shownAt==null||channel==='hurts'&&!axis?.hurt&&!axis?.reflection||channel==='walls'&&!axis?.wall)continue;
     const z=r.cameraPose?.zoom||1,key=pose.family;bodyPeak[key]=Math.max(bodyPeak[key]||0,Math.hypot(x-current.x,y-current.y)*z);
     if(!bodyDraws.some(row=>row.id===pose.id&&row.life===pose.life&&row.kind===pose.kind&&row.family===pose.family&&row.seq===pose.seq&&row.tick===pose.tick)){
      bodyDraws.push({tick:pose.tick,eventId:pose.eventId,id:pose.id,life:pose.life,kind:pose.kind,family:pose.family,seq:pose.seq,channel,dx:x-current.x,dy:y-current.y,angle,squash,axisX:axis?.axisX,axisY:axis?.axisY});
     }
    }
   };
  },process.env.COMBAT_CLOSURE_LAG==='1');
  if(process.env.COMBAT_CLOSURE_DIAGNOSTICS==='1'){
   await installDeliveryProbe(page);
   await page.evaluate(()=>{
    const turn=m.renderer.frameTurn;window.turnTrace=[];window.closureClips=[];
    // Freeze bounded event-centred evidence so the assertion's unchanged wait
    // cannot evict the relevant task/frame turns. No timers or production edits.
    window.closureClipRecord=(kind,row={})=>{const e={kind,at:performance.now(),...row};for(const clip of closureClips)if(e.at>=clip.at&&e.at<=clip.until&&clip.observed.length<600)clip.observed.push(e);};
    const retain=(array,key)=>{const push=array.push;array.push=function(...rows){for(const e of rows)for(const clip of closureClips)if(e.at+(key==='longTasks'?(e.ms||0):0)>=clip.at&&e.at<=clip.until&&clip[key].length<600)clip[key].push({...e});return push.apply(this,rows);};};
    retain(turnTrace,'turn');retain(deliveryObserved.events,'delivery');retain(deliveryObserved.longTasks,'longTasks');
    if(turn)for(const key of ['request','deliver']){const fn=turn[key];turn[key]=function(...args){turnTrace.push({kind:key,at:performance.now(),pending:this.pending,ticket:args[0]});if(turnTrace.length>256)turnTrace.shift();return fn.apply(this,args);};}
    const accept=m.renderer.poses.accept.bind(m.renderer.poses);m.renderer.poses.accept=(e,...args)=>{
     if(e.type==='FX'&&(e.data?.geometry?.confirmed||e.data?.geometry?.seq)){
      const at=performance.now();
      closureClips.push({at,until:at+1000,event:{tick:e.serverTick,kind:e.data.kind,seq:e.data.geometry?.seq,life:e.data.geometry?.lifeSeq,targetLife:e.data.geometry?.targetLife},turn:turnTrace.slice(-12).map(t=>({...t})),delivery:deliveryObserved.events.filter(t=>t.at>=at-200).slice(-40).map(t=>({...t})),longTasks:deliveryObserved.longTasks.filter(t=>t.at+t.ms>=at-200).slice(-20).map(t=>({...t})),observed:[]});
      if(closureClips.length>6)closureClips.shift();
     }
     return accept(e,...args);
    };
   });
  }
 }
 for(const [i,page] of pages.entries())assert.equal(await page.evaluate(()=>!!m.renderer.pixi),modeFor(roles[i])==='pixi','actual renderer for '+roles[i]);
 const toggle=h.host.locator('#br-focus-toggle');await toggle.click();assert.match(await toggle.textContent(),/전투 집중/);await toggle.click();assert.match(await toggle.textContent(),/전체 관전/);
 h.room.fixtureFrozen=false;await delay(500);
 for(const [abilityId,kind,family] of [['emoji-013','attack','slash'],['emoji-025','attack','heavy'],['emoji-023','skill','recoil'],['emoji-003','skill','burst'],['emoji-024','skill','orbit'],['emoji-010','skill','field'],...(process.env.COMBAT_CONTROLS353?[['emoji-025','skill','heavy'],['emoji-006','skill','travel'],['emoji-131','skill','burst'],['emoji-147','skill','travel'],['emoji-153','skill','field']]:[])]){
  if(process.env.COMBAT_FEEL_IDS&&!process.env.COMBAT_FEEL_IDS.split(',').includes(abilityId))continue;
  w.BRRework.clearWorld(w.game,'next-case');w.game.projectiles.length=0;w.game.zones.length=0;
  for(const [i,p] of [a,b].entries()){
   const id=p.remoteId,life=p.lifeSeq+1,team=p.team,ability=w.EMOJI_DB.find(q=>q.id===(i?'emoji-001':abilityId));
   const fresh=new w.Participant(i+1,'Actor '+i,ability,new w.Vec2(400+i*(kind==='attack'?95:260),220),team);
   Object.assign(p,fresh,{remoteId:id,sessionId:id,lifeSeq:life,team,alive:true,humanControlled:true,connected:true,abilityId:ability.id,abilityIndex:w.EMOJI_DB.indexOf(ability),spawnProtectionUntilFrame:0,applyPlayerInput:w.brApplyPlayerInput,basicCooldown:0,cooldown:0,aimProfileKey:null,rw:null});
   w.brInitRun(p);w.session.inputs[id]={};w.actionPending.delete(id);w.inputPending.delete(id);
  }
  const life=a.lifeSeq,tick=w.game.frame;h.publish();
  for(const page of pages)await page.waitForFunction(({id,life})=>m.timeline.samples.at(-1)?.state.actors.some(p=>p.id===id&&p.lifeSeq===life),{id:a.remoteId,life});
  const contacts=[];const stepStart=steps.length,hp=b.hp;const pendingTrace=[];const oldSpawn=w.entitySpawn;w.entitySpawn=e=>{if(pendingTrace.length<40)pendingTrace.push({kind:e.kind,start:e.start,actionSeq:e.ctx.actionSeq,ownerLife:e.ctx.ownerLifeSeq});oldSpawn?.(e);};const inputState=await h.student.evaluate(()=>({ability:m.timeline.predicted.abilityId,life:m.timeline.predicted.lifeSeq,recast:!!m.timeline.predicted.rw?.recast,profile:m.timeline.predicted.aimProfiles.skill.spec}));await h.student.locator('#br-'+kind).tap();
  const seq=await h.student.evaluate(k=>m.controls.actions[k],kind);
  for(const [role,page] of pages.entries()){
   try{
    await page.waitForFunction(({id,life,seq,family})=>bodyDraws.some(row=>row.id===id&&row.life===life&&row.seq===seq&&row.family===family),{id:a.remoteId,life,seq,family},{timeout:7000});
    if(kind==='attack'){
     const hit={source:a.remoteId,target:b.remoteId,life,targetLife:b.lifeSeq,tick};
     await page.waitForFunction(h=>bodyDraws.some(r=>r.id===h.target&&r.life===h.targetLife&&r.family==='hit'&&r.tick>=h.tick),hit,{timeout:3500});
     const mark=await page.waitForFunction(h=>contactDraws.find(d=>d.eventId&&d.source===h.source&&d.target===h.target&&
      d.life===h.life&&d.targetLife===h.targetLife&&d.tick>=h.tick&&
      bodyDraws.some(r=>r.id===d.target&&r.life===d.targetLife&&r.family==='hit'&&r.tick===d.tick&&(!r.eventId||r.eventId===d.eventId))),hit);
     const painted=await mark.jsonValue();await mark.dispose();
     assert.ok(serverTrace.some(e=>e.contact&&e.eventId===painted.eventId&&e.tick===painted.tick&&e.source===hit.source&&e.target===hit.target),'current server contact');
     contacts.push({role:roles[role],...painted});
    }
   }catch(error){
    throw Error(JSON.stringify({abilityId,kind,family,role,seq,life,inputState,spawn:pendingTrace,active:w.game.rw.entities.map(e=>({kind:e.kind,dead:e.dead,reason:e.reason})),lastCast:a.rw?.lastCast&&{id:a.rw.lastCast.abilityId,seq:a.rw.lastCast.actionSeq},position:{x:a.pos.x,y:a.pos.y},step:w.game.frame-tick,fired:[a.firedAttackSeq,a.firedSkillSeq],draws:await page.evaluate(()=>({contacts:contactDraws.slice(-4),draws:bodyDraws.slice(-6),events:castEvents,samples:poseSamples})),events:w.game.studentFx.slice(-5).map(e=>[e.type,e.geometry?.kind,e.geometry?.seq]),fault:h.room.lastFault}),{cause:error});
   }
  }
  assert.equal(a[kind==='attack'?'firedAttackSeq':'firedSkillSeq'],seq);
  if(family==='recoil')assert.ok(w.game.frame-tick>=24,'sniper recoil must wait for the projectile, past its windup');
  if(kind==='attack'){assert.ok(b.hp<hp,'confirmed damage');const distance=w.brBasicStepDistance(a.ability,a.run.mods,w.brCooldownRate(a,'attack'));assert.equal(steps.length,stepStart+1);assert.ok(Math.abs(steps.at(-1).actual-distance)<.1,JSON.stringify({distance,observed:steps.at(-1)}));}
  w.entitySpawn=oldSpawn;await delay(180);
  checks.push({abilityId,family,seq,damage:hp-b.hp,contacts,step:steps.length>stepStart?steps.at(-1):null,advancedTicks:w.game.frame-tick,screens:3});
 }
 for(const [role,page] of pages.entries())metrics.push(await page.evaluate(role=>{const stats=a=>{const b=a.slice().sort((a,b)=>a-b);return {n:b.length,p50:b[Math.floor(b.length*.5)]||0,p95:b[Math.floor(b.length*.95)]||0,p99:b[Math.floor(b.length*.99)]||0,over33:b.filter(x=>x>33.3).length};};return {role,draw:stats(drawMs),raf:stats(m.renderer.frameTimes),bodyPeak,sfxCalls,contactDraws:contactDraws.length};},role));
 await h.command('END');await h.command('REMATCH');await h.student.locator('#br-student-wait').waitFor();
 await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');await h.command('START_BATTLE');await h.student.waitForFunction(()=>m.timeline.samples.at(-1)?.state.serverTick>3);
 await h.command('END');await h.command('REMATCH');await h.student.locator('#br-student-wait').waitFor();
 // Each socket independently receives the rematch. The first student's lobby
 // cannot establish that the rival and teacher have left the old battle yet.
 await Promise.all(pages.map(page=>page.waitForFunction(matchId=>m.ui.room?.matchId===matchId&&m.ui.room.phase==='LOBBY'&&!m.renderer.enabled,h.room.matchId)));
 const resources=await Promise.all(pages.map(page=>page.evaluate(()=>({...objectCounts,retained:m.renderer.sprites.size+m.renderer.textures.size,poses:['active','hurts','walls','contacts','fired','hurtLedger','wallLedger','contactLedger','outputs'].reduce((n,k)=>n+(m.renderer.poses[k]?.size||0),0),contacts:m.renderer.poses.contacts?.size||0}))));
 for(const row of resources){assert.equal(row.retained,0,JSON.stringify(resources));assert.equal(row.poses,0);assert.equal(row.contacts,0);}
 checks.push({afterTwoRematches:resources});
 assert.deepEqual(h.errors,[]);console.log(checks);
}finally{fs.mkdirSync('artifacts/combat',{recursive:true});fs.writeFileSync('artifacts/combat/feel-'+renderer+'-'+label+(pixiRole?'-'+pixiRole:'')+'.json',JSON.stringify({serverTrace,closureTrace:await Promise.all(videoPages.map(async([role,page])=>({role,...await page.evaluate(()=>({wire:window.closureWire,turn:window.turnTrace,clips:window.closureClips,delivery:window.deliveryObserved,poses:window.closureTrace,contacts:window.contactDraws,draws:window.bodyDraws,events:window.castEvents})).catch(()=>({unavailable:true}))}))),ms:Date.now()-started,pixiRole:pixiRole||'all',renderers:roles.map(modeFor),checks,metrics},null,2));if(process.env.COMBAT_VIDEO_DIR){const saves=videoPages.filter(([,page])=>page.video()).map(([role,page])=>page.video().saveAs(process.env.COMBAT_VIDEO_DIR+'/'+role+'.webm'));await Promise.all(h.contexts.map(c=>c.close()));await Promise.all(saves);}await h.close();}
