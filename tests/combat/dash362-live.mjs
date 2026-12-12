import assert from 'node:assert/strict';
import fs from 'node:fs';
import {auditHarness,delay} from '../fidelity-v33-2/harness.mjs';
import {batchFixture} from '../simulation-fixture.mjs';
import {stepWorld} from '../../packages/engine/src/index.js';
import {cases,prepare,near} from './dash362-scenarios.mjs';

const renderer=process.argv[2]||'canvas',dir='artifacts/v36-2/dash-'+renderer;
fs.mkdirSync(dir,{recursive:true});
const h=await auditHarness({players:6,renderer,viewport:{width:1120,height:720},studentContext:{hasTouch:true}});
const {room,student:page}=h,rows=[];
async function drag(touch){
 const rect=await page.locator('#br-legendary').boundingBox(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
 if(touch){
  const cdp=await page.context().newCDPSession(page);
  const dispatch=(type,d=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{id:1,x:x+d,y}]});
  await dispatch('touchStart');await dispatch('touchMove',54);
  return async cancel=>{await dispatch(cancel?'touchCancel':'touchEnd');await cdp.detach();};
 }
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+55,y);
 return ()=>page.mouse.up();
}
try{
 await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');
 for(const [i,m] of room.students().entries())m.draft.abilityId=i?'emoji-003':'emoji-056';
 await h.command('START_BATTLE');
 await page.waitForFunction(()=>auditApp.renderer.enabled&&auditApp.renderer.cameraPose);
 room.fixtureFrozen=true;
 const w=room.world,g=w.game;
 w.brFarm.dispose(g);
 await page.bringToFront();
 for(const [i,key] of cases.entries()){
  console.log('case',key);
  // Each setup seeks past the previous cooldown. The full command, windup,
  // sweep and damage resolution are stepped on the unmodified authority.
  g.frame+=75;
  const s=prepare(w,key),p=s.p;
  for(const a of g.participants)a.warpSeq=(a.warpSeq||0)+1;
  h.staticState();h.publish();
  await page.waitForFunction(at=>auditApp.timeline.renderTick>=at&&auditApp.timeline.predicted?.legendary?.phase==='held',g.frame,{timeout:5000});
  const previous=p.firedLegendarySeq||0;
  if(key==='front'){
   const cancel=await drag(true);await cancel(true);
   await delay(125);assert.ok(!w.actionPending.get(p.remoteId)?.length);assert.equal(p.firedLegendarySeq||0,previous);
  }
  const touch=!!(i%2);
  if(key==='latency'){
   const epoch=await page.evaluate(()=>auditApp.net.scope.connectionEpoch);
   await drag(false);await page.reload();await page.mouse.up();
   await page.evaluate(async()=>{window.auditApp=await import('/src/main.js');});
   await page.waitForFunction(()=>auditApp.timeline.predicted?.legendary?.phase==='held'&&auditApp.renderer.cameraPose);
   assert.ok(await page.evaluate(old=>auditApp.net.scope.connectionEpoch>old,epoch));
   assert.ok(!w.actionPending.get(p.remoteId)?.length);
   await page.evaluate(()=>{
    const net=auditApp.net,send=net.command.bind(net);
    net.command=async(type,...args)=>{
     if(type==='ACTION'){
      const start=performance.now();
      await new Promise(resolve=>setTimeout(resolve,180));
      window.commandDelay=performance.now()-start;
     }
     return send(type,...args);
    };
   });
  }
  await page.evaluate(()=>{
   if(!window.observedCommands){
    const net=auditApp.net,command=net.command.bind(net);
    net.command=(type,payload)=>{if(type==='ACTION')window.observedCommands.push(payload);return command(type,payload);};
   }
   window.observedCommands=[];
  });
  const release=await drag(touch);
  await page.waitForFunction(()=>auditApp.renderer.aimGuide?.gauntlet===true,null,{timeout:5000});
  const a=await page.evaluate(()=>auditApp.renderer.aimGuide);
  console.log('guide',a.range,s.preview,a.dx,a.dy);
  near(a.range,s.preview);near(a.width,s.radius*2);near(a.dx,1);near(a.dy,0);
  if(['rear','front','wall-behind','concealed'].includes(key))await page.screenshot({path:dir+'/'+key+'.png'});
  await release();
  for(let n=0;n<150&&(p.firedLegendarySeq||0)===previous;n++)await delay(10);
  const q=await page.evaluate(()=>window.observedCommands);
  if(key==='latency')assert.ok(await page.evaluate(()=>window.commandDelay>=175));
  assert.equal(q?.length,1,key);const cmd=q[0];assert.equal(cmd.kind,'legendary');assert.equal(cmd.instanceId,p.legendary.id);
  near(cmd.aim.x,a.dx);near(cmd.aim.y,a.dy);
  assert.equal(p.legendary.punch.start,g.frame);
  for(let n=0;n<14;n++)batchFixture(room,()=>stepWorld(w));
  assert.equal(g.frame-p.legendary.punch.start,14);
  assert.equal(p.firedLegendarySeq,cmd.seq);
  near(p.legendary.punch.dir.x,a.dx);near(p.legendary.punch.dir.y,a.dy);
  s.beforeContact();
  for(let n=0;n<20&&p.legendary.punch;n++)batchFixture(room,()=>stepWorld(w));
  h.publish();
  const result=s.check();
  await page.waitForFunction(at=>auditApp.timeline.samples.at(-1).state.serverTick>=at,g.frame,{timeout:5000});
  assert.equal(await page.evaluate(()=>auditApp.timeline.predicted.gauntlet.charges),2);
  assert.equal(await page.evaluate(()=>!!auditApp.renderer.pixi),renderer==='pixi');
  rows.push({key,touch,guide:a.range,...result});
 }
 assert.deepEqual(h.errors,[]);
 console.log(renderer,'PASS',rows.length);
}finally{
 fs.writeFileSync(dir+'/results.json',JSON.stringify({renderer,rows,errors:h.errors},null,2));
 await h.close();
}
