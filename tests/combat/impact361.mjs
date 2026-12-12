// Local only. Real inputs, server contacts and WebSocket clients. The fixture
// advances physics in 3-tick groups, as in legends361, never the client clock.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {auditHarness,delay} from '../fidelity-v33-2/harness.mjs';
import {batchFixture} from '../simulation-fixture.mjs';
import {stepWorld} from '../../packages/engine/src/index.js';

const renderer=process.argv[2]||'canvas', baseline=process.env.IMPACT_BASELINE==='1';
assert.ok(['canvas','pixi'].includes(renderer));
const dir='artifacts/v36-1/browser-'+renderer+(baseline?'-base':'');
fs.mkdirSync(dir,{recursive:true});
const report={renderer,baseline,status:'FAIL',rounds:[],scenes:[],missing:[],physicalDevices:false};
const started=performance.now(),studentContext={viewport:{width:800,height:600},hasTouch:true};
const h=await auditHarness({players:1,renderer,quality:'balanced',viewport:{width:960,height:640},studentContext});
const pages=[],roles=['first','second','host'];
let w,g,p,q;
const all=fn=>Promise.all(pages.map((page,i)=>fn(page,i)));

// Observe the submitted pose, painter and edge primitives, not just state or
// the existence of FX in the timeline. Never inject client events or draw calls.
async function installProbe(){
 window.m=await import('/src/main.js');
 const r=m.renderer;
 let sample=null,previous=0,frameEdge=0,activeImpact=false,actors=[];
 const heap=()=>performance.memory?.usedJSHeapSize??null;
 window.beginImpact=()=>{
  previous=0;
  const pre={hammer:actors.some(a=>a.rw?.rework360?.hammer?.count===2),charge:actors.some(a=>a.rw?.hold?.kind==='charge')};
  sample={pre,heapStart:heap(),hits:[],freeze:{},smear:{},counts:{},flashes:[],impacts:0,edge:[],gap:[],draw:[]};
 };
 window.endImpact=()=>{
  const out=sample;sample=null;
  out.heapEnd=heap();out.pixi=!!r.pixi;out.error=r.lastRenderError||'';
  return out;
 };
 m.net.addEventListener('event',e=>{
  const {type,data:d,serverTick}=e.detail;
  if(sample&&type==='FX'&&d.kind==='hit'&&d.geometry?.confirmed&&d.amount>0){
   sample.hits.push({tick:serverTick,received:performance.now(),style:d.style,level:d.impactLevel,amount:d.amount,periodic:!!d.geometry.periodic,
    cursor:m.timeline.renderTick,latest:m.timeline.samples.at(-1)?.state.serverTick});
  }
 });
 const draw=r.draw.bind(r);
 r.draw=(v,t)=>{
  const start=performance.now();frameEdge=0;actors=v.actors;
  draw(v,t);
  if(!sample)return;
  sample.draw.push(performance.now()-start);
  if(previous)sample.gap.push(start-previous);
  previous=start;
  if(frameEdge)sample.edge.push(frameEdge);
  for(const hit of sample.hits)if(hit.firstDraw==null&&v.renderTick>=hit.tick){
   hit.firstDraw=start-hit.received;
   hit.logicalAge=(v.renderTick-hit.tick)/.06;
   const contact=v.effects.find(f=>f.tick===hit.tick&&f.kind==='hit');
   const hp=r.hpTrails?.get(contact?.targetId);
   if(hp)hit.bar={tick:hp.tick,previous:hp.lossAfter,loss:hp.lossTick,pending:hp.pendingUntil>t,active:hp.flashUntil>t};
  }
 };
 const image=r.image.bind(r);
 r.image=(...a)=>{
  const output=image(...a),pose=a[8];
  if(sample&&pose&&(pose.smear||pose.freezeMs)&&a[4].startsWith('actor-')){
   const actor=actors.find(v=>'actor-'+v.id===a[4]);
   if(actor?.alive&&(!r.pixi||r.sprites.get(a[4])?.visible)){
    const counts=sample.counts[actor.abilityId]??={freeze:0,smear:0};
    if(pose.freezeMs){sample.freeze[actor.abilityId]=pose.freezeMs;counts.freeze++;}
    if(pose.smear){sample.smear[actor.abilityId]=pose.smear;counts.smear++;}
   }
  }
  return output;
 };
 const paintAttack=r.paint.brPaintAttack.bind(r.paint);
 r.paint.brPaintAttack=(p,row,...args)=>{
  activeImpact=!!row[14];
  try{return paintAttack(p,row,...args);}finally{activeImpact=false;}
 };
 // The cached world painter is shared with the Canvas host layout helper.
 const makePainter=r.paint.brCombatPainter.bind(r.paint),seen=new WeakSet();
 r.paint.brCombatPainter=(...args)=>{
  const pen=makePainter(...args);
  if(!seen.has(pen)){
   seen.add(pen);
   const {circle,rect}=pen;
   pen.circle=(...a)=>{
    const output=circle.apply(pen,a);
    if(sample&&activeImpact&&a[2]>0&&a[3]==='#101526'&&a[4]>0)sample.impacts++;
    return output;
   };
   pen.rect=(...a)=>{
    const output=rect.apply(pen,a);
    if(sample&&a[4]==='#fff7cd'&&a[2]>0&&a[3]>0&&a[5]>0)sample.flashes.push(a[2]);
    return output;
   };
  }
  return pen;
 };
 await r.ready;
 if(r.pixi){
  const stroke=r.screen.stroke.bind(r.screen);
  r.screen.stroke=(style,...args)=>{
   const out=stroke(style,...args);
   if(style?.color===0xff2448)frameEdge=Math.max(frameEdge,style.alpha);
   return out;
  };
 }else{
  const c=r.ctx,stroke=c.strokeRect.bind(c);
  c.strokeRect=(...args)=>{
   stroke(...args);
   if(c.strokeStyle==='#ff2448')frameEdge=Math.max(frameEdge,c.globalAlpha);
  };
 }
}

