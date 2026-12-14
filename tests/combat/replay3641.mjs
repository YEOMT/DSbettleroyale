// One immutable student view, replayed once per real rAF. No simulated FPS.
import fs from 'node:fs';
import os from 'node:os';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {observe} from './classroom-metrics3641.mjs';
import {auditHarness} from '../fidelity-v33-2/harness.mjs';
import {stepWorld,applyCommand} from '../../packages/engine/src/index.js';
import {batchFixture} from '../simulation-fixture.mjs';
const [duration='90',renderer='canvas',quality='low',label='focused']=process.argv.slice(2);
const seconds=Number(duration),seed='student-dense-3641',viewport={width:1024,height:768};
assert.ok(seconds>0&&seconds<=120&&/^[\w-]+$/.test(label));
const dir='artifacts/performance',file=dir+'/'+label+'-'+renderer+'-'+quality;
fs.mkdirSync(dir,{recursive:true});
const read=path=>JSON.parse(fs.readFileSync(path,'utf8'));
const report={arm:process.env.CLASSROOM_ARM??'local',node:process.version,runner:process.env.RUNNER_NAME?'Actions':'desktop',status:'NOT_RUN',seed,seconds,renderer,quality,viewport,players:20,variant:process.env.CLASSROOM_BUNDLE?'observer':'dev',
 os:os.platform(),cpu:os.cpus()[0].model,cores:os.availableParallelism(),browserPages:2,
 build:process.env.LOAD_BUILT?read('dist/release.json'):null,harness:createHash('sha256').update(fs.readFileSync(new URL(import.meta.url))).digest('hex')};
