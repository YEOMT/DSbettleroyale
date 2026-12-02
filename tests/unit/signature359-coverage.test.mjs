import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {signatureScenes,selectedSignatureScenes,signatureIdentityMatrix,signatureLaunchEvidence,finalizeSignatureMedia} from '../combat/signature359-scenes.mjs';
import {manifest} from '../../packages/content/src/manifest.js';
import {installOrderedReceiveDelay,installSignatureCaptureQueue} from '../combat/signature359-observer.mjs';
test('all15 specified signatures remain covered exactly once in every renderer/quality',()=>{
 const expected=['006','004','133','025','140','033','023','087','034','003','000','026','022','056','152'].map(id=>'emoji-'+id);
 assert.deepEqual(signatureScenes.map(s=>s.id),expected);assert.equal(signatureIdentityMatrix.length,18);
 for(const renderer of ['canvas','pixi'])for(const quality of ['low','balanced','high']){
  const jobs=signatureIdentityMatrix.filter(j=>j.renderer===renderer&&j.quality===quality);assert.equal(jobs.length,3);
  assert.deepEqual(jobs.flatMap(j=>selectedSignatureScenes(j.group).map(s=>s.id)),expected);
 }
 for(const s of signatureScenes)assert.ok(manifest.roster.some(r=>r.id===s.id&&r.name===s.name));
 assert.throws(()=>selectedSignatureScenes('misspelled'),/INVALID_SIGNATURE_GROUP/);
});
test('native snapshot launch requires exact actor life, action, sequence and authoritative tick',()=>{
 const expected={id:'synthetic-source',life:4,kind:'skill',seq:7,tick:100};
 const shot={owner:expected.id,life:4,actionKind:'skill',actionSeq:7,start:101,kind:'dash'};
 const row=s=>({events:[],frames:[{sourceTick:103,shots:[s]}]});
 assert.deepEqual(signatureLaunchEvidence(row(shot),expected),{provenance:'snapshot',tick:101,sourceTick:103,type:'dash'});
 for(const bad of [{owner:'other'},{life:3},{actionKind:'attack'},{actionSeq:6},{start:99},{start:104}])assert.equal(signatureLaunchEvidence(row({...shot,...bad}),expected),null);
 const event={type:'SHOT_SPAWN',serverTick:101,data:shot};
 assert.equal(signatureLaunchEvidence({events:[event],frames:[]},expected).provenance,'event');
 assert.equal(signatureLaunchEvidence({events:[{...event,serverTick:99}],frames:[]},expected),null);
 assert.equal(signatureLaunchEvidence({events:[{...event,type:'SHOT_END'}],frames:[]},expected),null);
});
test('baseline capture exercises same fixture without importing candidate signature implementation',()=>{
 const harness=fs.readFileSync('tools/ci/signature359-identity.mjs','utf8');
 assert.match(harness,/b2cc565cb747036c4aae2acd04eeef410cb67642/);assert.match(harness,/timeout:480000/);
 assert.ok(!harness.includes("'apps/client/src/render/visual-signature.js'"));
 assert.match(harness,/MISSING_FRESH_REPORT/);assert.match(harness,/visualJudgment:'NOT_VERIFIED'/);
 assert.match(harness,/PRESERVE_EXISTING_ATTEMPT/);assert.match(harness,/identity-pair-.*lag\?'-lag':''/);
});
test('ordered lag delays wire batches once without reordering recursive batch children',()=>{
 const timers=[],seen=[],net={receive(message){if(message.batch){for(const child of message.batch)this.receive(child);}else seen.push(message.id);}};
 installOrderedReceiveDelay({net,now:()=>0,schedule:(callback,at)=>timers.push({callback,at}),gaps:[25,110,40,160]});
 net.receive({batch:[{id:'event1'},{id:'event2'}]});net.receive({id:'later-snapshot'});
 assert.equal(timers.length,2);assert.deepEqual(seen,[]);
 timers.sort((a,b)=>a.at-b.at);for(const timer of timers)timer.callback();
 assert.equal(timers.length,2);assert.deepEqual(seen,['event1','event2','later-snapshot']);
});
test('async PNG capture remains bounded and preserves capture failure',async()=>{
 const root={},pending=[],rows=[],errors=[];installSignatureCaptureQueue({root,limit:2,encode:()=>new Promise((resolve,reject)=>pending.push({resolve,reject}))});
 const q=root.signatureCaptureQueue;assert.equal(q.enqueue({}, {bin:0},rows,errors),true);assert.equal(q.enqueue({}, {bin:1},rows,errors),true);assert.equal(q.enqueue({}, {bin:2},rows,errors),false);
 await Promise.resolve();assert.equal(pending.length,2);pending[0].resolve('actual-frame');pending[1].reject(Error('readback-failed'));await q.drain();
 assert.deepEqual(rows,[{bin:0,png:'actual-frame'}]);assert.deepEqual(errors,['CAPTURE_QUEUE_LIMIT','readback-failed']);assert.equal(q.jobs.size,0);
});
test('recording contexts flush before media save and browser close; errors stay visible',async()=>{
 const order=[],contexts=[{close:async()=>order.push('context-close')}],videos=[{path:'clip',video:{saveAs:async()=>order.push('video-save')}}];
 assert.deepEqual(await finalizeSignatureMedia(contexts,videos,async()=>order.push('browser-close')),[]);assert.deepEqual(order,['context-close','video-save','browser-close']);
 const errors=await finalizeSignatureMedia(contexts,[{path:'clip',video:{saveAs:async()=>{throw Error('codec-failure');}}}],async()=>order.push('browser-close-after-failure'));
 assert.deepEqual(errors,[{stage:'media-flush',message:'codec-failure'}]);assert.equal(order.at(-1),'browser-close-after-failure');
});