async function ticks(n){
 assert.equal(n%3,0);
 for(let i=0;i<n;i+=3){
  for(let j=0;j<3;j++)batchFixture(h.room,()=>stepWorld(w));
  h.publish();await delay(50);
 }
}
async function place(distance){
 for(const [i,a] of [p,q].entries()){
  a.pos=new w.Vec2(i*distance,0);a.vel=new w.Vec2(0,0);
 }
 g.rebuildSpatialGrid();await ticks(9);
}
async function battle(...ids){
 await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');
 h.room.students().forEach((s,i)=>s.draft.abilityId=ids[i]);
 h.room.fixtureFrozen=true;await h.command('START_BATTLE');
 w=h.room.world;g=w.game;[p,q]=h.room.students().map(m=>w.byId.get(m.id));
 g.finalPhaseTriggered=true;w.brFarm.dispose(g);g.walls=[];g.smokes=[];
 for(const a of [p,q]){a.spawnProtectionUntilFrame=0;a.hp=a.maxHp=1000;}
 h.staticState();await place(120);
 await all(async page=>{
  await page.waitForFunction(()=>m.renderer.enabled&&m.timeline.samples.length);
  assert.equal(await page.evaluate(()=>!!m.renderer.pixi),renderer==='pixi');
 });
}
async function rematch(){
 await h.command('END');await all(page=>page.locator('#br-results').waitFor());
 await h.command('REMATCH');
 const cleanup=await all(async page=>{
  await page.waitForFunction(()=>m.ui.room.phase==='LOBBY'&&!m.renderer.enabled);
  return page.evaluate(()=>{
   const r=m.renderer;
   return {sprites:r.sprites.size,textures:r.textures.size,motions:r.legendMotions.size,hp:r.hpTrails?.size||0,
    poses:Object.values(r.poses).reduce((n,v)=>n+(v instanceof Map?v.size:0),0),held:!!m.controls.heldSkill,filter:r.canvas.style.filter};
  });
 });
 report.rounds.push({ids:[p.ability.id,q.ability.id],cleanup});
 for(const state of cleanup)assert.deepEqual(state,{sprites:0,textures:0,motions:0,hp:0,poses:0,held:false,filter:''});
}
async function act(i,kind,phase){
 const actor=[p,q][i],page=pages[i];
 const count=()=>page.evaluate(k=>m.controls.actions[k],kind);
 const seq=await count()+1;
 if(phase)await page.keyboard[phase==='PRESS'?'down':'up']('q');
 else if(!i)await page.locator('#br-'+kind).tap();
 else{
  const b=await page.locator('#br-'+kind).boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-70,y);await page.mouse.up();
 }
 assert.equal(await count(),seq,'one action per gesture');
 const until=performance.now()+4000;
 while(!w.actionPending.get(actor.remoteId)?.some(a=>a.kind===kind&&a.seq===seq&&(!phase||a.skillPhase===phase))){
  if(performance.now()>until)throw Error('EXACT_ACTION_NOT_RECEIVED '+kind+':'+seq);
  await delay(10);
 }
}
async function begin(){await all(page=>page.evaluate(()=>beginImpact()));}
async function end(name,{direct,dot,strong,smear,edge,ordinary}={}){
 const views=await all(page=>page.evaluate(()=>endImpact()));
 report.scenes.push({name,views});
 for(const [i,v] of views.entries()){
  // Aggregate every view failure for this one run. The final assertion fails
  // on any miss, including a zero-frame sample in the comparison version.
  const check=(ok,what)=>{if(!ok)report.missing.push([name,roles[i],what]);};
  check(v.pixi===(renderer==='pixi'),'renderer fallback');check(!v.error,'render error '+v.error);check(v.draw.length,'no frame');
  if(name==='hammer-3')check(v.pre.hammer,'two confirmed hammer strikes before third hit');
  if(name==='nika')check(v.pre.charge,'charge visible before release');
  if(direct)check(v.hits.some(hit=>!hit.periodic),'confirmed direct damage');
  if(dot)check(v.hits.some(hit=>hit.periodic),'confirmed periodic damage');
  if(baseline)continue;
  if(strong){
   for(const a of [p,q])check(v.freeze[a.ability.id]>=30&&v.freeze[a.ability.id]<=45,'freeze '+a.ability.id);
   check(v.impacts>0,'impact');check(v.flashes.length>0,'HP flash');
  }
  if(smear)check(v.smear[smear]>=1.15&&v.smear[smear]<=1.32,'smear '+smear);
  if(dot||ordinary||name.startsWith('hp-'))check(!v.impacts&&!v.flashes.length&&!Object.keys(v.freeze).length,'unexpected strong effect');
  if(edge&&i===0){
   if(edge===25)check(v.edge.some(a=>Math.abs(a-.08)<.001),'25% faint edge');
   if(edge===10)check(Math.max(...v.edge)>.13&&Math.max(...v.edge)-Math.min(...v.edge)>.01,'10% pulse');
  }else check(!v.edge.length,'unexpected warning on other/healthy view');
 }
}
try{
 const context=await h.browser.newContext(studentContext);h.contexts.push(context);
 await context.route(/dropbox/,r=>r.abort());
 const rival=await context.newPage();rival.on('pageerror',e=>h.errors.push(e.message));
 await rival.goto(h.url+'/?room='+h.room.code+'&renderer='+renderer);
 await rival.locator('#br-player-name').fill('Impact peer');await rival.locator('#br-join-btn').click();
 await rival.locator('#br-student-wait').waitFor();pages.push(h.student,rival,h.host);
 await all(page=>page.evaluate(installProbe));
 await battle('emoji-042','emoji-025');
 const start=p.pos.x;
 await h.student.keyboard.down('d');await ticks(9);await h.student.keyboard.up('d');
 assert.ok(p.pos.x>start,'keyboard movement');
 for(let n=1;n<=3;n++){
  await place(120);const hp=q.hp;
  await begin();await act(0,'attack');await ticks(60);
  assert.ok(q.hp<hp,'hammer hit '+n);
  assert.equal(p.rw.rework360.hammer?.count||0,n%3);
  await end('hammer-'+n,{direct:true,strong:n===3,ordinary:n!==3});
 }
 await place(120);const hp=p.hp;
 await begin();await act(1,'skill');await ticks(48);
 assert.ok(p.hp<hp,'fist skill');await end('fist',{direct:true,strong:true});
 for(const pct of [26,25,10,100]){
  p.hp=p.maxHp*pct/100;await ticks(15);
  await begin();await ticks(pct===10?72:24);
  await end('hp-'+pct,{edge:pct===25||pct===10?pct:0});
  if(pct===25||pct===10)await h.student.screenshot({path:dir+'/hp-'+pct+'.png'});
 }
 await rematch();

 await battle('emoji-155','emoji-152');await place(400);
 const nikaHp=q.hp;
 await act(0,'skill','PRESS');await ticks(123);assert.equal(p.rw.held360?.range,850);
 await begin();await act(0,'skill','RELEASE');await ticks(42);
 assert.equal(p.rw.held360,null);assert.ok(q.hp<nikaHp,'charged punch');
 await end('nika',{direct:true,strong:true});
 await place(120);const dotHp=p.hp;
 await begin();await act(1,'skill','PRESS');await ticks(48);assert.ok(p.hp<dotHp,'channel damage');
 await act(1,'skill','RELEASE');await ticks(12);assert.equal(q.rw.held360,null);
 await end('channel',{dot:true});await rematch();

 await battle('emoji-004','emoji-020');await place(640);
 const blinkHp=q.hp;
 await begin();await act(0,'skill');await ticks(36);
 assert.ok(p.pos.x>500&&q.hp<blinkHp,'blink lands and hits');
 await end('void',{direct:true,smear:p.ability.id});
 await place(360);const x=q.pos.x;
 await begin();await act(1,'skill');await ticks(51);
 assert.ok(q.pos.x<x-100,'nova dash');await end('nova',{smear:q.ability.id});
 await rematch();assert.deepEqual(h.errors,[]);
 assert.deepEqual(report.missing,[],'missing or incorrect visual output');
 report.status='PASS';
}catch(e){
 report.error=e.stack;process.exitCode=1;
 report.actors=[p,q].filter(Boolean).map(a=>({id:a.ability.id,x:a.pos.x,y:a.pos.y,hp:a.hp,aim:a.lastAimDir}));
}finally{
 report.ms=performance.now()-started;report.errors=h.errors;
 await h.close();fs.writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify({status:report.status,ms:report.ms,missing:report.missing,error:report.error,dir}));
}
