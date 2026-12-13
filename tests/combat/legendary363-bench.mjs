// Usage from the candidate checkout:
// node tests/combat/legendary363-bench.mjs <checkout> baseline|candidate 20|30 [output]
// The baseline checkout must contain v36.2's own harness, client and server.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const [checkout,leg,n,out='artifacts/v363/perf']=process.argv.slice(2);
const players=Number(n),candidate=leg==='candidate';
assert.ok(['baseline','candidate'].includes(leg)&&[20,30].includes(players));
const dir=path.resolve(out,leg+'-'+n);
assert.ok(!fs.existsSync(dir),'keep earlier records');
fs.mkdirSync(dir,{recursive:true});
process.chdir(checkout);
const load=file=>import(pathToFileURL(path.resolve(file)));
const {auditHarness,delay}=await load('tests/fidelity-v33-2/harness.mjs');
const {ENGINE_REVISION,applyCommand}=await load('packages/engine/src/index.js');
const gear=candidate?await load('packages/engine/src/combat/legendary.js'):null;
assert.ok(ENGINE_REVISION.startsWith(candidate?'v36.3':'v36.2'));
const quality=players===20?'balanced':'high',viewport={width:1024,height:700};
const report={status:'FAIL',leg,players,quality,viewport,engine:ENGINE_REVISION,softwareGL:process.env.BROWSER_SOFTWARE_GL==='1',
 scope:'Local Vite / one Pixi teacher and student / other live WS receivers. Fixed seed, coordinates and direct engine intents. Empty collision field and 100k HP. Same-machine short samples; no production load.'};
