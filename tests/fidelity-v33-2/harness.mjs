import {randomBytes} from 'node:crypto';
import fs from 'node:fs';
import {browserTransportProbe} from '../combat/transport-probe.mjs';
import {bundledHarness} from '../combat/bundled-harness.mjs';
import {freezeableFixture} from '../simulation-fixture.mjs';
import {leaveGamePages} from '../leave-game-pages.mjs';
import {createServer} from 'vite';
import {fork} from 'node:child_process';
import {chromium,webkit} from 'playwright';
const {createGameServer}=await import(process.env.LOAD_BUILT==='1'?'../../dist/server/main.js':'../../apps/server/src/main.js');
import {connect} from '../integration/client.mjs';
import {getTeacherState,getHostVisibleState,getVisibleState,getStaticState} from '../../packages/engine/src/index.js';
import {snapshotEncoder} from '../../apps/server/src/ws/snapshot.js';
export const delay=ms=>new Promise(r=>setTimeout(r,ms));
// Vite build sets the parent's NODE_ENV to production. Never let that, an
// operator's credentials, or a previous trial's drain settings enter a fork.
export function fixtureEnvironment(env=process.env){
 const selected=Object.fromEntries(Object.entries(env).filter(([k])=>/^(?:PATH|SYSTEMROOT|WINDIR|TEMP|TMP|HOME|USERPROFILE|LANG|TZ|CI|LOAD_BUILT|BUILD_ID|POLISH_DIAGNOSTICS|LOAD_MEMORY_DIAGNOSTIC|CLASSROOM_(?:UPGRADE|FIXED_SEED|MAP|CONTROLS353|METER|MODE))$/i.test(k)));
 return {...selected,NODE_ENV:'test',HOST:'127.0.0.1',HOST_AUTH_SECRET:'test-host',
  ADMIN_SECRET:randomBytes(32).toString('hex'),ALLOWED_ORIGINS:'http://localhost:5173,http://127.0.0.1:5173'};
}
export async function bounded(operation,ms,reason){
 let timer;
 try{return await Promise.race([operation,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(reason)),ms);})]);}
 finally{clearTimeout(timer);}
}
export function fixtureChannel(child,onFatal=()=>{}){
 let seq=0,closing=false,failed,ready,refuse;
 const started=new Promise((yes,no)=>{ready=yes;refuse=no;}),pending=new Map();
 function fail(err){
  if(failed)return;
  failed=err;refuse(err);
  for(const p of pending.values()){clearTimeout(p.timer);p.reject(err);}
  pending.clear();
  if(!closing)onFatal(err);
 }
 child.on('error',e=>fail(Error('FIXTURE_CHILD_ERROR '+e.code)));
 child.on('exit',(code,signal)=>fail(Error('FIXTURE_CHILD_EXIT '+(signal||code))));
 child.on('disconnect',()=>fail(Error('FIXTURE_IPC_DISCONNECT')));
 child.on('message',m=>{
  if(m.ready){if(Number.isInteger(m.port)&&m.port>0)ready(m.port);else fail(Error('INVALID_FIXTURE_PORT'));return;}
  const p=pending.get(m.id);if(!p)return;
  pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error)):p.resolve(m.value);
 });
 function rpc(type,args={}){
  return new Promise((resolve,reject)=>{
   if(failed||!child.connected)return reject(failed||Error('FIXTURE_CLOSED'));
   const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('IPC_TIMEOUT '+type));},10000);
   pending.set(id,{resolve,reject,timer});
   try{child.send({id,type,...args},err=>{if(err)fail(Error('FIXTURE_IPC_SEND'));});}
   catch{fail(Error('FIXTURE_IPC_SEND'));}
  });
 }
 const kill=()=>{closing=true;if(child.exitCode===null&&!child.killed)child.kill();};
 return {started,rpc,kill,async close(){
  closing=true;
  try{if(!failed&&child.connected)await bounded(rpc('close'),5000,'FIXTURE_CLOSE_TIMEOUT');}
  finally{kill();}
 }};
}
export async function auditHarness({sharedBrowser,players=20,mode='solo',renderer='canvas',hostRenderer=renderer,studentRenderer=renderer,quality='balanced',viewport={width:1366,height:768},audio=false,browserArgs=[],studentContext={},browserEngine='chromium',initScript,serverProcess=false,onFatal=()=>{},onStage=()=>{},signal}={}){
 if(process.env.BROWSER_SOFTWARE_GL==='1')browserArgs=[...browserArgs,'--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
 let app,rpc,channel,vite,url,browser,closing;
 const contexts=[],errors=[],clients=[];
 function close(){
  if(closing)return closing;
  closing=(async()=>{
   let failure;
   async function stop(stage,fn,force){
    try{await bounded(fn(),6500,'HARNESS_CLEANUP_TIMEOUT '+stage);}
    catch(e){failure??=e;console.error('[fixture teardown]',stage,e.name);force?.();}
   }
   signal?.removeEventListener('abort',abort);
   try{
    if(browser&&url)await stop('pages',()=>leaveGamePages(browser,url));
    await Promise.all([
     stop('contexts',()=>Promise.all(contexts.map(c=>c.close()))),
     stop('virtual clients',()=>Promise.all(clients.map(c=>c.close())),()=>clients.forEach(c=>c.ws.terminate()))
    ]);
    await stop('vite',()=>vite?.close(),()=>vite?.httpServer?.closeAllConnections?.());
    await stop('authority',()=>app?.close());
    if(!sharedBrowser)await stop('browser',()=>browser?.close());
   }finally{channel?.kill();}
   if(failure)throw failure;
  })();
  return closing;
 }
 function abort(){close().catch(()=>{});}
 try{
 signal?.throwIfAborted();signal?.addEventListener('abort',abort,{once:true});
 if(serverProcess){
  channel=fixtureChannel(fork('tools/load/server.mjs',[],{windowsHide:true,env:fixtureEnvironment()}),onFatal);
  rpc=channel.rpc;
  const port=await bounded(channel.started,15000,'FIXTURE_START_TIMEOUT');
  app={address:{port},close:channel.close,...(process.env.LOAD_BUILT==='1'?{fingerprint:JSON.parse(fs.readFileSync('dist/release.json','utf8'))}:{})};
 }else {app=await createGameServer({port:0,hostSecret:'test-host'});if(process.env.LOAD_BUILT==='1')app.fingerprint=JSON.parse(fs.readFileSync('dist/release.json','utf8'));}
 const target='http://127.0.0.1:'+app.address.port;
 vite=process.env.CLASSROOM_BUNDLE==='1'?await bundledHarness(target):await createServer({configFile:'apps/client/vite.config.js',server:{watch:null,hmr:false,port:0,strictPort:false,proxy:{'/ws':{target:target.replace('http:','ws:'),ws:true},'/version':target,'/healthz':target}}});if(process.env.CLASSROOM_BUNDLE!=='1')await vite.listen();if(signal?.aborted){await vite.close();signal.throwIfAborted();}url='http://127.0.0.1:'+vite.httpServer.address().port;if(rpc)await rpc('fixture-origin',{origin:url});else app.config.origins.push(url);
 browser=sharedBrowser||await (browserEngine==='webkit'?webkit:chromium).launch({headless:true,args:browserArgs,...(browserEngine==='chromium'&&process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
 if(signal?.aborted){if(!sharedBrowser)await browser.close();signal.throwIfAborted();}
 onStage('admission');
 const video=process.env.COMBAT_VIDEO_DIR?{recordVideo:{dir:process.env.COMBAT_VIDEO_DIR,size:viewport}}:{};
 async function page(options={},record=false,mode=renderer){const context=await browser.newContext({viewport,deviceScaleFactor:1,...(record?video:{}),...options});contexts.push(context);if(initScript)await context.addInitScript(initScript);if(process.env.POLISH_DIAGNOSTICS==='1')await context.addInitScript(browserTransportProbe);if(!audio)await context.route(/dropbox/,r=>r.abort());const p=await context.newPage();p.on('crash',()=>onFatal(Error('PAGE_CRASH')));p.on('pageerror',e=>{errors.push(e.message);onFatal(Error('PAGE_ERROR '+e.name));});await p.goto(url+'/?renderer='+mode);await p.evaluate(async()=>{window.auditApp=await import('/src/main.js');});if(process.env.CLASSROOM_BUNDLE==='1'&&await p.evaluate(()=>auditApp.net.url)!==target.replace('http:','ws:')+'/ws')throw Error('BUILT_FIXTURE_WS_ENDPOINT_MISMATCH');return p;}
 const host=await page({},false,hostRenderer);await host.locator('#ws-host-secret').fill('test-host');await host.locator('#br-create-btn').click();await host.locator('#br-host-room').waitFor();const code=(await host.locator('#br-room-code').textContent()).trim(),room=rpc?{code}:freezeableFixture(app,app.manager.rooms.get(code));
 const student=await page(studentContext,true,studentRenderer);await student.locator('#br-join-code').fill(code);await student.locator('#br-player-name').fill('Audit Student');await student.locator('#br-join-btn').click();await student.locator('#br-student-wait').waitFor();
 for(let i=1;i<players;i++)clients.push(await(await connect(app)).join(code,'Audit '+i));
 const command=async(type,payload={})=>{const result=await host.evaluate(async({type,payload})=>{window.auditApp=await import('/src/main.js');return auditApp.net.command(type,payload);},{type,payload});if(type==='START_QUIZ')await host.waitForFunction(()=>auditApp.ui.room.phase==='QUIZ');return result;};
 await command('CONFIGURE',{mode,teamCount:2,graphicsPreset:quality,quizText:'Audit | Correct | Wrong 1 | Wrong 2 | Wrong 3'});
 async function battle(){await command('START_QUIZ');await command('BEGIN_DRAFT');await command('START_BATTLE');for(const p of [host,student])await p.waitForFunction(()=>auditApp.renderer.enabled&&!!auditApp.timeline.samples.length&&!!(auditApp.renderer.ctx||auditApp.renderer.pixi));room.fixtureFrozen=true;}
 function publish(){const w=room.world,teacher=getTeacherState(w),encode=snapshotEncoder(teacher,++room.snapshotSeq,performance.now());for(const m of room.members.values())if(m.connected){const view=m.role==='host'?getHostVisibleState(teacher):getVisibleState(w,m.id,undefined,teacher);m.peer.snapshot(encode(view.self?{...view,self:m.peer.selfState(view.self)}:view,m.peer.scope(),m.peer.deliveredAnnouncement),teacher.announcements?.seq);}}
 function staticState(){room.static=getStaticState(room.world);for(const m of room.members.values())m.peer?.send('STATIC_STATE',room.static);}
 return {app,rpc,vite,browser,contexts,host,student,clients,room,url,errors,command,battle,publish,staticState,close};
 }catch(e){await close().catch(()=>{});throw e;}
}
