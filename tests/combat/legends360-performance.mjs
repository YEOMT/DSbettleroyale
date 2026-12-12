// Bounded v36 A/B sample using the existing live classroom/telemetry fixtures.
// No production hooks, altered protections or claims of long-run stability.
import fs from 'node:fs';import assert from 'node:assert/strict';
import {auditHarness,delay} from '../fidelity-v33-2/harness.mjs';
const label=process.argv[2]||'candidate',players=Number(process.argv[3]||20),mode=players===30?'team-capture':'solo',quality=players===30?'high':'balanced',renderer='pixi',started=performance.now();
const focus=process.env.LEGENDS_PERF_FOCUS?.split(',')||['emoji-003','emoji-007','emoji-014','emoji-142','emoji-034','emoji-063','emoji-087','emoji-139','emoji-056','emoji-025','emoji-042','emoji-023'];
assert.ok([20,30].includes(players));
const field=process.env.FIELD362;
if(field)assert.ok(['on','off'].includes(field));
function disableField(){
 if(location.protocol!=='http:')return;
 const url=new URL(location.href);url.searchParams.set('fieldArt','off');history.replaceState(history.state,'',url);
}
const dir=`artifacts/${field?'v36-2':'v36-0'}/performance-${label}-${players}`,report={label,players,mode,quality,renderer,status:'FAIL',sampleMs:15000,scope:'one bounded live A/B sample; not long-run or repeat-rematch validation',environment:{browser:process.env.PLAYWRIGHT_CHANNEL||'chromium',built:process.env.LOAD_BUILT==='1',sameMachine:true,physicalDevices:false}};fs.mkdirSync(dir,{recursive:true});
if(field)report.environment.fieldArt=field;
report.focus=focus;
report.environment.clientBundle=process.env.CLASSROOM_BUNDLE==='1';
if(process.env.LEGENDS_PERF_FOCUS)report.scope='one bounded targeted live sample; not a paired A/B or long-run stability claim';
process.env.SIGNATURE_INPUT_WINDOWS='1';
const h=await auditHarness({players,mode,quality,renderer,viewport:{width:844,height:640},studentContext:{hasTouch:true},serverProcess:true,
 initScript:field==='off'?disableField:undefined,browserArgs:field?['--enable-precise-memory-info']:[]});let pages=[],timer,attackLoad=false;