const stats=a=>{
 const values=a.slice().sort((x,y)=>x-y),at=p=>values[Math.floor((a.length-1)*p)];
 return {n:a.length,mean:a.reduce((x,y)=>x+y,0)/a.length,p95:at(.95),p99:at(.99),max:values.at(-1)};
};
const sample=()=>({step:[],snapshot:[],host:[],student:[],attacks:0});
const control=sample(),overlap=sample();
const phase=t=>t>=60&&t<180?control:t>=180&&t<342?overlap:null;
let h;
try{
 h=await auditHarness({players,renderer:'pixi',quality,viewport,studentContext:{hasTouch:true}});
 const {room,host,student,app}=h,pages=[host,student];
 report.browser=h.browser.version();
 room.matchId='legendary-bench-'+players;room.round++;room.revision++;app.manager.changed(room);
 await Promise.all(pages.map(p=>p.waitForFunction(id=>auditApp.net.scope.matchId===id&&auditApp.ui.room.matchId===id,room.matchId)));
 await h.command('CONFIGURE',{mode:'solo',graphicsPreset:quality,mapIndex:0});
 await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');
 room.fixtureFrozen=true;
 const ids=['emoji-023','emoji-034','emoji-007','emoji-042','emoji-003','emoji-014'];
 room.students().forEach((p,i)=>p.draft.abilityId=ids[i%ids.length]);
 await h.command('START_BATTLE');
 const w=room.world,g=w.game,roster=g.participants;
 g.walls=[];g.smokes=[];g.finalPhaseTriggered=true;
 const anchors=[[0,0],[-430,160],[410,-140]];
 for(const [i,p]of roster.entries()){
  const theta=2*Math.PI*(i-3)/(players-3),r=i%2?770:623;
  const [x,y]=anchors[i]||[r*Math.cos(theta),r*Math.sin(theta)];
  p.pos=new w.Vec2(x,y);p.vel=new w.Vec2(0,0);
  p.hp=p.maxHp=100000;p.spawnProtectionUntilFrame=0;p.run.rng=w.brHashRandom('bench-'+i);
 }
 g.rebuildSpatialGrid();h.staticState();h.publish();
 await Promise.all(pages.map(async p=>{
  await p.waitForFunction(()=>auditApp.renderer.enabled&&auditApp.renderer.cameraPose);
  const graphics=await p.evaluate(()=>{
   const gl=auditApp.renderer.app?.renderer?.gl;
   const ext=gl?.getExtension('WEBGL_debug_renderer_info');
   return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):String(auditApp.renderer.pixi);
  });
  if(p===host)report.graphics=graphics;
  await p.evaluate(()=>{
   const r=auditApp.renderer,draw=r.draw.bind(r);
   window.bench=[];
   r.draw=(v,now)=>{
    const t=performance.now();draw(v,now);
    window.bench.push({tick:v.renderTick,now,draw:performance.now()-t,
      spheres:v.spheres?.filter(s=>r.sprites.get('sand-orb-'+s.id)?.visible).length||0,
      giant:v.actors.some(a=>a.legendary?.kind==='giant'&&a.legendary.phase==='active'&&r.sprites.get('legendary-'+a.id)?.visible)});
   };
  });
 }));
 const metrics=app.metrics;
 const issue=(p,kind,seq,aim,params={})=>applyCommand(w,{type:'ACTION',playerId:p.remoteId,
   lifeSeq:p.lifeSeq,seq,kind,aim,aimPower:1,...params});
 const step=metrics.stepCpu.add.bind(metrics.stepCpu);
 metrics.stepCpu.add=ms=>{
  step(ms);const t=g.frame,row=phase(t);
  if(!row)return;
  row.step.push(ms);
  if(t===180&&candidate)for(const [i,p]of roster.slice(0,3).entries()){
   const kind=i?'shinra':'giant';
   assert.ok(gear.giveLegendary(w,g,p,kind));
   const aim={x:-p.pos.x,y:-p.pos.y};
   const result=issue(p,'legendary',1,aim,{instanceId:p.legendary.id,distance:195});
   assert.ok(result.accepted,kind+' '+result.reason);
  }
  // Use equal commanded volume. Do not depend on GPU scheduling or key-repeat.
  if(t>=183)for(let i=3;i<roster.length;i++)if((t+i)%54===0){
   const p=roster[i],d=Math.hypot(p.pos.x,p.pos.y)||1;
   const a=issue(p,'attack',t,{x:-p.pos.x/d,y:-p.pos.y/d});
   if(a.accepted)row.attacks++;
  }
 };
 const take=metrics.snapshotCpu.add.bind(metrics.snapshotCpu);
 metrics.snapshotCpu.add=ms=>{take(ms);phase(g.frame)?.snapshot.push(ms);};
 for(const m of room.members.values()){
  const snapshot=m.peer.snapshot.bind(m.peer);
  m.peer.snapshot=(buf,...args)=>{
   phase(g.frame)?.[m.role==='host'?'host':'student'].push(buf.byteLength);
   return snapshot(buf,...args);
  };
 }
 const start=performance.now();room.fixtureFrozen=false;
 while(g.frame<350&&performance.now()-start<12500&&!room.safePaused)await delay(5);
 room.fixtureFrozen=true;h.publish();
 report.ticks=g.frame;report.connected=room.students().filter(p=>p.connected).length;
 report.overloads=metrics.overloads;report.replaced=metrics.replacedSnapshots;
 report.allTicks={stepMs:metrics.stepCpu.report(),debtMs:metrics.debtMs.report(),
   snapshotMs:metrics.snapshotCpu.report(),pumpMs:metrics.pumpCpu.report(),safePaused:room.safePaused};
 assert.ok(g.frame>=350&&!room.safePaused&&report.connected===players);
 for(const [name,section]of Object.entries({control,overlap})){
  report[name]={stepMs:stats(section.step),snapshotMs:stats(section.snapshot),
   hostSnapshotBytes:stats(section.host),studentSnapshotBytes:stats(section.student),intents:section.attacks};
  assert.equal(section.step.length,name==='control'?120:162);
  assert.ok(section.snapshot.length&&section.host.length&&section.student.length);
 }
 assert.equal(overlap.attacks,(players-3)*3);
 await Promise.all(pages.map(async(p,i)=>{
  const role=i?'student':'host';
  await p.waitForFunction(()=>bench.at(-1)?.tick>=348);
  await p.screenshot({path:path.join(dir,role+'.png')});
  const data=await p.evaluate(()=>({frames:bench,pixi:auditApp.renderer.pixi,open:auditApp.net.ws.readyState===1}));
  assert.ok(data.pixi&&data.open);
  for(const [name,section]of Object.entries({control,overlap})){
   const rows=data.frames.filter(f=>phase(f.tick)===section);
   const visible=rows.filter(f=>f.giant&&f.spheres===2).length;
   report[name][role]={gapMs:stats(rows.slice(1).map((f,i)=>f.now-rows[i].now)),drawMs:stats(rows.map(f=>f.draw)),visible};
   assert.ok(rows.length>1&&(!candidate||name!=='overlap'||visible>0));
  }
 }));
 if(candidate){
  // The terminal burst and cleanup happen after sampling and screenshots.
  const after=performance.now();room.fixtureFrozen=false;
  while(g.frame<385&&performance.now()-after<5000&&!room.safePaused)await delay(5);
  room.fixtureFrozen=true;h.publish();
  assert.ok(g.frame>=385&&!room.safePaused&&!g.spheres?.size);
  report.afterBurst=await Promise.all(pages.map(async p=>{
   await p.waitForFunction(()=>bench.at(-1)?.tick>=383);
   return p.evaluate(()=>({pixi:auditApp.renderer.pixi,
      sand:[...auditApp.renderer.sprites.keys()].filter(k=>k.startsWith('sand-')).length}));
  }));
  assert.ok(report.afterBurst.every(v=>v.pixi&&v.sand===0));
 }
 assert.equal(report.overloads,0);assert.deepEqual(h.errors,[]);report.status='PASS';
}catch(e){report.error=e.stack;throw e;}
finally{
 fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report));await h?.close();
}
