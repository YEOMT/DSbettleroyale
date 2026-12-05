// One bounded real-input usability sample; 800ms is the declared operator
// interval, not a claim about measured student reaction time.
import fs from 'node:fs';import assert from 'node:assert/strict';
import {auditHarness,delay} from '../fidelity-v33-2/harness.mjs';
const label=process.argv[2]||'candidate',dir='artifacts/v36-0-1/bombs-'+label,started=performance.now();fs.mkdirSync(dir,{recursive:true});
const h=await auditHarness({players:2,renderer:'canvas',quality:'balanced',viewport:{width:960,height:640},studentContext:{hasTouch:true}}),report={label,status:'FAIL',operatorDelayMs:800,physicalDevices:false,attempts:[]};
try{
 for(const id of ['emoji-039','emoji-072']){
  await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');h.room.students().forEach((m,i)=>m.draft.abilityId=i?'emoji-114':id);h.room.fixtureFrozen=true;await h.command('START_BATTLE');
  const w=h.room.world,g=w.game,p=w.byId.get(h.room.students()[0].id),q=w.byId.get(h.room.students()[1].id);w.brFarm.dispose(g);g.walls=[];g.smokes=[];g.finalPhaseTriggered=true;p.pos=new w.Vec2(-500,0);q.pos=new w.Vec2(1400,900);p.vel=new w.Vec2(0,0);q.vel=new w.Vec2(0,0);for(const a of[p,q]){a.hp=a.maxHp=10000;a.spawnProtectionUntilFrame=0;}g.rebuildSpatialGrid();h.staticState();h.publish();
  await h.student.waitForFunction(()=>auditApp.renderer.enabled&&auditApp.timeline.predicted?.alive);await h.student.evaluate(()=>{auditApp.controls.aim={x:1,y:0};window.bombTrace=[];window.bombPointers=[];if(!window.bombPointerBound){window.bombPointerBound=true;for(const type of ['pointerdown','pointerup'])document.getElementById('br-skill').addEventListener(type,()=>window.bombPointers.push({type,at:performance.now(),state:auditApp.controls.state('skill').state,recast:!!auditApp.timeline.predicted?.rw?.recast,seq:auditApp.controls.actions.skill,tick:auditApp.timeline.predicted?.rw?.sourceTick}),true);}const send=window.bombOriginalCommand??=auditApp.net.command.bind(auditApp.net);auditApp.net.command=async(type,payload,...args)=>{const row=type==='ACTION'?{at:performance.now(),seq:payload.seq,kind:payload.kind,castId:payload.castId,life:auditApp.timeline.predicted.lifeSeq,epoch:auditApp.net.scope.connectionEpoch}:null;if(row)window.bombTrace.push(row);const result=await send(type,payload,...args);if(row)Object.assign(row,{accepted:result.accepted,reason:result.reason,ackAt:performance.now()});return result;};});
  const received=[],set=w.actionPending.set.bind(w.actionPending);w.actionPending.set=(key,list)=>{const a=list.at(-1);received.push({seq:a.seq,kind:a.kind,castId:a.castId,life:a.lifeSeq,tick:g.frame,at:performance.now()});return set(key,list);};
  const trace=[],prior=w.entityEnd;w.entityEnd=(e,reason)=>{trace.push({kind:e.kind,reason,tick:g.frame,x:e.pos.x,y:e.pos.y});return prior(e,reason);};
  h.room.fixtureFrozen=false;
  await h.student.waitForFunction(()=>auditApp.controls.state('skill').canFire);
  const cdp=await h.student.context().newCDPSession(h.student),box=await h.student.locator('#br-skill').boundingBox();
  const tap=async()=>{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2,id:7}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});};
  const clickAt=performance.now();await tap();
  await h.student.waitForFunction(()=>auditApp.timeline.predicted?.rw?.recast);
  const receivedAt=performance.now(),first=await h.student.evaluate(()=>({tick:auditApp.timeline.predicted.rw.sourceTick,end:auditApp.timeline.predicted.rw.recast.end,seq:auditApp.controls.actions.skill,label:document.getElementById('br-skill-cd').textContent}));
  await delay(Math.max(0,clickAt+800-performance.now()));
  const secondAt=performance.now();await tap();await delay(150);h.room.fixtureFrozen=true;
  const after=await h.student.evaluate(()=>({state:auditApp.controls.state('skill').state,recast:!!auditApp.timeline.predicted.rw.recast,seq:auditApp.controls.actions.skill,tick:auditApp.timeline.predicted.rw.sourceTick}));
  const pointers=await h.student.evaluate(()=>window.bombPointers),before=pointers.filter(e=>e.type==='pointerdown')[1];assert.ok(before,'actual second touch reached the button');
  const manual=trace.some(t=>t.reason==='manual');report.attempts.push({id,first,uiLatencyMs:receivedAt-clickAt,secondTouchMs:secondAt-clickAt,pointers,before,after,manual,trace,received,client:await h.student.evaluate(()=>window.bombTrace)});
  if(label==='baseline'){assert.equal(before.recast,false);assert.equal(after.seq,first.seq);assert.equal(manual,false,'baseline interaction window expired before declared operator re-input');}
  else{assert.equal(before.recast,true);assert.equal(manual,true,'one actual second tap detonates the live bomb');assert.equal(trace.filter(t=>t.reason==='manual').length,1);assert.equal(after.recast,false);}
  await h.command('END');await h.student.locator('#br-results').waitFor();await h.command('REMATCH');await h.student.waitForFunction(()=>auditApp.ui.room.phase==='LOBBY');
 }
 assert.deepEqual(h.errors,[]);report.status='PASS';
}catch(error){report.error=error.stack;process.exitCode=1;}finally{report.ms=performance.now()-started;report.errors=h.errors;fs.writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));await h.close();}
