// Same checks and roster on both sides. One teacher and two real students,
// other students run full loopback WebSocket clients. No production controls.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {auditHarness,delay} from '../fidelity-v33-2/harness.mjs';

const [renderer,quality,count,study='field']=process.argv.slice(2);
const players=Number(count),mode=players===30?'team-capture':'solo';
assert.ok([20,30].includes(players)&&['field','gauntlet'].includes(study));
const pilot=process.argv.includes('--pilot');
const rounds=pilot?1:study==='gauntlet'?3:players===30?3:5;
const focus=['emoji-003','emoji-056','emoji-014','emoji-142','emoji-034','emoji-063','emoji-087','emoji-139','emoji-007','emoji-025','emoji-042','emoji-023'];
const viewport={width:844,height:640},area='artifacts/v36-2/stability';
const tag=[study,renderer,quality,players,pilot?'pilot':'full'].join('-');
fs.mkdirSync(area,{recursive:true});
const file=area+'/'+tag+'.json';
assert.ok(!fs.existsSync(file),'keep earlier execution records');
const release=JSON.parse(fs.readFileSync('dist/release.json'));
assert.deepEqual(release,JSON.parse(fs.readFileSync('dist/client/version.json')));
const report={release,renderer,quality,players,study,mode,rounds,pilot,focus,viewport,
 browsers:3,synthetic:players-2,scope:'one machine, separate server process; 100k HP stress fixture; no operating server',
 status:'PARTIAL',runs:[]};
