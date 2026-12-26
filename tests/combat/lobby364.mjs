import assert from 'node:assert/strict';
import fs from 'node:fs';
import {auditHarness} from '../fidelity-v33-2/harness.mjs';
const dir='artifacts/lobby364';
fs.mkdirSync(dir,{recursive:true});
// Collect image requests from navigation onwards. Other assets can fill
// Chromium's default Resource Timing buffer before the waiting screen.
function observeAssets(){
 window.loadedArt=[];
 const observer=new PerformanceObserver(list=>{
  for(const e of list.getEntries())if(/\/(?:lobby|title)364[-.].*webp/.test(e.name)){
   window.loadedArt.push([e.name.split('/').pop(),Math.round(e.duration),e.transferSize]);
  }
 });
 observer.observe({type:'resource',buffered:true});
}
const h=await auditHarness({players:2,renderer:'auto',quality:'low',initScript:observeAssets});
const {browser,host,student,errors}=h;
const home=await browser.newPage({reducedMotion:'reduce',hasTouch:true});
home.on('pageerror',e=>errors.push(e.message));
const report={browser:browser.version(),views:[]};
async function assets(page,id,expected){
 const {url,timing}=await page.evaluate(({id,expected})=>{
  const bg=getComputedStyle(document.getElementById(id),'::before').backgroundImage;
  const url=bg.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
  if(!url||!new URL(url).pathname.split('/').pop().startsWith(expected+'364'))throw Error('LOBBY_ART_MISMATCH '+id);
  return {url,timing:window.loadedArt.slice()};
 },{id,expected});
 report[expected+'Timing']=timing;
 // Chromium can paint a CSS background with no corresponding Resource
 // Timing entry. Inspect the actual document *before* the decode probe
 // can cause an additional request. A CSS URL alone is not evidence.
 const session=await page.context().newCDPSession(page);
 try{
  await session.send('Page.enable');
  const {frameTree}=await session.send('Page.getResourceTree');
  const images=frameTree.resources.filter(r=>r.type==='Image'&&r.url===url&&!r.failed&&!r.canceled);
  assert.equal(images.length,1,'missing/duplicate loaded '+expected+' image');
  const {content,base64Encoded}=await session.send('Page.getResourceContent',{frameId:frameTree.frame.id,url});
  assert.ok(base64Encoded);
  const bytes=Buffer.from(content,'base64');
  assert.ok(bytes.equals(fs.readFileSync('apps/client/src/art/'+expected+'364.webp')),expected+' bytes');
  report[expected+'Bytes']=bytes.length;
  await page.evaluate(async src=>{
   const image=new Image();image.src=src;await image.decode();
   if(!image.naturalWidth||!image.naturalHeight)throw Error('ART_DECODE_FAILED');
  },url);
  return images.map(r=>[r.url.split('/').pop(),r.mimeType,r.contentSize]);
 }finally{await session.detach();}
}
try{
 await home.addInitScript(observeAssets);await home.goto(h.url);
 await home.locator('#ws-host-secret').waitFor();
 assert.equal(await home.locator('#ws-host-secret').getAttribute('type'),'password');
 assert.match(await home.locator('.arena-footer').textContent(),/v36\.5\s/);
 await host.waitForFunction(()=>document.querySelectorAll('#br-host-roster .br-player-row').length===2);
 await host.waitForFunction(()=>document.querySelector('#br-qr canvas,#br-qr img,#br-qr svg'));
 await student.waitForFunction(()=>document.querySelector('#br-local-status').textContent.includes('Canvas'));
 await host.selectOption('#br-mode','team-capture');
 await host.waitForFunction(()=>auditApp.ui.room.config.mode==='team-capture');
 for(const [width,height] of [[1366,768],[1920,1080],[1024,768],[768,1024],[390,844],[844,390]]){
  for(const [p,id,controls] of [[home,'home',['join-code','player-name','join-btn','create-btn']],[host,'host-room',['room-code','qr','mode','quiz-default','start-quiz']],[student,'student-wait',['self-summary','local-quality','local-backend']]]){
   await p.setViewportSize({width,height});
   await p.evaluate(()=>document.querySelector('.br-screen:not(.br-hidden)')?.scrollTo(0,0));
   await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
   await p.screenshot({path:dir+'/'+id+'-'+width+'.png',mask:[p.locator('#br-room-code,#br-qr,#br-join-link,#br-student-room-pill')],maskColor:'#14456b'});
   const dimensions=await p.locator('#br-'+id).evaluate(el=>[el.clientWidth,el.scrollWidth,el.scrollHeight]);
   report.views.push({id,width,height,dimensions});
   for(const control of controls){
    const target=p.locator('#br-'+control);
    await target.evaluate(el=>el.scrollIntoView({block:'center'}));
    const ok=await target.evaluate(el=>{
     const b=el.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;
     return b.width>0&&b.left>=-1&&b.right<=innerWidth+1&&el.contains(document.elementFromPoint(x,y));
    });
    assert.ok(ok,[width,id,control].join(' '));
   }
   await p.locator('#br-'+id).evaluate(el=>{el.scrollTop=0;el.parentElement.scrollTop=0;});
  }
 }
 report.title=await assets(home,'br-home','title');report.lobby=await assets(student,'br-student-wait','lobby');
 assert.equal(report.titleTiming.length,1);assert.ok(report.titleTiming[0][0].startsWith('title'));
 assert.equal(report.title.length,1);assert.ok(report.title[0][0].startsWith('title'));
 assert.ok(report.lobby.some(([name])=>name.startsWith('lobby')));
 await student.selectOption('#br-local-quality','low');
 await host.selectOption('#br-graphics-preset','balanced');
 await student.waitForFunction(()=>auditApp.ui.room.config.graphicsPreset==='balanced'&&auditApp.renderer.session.roomMeta.graphicsPreset==='low');
 await student.selectOption('#br-local-backend','pixi');
 await student.waitForFunction(()=>auditApp.renderer.pixi);
 await student.selectOption('#br-local-backend','canvas');
 await student.waitForFunction(()=>!auditApp.renderer.pixi&&auditApp.renderer.ctx!==null);
 await student.reload();
 await student.locator('#br-student-wait').waitFor();
 assert.equal(await student.inputValue('#br-local-backend'),'canvas');
 assert.equal(await student.inputValue('#br-local-quality'),'low');
 await home.goto(h.url+'/?room='+h.room.code);
 await home.locator('#br-join-btn').waitFor();
 assert.equal(await home.inputValue('#br-join-code'),h.room.code);
 await home.setViewportSize({width:390,height:430});
 await home.fill('#br-player-name','Test');
 await home.tap('#br-join-btn');
 await home.locator('#br-student-wait').waitFor();
 await host.waitForFunction(()=>auditApp.ui.room.players.length===3);
 assert.deepEqual(errors,[]);report.status='PASS';
}catch(error){
 report.status='FAIL';console.error(error);throw error;
}finally{
 try{await home.close();await h.close();report.cleanup='PASS';}
 catch(error){
  report.cleanup=String(error.message).includes('TIMEOUT')?'TIMEOUT':'FAIL';
  report.status=report.cleanup;throw error;
 }finally{fs.writeFileSync(dir+'/layouts.json',JSON.stringify(report,null,2));}
}
