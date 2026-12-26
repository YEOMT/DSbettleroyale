import assert from 'node:assert/strict';
import fs from 'node:fs';
import {auditHarness,delay} from '../fidelity-v33-2/harness.mjs';
import {captureDeathSummary} from '../../packages/engine/src/world/participation.js';
import {stopEliminatedCombat} from '../../apps/server/src/ws/participation.js';
import {manifest} from '../../packages/content/src/manifest.js';
import {presets} from '../../packages/engine/src/practice/presets.js';

const dir='artifacts/practice365';
fs.mkdirSync(dir,{recursive:true});
const viewport={width:1024,height:768};
function probe(){
 window.log365={count:0,high:0,opened:0,commands:[],frames:[],active:[],replies:[]};
 window.Worker=class extends Worker{
  constructor(...args){
   if(log365.block)throw Error('fixture');
   super(...args);log365.opened++;log365.high=Math.max(log365.high,++log365.count);
  }
  postMessage(m){
   if(m.type==='start'){
    const keys=Object.keys(m).sort();
    log365.active.push(keys);
    if(log365.mismatch)m={...m,version:{...m.version,buildId:'wrong'}};
   }
   super.postMessage(m);
  }
  terminate(){log365.count--;super.terminate();}
 };
 const send=WebSocket.prototype.send;
 WebSocket.prototype.send=function(raw){
  if(log365.observe&&typeof raw==='string'){
   const m=JSON.parse(raw);if(m.type!=='PING')log365.commands.push(m.type);
  }
  return send.call(this,raw);
 };
}
const report={browserStudents:2,virtualStudents:18,trials:[],draws:[],input:[],viewport};
const h=await auditHarness({players:19,quality:'low',viewport,initScript:probe,studentContext:{hasTouch:true}});
const s=h.student,err=h.errors;
s.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,200));});
const wait=(p,id)=>p.waitForFunction(id=>auditApp.ui.practice.active?.state?.self.abilityId===id,id,{timeout:6500});
const click=(p,sel)=>p.locator(sel).click({timeout:4500});
const pick=(p,id)=>click(p,'[data-practice-id="'+id+'"]');
const idOf=p=>p.evaluate(()=>auditApp.ui.room.self.id);
const entry='.br-practice-actions button:first-child';
const end=async p=>{
 await p.locator('#br-results').waitFor({timeout:6000});
 assert.deepEqual(await p.evaluate(()=>[log365.count,!!document.querySelector('#practice-panel'),!!auditApp.ui.practice.active]),[0,false,false]);
};
try{
 const other=await h.browser.newContext({viewport});h.contexts.push(other);await other.addInitScript(probe);
 const b=await other.newPage();b.on('pageerror',e=>err.push(e.message));
 await b.goto(h.url+'/?renderer=canvas');await b.evaluate(async()=>{window.auditApp=await import('/src/main.js');});
 await b.fill('#br-join-code',h.room.code);await b.fill('#br-player-name','Fixture B');await click(b,'#br-join-btn');await b.locator('#br-student-wait').waitFor();
 await click(s,'#br-open-encyclopedia');
 assert.equal(await s.locator('[data-character-id]').count(),91);assert.equal(await s.locator('[data-practice-id]').count(),0);
 await click(s,'#br-close-encyclopedia');
 await h.battle();
 for(const p of [h.host,s,b]){
  assert.equal(await p.evaluate(()=>log365.opened),0);
  assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource').filter(r=>/\/worker-[\w-]+\.js|\/practice\//.test(r.name)).length),0);
 }
 const w=h.room.world,first=await idOf(s),second=await idOf(b);
 const ids=[...w.byId.keys()].filter(x=>x!==first&&x!==second);
 assert.equal(ids.length,18);
 const deaths=[first,second,...ids.slice(0,13)];
 const opponent=w.byId.get(ids.at(-1));
 for(const id of deaths){
  const a=w.byId.get(id);a.alive=false;a.hp=0;
  if(id===first)a.lastDeathCause={kind:'attack',source:opponent.remoteId,ability:opponent.ability.id,skill:'일반 공격'};
  captureDeathSummary(w,a);
  assert.equal(stopEliminatedCombat(h.room,h.room.members.get(id)),true);
 }
 const students=[s,b];
 for(const p of students){
  await p.locator(entry).waitFor();
  await p.evaluate(()=>{log365.observe=true;});
 }
 const tick=w.game.frame;
 await Promise.all(students.map(p=>click(p,entry)));
 assert.deepEqual((await s.locator('[data-practice-id]').evaluateAll(rows=>rows.map(r=>r.dataset.practiceId))).sort(),manifest.roster.map(a=>a.id).sort());
 await s.fill('#br-catalog-name','   핵주먹  ');assert.equal(await s.locator('[data-practice-id]').count(),1);
 await click(s,'#br-rank-filters [data-value="F"]');assert.equal(await s.locator('[data-practice-id]').count(),0);
 await click(s,'#br-catalog-clear');assert.equal(await s.locator('[data-practice-id]').count(),91);
 const role=s.locator('#br-role-filters [data-value]:not([data-value="ALL"])').first();
 await role.click();
 const filtered=await s.locator('[data-practice-id]').count();
 assert.ok(filtered>0&&filtered<91);
 await click(s,'#br-role-filters [data-value="ALL"]');
 await click(s,'#br-close-encyclopedia');
 await click(s,entry);
 assert.equal(await s.locator('[data-practice-id]').count(),91);
 assert.equal(await s.evaluate(()=>log365.opened),0);
 const started=Date.now();
 await Promise.all(students.map(p=>pick(p,'emoji-025')));
 await Promise.all(students.map(p=>wait(p,'emoji-025')));report.firstMs=Date.now()-started;
 await s.evaluate(()=>{const {ui}=auditApp;const active=ui.practice.active;
  ui.receive('participation_state',ui.room.self.participation);ui.renderRoom(ui.room);
  if(ui.practice.active!==active)throw Error('duplicate reset');});
 await s.keyboard.press('Space');
 await s.waitForFunction(()=>auditApp.ui.practice.active.state.self.actions.firedAttack>0);
 await s.keyboard.press('q');
 await s.waitForFunction(()=>auditApp.ui.practice.active.state.self.actions.firedSkill>0);
 await s.screenshot({path:dir+'/wall.png'});
 const groups=new Map();
 for(const [id,[preset]] of presets)if(!groups.has(preset))groups.set(preset,id);
 assert.equal(groups.size,18);
 const choices=[...new Set([...groups.values(),...['098','099','101','102','105','131','132','147','152','154','155','156','092','038','042','025'].map(n=>'emoji-'+n)])];
 for(const id of choices){
  await click(s,'.swap');
  const before=Date.now();
  await pick(s,id);await wait(s,id);
  const trial={id,ms:Date.now()-before};report.trials.push(trial);
  assert.equal(await s.evaluate(()=>auditApp.ui.practice.active.state.preset),presets.get(id)[0]);
  await s.keyboard.down('q');await delay(90);await s.keyboard.up('q');
  await s.waitForFunction(()=>auditApp.ui.practice.active?.state?.self.actions.firedSkill>0,null,{timeout:2300});
  console.log('skill',id,trial.ms);
 }
 for(let i=choices.length;i<30;i++){await click(s,'.reset');await wait(s,choices.at(-1));}
 await click(s,'.reset');await wait(s,choices.at(-1));
 await s.evaluate(()=>{log365.frames=[];});
 const gaps=await s.evaluate(async()=>{
  const latency=[];
  let prev,raf;
  function sample(){
   const seq=auditApp.ui.practice.active.state.snapshotSeq;
   if(seq!==prev){prev=seq;log365.frames.push(performance.now());}
   raf=requestAnimationFrame(sample);
  }
  sample();
  for(let i=0;i<24;i++){
   const get=()=>auditApp.ui.practice.active.state.self;
   const key=i%2?'a':'d',x=get().x,start=performance.now();
   const change=type=>document.querySelector('#practice-panel').dispatchEvent(new KeyboardEvent(type,{key,bubbles:true}));
   change('keydown');
   while(get().x===x&&performance.now()-start<1200)await new Promise(requestAnimationFrame);
   if(get().x===x)throw Error('no local movement');
   latency.push(performance.now()-start);change('keyup');await new Promise(r=>setTimeout(r,120));
  }
  cancelAnimationFrame(raf);
  return {latency,gaps:log365.frames.slice(1).map((t,i)=>t-log365.frames[i])};
 });
 report.input=gaps.latency;report.draws=gaps.gaps;
 const touch=await s.context().newCDPSession(s);
 const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints});
 const center=async(sel,id)=>{const r=await s.locator(sel).boundingBox();return {id,x:r.x+r.width/2,y:r.y+r.height/2};};
 const stick=await center('.dojo-stick',1),attack=await center('.dojo-attack',2);
 stick.x+=32;
 await send('touchStart',stick);await send('touchStart',stick,attack);await send('touchMove',stick,{...attack,y:attack.y-45});await send('touchEnd',stick);await send('touchEnd');
 await s.waitForFunction(()=>auditApp.ui.practice.active.state.self.actions.firedAttack>0,null,{timeout:2000});
 await send('touchStart',await center('.dojo-skill',3));await send('touchCancel');
 await s.setViewportSize({width:390,height:844});await delay(200);
 assert.equal(await s.evaluate(()=>auditApp.ui.practice.active.state.self.actions.firedSkill),0);
 await s.screenshot({path:dir+'/portrait.png'});
 await s.evaluate(()=>window.dispatchEvent(new Event('blur')));await delay(150);
 const frozen=await s.evaluate(()=>auditApp.ui.practice.active.state.serverTick);await delay(180);
 assert.equal(await s.evaluate(()=>auditApp.ui.practice.active.state.serverTick),frozen);
 await s.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await s.waitForFunction(t=>auditApp.ui.practice.active.state.serverTick>t,frozen);
 await s.setViewportSize(viewport);
 for(const fault of ['mismatch','block']){
  await click(s,'.back');await click(s,entry);
  await s.evaluate(f=>{log365[f]=true;},fault);
  await pick(s,choices.at(-1));await s.getByText('다시 시도',{exact:true}).waitFor({timeout:6500});
  await s.evaluate(f=>{log365[f]=false;},fault);await s.getByText('다시 시도',{exact:true}).click();
  await wait(s,choices.at(-1));
 }
 assert.equal(w.game.frame,tick);
 for(const p of students){
  const observed=await p.evaluate(()=>({high:log365.high,commands:log365.commands,count:log365.count,active:log365.active}));
  assert.deepEqual(observed.commands,[]);assert.equal(observed.high,1);assert.equal(observed.count,1);
  for(const keys of observed.active)assert.deepEqual(keys,['generation','id','mode','paused','type','version']);
 }
 h.room.members.get(first).peer.socket.close(1012,'fixture');
 await s.waitForFunction(()=>!auditApp.ui.practice.active&&!auditApp.net.restoring&&auditApp.net.ws.readyState===1&&auditApp.ui.practice.allowed());
 await click(s,entry);await pick(s,'emoji-155');await wait(s,'emoji-155');
 await s.keyboard.down('q');
 await h.command('END');await Promise.all(students.map(end));
 await s.keyboard.up('q');await h.command('REMATCH');await s.locator('#br-student-wait').waitFor();
 h.room.fixtureFrozen=false;
 await h.command('CONFIGURE',{drawRule:'normal'});
 await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');
 h.room.members.get(first).draft.abilityId='emoji-025';
 await h.command('START_BATTLE');
 await s.waitForFunction(()=>auditApp.controls.enabled&&auditApp.ui.selfState?.alive);
 await s.keyboard.press('Space');await s.waitForFunction(()=>auditApp.ui.selfState?.actions.firedAttack>0,null,{timeout:2500});
 await s.keyboard.down('q');await delay(150);await s.keyboard.up('q');await s.waitForFunction(()=>auditApp.ui.selfState?.actions.firedSkill>0,null,{timeout:2500});
 // Keep the authority ticking this time. Lose a participant, then determine
 // the winner with a real final step while a local time stop is active.
 const active=h.room.world,game=active.game,loser=active.byId.get(first),winner=active.byId.get(second);
 loser.hp=0;loser.alive=false;captureDeathSummary(active,loser);
 stopEliminatedCombat(h.room,h.room.members.get(first));
 const startTick=game.frame;
 await click(s,entry);await pick(s,'emoji-154');await wait(s,'emoji-154');
 await s.keyboard.press('q');
 await s.waitForFunction(()=>auditApp.ui.practice.active.state.self.actions.firedSkill>0);
 assert.ok(game.frame>startTick&&winner.alive);
 await s.evaluate(()=>{
  const {ui}=auditApp,receive=ui.receive.bind(ui);
  ui.receive=(type,data)=>{
   if(type!=='room_state'||data.phase!=='RESULTS')return receive(type,data);
   const start=performance.now();receive(type,data);
   log365.sameTask=!ui.practice.active&&!log365.count&&!document.querySelector('#practice-panel');
   requestAnimationFrame(()=>{log365.handoff=performance.now()-start;});
  };
 });
 for(const p of game.participants)if(p!==winner&&p.alive){p.alive=false;p.hp=0;captureDeathSummary(active,p);}
 game.refreshAliveCache();
 await s.locator('#br-victory').waitFor({timeout:4000});
 await Promise.all(students.map(end));
 assert.equal(await s.evaluate(()=>log365.sameTask),true);
 report.handoffMs=await s.evaluate(()=>log365.handoff);
 assert.equal(h.room.resultPresentation.winnerId,second);
 // The draw policy belongs to the live room. Neither a catalogue filter
 // nor an off-rank practice pick may change a real draft or reroll budget.
 for(const drawRule of ['f-only','s-only']){
  await h.command('REMATCH');await s.locator('#br-student-wait').waitFor();
  h.room.fixtureFrozen=false;
  await h.command('CONFIGURE',{drawRule});await h.battle();
  assert.equal(h.room.config.drawRule,drawRule);
  const member=h.room.members.get(first),avatar=h.room.world.byId.get(first);
  const before=structuredClone(member.draft);
  avatar.hp=0;avatar.alive=false;captureDeathSummary(h.room.world,avatar);
  assert.equal(stopEliminatedCombat(h.room,member),true);
  await click(s,entry);
  assert.deepEqual((await s.locator('[data-practice-id]').evaluateAll(rows=>rows.map(r=>r.dataset.practiceId))).sort(),manifest.roster.map(a=>a.id).sort());
  await role.click();assert.equal(await s.locator('[data-practice-id]').count(),filtered);
  await click(s,'#br-catalog-clear');
  const different=manifest.roster.find(a=>a.tier===(drawRule==='f-only'?'S':'F')).id;
  assert.notEqual(different,before.abilityId);
  await pick(s,different);await wait(s,different);
  assert.deepEqual(member.draft,before);
  await h.command('END');await end(s);
 }
 assert.deepEqual(err,[]);console.log('practice365 complete',JSON.stringify(report));
}catch(e){console.error(e,err);throw e;}
finally{fs.writeFileSync(dir+'/report.json',JSON.stringify(report));await h.close();}
