import test from 'node:test';
import assert from 'node:assert/strict';
import {strongImpact,impactFrameMs,impactFrameActive} from '../../apps/client/src/render/impact-feel.js';
import {paintSignatureContact} from '../../apps/client/src/render/signature-contact.js';
import {signatureForHit} from '../../apps/client/src/render/visual-signature.js';

const source={id:'a',lifeSeq:4,abilityId:'emoji-025'},target={id:'b',lifeSeq:2};
const g={shape:'contact',confirmed:true,lifeSeq:4,targetLife:2,heavy:'fist',castId:'cast'};
const d={kind:'hit',geometry:g,sourceId:'a',targetId:'b',amount:20,style:'MELEE:HEAVY_PUNCH',impactLevel:4};

test('v36.1 conditional feedback requires a real direct damaging signature in the same life',()=>{
 for(const [level,expected] of [[1,0],[2,0],[3,3],[4,4]]){
  assert.equal(strongImpact({...d,impactLevel:level},source,target,120),expected);
 }
 for(const patch of [{amount:0},{preview:true},{kind:'warning'},{style:'unknown'},{sourceId:'c'},{targetId:'c'}])
  assert.equal(strongImpact({...d,...patch},source,target,120),0);
 for(const patch of [{periodic:true},{confirmed:false},{shape:'sector'},{lifeSeq:3},{targetLife:1}])
  assert.equal(strongImpact({...d,geometry:{...g,...patch}},source,target,120),0);
 const charge={...source,abilityId:'emoji-155',rw:{hold:{kind:'charge',end:120,castId:g.castId}}};
 const punch={...d,geometry:{...g,heavy:undefined},style:'MELEE:LEGENDS_155'};
 assert.equal(strongImpact(punch,charge,target,119),0);
 assert.equal(strongImpact(punch,charge,target,120),4);
 assert.equal(strongImpact({...punch,geometry:{...punch.geometry,castId:'old'}},charge,target,120),0);
});

test('strong silhouette replaces the original for a bounded real-time and tick interval',()=>{
 const ms=impactFrameMs(source.abilityId,4);
 const fx={tick:10,firstVisibleAt:200,impactFrameMs:ms};
 assert.equal(ms,45);
 assert.equal(impactFrameMs('emoji-004',4),0);
 assert.equal(impactFrameMs('emoji-133',3),30);
 assert.equal(impactFrameActive(fx,215,11),true);
 for(const [now,tick] of [[199,10],[200,9],[200,13],[245,11]])
  assert.equal(impactFrameActive(fx,now,tick),false);
 const trace=[],mark=(...args)=>trace.push(args);
 const p={circle:mark,arc:mark,line:mark},profile=signatureForHit(source.abilityId,d.style,g);
 const row=['','hit',50,90,1,0,20,'#fff',20,0,d.style,0,4,g,true];
 assert.equal(paintSignatureContact(p,row,1,1,profile),true);
 assert.equal(trace.length,4);
 assert.equal(trace[0][3],'#101526');assert.equal(trace[1][3],'#ffffff');
 assert.ok(trace[2].includes(profile.color));
 trace.length=0;row[8]=0;row[13]={...g,absorbed:50};
 assert.equal(paintSignatureContact(p,row,1,1,profile),false);
 assert.equal(trace.length,0);
});