const stats=a=>{a=a.slice().sort((a,b)=>a-b);return {count:a.length,p95:a[Math.floor((a.length-1)*.95)]||0,p99:a[Math.floor((a.length-1)*.99)]||0,max:a.at(-1)||0};};
async function views(){return Promise.all(pages.map(page=>page.evaluate(()=>({draw:probe360.draw,gap:probe360.gap,heap:performance.memory?.usedJSHeapSize??null,connected:m.net.ws.readyState===1,phase:m.ui.room.phase,backend:m.renderer.pixi?'pixi':'canvas',error:m.renderer.lastRenderError||null,resources:{sprites:m.renderer.sprites.size,textures:m.renderer.textures.size,labels:m.renderer.labels.size,samples:m.timeline.samples.length,effects:m.timeline.effects.length,history:m.timeline.history.length,poses:m.renderer.poses.active.size},graphics:(()=>{const gl=m.renderer.app?.renderer?.gl,e=gl?.getExtension('WEBGL_debug_renderer_info');return e&&gl.getParameter(e.UNMASKED_RENDERER_WEBGL);})(),
 ...(probe360.rxBytes!=null?{field:{...m.renderer.staticFloor.field.stats,theme:m.renderer.staticFloor.field.theme},rxBytes:probe360.rxBytes,rxMs:performance.now()-probe360.start,heapBefore:probe360.heapBefore}:{})
}))))}
try{
 const bot=h.clients.pop(),context=await h.browser.newContext({viewport:{width:844,height:640},hasTouch:true});h.contexts.push(context);
 if(field==='off')await context.addInitScript(disableField);
 await context.addInitScript(token=>sessionStorage.setItem('dsbr-resume',token),bot.session.token);await context.route(/dropbox/,r=>r.abort());const other=await context.newPage();other.on('pageerror',e=>h.errors.push(e.message));await other.goto(h.url+'/?renderer=pixi');await other.locator('#br-student-wait').waitFor();await bot.close();pages=[h.host,h.student,other];
 for(const page of pages)await page.evaluate(async()=>{window.m=await import('/src/main.js');window.probe360={draw:[],gap:[],last:0};const draw=m.renderer.draw.bind(m.renderer);m.renderer.draw=(v,t)=>{const at=performance.now();draw(v,t);probe360.draw.push(performance.now()-at);if(probe360.last)probe360.gap.push(t-probe360.last);probe360.last=t;if(probe360.draw.length>2000)probe360.draw.shift();if(probe360.gap.length>2000)probe360.gap.shift();};});
 const seqs=new Map();timer=setInterval(()=>{for(const c of h.clients){if(c.room?.phase!=='BATTLE'||!c.snapshot?.self?.alive)continue;const seq=(seqs.get(c)||0)+1;seqs.set(c,seq);c.send('INPUT_BATCH',{commands:[{seq,clientTick:seq*6,move:{x:seq%20<10?.2:-.2,y:0},aim:{x:1,y:0}}]});if(attackLoad&&seq%10===1)for(const kind of ['attack','skill'])c.command('ACTION',{seq,kind,aim:{x:1,y:0},aimPower:1}).catch(()=>{});c.messages=c.messages.filter(m=>!['SNAPSHOT','EVENT','EVENT_BATCH','PRIVATE_STATE'].includes(m.type));}},100);
 await h.rpc('classroom-benchmark',{round:1});await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');await h.rpc('polish-prepare',{focus});await h.command('START_BATTLE');await h.rpc('polish-place',{});
 for(const page of pages)await page.waitForFunction(()=>m.renderer.enabled&&m.timeline.samples.length>0&&probe360.draw.length>=3);await h.rpc('classroom-run');
 for(const page of pages.slice(1)){await page.bringToFront();await page.keyboard.down('d');await delay(250);await page.keyboard.up('d');await page.locator('#br-attack').click();await delay(200);await page.locator('#br-skill').click();}
 await delay(700);const actions=(await h.rpc('polish-state')).actions;report.inputCheck=[actions[0],actions.at(-1)];assert.ok(report.inputCheck.every(a=>a.attack>0&&a.skill>0),'both real students execute one attack and skill');
 attackLoad=true;await delay(1000);
 for(const page of pages)await page.evaluate(measure=>{
  probe360.draw=[];probe360.gap=[];probe360.last=0;
  if(!measure)return;
  const encoder=new TextEncoder(),scratch=new Uint8Array(65536);
  probe360.start=performance.now();probe360.heapBefore=performance.memory?.usedJSHeapSize??null;probe360.rxBytes=0;
  m.net.ws.addEventListener('message',({data})=>{
   if(typeof data!=='string'){probe360.rxBytes+=data.byteLength??data.size;return;}
   const {read,written}=encoder.encodeInto(data,scratch);
   probe360.rxBytes+=read===data.length?written:encoder.encode(data).byteLength;
  });
 },!!field);
 report.before=await h.rpc('status');await h.rpc('polish-input-window');await delay(15000);report.after=await h.rpc('status');report.inputWindow=await h.rpc('polish-input-window');report.screens=(await views()).map(s=>({...s,draw:stats(s.draw),gap:stats(s.gap)}));
 if(field){
  const {window:w,memory}=report.after;
  report.fieldServer={windowMs:w.windowMs,stepP95Ms:w.step.p95,snapshotP95Ms:w.snapshot.p95,gapP95Ms:w.gap.p95,
   cpuMsPerSec:w.cpuMs.total*1000/w.windowMs,txBytes:w.transport.bytes,rssBytes:memory.rss,heapBytes:memory.heapUsed};
  for(const s of report.screens){assert.equal(s.field.theme>=0,field==='on');assert.ok(s.rxBytes>0);}
 }
 assert.equal(report.after.connected,players);assert.equal(report.after.phase,'BATTLE');assert.equal(report.after.paused,false,'overload guard must not pause');assert.equal(report.after.overloads,0);
 for(const s of report.screens){assert.equal(s.connected,true);assert.equal(s.backend,'pixi');assert.equal(s.error,null);assert.ok(s.draw.count>0);}
 attackLoad=false;await h.command('END');for(const page of pages)await page.locator('#br-results').waitFor();await h.command('REMATCH');for(const page of pages)await page.waitForFunction(()=>m.ui.room.phase==='LOBBY'&&!m.renderer.enabled);report.clean=await views();report.serverClean=await h.rpc('polish-state');assert.equal(report.serverClean.connected,players);assert.equal(report.serverClean.disposed.actors,0);for(const s of report.clean)assert.ok(Object.values(s.resources).every(n=>n===0));assert.deepEqual(h.errors,[]);report.status='PASS';
}catch(error){report.error=error.stack;report.failure=await h.rpc('status').catch(()=>null);report.failedScreens=(await views().catch(()=>[])).map(s=>({...s,draw:stats(s.draw),gap:stats(s.gap)}));process.exitCode=1;}
finally{clearInterval(timer);report.errors=h.errors;report.ms=performance.now()-started;await h.close();fs.writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,label,players,ms:report.ms,error:report.error?.split('\n')[0],dir}));}
