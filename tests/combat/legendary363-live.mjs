// Real browser input -> WS -> authority -> per-view snapshots -> painted badges.
// Fixture controls the battlefield, pickups and simulation clock, never acceptance.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {auditHarness,delay} from '../fidelity-v33-2/harness.mjs';
import {batchFixture} from '../simulation-fixture.mjs';
import {stepWorld} from '../../packages/engine/src/index.js';
import {giveLegendary} from '../../packages/engine/src/combat/legendary.js';
import {LEGENDARY,LEGENDARY_KINDS} from '../../packages/content/src/legendary-config.js';

const renderer=process.argv[2]||'canvas',dir='artifacts/v36-3/controls-'+renderer;
fs.mkdirSync(dir,{recursive:true});
const h=await auditHarness({players:6,renderer,quality:'low',viewport:{width:1120,height:720},
 studentContext:{viewport:{width:844,height:390},hasTouch:true,isMobile:true}});
const {room,student,host}=h,report={renderer,status:'FAIL',scenes:[]};
const until=async(fn,label)=>{
 const end=performance.now()+3000;
 while(!fn()&&performance.now()<end)await delay(10);
 assert.ok(fn(),label);
};
const slot=student.locator('#br-legendary');
const center=async node=>{
 const b=await node.boundingBox();
 assert.ok(b&&b.width>=44&&b.height>=44);
 return {x:b.x+b.width/2,y:b.y+b.height/2};
};
function observe(id){
 const r=auditApp.renderer,draw=r.draw.bind(r),image=r.image.bind(r);
 let painted;
 r.image=(source,x,y,radius,key,...rest)=>{
  if(key==='legendary-'+id)painted=Object.keys(r.legendaryBadges).find(k=>r.legendaryBadges[k]===source);
  return image(source,x,y,radius,key,...rest);
 };
 r.draw=(view,now)=>{
  painted=null;
  draw(view,now);
  const a=view.actors.find(v=>v.id===id);
  window.legendaryFrame={tick:view.renderTick,painted,actor:!!a,phase:a?.legendary?.phase,
   spheres:view.spheres?.length||0,backend:r.pixi?'pixi':'canvas',error:r.lastRenderError||null};
 };
}
try{
 const bot=h.clients.pop(),ctx=await h.browser.newContext({viewport:{width:980,height:640},hasTouch:true});
 h.contexts.push(ctx);
 await ctx.addInitScript(token=>sessionStorage.setItem('dsbr-resume',token),bot.session.token);
 await ctx.route(/dropbox/,route=>route.abort());
 const other=await ctx.newPage();
 other.on('pageerror',e=>h.errors.push(e.message));
 await other.goto(h.url+'/?renderer='+renderer);
 await other.locator('#br-student-wait').waitFor();
 await other.evaluate(async()=>{window.auditApp=await import('/src/main.js');});
 await bot.close();
 const pages=[host,student,other],all=fn=>Promise.all(pages.map(fn));
 await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');
 const members=room.students(),owner=members[0],victim=members.at(-1);
 for(const a of members)a.draft.abilityId=a===owner?'emoji-056':'emoji-003';
 await h.command('START_BATTLE');
 await all(page=>page.waitForFunction(()=>auditApp.renderer.cameraPose&&auditApp.timeline.samples.length));
 room.fixtureFrozen=true;
 const w=room.world,g=w.game,p=w.byId.get(owner.id),q=w.byId.get(victim.id);
 const v=(x,y=0)=>new w.Vec2(x,y);
 w.brFarm.dispose(g);g.walls=[];g.smokes=[];
 const advance=n=>{for(let i=0;i<n;i++)batchFixture(room,()=>stepWorld(w));};
 const scene=async(kind,phase,hidden=false)=>{
  h.publish();
  const rows=await all(async(page,index)=>{
   await page.waitForFunction(t=>window.legendaryFrame?.tick>=t,g.frame,{timeout:5000});
   const frame=await page.evaluate(()=>window.legendaryFrame);
   const visible=!(hidden&&index===2);
   assert.equal(frame.backend,renderer);assert.equal(frame.error,null);
   assert.equal(frame.actor,visible,JSON.stringify({kind,phase,index,frame}));
   assert.equal(frame.phase,visible&&phase?phase:undefined);
   assert.equal(frame.painted,visible&&phase?kind+(phase==='active'?'-active':''):null,JSON.stringify({kind,phase,index,frame}));
   assert.equal(frame.spheres,kind==='shinra'&&phase==='active'?1:0);
   if(phase)await page.screenshot({path:dir+'/'+kind+'-'+phase+(hidden?'-hidden':'')+'-'+index+'.png'});
   return frame;
  });
  report.scenes.push({kind,phase,hidden,rows});
  assert.equal(await slot.isVisible(),!!phase);
  assert.equal(await other.locator('#br-legendary').isVisible(),false);
  console.log(renderer,kind,phase||'expired',hidden?'hidden':'visible');
 };
 await all(page=>page.evaluate(observe,p.remoteId));
 await student.bringToFront();
 const attack=student.locator('#br-attack'),skill=student.locator('#br-skill');
 const start=[await center(attack),await center(skill)];
 const actions=[];
 const listen=()=>owner.peer.socket.on('message',data=>{
  const packet=JSON.parse(data.toString());
  if(packet.type==='ACTION')actions.push(packet.payload);
 });
 listen(); report.actions=[];
 for(const [caseIndex,kind] of [...LEGENDARY_KINDS,'shinra'].entries()){
  const keyboard=kind==='gauntlet'||caseIndex===LEGENDARY_KINDS.length;
  const actionStart=actions.length;let guide;
  g.frame+=12;
  for(const [i,a] of g.participants.entries()){
   a.pos=a===p?v(0):a===q?v(340):v(260*i,1540);a.vel=v(0);
   a.stunned=a.basicCooldown=a.cooldown=a.spawnProtectionUntilFrame=a.smokeRevealEnd=0;
   a.hp=a.maxHp;a.warpSeq=(a.warpSeq||0)+1;
  }
  g.smokes=[];g.walls=[];g.rebuildSpatialGrid();h.staticState();
  assert.ok(giveLegendary(w,g,p,kind));const item=p.legendary,hold=item.end;
  await scene(kind,'held');
  assert.equal(await student.evaluate(()=>{
   const m=document.querySelector('.br-escape-map')?.getBoundingClientRect();
   const b=document.querySelector('#br-legendary').getBoundingClientRect();
   return !!m&&b.x<m.right&&b.right>m.x&&b.y<m.bottom&&b.bottom>m.y;
  }),false,'slot does not cover the minimap');
  assert.deepEqual([await center(attack),await center(skill)],start);
  const button=await center(slot),before=p.receivedLegendarySeq||0;
  if(kind==='gauntlet'){
   // Centre tap, return to centre, cancellation and Escape never spend or fire.
   await slot.tap();
   const {x,y}=button;
   await student.mouse.move(x,y);await student.mouse.down();await student.mouse.move(x-36,y);
   await student.mouse.move(x,y);await student.mouse.up();
   await student.mouse.move(540,194);await student.keyboard.down('f');
   await student.waitForFunction(()=>auditApp.renderer.aimGuide?.gauntlet);
   await student.keyboard.press('Escape');await student.keyboard.up('f');
   await delay(120);
   assert.equal(p.receivedLegendarySeq||0,before);assert.ok(!w.actionPending.get(p.remoteId)?.length);
   assert.equal(item.end,hold);
  }
  if(keyboard){
   await student.evaluate(async()=>{
    const {aimGuide}=await import('/src/render/aim-guide.js'),{controls:c,timeline:t,renderer:r}=auditApp;
    const sample=e=>{
     if(e.code!=='KeyF')return;
     removeEventListener('keyup',sample,true);
     const target=c.legendary.target(),view=t.samples.at(-1).state;
     window.releaseGuide=aimGuide(t.predicted,'legendary',target,t.static,t.kernel,t.collisionWalls(view),view.actors);
    };
    addEventListener('keyup',sample,true);
   });
   await student.mouse.move(574,195);await student.keyboard.down('f');
   await student.keyboard.down('w');await student.keyboard.down('f');
   await student.waitForFunction(kind=>auditApp.renderer.aimGuide?.[kind]&&auditApp.controls.movement().y<0,kind);
   await student.waitForFunction(k=>{
    const g=auditApp.renderer.aimGuide,target=auditApp.controls.legendary.target();
    return g?.[k]&&target&&Math.hypot(g.dx-target.aim.x,g.dy-target.aim.y)<.001;
   },kind);
   report[kind+'Painted']=await student.evaluate(()=>auditApp.renderer.aimGuide);
   await student.screenshot({path:dir+'/'+kind+'-moving.png'});
   await student.keyboard.up('f');await student.keyboard.up('w');
   guide=await student.evaluate(()=>window.releaseGuide);
   assert.ok(guide[kind]);
  }else if(kind==='shinra'){
   // The left pointer stays on the stick through an independent drag and release.
   const stick=await center(student.locator('#br-joystick')),cdp=await student.context().newCDPSession(student);
   const move={id:1,x:stick.x+28,y:stick.y},supply={id:2,...button};
   const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
   await touch('touchStart',move);await touch('touchStart',move,supply);
   await touch('touchMove',move,{...supply,x:supply.x+54});
   await student.waitForFunction(()=>auditApp.renderer.aimGuide?.shinra);
   const a=await student.evaluate(()=>({guide:auditApp.renderer.aimGuide,move:auditApp.controls.movement()}));
   guide=a.guide;
   assert.ok(a.move.x>.1);assert.equal(a.guide.range,700);assert.equal(a.guide.pullRadius,990);
   assert.equal(a.guide.radius,675);assert.equal(a.guide.blocked,false);
   await student.screenshot({path:dir+'/target.png'});
   await touch('touchEnd',{...supply,x:supply.x+54});
   assert.ok(await student.evaluate(()=>auditApp.controls.movement().x>.1));
   await touch('touchEnd',move);await cdp.detach();
  }else if(kind==='giant'){
   g.walls=[new w.Wall(151,0,8,400,0)];g.rebuildSpatialGrid();
   await slot.tap();
   await student.getByText('넓은 곳에서 사용하세요').waitFor({timeout:3000});
   assert.equal(item.end,hold);assert.equal(item.phase,'held');
   g.walls=[];g.rebuildSpatialGrid();await slot.tap();
  }else await student.keyboard.press('f');
  await until(()=>item.phase==='active','server did not accept '+kind);
  assert.equal(item.end-g.frame,LEGENDARY[kind].ticks);
  if(kind==='shinra'||kind==='gauntlet'){
   const packets=actions.slice(actionStart);assert.equal(packets.length,1);
   const [{aim,distance,kind:action,seq}]=packets;
   assert.equal(action,'legendary');assert.equal(p.firedLegendarySeq,seq);
   assert.equal(p.receivedLegendarySeq,seq);assert.equal(seq,before+1);
   assert.ok(Math.hypot(guide.dx-aim.x,guide.dy-aim.y)<.001,JSON.stringify({guide,aim}));
   const actual=item.point||item.punch.dir;
   if(kind==='shinra'){
    assert.ok(Math.abs(item.point.x-aim.x*distance)<.5&&Math.abs(item.point.y-aim.y*distance)<.5);
    assert.ok(Math.abs(guide.range-distance)<.5);
    if(!keyboard)assert.ok(Math.abs(item.point.x-700)<.5);
   }else{
    assert.equal(item.charges,2);
    assert.ok(Math.hypot(actual.x-guide.dx,actual.y-guide.dy)<.001);
   }
   report.actions.push({kind,keyboard,guide,received:packets.length,acceptedSeq:seq,aim,distance,actual:{x:actual.x,y:actual.y}});
  }
  if(kind==='hourglass'){
   await student.waitForFunction(()=>auditApp.timeline.predicted.legendary?.phase==='active');
   for(const {x,y} of start)await student.touchscreen.tap(x,y);
   await student.keyboard.press('Space');
   await delay(80);assert.ok(!w.actionPending.get(p.remoteId)?.length);
  }
  advance(6);await scene(kind,'active');
  if(kind==='shinra'){
   g.smokes=[new w.SmokeCover(0,0,100,7)];p.smokeRevealEnd=0;
   g.frame+=9;g.rebuildSpatialGrid();h.staticState();await scene(kind,'active',true);
   g.smokes=[];g.frame+=9;g.rebuildSpatialGrid();h.staticState();await scene(kind,'active');
  }
  if(kind==='hourglass'){
   const epoch=await student.evaluate(()=>auditApp.net.scope.connectionEpoch);
   await student.reload();
   await student.evaluate(async()=>{window.auditApp=await import('/src/main.js');});
   await slot.waitFor();await student.evaluate(observe,p.remoteId);
   await student.waitForFunction(old=>auditApp.net.scope.connectionEpoch>old&&auditApp.renderer.cameraPose,epoch);
   listen();
   assert.equal(await student.evaluate(()=>auditApp.timeline.predicted.legendary.end),item.end);
   advance(3);await scene(kind,'active');
  }
  advance(item.end-g.frame);assert.equal(p.legendary,null);
  await scene(kind,null);
 }
 await h.command('END');await all(page=>page.locator('#br-results').waitFor());
 await h.command('REMATCH');await all(page=>page.waitForFunction(()=>auditApp.ui.room.phase==='LOBBY'&&!auditApp.renderer.enabled));
 for(const page of pages)assert.equal(await page.evaluate(()=>document.querySelector('#br-legendary').hidden&&
  !auditApp.controls.legendary.drag&&!auditApp.renderer.legendaryStarts?.size),true);
 assert.deepEqual(h.errors,[]);report.status='PASS';
}catch(error){
 report.error=error.stack;process.exitCode=1;console.error(report.error);
}finally{
 report.errors=h.errors;console.log(renderer,report.status,h.errors.slice(0,3));
 fs.writeFileSync(dir+'/audit.json',JSON.stringify(report,null,2));await h.close();
}
