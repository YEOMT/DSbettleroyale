// Private built-client evidence. Growth is triggered through the engine and
// chosen in both browser UIs. "loss" closes one socket, not network packets.
// LOAD_BUILT=1 CLASSROOM_BUNDLE=1 CLASSROOM_UPGRADE=1
// node tests/combat/classroom364.mjs canvas low 20 10 same
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {chromium} from 'playwright';
import {auditHarness,bounded,delay} from '../fidelity-v33-2/harness.mjs';
import {lifetimeProbe} from './lifetime-probe.mjs';
import {manifest} from '../../packages/content/src/manifest.js';
import {PROTOCOL_VERSION} from '../../packages/protocol/src/index.js';
import {observe,active,summary} from './classroom-metrics3641.mjs';
import {classroomContract,roundPlan} from './classroom-contracts.mjs';
const [backend='canvas',quality='low',count='20',n='10',group='same']=process.argv.slice(2);
const players=Number(count),rounds=Number(n),rows=[],viewport={width:1024,height:768};
assert.ok([20,30].includes(players)&&Number.isInteger(rounds)&&rounds>=1&&rounds<=10&&process.env.CLASSROOM_UPGRADE==='1');
assert.ok(['same','loss','fresh','delay'].includes(group));
const contract=classroomContract();
const report={backend,quality,players,rounds,group,viewport,rows,contract,status:'RUNNING',
 scenario:({same:'same session and tabs',fresh:'new room, contexts and server, shared browser process',
  loss:'one forced student WebSocket disconnect per round',delay:'student A ordered 75ms incoming WebSocket handler delay, no packet drop'})[group],
 seed:'upgrade-fixed-{round}',release:JSON.parse(fs.readFileSync('dist/release.json'))};
report.build=report.release.buildId;
report.harnessSha=process.env.GITHUB_SHA??null;
report.variant=process.env.CLASSROOM_BUNDLE==='1'?'CLASSROOM_BUNDLE':'VITE_DEV';
report.version=JSON.parse(fs.readFileSync('package.json')).version;
report.environment={os:os.platform(),cpu:os.cpus()[0].model,cores:os.availableParallelism(),ram:os.totalmem(),ws:players+1,browsers:3,
 softwareGL:process.env.BROWSER_SOFTWARE_GL==='1',bundle:process.env.CLASSROOM_BUNDLE==='1',authority:process.env.LOAD_BUILT==='1'};
