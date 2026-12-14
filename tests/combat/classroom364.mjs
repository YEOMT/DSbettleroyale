// Manual evidence job. LOAD_BUILT=1 CLASSROOM_BUNDLE=1 CLASSROOM_UPGRADE=1
// node tests/combat/classroom364.mjs [canvas|pixi] [low|balanced] [20|30] [rounds] [same|fresh|loss]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {chromium} from 'playwright';
import {auditHarness,delay} from '../fidelity-v33-2/harness.mjs';
import {lifetimeProbe} from './lifetime-probe.mjs';
import {manifest} from '../../packages/content/src/manifest.js';
const [backend='canvas',quality='low',count='20',n='10',group='same']=process.argv.slice(2);
const players=Number(count),rounds=Number(n),rows=[],viewport={width:1024,height:768};
assert.ok([20,30].includes(players)&&rounds>=1&&rounds<=10&&process.env.CLASSROOM_UPGRADE==='1');
const report={backend,quality,players,rounds,group,viewport,rows,build:JSON.parse(fs.readFileSync('dist/release.json')).buildId};
report.version=JSON.parse(fs.readFileSync('package.json')).version;
report.environment={os:os.platform(),cpu:os.cpus()[0].model,cores:os.availableParallelism(),ram:os.totalmem(),ws:players+1,browsers:3};
const path='artifacts/classroom/'+[backend,quality,count,group].join('-')+'.json';
fs.mkdirSync('artifacts/classroom',{recursive:true});
const save=()=>fs.writeFileSync(path,JSON.stringify(report));
const active=()=>({
 online:navigator.onLine,hidden:document.hidden,raf:window.lifetimeCounts(),heap:performance.memory?.usedJSHeapSize??null,
 sprites:m.renderer.sprites.size,textures:m.renderer.textures.size,labels:m.renderer.labels.size,
 poses:m.renderer.poses.active?.size,canvas:document.querySelectorAll('canvas').length,inputs:m.controls.batch.length,
 snapshots:m.timeline.samples.length,pending:m.net.pending.size,profiles:m.net.profiles.values.size,
 connected:m.net.ws.readyState===1&&!m.net.restoring,quality:m.renderer.session.roomMeta.graphicsPreset,
 backend:m.renderer.pixi?'pixi':'canvas'
});
function observe(){
 window.m=window.auditApp;
 const r=m.renderer,draw=r.draw.bind(r);
 const a=window.samples={winner:[],draw:[],frame:[],behind:[],long:[],close:[],lost:0,hidden:0,restores:[],received:0};
 const add=(list,n)=>{if(list.length>=4096)list.splice(0,128);list.push(n);};
 window.restart=()=>{for(const v of Object.values(a))if(Array.isArray(v))v.length=0;a.last=0;a.received=a.lost=a.hidden=0;};
 r.draw=(v,t)=>{const start=performance.now();draw(v,t);add(a.draw,performance.now()-start);
  if(a.last)add(a.frame,t-a.last);a.last=t;
  if(m.timeline.samples.length)add(a.behind,m.timeline.samples.at(-1).state.serverTick-v.renderTick);
 };
 const show=m.ui.screen.bind(m.ui);
 m.ui.screen=id=>{
  show(id);
  if(id==='br-victory'){
   const c=document.querySelector('#br-victory canvas');
   add(a.winner,{field:c?Number(c.dataset.tick):null,tick:m.ui.room.result.finalizedTick,visible:!!document.querySelector('#br-victory').offsetWidth});
  }
 };
 let down;
 const listen=()=>m.net.ws.addEventListener('close',e=>{down=performance.now();add(a.close,[e.code,e.reason==='TEST_TRANSITION_RESUME'?'fixture':e.reason?'other':'empty']);},{once:true});
 listen();
 m.net.addEventListener('status',e=>{if(e.detail.connected&&down){add(a.restores,performance.now()-down);down=0;listen();}});
 m.net.addEventListener('snapshot',()=>a.received++);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)a.hidden++;});
 document.addEventListener('webglcontextlost',()=>a.lost++,true);
 if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(l=>{for(const e of l.getEntries())add(a.long,e.duration);}).observe({type:'longtask'});
}
function summary(){
 function stats(v){
  const a=[...v].sort((a,b)=>a-b),q=p=>Number(a[Math.floor(a.length*p)]?.toFixed(2))||0;
  return {n:a.length,p50:q(.5),p95:q(.95),p99:q(.99),max:a.at(-1),stall:a.filter(n=>n>=250).length};
 }
 const {frame,draw,long,behind,...state}=samples,t=m.timeline;
 return {...state,frame:stats(frame),draw:stats(draw),long:stats(long),behind:stats(behind),seq:t.lastSeq,
  arrivals:stats(t.metrics.arrivalGaps),correction:stats(t.metrics.corrections),rtt:m.net.clock.rtt};
}
let browser,h,pages,identity,timer,axes,unexpected=0;
const all=fn=>Promise.all(pages.map(p=>p.evaluate(fn)));
async function setup(){
 // The harness owns its browser unless supplied by the caller. Keep the
 // process alive while replacing the room, connections and contexts.
 if(group==='fresh'&&!browser)browser=await chromium.launch({headless:true,
  ...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{}),
  args:process.env.BROWSER_SOFTWARE_GL==='1'?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
 h=await auditHarness({sharedBrowser:browser,players,renderer:backend,viewport,quality,serverProcess:true,initScript:lifetimeProbe});
 browser=h.browser;report.browser=browser.version();
 report.gl=await h.student.evaluate(()=>{
  const gl=auditApp.renderer.app?.renderer.gl;
  return gl?gl.getParameter(gl.RENDERER):null;
 });
 const bot=h.clients.pop(),ctx=await browser.newContext({viewport});h.contexts.push(ctx);
 await ctx.addInitScript(lifetimeProbe);await ctx.addInitScript(t=>sessionStorage.setItem('dsbr-resume',t),bot.session.token);
 await ctx.route(/dropbox/,r=>r.abort());const p=await ctx.newPage();p.on('pageerror',e=>h.errors.push(e.name));
 await p.goto(h.url+'/?renderer='+backend);await p.locator('#br-student-wait').waitFor();await bot.close();
 pages=[h.host,h.student,p];await all(async()=>{window.auditApp=await import('/src/main.js');});await all(observe);
 await h.command('CONFIGURE',{graphicsPreset:quality,quizText:manifest.questions.map(q=>q.join(' | ')).join('\n')});
 identity=await h.rpc('classroom-state');axes=new Map();
 for(const c of h.clients){
  c.onMessage=m=>{if(['SNAPSHOT','PRIVATE_STATE'].includes(m.type))c.messages=c.messages.filter(x=>x.type!==m.type||x===m);};
  c.ws.on('close',()=>{if(timer)unexpected++;});
 }
 timer=setInterval(()=>{if(h.clients[0].room?.phase!=='BATTLE')return;
  for(const c of h.clients){const seq=(axes.get(c)||0)+1;axes.set(c,seq);
   c.send('INPUT_BATCH',{commands:[{seq,clientTick:seq,move:{x:seq%20<10?.2:-.2,y:0},aim:{x:1,y:0}}]});
  }
 },100);
}
async function input(p){
 await p.keyboard.down('d');await delay(260);await p.keyboard.up('d');
 await p.locator('#br-attack').click();await delay(420);await p.locator('#br-skill').click();
}
async function run(round){
 const row={round,stages:[]};rows.push(row);
 const id=await h.rpc('classroom-benchmark',{round});await h.host.waitForFunction(id=>auditApp.ui.room.matchId===id,id);
 const start=await h.rpc('classroom-state');assert.equal(start.id,identity.id);assert.deepEqual(start.identities,identity.identities);
 await all(()=>restart());row.before=await all(active);await h.command('START_QUIZ');
 row.quiz=await Promise.all(pages.slice(1).map(async p=>{
  const order=[];
  for(let i=0;i<3;i++){
   await p.waitForFunction(k=>document.querySelector('#br-quiz-progress').textContent==='문제 '+k&&!!document.querySelector('#br-quiz-choices button:enabled'),i+1);
   const word=await p.locator('#br-quiz-word').textContent(),correct=manifest.questions.find(q=>q[0]===word)[1];
   const opts=p.locator('#br-quiz-choices button'),index=(await opts.allTextContents()).indexOf(correct);
   order.push([word,index]);await opts.nth(index).click();
  }
  await p.waitForFunction(()=>document.querySelector('#br-quiz-score').textContent==='3');
  return order;
 }));
 await h.command('BEGIN_DRAFT');
 for(const p of pages.slice(1)){await p.locator('#br-reroll-btn').click();await p.waitForFunction(()=>m.ui.room.self.draft?.spent===1);}
 await h.rpc('classroom-prepare');axes.clear();await h.command('START_BATTLE');await h.rpc('classroom-place',{round});
 for(const p of pages)await p.waitForFunction(()=>m.renderer.enabled&&!!m.timeline.samples.length);
 row.legends=await h.rpc('classroom-evolution',{stage:'overlap'});
 assert.deepEqual(row.legends,[true,true,true]);
 await h.rpc('classroom-run');await delay(650);
 const mark=async stage=>row.stages.push({stage,...await h.rpc('classroom-evolution'),screens:await all(summary)});
 await mark('start');await delay(1100);await mark('legend');await delay(2500);
 if(group==='loss'){
  const epoch=await h.student.evaluate(()=>m.net.scope.connectionEpoch);
  await h.rpc('classroom-disconnect');await h.student.waitForFunction(e=>m.net.scope.connectionEpoch>e&&m.controls.enabled&&m.timeline.predicted?.alive,epoch);
 }
 await Promise.all(pages.slice(1).map(input));
 await Promise.all(h.clients.map(async c=>{
  await c.next('SNAPSHOT',s=>s.self?.lifeSeq===0);
  for(const kind of ['attack','skill']){
   const r=await c.command('ACTION',{seq:1,kind,aim:{x:1,y:0},aimPower:1});assert.ok(r.accepted,kind);await delay(180);
  }
 }));
 await delay(900);await mark('dense');
 row.crate=await h.rpc('classroom-evolution',{stage:'crate'});
 await delay(3600);
 await delay(10300);
 const state=await h.rpc('classroom-state');
 row.actions=state.actions;row.live=await all(active);row.metrics=state.metrics;delete row.metrics.lastClose;
 row.cpuMs=(state.cpu.user+state.cpu.system-start.cpu.user-start.cpu.system)/1000;
 row.elapsedMs=state.metrics.uptimeMs-start.metrics.uptimeMs;row.bytes=state.metrics.sentBytes-start.metrics.sentBytes;
 assert.equal(state.connected,players);assert.equal(state.metrics.overloads,0);assert.ok(state.actions.every(x=>x.attack&&x.skill&&x.move),'actions');
 assert.deepEqual(row.legends,[true,true,true]);assert.equal(row.crate,true);
 for(const v of row.live){assert.equal(v.backend,backend);assert.equal(v.quality,quality);}
 row.natural=group==='same'&&rounds===10&&[2,10].includes(round);
 if(!row.natural){await h.rpc('classroom-population',{alive:3});await delay(2300);}
 await mark('late');
 if(!row.natural)await h.rpc('classroom-finish');
 let fight;
 try{
  if(row.natural)fight=setInterval(async()=>{
   try{
    const status=await h.rpc('classroom-evolution',{stage:'fight'});
    row.lastFight=status;
   }catch{clearInterval(fight);}
  },900);
  await Promise.all(pages.map(p=>p.waitForFunction(()=>m.ui.room.phase==='RESULTS',null,{timeout:360000})));
 }finally{clearInterval(fight);}
 row.results=await all(()=>({tick:m.ui.room.result.finalizedTick,duration:m.ui.room.resultPresentation?.durationMs}));
 row.screens=await all(summary);
 assert.ok(row.results.every(x=>x.tick===row.results[0].tick&&x.duration===row.results[0].duration));
 if(row.results[0].duration){
  const next=report.version==='36.4.0';
  assert.equal(row.results[0].duration,next?3000:3500);
  for(const s of row.screens)assert.ok(s.winner.some(w=>w.visible&&w.tick===row.results[0].tick&&(!next||w.field===w.tick)),'winner field receipt');
 }
 if(row.natural)assert.ok(row.results[0].duration,'natural single winner');
 await Promise.all(pages.map(p=>p.locator('#br-results').waitFor()));
 await h.command('REMATCH');await Promise.all(pages.map(p=>p.waitForFunction(()=>m.ui.room.phase==='LOBBY'&&m.net.ws.readyState===1&&!m.net.restoring)));
 await delay(250);row.clean=await all(active);const final=await h.rpc('classroom-state');row.disposed=final.disposed;
 assert.equal(final.connected,players);assert.equal(final.metrics.overloads,0);assert.equal(unexpected,0);
 assert.ok(final.peers.every(p=>!p.queue&&!p.bytes&&!p.pending&&!p.profile));
 assert.deepEqual(row.disposed,{disposed:true,callbacks:false,inputs:0,players:0,entities:0});
 for(const [i,v] of row.clean.entries()){
  const screen=row.screens[i];assert.equal(screen.close.length,group==='loss'&&i===1?1:0);
  assert.ok(screen.frame.n>0&&v.connected);assert.ok(!v.inputs&&!v.sprites&&!v.textures&&!v.labels&&!v.snapshots&&!v.profiles);
  for(const k of ['intervals','listeners','raf'])assert.equal(v.raf[k],rows[0].clean[i].raf[k],k);
 }
 assert.deepEqual(h.errors,[]);row.status='PASS';save();console.log('round',round,row.screens.map(x=>x.frame.p95));
}
try{
 for(let i=1;i<=rounds;i++){
  if(!h)await setup();
  await run(i);
  if(group==='fresh'&&i<rounds){clearInterval(timer);timer=null;await h.close();h=null;}
 }
 report.status='PASS';
}catch(e){report.status='FAIL';
 try{
  const {phase,paused,connected,metrics}=await h.rpc('classroom-state');
  report.failure={phase,paused,connected,overloads:metrics.overloads,step:metrics.stepCpu,gap:metrics.snapshotGap,debt:metrics.debtMs,screens:await all(summary)};
 }catch{}
 report.line=e.stack.split('\n').find(x=>x.includes('classroom364.mjs'))?.split('classroom364.mjs').pop();console.error(e);process.exitCode=1;}
finally{save();clearInterval(timer);timer=null;await h?.close();await browser?.close();}