let h;
try{
 h=await auditHarness({players:20,renderer,quality,viewport});
 report.browser=h.browser.version();
 const {room,student}=h;
 room.matchId=seed;room.round++;room.revision++;h.app.manager.changed(room);
 await h.host.waitForFunction(id=>auditApp.ui.room.matchId===id,seed);
 await h.command('CONFIGURE',{mapIndex:0});
 await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');
 for(const m of room.students())m.draft.abilityId='emoji-003';
 room.fixtureFrozen=true;await h.command('START_BATTLE');
 const w=room.world,g=w.game,actors=[...w.byId.values()];
 // Identical layout in both builds. Leave the real map, drops, shots and HUD on.
 for(const [i,p] of actors.entries()){
  const k=i===0?12:i===12?0:i;
  p.pos=new w.Vec2((k%5-2)*285,(Math.floor(k/5)-2)*260);
  p.vel=new w.Vec2(0,0);p.spawnProtectionUntilFrame=0;
 }
 g.rebuildSpatialGrid();w.brFarm.init(g);console.log("spawn",g.farmBoxes.length);
 for(const p of actors)assert.ok(applyCommand(w,{type:'ACTION',kind:'attack',seq:1,playerId:p.remoteId,lifeSeq:p.lifeSeq,aim:{x:1,y:0},aimPower:1}).accepted);
 for(let n=0;n<5;n++)batchFixture(room,()=>stepWorld(w));
 h.staticState();h.publish();
 await student.waitForFunction(t=>auditApp.renderer.enabled&&auditApp.timeline.renderTick>=t,g.frame);
 await h.host.evaluate(()=>auditApp.renderer.enabled=false);
 const profiler=process.env.DRAW_PROFILE?await student.context().newCDPSession(student):null;
 if(profiler){
  await profiler.send('Profiler.enable');await profiler.send('Profiler.setSamplingInterval',{interval:200});
  await profiler.send('Profiler.start');
 }
 const data=await student.evaluate(async ({seconds,quality})=>{
  const {renderer:r,timeline}=auditApp;r.enabled=false;
  const view=timeline.frame(performance.now()),now=performance.now();
  const scene={actors:view.actors.map(a=>[a.x,a.y,a.hp,a.abilityId]),boxes:view.farm?.b.map(b=>b.slice(1)),shots:view.shots.map(s=>[s.x,s.y,s.dx,s.dy,s.radius,s.style])};
  const expected=view.shots.filter(q=>q.native).length;
  const after=()=>new Promise(requestAnimationFrame);
  const field=r.staticFloor.field,crates=r.drawCrates,bake=field.bake,body=r.actorBody,img=r.image,glyph=r.paint.brDrawProjectileGlyph;
  let bakeMs=0,crateMs=0,count=0,people=0,bullets=0,builds=0,firstPaint;
  field.bake=function(...args){const t=performance.now();try{return bake.apply(this,args);}finally{bakeMs+=performance.now()-t;builds++;}};
  r.drawCrates=function(p,rows){const t=performance.now();crates.call(this,p,rows);crateMs+=performance.now()-t;};
  // Check actual body and projectile submissions once outside the timed sample.
  r.actorBody=function(...args){body.apply(this,args);people++;};
  r.paint.brDrawProjectileGlyph=function(...args){glyph.apply(this,args);bullets++;};
  r.image=function(...args){img.apply(this,args);if(args[4]?.startsWith('shot-'))bullets++;};
  r.draw(view,now);
  firstPaint={people,bullets,expected};
  r.actorBody=body;r.paint.brDrawProjectileGlyph=glyph;r.image=img;
  const warm=performance.now();
  while(performance.now()-warm<5000){await after();r.draw(view,now);}
  const warmup={ms:performance.now()-warm,bakeMs,builds};
  bakeMs=builds=crateMs=0;
  const draws=[],gaps=[],raf=[],stalls=[];
  let start,prev,last,total=0,burden=0;
  do{
   const stamp=await after(),begin=performance.now();
   start??=begin;
   if(prev!==undefined){
    const gap=begin-prev;gaps.push(gap);raf.push(stamp-last);
    if(gap>=100){burden+=gap-100;stalls.push([Math.round(begin-start),gap]);}
   }
   prev=begin;last=stamp;
   r.draw(view,now);
   const elapsed=performance.now()-begin;draws.push(elapsed);total+=elapsed;count++;
  }while(prev-start<seconds*1000);
  const summary=a=>{
   a.sort((x,y)=>x-y);const q=p=>a[Math.ceil(a.length*p)-1]??null;
   return {n:a.length,p50:q(.5),p95:q(.95),p99:q(.99),max:a.at(-1),slow:a.filter(v=>v>=250).length};
  };
  const elapsed=prev-start;
  // Keep optional diagnostic movement and instrumentation outside the sample.
  window.frozenStudent={view,now};
  const gl=document.createElement('canvas').getContext('webgl'),ext=gl?.getExtension('WEBGL_debug_renderer_info');
  const adapter=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null;
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return {scene,adapter,firstPaint,warmup,elapsed,mean:total/count,crate:crateMs/count,cache:r.crateCache?.stats,
   draw:summary(draws),frame:summary(gaps),raf:summary(raf),stalls,hitch:burden*60000/elapsed,builds,bakeMs,field:field.stats,
   backend:r.pixi?'pixi':'canvas',preset:r.session.roomMeta.graphicsPreset,dpr:devicePixelRatio,buffer:[r.canvas.width,r.canvas.height],
   debug:!!document.querySelector('.ws-debug:not(#release-info)'),quality};
 },{seconds,quality});
 if(profiler){
  const {profile}=await profiler.send('Profiler.stop');
  const workload={};
  for(const {callFrame:f,hitCount:n} of profile.nodes){
   const k=f.functionName+' '+f.url.split('/').at(-1).split('?')[0]+':'+(f.lineNumber+1);
   workload[k]=(workload[k]||0)+n;
  }
  fs.writeFileSync(file+'-cpu.txt',Object.entries(workload).sort((a,b)=>b[1]-a[1]).slice(0,75).map(([k,n])=>n+' '+k).join('\n'));
 }
 data.hash=createHash('sha256').update(JSON.stringify(data.scene)).digest('hex');
 data.counts=Object.fromEntries(Object.entries(data.scene).map(([k,a])=>[k,a.length]));delete data.scene;
 Object.assign(report,data);
 console.log(JSON.stringify({counts:data.counts,paint:data.firstPaint,hash:data.hash,frame:data.frame,mean:data.mean,crate:data.crate,cache:data.cache}));
 assert.equal(data.backend,renderer);assert.equal(data.preset,quality);assert.equal(data.debug,false);
 assert.equal(data.firstPaint.people,data.counts.actors);assert.equal(data.counts.actors,20);assert.ok(data.firstPaint.expected>=10&&data.counts.boxes>=10);
 assert.ok(data.elapsed>=seconds*1000&&data.draw.n>1);
 assert.equal(data.firstPaint.bullets,data.firstPaint.expected);
 await student.locator('#br-student-canvas').screenshot({path:file+'.png'});
 if(process.env.EXTRA_CAMERA==='1'){
  // Same data, no rebuild or page switch. The optional observer is installed
  // exactly once, outside the formal 90s pair. Its timing includes wrapping.
  const sample=async()=>student.evaluate(async()=>{
   const r=auditApp.renderer,{view,now}=window.frozenStudent;
   const start=performance.now();let n=0,total=0;
   do{
    await new Promise(requestAnimationFrame);const t=performance.now();
    r.draw(view,now);total+=performance.now()-t;n++;
   }while(performance.now()-start<5000);
   return {n,mean:total/n};
  });
  report.off=await sample();await student.evaluate(observe);report.on=await sample();
  report.camera=await student.evaluate(async()=>{
   const {renderer:r}=auditApp,{view,now}=window.frozenStudent;
   const field=r.staticFloor.field,original=r.studentCamera.update,pose={...r.cameraPose};
   const traces=[];let last=performance.now();
   r.studentCamera.update=()=>pose;
   try{
    field.reset();
    for(let i=0;i<150;i++){
     await new Promise(requestAnimationFrame);
     const begin=performance.now(),before=field.stats.builds;
     pose.x=Math.sin(i*Math.PI/30)*1750;
     pose.zoom=i<60?.56:i<120?.30+.055*Math.cos(i*Math.PI/15):.56;
     r.draw(view,now);
     const duration=performance.now()-begin;
     traces.push({x:pose.x,zoom:pose.zoom,draw:duration,gap:begin-last,
      builds:field.stats.builds-before,bytes:field.stats.bytes,tiles:field.stats.tiles,stamps:field.stats.stamps});
     last=begin;
    }
   }finally{r.studentCamera.update=original;}
   return traces;
  });
  assert.ok(report.camera.some(f=>f.builds>0));
  assert.ok(report.camera.every(f=>f.bytes<=20*1024*1024&&f.tiles<=48&&f.stamps<=96));
 }
 assert.deepEqual(h.errors,[]);await h.close();h=null;report.status='PASS';
} catch(e){report.status=e.name==='TimeoutError'?'TIMEOUT':'FAIL';throw e;}
finally{fs.writeFileSync(file+'.json',JSON.stringify(report));await h?.close();}