const path='artifacts/classroom/'+[backend,quality,count,group].join('-')+'.json';
fs.mkdirSync('artifacts/classroom',{recursive:true});
const save=()=>fs.writeFileSync(path,JSON.stringify(report));
let browser,h,pages,identity,timer,axes,unexpected=0,deadline,rejectFatal;
const controller=new AbortController(),{signal}=controller;
const fatal=new Promise((_,reject)=>{rejectFatal=reject;});
const onFatal=e=>rejectFatal(e);
function step(name,ms=30000){
 signal.throwIfAborted();
 clearTimeout(deadline);
 report.lastOK=report.current;
 report.current={round:rows.length,stage:name,at:Date.now(),budgetMs:ms};
 save();
 deadline=setTimeout(()=>onFatal(Error('STAGE_TIMEOUT '+name)),ms);
}
function stopBots(){clearInterval(timer);timer=null;}
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>onFatal(Error('CANCELLED '+sig)));
const all=fn=>Promise.all(pages.map(p=>p.evaluate(fn)));
const segment=name=>Promise.all(pages.map(p=>p.evaluate(label=>stage(label),name)));
async function ancillary(p){
 p.on('crash',()=>onFatal(Error('PAGE_CRASH')));
 p.on('pageerror',e=>onFatal(Error('PAGE_ERROR '+e.name)));
 await p.goto(h.url+'/?renderer='+backend);
 await p.locator('#br-student-wait').waitFor();
}
async function setup(){
 // The harness owns its browser unless supplied by the caller. Keep the
 // process alive while replacing the room, connections and contexts.
 if(group==='fresh'&&!browser)browser=await chromium.launch({headless:true,
  ...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{}),
  args:process.env.BROWSER_SOFTWARE_GL==='1'?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
 h=await auditHarness({sharedBrowser:browser,players,renderer:backend,viewport,quality,serverProcess:true,initScript:lifetimeProbe,onFatal,onStage:step,signal});
 browser=h.browser;report.browser=browser.version();
 report.gl=await h.student.evaluate(()=>{
  const gl=auditApp.renderer.app?.renderer.gl;
  return gl?gl.getParameter(gl.RENDERER):null;
 });
 const bot=h.clients.pop(),ctx=await browser.newContext({viewport});h.contexts.push(ctx);
 await ctx.addInitScript(lifetimeProbe);await ctx.addInitScript(t=>sessionStorage.setItem('dsbr-resume',t),bot.session.token);
 await ctx.route(/dropbox/,r=>r.abort());const p=await ctx.newPage();await ancillary(p);await bot.close();
 pages=[h.host,h.student,p];await all(async()=>{window.auditApp=await import('/src/main.js');});await all(observe);if(group==='delay')await addDelay();
 await h.command('CONFIGURE',{graphicsPreset:quality,quizText:manifest.questions.map(q=>q.join(' | ')).join('\n')});
 identity=await h.rpc('classroom-state');axes=new Map();
 for(const c of h.clients){
  c.onMessage=m=>{if(['SNAPSHOT','PRIVATE_STATE'].includes(m.type))c.messages=c.messages.filter(x=>x.type!==m.type||x===m);};
  c.ws.on('close',()=>{if(timer){unexpected++;onFatal(Error('UNEXPECTED_BOT_CLOSE'));}});
 }
 timer=setInterval(()=>{if(h.clients[0].room?.phase!=='BATTLE')return;
  for(const c of h.clients){if(c.snapshot?.self?.alive===false||c.room?.self?.participation?.state==='eliminated')continue;const seq=(axes.get(c)||0)+1;axes.set(c,seq);
   c.send('INPUT_BATCH',{commands:[{seq,clientTick:seq,move:{x:seq%20<10?.2:-.2,y:0},aim:{x:1,y:0}}]});
  }
 },100);
}
async function input(p){
 await p.keyboard.down('d');await delay(260);await p.keyboard.up('d');
 await p.locator('#br-attack').click();await delay(420);await p.locator('#br-skill').click();
}
async function disconnect(row){
 const epoch=await h.student.evaluate(()=>m.net.scope.connectionEpoch);
 const disconnectStart=performance.now();
 await h.rpc('classroom-disconnect');
 await h.student.waitForFunction(e=>m.net.scope.connectionEpoch>e&&m.controls.enabled&&m.timeline.predicted?.alive,epoch);
 row.controlReadyMs=performance.now()-disconnectStart;
 row.stale=await h.student.evaluate(({epoch,protocolVersion})=>new Promise(resolve=>{
  const requestId='old-epoch-probe';
  function result(e){
   if(e.detail.requestId!==requestId)return;
   m.net.removeEventListener('command_result',result);
   resolve({accepted:e.detail.accepted,reason:e.detail.reason});
  }
  m.net.addEventListener('command_result',result);
  m.net.ws.send(JSON.stringify({...m.net.scope,connectionEpoch:epoch,protocolVersion,
   type:'INPUT_BATCH',requestId,lifeSeq:m.net.lifeSeq,payload:{commands:[{seq:90000,clientTick:90000,aim:{x:1,y:0},move:{x:-1,y:0}}]}}));
 }),{epoch,protocolVersion:PROTOCOL_VERSION});
 assert.deepEqual(row.stale,{accepted:false,reason:'SCOPE_MISMATCH'});
}
// WebSocket delivery is ordered. Delay only this student's handler, before
// decoding messages, never drop any event and never relabel this as Wi-Fi.
async function addDelay(){
 await h.student.evaluate(()=>{
  const ws=m.net.ws,receive=ws.onmessage;
  window.delayedMessages=0;
  ws.onmessage=e=>setTimeout(()=>{window.delayedMessages++;receive.call(ws,e);},75);
 });
}
async function firstInputs(row){
 if(group==='loss')await disconnect(row);
 const before=await h.rpc('classroom-state');
 row.beforeActions=before.actions;
 await Promise.all(pages.slice(1).map(input));
 await Promise.all(h.clients.map(async(c,i)=>{
  await c.next('SNAPSHOT',(s,m)=>m.matchId===c.scope.matchId&&s.self?.lifeSeq===0);
  for(const kind of ['attack','skill']){
   const r=await c.command('ACTION',{seq:1,kind,aim:{x:1,y:0},aimPower:1});
   assert.ok(r.accepted,'participant '+(i+1)+' '+kind+' '+r.reason);
   await delay(180);
  }
 }));
 await delay(900);
 const state=await h.rpc('classroom-state');
 row.actions=state.actions;
 const missed=row.actions.flatMap((x,i)=>x.attack&&x.skill&&x.move?[]:[i]);
 assert.equal(row.actions.length,players);
 assert.deepEqual(missed,[],'missing first authoritative input, see beforeActions/actions');
 for(const i of [0,players-1]){
  const a=before.actions[i],b=state.actions[i];
  assert.ok(b.move>a.move&&b.move<90000&&Math.hypot(b.x-a.x,b.y-a.y)>1,'movement after input '+i);
  assert.ok(b.attack>a.attack&&b.skill>a.skill,'attack + skill after input '+i);
 }
 if(group==='delay'){row.delayedMessages=await h.student.evaluate(()=>window.delayedMessages);assert.ok(row.delayedMessages>0);}
}
async function levelUp(row){
 row.crate=await h.rpc('classroom-evolution',{stage:'crate'});
 assert.equal(row.crate,true);
 await delay(650);
 row.growth=await h.rpc('classroom-evolution',{stage:'growth'});
 for(const p of row.growth)assert.ok(p.alive&&p.offered&&p.level>=2,'student XP offer');
 await Promise.all(pages.slice(1).map(p=>p.locator('#br-run-cards button:enabled').first().click()));
 await Promise.all(pages.slice(1).map(p=>p.locator('#br-run-owned .br-run-chip').first().waitFor()));
}
function checkAuthority(snapshot){
 assert.equal(snapshot.connected,players);assert.equal(snapshot.metrics.overloads,0);
 assert.ok(!snapshot.paused&&!snapshot.fault,'server paused or fault');
}
async function combat(row){
 const {round,plan}=row;
 const mark=async label=>{
  const checkpoint=await h.rpc('classroom-evolution');
  row.stages.push({stage:label,...checkpoint});
  assert.ok(!checkpoint.paused,'server paused');
  await segment(label);save();
 };
 await mark('battle');
 await h.rpc('classroom-run');
 await delay(650);await mark('legend');await delay(3600);
 await mark('dense');await firstInputs(row);
 await mark('growth');await levelUp(row);
 await delay(3000);
 const state=await h.rpc('classroom-state');
 checkAuthority(state);
 row.live=await all(active);
 for(const v of row.live){assert.equal(v.backend,backend);assert.equal(v.quality,quality);}
 for(const i of [0,players-1])assert.ok(state.actions[i].choices>0,'authoritative augment choice '+i);
 await mark('sustain');
 let nextVolley=900,nextSample=1800,browserMove=1;
 while(true){
  signal.throwIfAborted();
  const status=await h.rpc('classroom-evolution');
  row.lastFight=status;
  assert.ok(!status.paused,'server paused');
  if(status.phase==='RESULTS'||status.tick>=plan.seconds*60)break;
  if(status.tick>=nextSample){
   const s=await h.rpc('classroom-state');checkAuthority(s);
   row.stages.push({stage:'sustain',...status,memory:s.metrics.memory,screens:await all(active)});
   save();nextSample+=1800;
  }
  if(plan.seconds>20&&status.tick>=nextVolley){
   // Keep real WS traffic, cooldowns, movement and elimination filtering.
   const actors=(await h.rpc('classroom-state')).actions;
   for(const [i,c] of h.clients.entries()){
    const p=actors[i+1];if(!p.alive)continue;
    c.send('ACTION',{seq:nextVolley,kind:nextVolley%1200===0?'skill':'attack',aim:{x:p.x>0?-1:1,y:0},aimPower:1},true,'volley-'+nextVolley);
   }
   const key=browserMove++%2?'a':'d';
   await Promise.all(pages.slice(1).map(async(p,i)=>{
    if(!actors[i?players-1:0].alive)return;
    await p.keyboard.down(key);await delay(120);await p.keyboard.up(key);
   }));
   nextVolley+=300;
  }
  await delay(450);
 }
 await mark('late');
 row.natural=plan.natural||row.lastFight.phase==='RESULTS';
 if(!row.natural){
  assert.ok(row.lastFight.tick>=plan.seconds*60);
  await h.rpc('classroom-population',{alive:3});await delay(2300);
  const late=await h.rpc('classroom-evolution');
  row.stages.push({stage:'late-population',...late});
  if(late.phase==='BATTLE')await h.rpc('classroom-finish');
 }else{
  while(row.lastFight.phase==='BATTLE'){
   signal.throwIfAborted();
   row.lastFight=await h.rpc('classroom-evolution',{stage:'fight'});
   assert.ok(!row.lastFight.paused,'server paused');
   if(row.lastFight.phase==='BATTLE')await delay(900);
  }
 }
}
async function run(row){
 const {round,plan}=row;
 step('quiz');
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
 step('draft');await h.command('BEGIN_DRAFT');
 for(const p of pages.slice(1)){await p.locator('#br-reroll-btn').click();await p.waitForFunction(()=>m.ui.room.self.draft?.spent===1);}
 step('entry');await h.rpc('classroom-prepare');axes.clear();await h.command('START_BATTLE');await h.rpc('classroom-place',{round,evolution:true});
 for(const p of pages)await p.waitForFunction(()=>m.renderer.enabled&&!!m.timeline.samples.length);
 row.legends=await h.rpc('classroom-evolution',{stage:'overlap'});
 assert.deepEqual(row.legends,[true,true,true]);
 step('battle',plan.deadlineMs);
 await combat(row);
 step('results');
 await Promise.all(pages.map(p=>p.waitForFunction(()=>m.ui.room.phase==='RESULTS')));
 await segment('results');
 row.results=await all(()=>({tick:m.ui.room.result.finalizedTick,duration:m.ui.room.resultPresentation?.durationMs}));
 const state=await h.rpc('classroom-state');
 checkAuthority(state);
 row.metrics=state.metrics;delete row.metrics.lastClose;
 row.cpuMs=(state.cpu.user+state.cpu.system-start.cpu.user-start.cpu.system)/1000;
 row.elapsedMs=state.metrics.uptimeMs-start.metrics.uptimeMs;row.bytes=state.metrics.sentBytes-start.metrics.sentBytes;
 row.battleSeconds=row.results[0].tick/60;
 assert.ok(row.results.every(x=>x.tick===row.results[0].tick&&x.duration===contract.victoryMs),'single winner duration');
 if(row.natural&&contract.field){
  assert.equal(row.lastFight.alive,1);
  assert.ok(['issued','resolved'].includes(row.lastFight.finalSupply),'final opportunity');
 }
 await Promise.all(pages.map(p=>p.locator('#br-results').waitFor()));
 step('rematch');
 await segment('rematch');
 await h.command('REMATCH');
 await Promise.all(pages.map(p=>p.waitForFunction(()=>m.ui.room.phase==='LOBBY'&&m.net.ws.readyState===1&&!m.net.restoring)));
 await delay(250);
 row.clean=await all(active);
 row.screens=await all(summary);
 const final=await h.rpc('classroom-state');row.disposed=final.disposed;
 checkAuthority(final);
 assert.equal(unexpected,0);
 assert.ok(final.peers.every(p=>!p.queue&&!p.bytes&&!p.pending&&!p.profile));
 assert.deepEqual(row.disposed,{disposed:true,callbacks:false,inputs:0,players:0,entities:0});
 for(const [i,v] of row.clean.entries()){
  const screen=row.screens[i];
  assert.ok(screen.winner.some(w=>w.visible&&w.tick===row.results[0].tick&&(!contract.field||w.field===w.tick)),'winner field receipt');
  assert.deepEqual(screen.close,group==='loss'&&i===1?[[1012,'fixture']]:[]);
  assert.equal(screen.lost,0);
  assert.ok(screen.frame.n>0&&v.connected);
  assert.equal(v.field.bytes,0);assert.ok(!v.crates?.bytes&&!v.crates?.entries);
  assert.ok(!v.gameRaf&&!v.turn&&!v.supplemental&&!v.history&&!v.pendingInputs&&!v.prediction);
  assert.equal(v.backend,backend);assert.equal(v.quality,quality);
  assert.ok(!v.inputs&&!v.sprites&&!v.textures&&!v.labels&&!v.snapshots&&!v.profiles&&!v.pending);
  for(const k of ['intervals','listeners','raf'])assert.equal(v.raf[k],rows[0].clean[i].raf[k],k);
 }
 assert.deepEqual(h.errors,[]);row.status='PASS';save();console.log('round',round,row.battleSeconds,row.screens.map(x=>x.frame.p95));
}
async function execute(){
 for(let round=1;round<=rounds;round++){
  const row={round,plan:roundPlan(players,rounds,group,round),stages:[],status:'RUNNING'};rows.push(row);
  if(!h){step('prepare',60000);await setup();}
  await run(row);
  if(group==='fresh'&&round<rounds){
   step('cleanup');stopBots();await h.close();h=null;pages=null;
  }
 }
}
function classify(e){
 if(/timeout/i.test(e.message))return 'TIMEOUT';
 if(/^CANCELLED/.test(e.message))return 'CANCELLED';
 if(/^(FIXTURE_|PAGE_CRASH|browserType\.)/.test(e.message))return 'INFRA_FAILURE';
 return 'FAIL';
}
try{
 await Promise.race([execute(),fatal]);
 report.status='PASS';
}catch(e){
 clearTimeout(deadline);stopBots();
 report.status=classify(e);
 const row=rows.at(-1);if(row?.status==='RUNNING')row.status=report.status;
 report.failure={stage:report.current?.stage,code:e.code??e.name,
  reason:e.message.split('\n')[0].replace(/[^A-Za-z0-9 .:_-]/g,'').slice(0,120),
  line:e.stack.split('\n').find(x=>x.includes('classroom364.mjs'))?.split('classroom364.mjs').pop()};
 save();
 console.error(report.failure);process.exitCode=1;
 try{
  const {phase,paused,connected,metrics,actions}=await bounded(h.rpc('classroom-state'),1500,'PROBE_TIMEOUT');
  Object.assign(report.failure,{phase,paused,connected,actions,overloads:metrics.overloads,step:metrics.stepCpu,gap:metrics.snapshotGap,debt:metrics.debtMs});
  report.failure.screens=await bounded(all(summary),2000,'SUMMARY_TIMEOUT');
 }catch{}
}finally{
 clearTimeout(deadline);stopBots();save();
 const watchdog=setTimeout(()=>{report.cleanup='TIMEOUT';if(report.status==='PASS')report.status='TIMEOUT';save();process.exit(1);},30000);
 try{
  signal.throwIfAborted();
  controller.abort(Error('CLEANUP'));
  await h?.close();report.cleanup='PASS';
 }catch(e){report.cleanup=classify(e);process.exitCode=1;if(report.status==='PASS')report.status=report.cleanup;console.error(e);}
 finally{
  if(browser?.isConnected())await bounded(browser.close(),5000,'BROWSER_CLEANUP_TIMEOUT').catch(()=>{process.exitCode=1;report.cleanup='TIMEOUT';if(report.status==='PASS')report.status='TIMEOUT';});
  report.naturalRounds=rows.filter(r=>r.natural&&r.results).length;
  report.battleSeconds=rows.reduce((sum,r)=>sum+(r.battleSeconds||0),0);
  save();watchdog.unref();
 }
}
