// Browser receipt, not an FPS estimate. Keep the real WS event, hit, pose
// and bitmap draws. Only the fixture layout and the simulation clock are fixed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {auditHarness,delay} from '../fidelity-v33-2/harness.mjs';
import {batchFixture} from '../simulation-fixture.mjs';
import {stepWorld} from '../../packages/engine/src/index.js';
import {prepare} from './dash362-scenarios.mjs';
const [renderer='canvas',quality='low']=process.argv.slice(2);
const h=await auditHarness({players:6,renderer,quality,viewport:{width:1024,height:768}});
const {room}=h,dir='artifacts/evolution364/'+renderer+'-'+quality;
fs.mkdirSync(dir,{recursive:true});
try{
 const other=h.clients.shift(),context=await h.browser.newContext({viewport:{width:1024,height:768}});
 await context.addInitScript(token=>sessionStorage.setItem('dsbr-resume',token),other.session.token);
 await context.route(/dropbox/,r=>r.abort());const target=await context.newPage();
 target.on('pageerror',e=>h.errors.push(e.name));await target.goto(h.url+'/?renderer='+renderer);
 await target.locator('#br-student-wait').waitFor();await other.close();
 const pages=[h.student,target,h.host],all=f=>Promise.all(pages.map(f));
 await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');
 room.students().forEach((m,i)=>m.draft.abilityId=i?'emoji-003':'emoji-056');
 room.fixtureFrozen=true;await h.command('START_BATTLE');
 const w=room.world,g=w.game;
 w.brFarm.dispose(g);g.frame+=75;
 const s=prepare(w,'front');
 h.staticState();h.publish();
 await all(async page=>{
  await page.evaluate(async()=>{window.m=await import('/src/main.js');});
  await page.waitForFunction(t=>m.renderer.enabled&&m.timeline.renderTick>=t,g.frame);
  assert.equal(await page.evaluate(()=>m.renderer.pixi?'pixi':'canvas'),renderer);
  await page.evaluate(id=>{
   const r=m.renderer,painter=r.paint.brCombatPainter,paint=r.image,draw=r.draw,wrapped=new WeakSet();
   window.receipt={gold:0,hurt:0,hit:0,max:0};
   m.net.addEventListener('event',({detail:e})=>{
    if(e.type==='FX'&&e.data.style==='gauntlet-punch'&&e.data.targetId===id&&e.data.geometry?.confirmed)
     receipt.contactAt=performance.now();
   });
   r.paint.brCombatPainter=(...args)=>{
    const ink=painter(...args),line=ink.line;
    if(wrapped.has(ink))return ink;
    wrapped.add(ink);
    ink.line=function(...args){
     const result=line.apply(this,args);if(args[4]==='#fff5ba')receipt.gold++;return result;
    };
    return ink;
   };
   r.image=function(...args){
    const result=paint.apply(this,args);
    if(args[8]?.hurt&&args[4].endsWith(id)){receipt.hurt++;receipt.max=Math.max(receipt.max,Math.abs(args[7]));}
    return result;
   };
   r.draw=function(v,t){
    draw.call(this,v,t);
    if(v.effects.some(e=>e.style==='gauntlet-punch'&&e.targetId===id&&e.geometry?.confirmed&&e.amount===140)){
     receipt.hit++;
     if(!window.capture&&receipt.gold&&receipt.hurt){
      // Take this exact frame now. PNG encoding for one observer must not
      // block the other two observers on a shared software GPU.
      receipt.captureAt=performance.now();
      window.capture=new Promise(resolve=>r.canvas.toBlob(blob=>{
       receipt.encodedAt=performance.now();
       if(!blob)return resolve(null);
       const reader=new FileReader();
       reader.onloadend=()=>resolve(reader.result);
       reader.readAsDataURL(blob);
      },'image/png'));
     }
    }
    receipt.hp=v.actors.find(a=>a.id===id)?.hp;
    receipt.tick=v.renderTick;receipt.seq=m.timeline.lastSeq;
   };
  },s.q.remoteId);
 });
 await h.student.evaluate(instanceId=>m.net.command('ACTION',{kind:'legendary',seq:1,instanceId,aim:{x:1,y:0},distance:660}),s.p.legendary.id);
 assert.ok(s.p.legendary.punch);
 const tick=()=>batchFixture(room,()=>stepWorld(w));
 for(let i=0;i<14;i++)tick();
 h.publish();
 await all(p=>p.waitForFunction(t=>m.timeline.renderTick>=t,g.frame));
 s.beforeContact();
 for(let i=0;i<20&&s.p.legendary.punch;i++)tick();
 const result=s.check();assert.equal(result.loss,140);h.publish();
 await delay(500);
 // The reliable contact can be submitted before the 20 Hz HP snapshot,
 // especially while the first PNG readback is blocking the compositor.
 // Enforce the original contact checkpoint *before* awaiting the matching
 // displayed snapshot; never replay the contact or renew its lifetime.
 const contacts=await all(p=>p.evaluate(()=>({...receipt,observedAt:performance.now(),latestSeq:m.timeline.lastSeq})));
 for(const r of contacts)assert.ok(r.hit>0&&r.hurt>0&&r.max>0&&r.gold>0&&r.gold<=r.hit,JSON.stringify(r));
 await all(p=>p.waitForFunction(({tick,seq})=>receipt.tick>=tick&&receipt.seq>=seq,
  {tick:g.frame,seq:room.snapshotSeq},{timeout:7000}));
 const screens=await all(p=>p.evaluate(()=>receipt));
 for(const [i,p] of pages.entries()){
  const png=await p.evaluate(()=>window.capture);
  assert.ok(png?.startsWith('data:image/png;base64,'));
  fs.writeFileSync(dir+'/contact-'+['attacker','victim','host'][i]+'.png',Buffer.from(png.split(',')[1],'base64'));
 }
 console.log(JSON.stringify({renderer,quality,loss:result.loss,hp:s.q.hp,contacts,screens}));
 fs.writeFileSync(dir+'/contact.json',JSON.stringify({renderer,quality,loss:result.loss,hp:s.q.hp,contacts,screens}));
 for(const r of screens){
  assert.equal(r.hp,s.q.hp);assert.ok(r.hit>0&&r.hurt>0&&r.max>0&&r.gold>0&&r.gold<=r.hit);
 }
 assert.deepEqual(h.errors,[]);
}finally{await h.close();}
