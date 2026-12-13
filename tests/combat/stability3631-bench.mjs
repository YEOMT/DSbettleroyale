// node tests/combat/stability3631-bench.mjs <checkout> <quality> <new dir> <players> <renderer> <sha> <round>
// Instrument an isolated copy only. Both checkouts use their own Vite, harness, renderer and engine.
import fs from 'node:fs';
import {Worker} from 'node:worker_threads';
import {once} from 'node:events';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';

const [checkout,quality,out,count,renderer,sha,round]=process.argv.slice(2),dir=path.resolve(out);
const players=Number(count);
assert.match(sha,/^[0-9a-f]{40}$/);
assert.ok([20,30].includes(players)&&['canvas','pixi'].includes(renderer)&&/^[1-5]$/.test(round));
assert.ok(['low','balanced','high'].includes(quality)&&!fs.existsSync(dir),'keep prior results');
const viewport={width:1024,height:700};
const root=path.join(dir,'fixture');
fs.mkdirSync(dir,{recursive:true});
const report={status:'FAIL',players,renderer,quality,viewport,round,sha,device:process.platform+'-'+process.arch,
 browserStudents:1,browserHosts:1,syntheticStudents:players-1},raw={};
const timing={
 'host-layout.js':{drawHostInfo:'info',hostInfoLayout:'layout'},
 'actor-layout.js':{prepareActorLayout:'layout'},
 'health-feedback.js':{drawStudentHealth:'hp',drawHostHealthFlash:'hp'},
 'legendary.js':{drawEquipment:'equipment'},'shinra.js':{drawSphere:'sphere',drawSandBurst:'burst'}
};
function instrument(){
 for(const part of ['apps','packages','tests','tools','package.json','package-lock.json'])
  fs.cpSync(path.resolve(checkout,part),path.join(root,part),{recursive:true,
   filter:f=>!['node_modules','dist','.vite'].includes(path.basename(f))});
 for(const [file,probes] of Object.entries(timing)){
  const f=path.join(root,'apps/client/src/render',file);
  if(!fs.existsSync(f)){assert.equal(file,'actor-layout.js');continue;}
  let src=fs.readFileSync(f,'utf8');
  for(const [name,key] of Object.entries(probes)){
   const prefix='export function '+name+'(';
   assert.ok(src.includes(prefix),prefix);
   src=src.replace(prefix,'function original_'+name+'(')+
   '\nexport function '+name+'(...args){const b=window.cost,t=performance.now();try{return original_'+name+'(...args)}finally{if(b)b.'+key+'+=performance.now()-t}}\n';
  }
  if(file==='shinra.js'){
   const line="p.circle(x,y,radius,'#ffd495',1-t,Math.max(2,7*(1-t))/z);";
   assert.ok(src.includes(line));
   src=src.replace(line,line+"if(window.cost&&radius>0)window.cost.explosions.push([fx.id,fx.tick,tick]);");
  }
  fs.writeFileSync(f,src);
 }
}
function stats(samples){
 const a=samples.slice().sort((x,y)=>x-y),at=p=>a[Math.floor((a.length-1)*p)];
 return {n:a.length,mean:a.reduce((x,y)=>x+y,0)/(a.length||1),median:at(.5),p95:at(.95),p99:at(.99),max:a.at(-1)};
}
function capture(){
 const r=auditApp.renderer;
 window.frames3631=[];window.tasks3631=[];
 window.burstReceipts=[];
 auditApp.net.addEventListener('event',({detail:e})=>{
  if(e.type==='FX'&&e.data?.style==='shinra-burst')
   burstReceipts.push({id:e.eventId,tick:e.serverTick,received:performance.now(),
    cursor:r.timeline.renderTick,snapshot:r.timeline.samples.at(-1)?.state.serverTick});
 });
 const watched=new WeakSet(),watch=o=>{if(!watched.has(o)){watched.add(o);o.on('visibleChanged',()=>{if(window.cost)cost.toggles++;});}};
 const gl=r.app?.renderer?.gl;
 if(gl)for(const name of ['drawElements','drawArrays']){
  const draw=gl[name].bind(gl);
  gl[name]=(...args)=>{if(window.cost){cost.calls++;cost.vertices+=args[name==='drawElements'?1:2];}return draw(...args);};
 }
 new PerformanceObserver(list=>{for(const e of list.getEntries())tasks3631.push([e.startTime,e.duration]);}).observe({type:'longtask'});
 for(const [obj,k,metric] of [[r,'texture','texture'],[r,'name','name'],[r,'level','level'],[r.app,'render','submit']]){
  if(!obj)continue;
  const f=obj[k].bind(obj);
  obj[k]=(...args)=>{
   if(!window.cost)return f(...args);
   const t=performance.now();
   if(metric==='texture'&&!r.textures.has(args[0]))cost.misses++;
   const result=f(...args);cost[metric]+=performance.now()-t;return result;
  };
 }
 const create=document.createElement.bind(document);
 document.createElement=(tag,...args)=>{if(tag==='canvas'&&window.cost)cost.canvases++;return create(tag,...args);};
 const draw=r.draw.bind(r);
 r.draw=(v,now)=>{
  const start=performance.now(),b=window.cost={tick:v.renderTick,now,start,layout:0,hp:0,level:0,name:0,info:0,
   equipment:0,sphere:0,burst:0,texture:0,submit:0,misses:0,canvases:0,toggles:0,calls:0,vertices:0,explosions:[]};
  draw(v,now);
  b.draw=performance.now()-start;
  if(r.pixi){r.sprites.forEach(watch);r.labels.forEach(watch);}
  b.giant=v.actors.some(a=>a.legendary?.kind==='giant'&&a.legendary.phase==='active'&&(!r.pixi||r.sprites.get('legendary-'+a.id)?.visible));
  b.visible=v.spheres?.filter(s=>!r.pixi||r.sprites.get('sand-orb-'+s.id)?.visible).length||0;
  b.textures=r.textures.size;b.sprites=r.sprites.size;b.heap=performance.memory?.usedJSHeapSize;
  frames3631.push(b);window.cost=null;
 };
}
const stages={normal:[60,180],overlap:[180,342],burst:[360,420],expired:[670,790]};
const phase=t=>Object.keys(stages).find(k=>stages[k][0]<=t&&t<stages[k][1]);
let h,receivers;
const cwd=process.cwd();
try{
 instrument();process.chdir(root);
 const load=file=>import(pathToFileURL(path.resolve(file)));
 const {auditHarness,delay}=await load('tests/fidelity-v33-2/harness.mjs');
 const {ENGINE_REVISION,applyCommand}=await load('packages/engine/src/index.js');
 const {giveLegendary}=await load('packages/engine/src/combat/legendary.js');
 assert.ok(ENGINE_REVISION.startsWith('v36.3'));
 report.version=JSON.parse(fs.readFileSync('package.json')).version;
 h=await auditHarness({players:1,renderer,quality,viewport,studentContext:{hasTouch:true}});
 const {room,host,student,app}=h,pages=[host,student],{metrics}=app;
 // Keep the other 19/29 full WS parsers on their own event loop.
 receivers=new Worker(new URL('./stability3631-receivers.mjs',import.meta.url),{
  workerData:{root,port:app.address.port,code:room.code,players}});
 const [joined]=await once(receivers,'message');assert.equal(joined,players-1);
 assert.equal(room.students().length,players);
 report.browser=h.browser.version();
  report.connections=[...room.members.values()].filter(m=>m.connected).length;assert.equal(report.connections,players+1);
 room.matchId=report.seed='legendary-bench-'+players;room.round++;room.revision++;app.manager.changed(room);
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
   report.display??={};
   report.display[p===host?'host':'student']=await p.evaluate(()=>{
    const r=auditApp.renderer;
    return {backend:r.pixi?'pixi':'canvas',dpr:devicePixelRatio,resolution:r.pixi?r.app.renderer.resolution:r.dpr,
     width:innerWidth,height:innerHeight,preset:r.session.roomMeta.graphicsPreset,gl:r.app?.renderer?.gl?.getContextAttributes()?.antialias??null};
   });
   const display=report.display[p===host?'host':'student'];
   assert.equal(display.backend,renderer);assert.equal(display.preset,quality);assert.equal(display.dpr,1);
   assert.deepEqual([display.width,display.height],[viewport.width,viewport.height]);
  report.graphics=await p.evaluate(()=>{
   const gl=auditApp.renderer.app?.renderer?.gl,ext=gl?.getExtension('WEBGL_debug_renderer_info');
   return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):String(auditApp.renderer.pixi);
  });
  await p.evaluate(capture);
 }));
 const rows=raw.server=Object.fromEntries(Object.keys(stages).map(k=>[k,{stepCpu:[],snapshotCpu:[],pumpCpu:[],sendCpu:[],bytes:0}]));
 let last=metrics.sentBytes;report.attacks=0;
 for(const key of ['stepCpu','snapshotCpu','pumpCpu','sendCpu']){
  const add=metrics[key].add.bind(metrics[key]);
  metrics[key].add=ms=>{
   add(ms);const t=g.frame,row=rows[phase(t)];
   row?.[key].push(ms);
   if(key==='pumpCpu'){
    if(row)row.bytes+=metrics.sentBytes-last;
    last=metrics.sentBytes;
   }
   if(key!=='stepCpu')return;
   if(t%60===0)(raw.memory??=[]).push([t,process.memoryUsage()]);
   const issue=(p,kind,seq,aim,params={})=>applyCommand(w,{type:'ACTION',playerId:p.remoteId,
    lifeSeq:p.lifeSeq,seq,kind,aim,aimPower:1,...params});
   if(t===180)for(const [i,p]of roster.slice(0,3).entries()){
    const kind=i?'shinra':'giant';
    assert.ok(giveLegendary(w,g,p,kind));
    const result=issue(p,'legendary',1,{x:-p.pos.x,y:-p.pos.y},{instanceId:p.legendary.id,distance:195});
    assert.ok(result.accepted,kind+' '+result.reason);
   }
   if(t>=183&&t<342)for(let i=3;i<roster.length;i++)if((t+i)%54===0){
    const p=roster[i],d=Math.hypot(p.pos.x,p.pos.y)||1;
    if(issue(p,'attack',t,{x:-p.pos.x/d,y:-p.pos.y/d}).accepted)report.attacks++;
   }
   if(t===789)report.outcome=roster.map(p=>[p.hp,p.kills,p.alive]);
  };
 }
  const cpu=process.cpuUsage();
 const start=performance.now();room.fixtureFrozen=false;
 while(g.frame<795&&performance.now()-start<22000&&!room.safePaused)await delay(5);
  const used=process.cpuUsage(cpu);report.processCpuMsPerSecond=(used.user+used.system)/(performance.now()-start);
  report.peakRss=Math.max(...(raw.memory||[]).map(([,s])=>s.rss));
 room.fixtureFrozen=true;h.publish();
 receivers.postMessage('report');[report.receivers]=await once(receivers,'message');
 assert.equal(report.receivers.length,players-1);
 report.ticks=g.frame;
 report.paused=room.safePaused;
 report.debt=metrics.debtMs.report();
 if(report.paused||g.frame<795){
  for(const [i,p]of pages.entries())raw[i?'student':'host']=await p.evaluate(()=>({frames:frames3631,tasks:tasks3631,burstReceipts}));
 }report.connected=room.students().filter(p=>p.connected).length;
 for(const k of ['overloads','replacedSnapshots','reconnects','bufferHighWatermark'])report[k]=metrics[k];
 assert.ok(g.frame>=795&&!room.safePaused&&report.connected===players);
 assert.ok(report.receivers.every(c=>c.open&&c.tick>=780&&c.frames>0));
 assert.equal(g.spheres?.size||0,0);assert.ok(roster.every(a=>!a.legendary));
 assert.equal(report.attacks,(players-3)*3);
 for(const [key,row]of Object.entries(rows)){
  report[key]={bytes:row.bytes};
  for(const metric of ['stepCpu','snapshotCpu','pumpCpu','sendCpu'])report[key][metric]=stats(row[metric]);
  assert.equal(row.stepCpu.length,stages[key][1]-stages[key][0]);
  assert.ok(row.snapshotCpu.length&&row.bytes);
 }
 // A failed sampling window in one view must not abort collection in the
 // other. Keep both traces and still fail the arm for either rejection.
 const checks=await Promise.allSettled(pages.map(async(p,i)=>{
  const role=i?'student':'host';
  await p.waitForFunction(()=>frames3631.at(-1)?.tick>=790);
  const data=raw[role]=await p.evaluate(()=>{
   const r=auditApp.renderer;
   return {frames:frames3631,tasks:tasks3631,burstReceipts,pixi:r.pixi,open:auditApp.net.ws.readyState===1,
     residual:[...r.sprites.keys()].filter(k=>/^(sand-|legendary-|glove-)/.test(k)),starts:r.legendaryStarts?.size||0,
     art:Number(!!r.sandSource)+Object.keys(r.legendaryBadges||{}).length+Object.keys(r.legendaryIcons||{}).length};
  });
   report[role]={residual:data.residual.length,starts:data.starts,art:data.art,renderer:data.pixi?'pixi':'canvas'};
   const invalid=[];
   assert.equal(data.starts+data.art,0);
  assert.ok(!!data.pixi===(renderer==='pixi')&&data.open&&!data.residual.length);
  for(const key of Object.keys(stages)){
   const frames=data.frames.filter(f=>phase(f.tick)===key);
    if(frames.length<2)invalid.push(key+' frames='+frames.length);
   const b=report[key][role]={gap:stats(frames.slice(1).map((f,j)=>f.now-frames[j].now)),
    longTasks:data.tasks.filter(([t])=>t>=frames[0]?.start&&t<=frames.at(-1)?.start).length,
     frames:frames.length,explosions:[...new Set(frames.flatMap(f=>f.explosions.filter(([,tick,t])=>tick===360&&t>=tick&&t<tick+18).map(([id])=>id)))].length,
    visible:frames.filter(f=>f.giant&&f.visible===2).length};
   for(const metric of ['draw','toggles','calls','vertices','info','layout','hp','level','name','equipment','sphere','burst','texture','submit','misses','canvases','textures','sprites','heap'])
    b[metric]=stats(frames.map(f=>f[metric]));
    if(key==='overlap'&&!b.visible)invalid.push('giant and spheres absent');
    if(key==='burst'&&b.explosions!==2)invalid.push('painted '+b.explosions+'/2 bursts');
  }
   report[role].invalid=invalid;assert.deepEqual(invalid,[],role+' '+invalid.join(', '));
 }));
  report.issues=checks.filter(c=>c.status==='rejected').map(c=>c.reason.message);
  assert.deepEqual(report.issues,[]);
 assert.equal(report.overloads,0);assert.equal(report.reconnects,0);assert.deepEqual(h.errors,[]);report.status='PASS';
}catch(e){report.error=e.stack;throw e;}
finally{
 report.errors=h?.errors;
 fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2));
 fs.writeFileSync(path.join(dir,'raw.json.gz'),gzipSync(JSON.stringify(raw)));
 console.log(report.status,quality,report.overlap?.host?.gap,report.overlap?.student?.gap);
 if(receivers&&receivers.threadId!==-1){receivers.postMessage('close');await once(receivers,'exit');}
 await h?.close();process.chdir(cwd);
}