const persist=()=>fs.writeFileSync(file,JSON.stringify(report,null,2));
process.env.SIGNATURE_INPUT_WINDOWS='1';
function disableField(){
 if(location.protocol!=='http:')return;
 const u=new URL(location.href);u.searchParams.set('fieldArt','off');history.replaceState(history.state,'',u);
}
function install(){
 const r=window.auditApp.renderer,draw=r.draw.bind(r);
 let prev=0,trace=null,points=new Map(),live=null;
 const stats=values=>{
  values.sort((a,b)=>a-b);
  const at=p=>values[Math.floor(p*(values.length-1))]??null;
  return {n:values.length,p50:at(.5),p95:at(.95),p99:at(.99),max:values.at(-1)??null};
 };
 const resources=()=>({sprites:r.sprites.size,textures:r.textures.size,labels:r.labels.size,
  tiles:r.staticFloor.field.stats.tiles,stamps:r.staticFloor.field.stats.stamps,
  poses:r.poses.active.size,samples:auditApp.timeline.samples.length,effects:auditApp.timeline.effects.length});
 const count=(collection,key,tag)=>{
  const m=collection[key],set=m.set.bind(m),remove=m.delete.bind(m);
  m.set=(id,v)=>{if(live&&!m.has(id))live[tag].adds++;return set(id,v);};
  m.delete=id=>{const yes=remove(id);if(live&&yes)live[tag].removes++;return yes;};
 };
 count(r,'sprites','sprites');count(r,'textures','textures');
 window.probe362={
  start(){prev=0;points.clear();live={sprites:{adds:0,removes:0},textures:{adds:0,removes:0}};
   trace={gaps:[],draw:[],actor:[],shot:[],initial:resources(),heap:performance.memory?.usedJSHeapSize,builds:r.staticFloor.field.stats.builds};},
  end(){
   const v=trace;trace=null;
   const interval=v.gaps.reduce((sum,n)=>sum+n,0);
   const row={fps:interval?1000*v.gaps.length/interval:0,gap:stats(v.gaps),stall50:v.gaps.filter(n=>n>=50).length,
    draw:stats(v.draw),actorStep:stats(v.actor),shotStep:stats(v.shot),initial:v.initial,end:resources(),live,
    heap:[v.heap,performance.memory?.usedJSHeapSize],field:{...r.staticFloor.field.stats,theme:r.staticFloor.field.theme,
      newBuilds:r.staticFloor.field.stats.builds-v.builds},connected:auditApp.net.ws.readyState===1,backend:r.pixi?'pixi':'canvas',error:r.lastRenderError};
   live=null;points.clear();return row;
  },resources
 };
 r.draw=(view,now)=>{
  const t=performance.now();draw(view,now);
  if(!trace||!view)return;
  trace.draw.push(performance.now()-t);if(prev)trace.gaps.push(now-prev);prev=now;
  // Per-render displacement of the first continuous remote actor and shot.
  // Never join IDs, warps, life changes or missing samples across a gap.
  for(const [kind,p] of [['actor',view.actors.find(a=>a.alive&&a.id!==auditApp.timeline.predicted?.id)],['shot',view.shots[0]]]){
   const q=points.get(kind);
   if(p&&q&&p.id===q.id&&p.lifeSeq===q.lifeSeq&&p.warpSeq===q.warpSeq)trace[kind].push(Math.hypot(p.x-q.x,p.y-q.y));
   points.set(kind,p);
  }
 };
}
async function sample(on){
 const leg={on,rows:[],status:'FAIL'};report.runs.push(leg);persist();
 const art=study==='gauntlet'||on,glove=study==='gauntlet'&&on;
 process.env.GAUNTLET_ENABLED=String(glove);
 let h,timer;
 try{
  h=await auditHarness({renderer,quality,mode,players,viewport,studentContext:{hasTouch:true,isMobile:true},serverProcess:true,
   browserArgs:['--enable-precise-memory-info'],initScript:art?undefined:disableField});
  const bot=h.clients.pop(),ctx=await h.browser.newContext({viewport,hasTouch:true});
  h.contexts.push(ctx);
  if(!art)await ctx.addInitScript(disableField);
  await ctx.addInitScript(t=>sessionStorage.setItem('dsbr-resume',t),bot.session.token);
  await ctx.route(/dropbox/,r=>r.abort());
  const other=await ctx.newPage();
  other.on('pageerror',e=>h.errors.push(e.message));
  await other.goto(h.url+'/?renderer='+renderer);
  await other.locator('#br-student-wait').waitFor();await bot.close();
  const pages=[h.host,h.student,other],all=fn=>Promise.all(pages.map(fn));
  await other.evaluate(async()=>{window.auditApp=await import('/src/main.js');});
  await all(p=>p.evaluate(install));
  const sequences=new Map();
  let active=false,instanceId;
  timer=setInterval(()=>{
   for(const [i,c] of h.clients.entries()){
    c.messages=c.messages.filter(m=>!['SNAPSHOT','EVENT','EVENT_BATCH','PRIVATE_STATE'].includes(m.type));
    if(!active||c.room?.phase!=='BATTLE'||!c.snapshot?.self?.alive)continue;
    const seq=(sequences.get(c)||0)+1;sequences.set(c,seq);
    const aim={x:1,y:0};
    c.send('INPUT_BATCH',{commands:[{seq,clientTick:seq*6,move:{x:seq%20<10?.2:-.2,y:0},aim}]});
    const wield=i===0&&study==='gauntlet';
    const punch=wield&&glove&&instanceId&&c.snapshot.self.legendary?.id===instanceId;
    if(seq%10===1)for(const kind of wield?[punch?'legendary':'attack']:['attack','skill'])
     c.command('ACTION',{seq,kind,aim,aimPower:1,...(punch?{instanceId}:{})}).catch(()=>{leg.rejected=(leg.rejected||0)+1;});
   }
  },100);
  for(let i=0;i<rounds;i++){
   const row={index:i,status:'FAIL'};leg.rows.push(row);
   const id=await h.rpc('classroom-benchmark',{round:i+1});
   await all(page=>page.waitForFunction(id=>auditApp.net.scope.matchId===id&&auditApp.ui.room.matchId===id,id));
   await h.command('CONFIGURE',{mode,teamCount:2+i%3,graphicsPreset:quality,mapIndex:mode==='solo'?i%5:-1});
   await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');
   await h.rpc('stability362-teams');await h.rpc('polish-prepare',{focus});await h.command('START_BATTLE');
   await h.rpc('polish-place');sequences.clear();
   row.scene=await h.rpc('stability362-start');assert.equal(row.scene.enabled,glove);
   await all(page=>page.waitForFunction(()=>auditApp.renderer.enabled&&auditApp.renderer.cameraPose&&auditApp.timeline.samples.length));
   await h.rpc('classroom-run');
   for(const page of pages.slice(1)){
    await page.bringToFront();await page.keyboard.down('d');await delay(240);await page.keyboard.up('d');
    await page.locator('#br-attack').click();await delay(200);await page.locator('#br-skill').click();
   }
   await delay(700);
   const actions=(await h.rpc('polish-state')).actions;
   row.actions=[actions[0],actions.at(-1)].map(({attack,skill})=>({attack,skill}));
   assert.ok(row.actions.every(a=>a.attack>0&&a.skill>0));
   if(study==='gauntlet'){row.equipment=await h.rpc('stability362-equip');instanceId=row.equipment.instanceId;}
   active=true;await all(p=>p.evaluate(()=>probe362.start()));
   const before=await h.rpc('status');await h.rpc('polish-input-window');
   await delay(4300);if(study==='gauntlet')row.during=await h.rpc('stability362-charges');
   await delay(3700);
   const after=await h.rpc('status'),w=after.window;
   row.input=await h.rpc('polish-input-window');
   row.screens=await all(p=>p.evaluate(()=>probe362.end()));active=false;
   row.server={windowMs:w.windowMs,progressMs:w.simTime-before.window.simTime,
    cpuPerSec:w.cpuMs.total*1000/w.windowMs,rss:after.memory.rss,heap:after.memory.heapUsed,step:w.step,snapshot:w.snapshot,
    loop:w.eventLoop,gap:w.gap,bytes:w.transport.bytes,queue:w.queueBytes,buffer:w.bufferBytes,replaced:w.replacedSnapshots,
    debt:w.debt,machine:w.machine,overloadTrace:w.overloads,gc:w.gc,
    paused:after.paused,overloads:after.overloads,connected:after.connected};
   assert.equal(after.overloads,0);assert.ok(!after.paused);assert.equal(after.connected,players);
   if(glove)assert.ok(row.equipment.charges===3&&row.during.executed>0&&row.during.charges!==3,'glove actually used');
   for(const s of row.screens){
    assert.equal(s.backend,renderer);assert.ok(s.connected&&!s.error&&s.draw.n>0&&s.gap.n>0);
    assert.equal(s.field.theme,art?(mode==='solo'?i%5:5):-1);
   }
   if(on&&study==='field'&&(renderer==='canvas'||quality==='balanced')&&(players===20||i===0)){
    // Screenshots outside the measured interval. Host, mobile and secondary.
    await all((p,index)=>p.screenshot({path:area+'/'+tag+'-'+i+'-'+index+'.png'}));
   }
   await h.command('END');await all(p=>p.locator('#br-results').waitFor());
   await h.command('REMATCH');await all(p=>p.waitForFunction(()=>auditApp.ui.room.phase==='LOBBY'&&!auditApp.renderer.enabled));
   row.clean=await h.rpc('stability362-clean');
   row.residual=await all(p=>p.evaluate(()=>probe362.resources()));
   assert.deepEqual(row.clean,{world:true,slot:true,roster:0,moves:0,actions:0,events:0,students:players,connected:players,drafts:0});
   for(const residual of row.residual)assert.ok(Object.values(residual).every(n=>n===0));
   assert.deepEqual(h.errors,[]);row.status='PASS';persist();
   console.log(tag,on,i,row.status,row.screens.map(s=>s.gap.p95));
  }
  assert.ok(!leg.rejected,'all synthetic requests received responses');
  leg.status='PASS';
 }catch(e){
  leg.error=e.stack;
  const status=await h?.rpc('status').catch(()=>null);
  if(status)leg.failure={phase:status.phase,connected:status.connected,overloads:status.overloads,fault:status.fault};
  console.error(tag,on,leg.error);
 }finally{clearInterval(timer);persist();await h?.close();}
}
// Vite sets NODE_ENV during build. Start both isolated loopback processes
// with the exact same environment that the test runner inherited.
const initialEnv=process.env.NODE_ENV;
for(const on of [false,true]){
 if(initialEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=initialEnv;
 await sample(on);
}
const [a,b]=report.runs;
report.match=a.rows.length===rounds&&b.rows.length===rounds&&a.rows.every((r,i)=>r.scene&&r.scene.hash===b.rows[i].scene?.hash&&r.scene.seed===b.rows[i].scene.seed);
report.status=report.match&&report.runs.every(r=>r.status==='PASS')?'PASS':'FAIL';
persist();console.log(tag,report.status,report.match);if(report.status!=='PASS')process.exitCode=1;
