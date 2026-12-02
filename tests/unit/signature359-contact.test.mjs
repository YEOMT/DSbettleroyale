import test from 'node:test';
import assert from 'node:assert/strict';
import {paintSignatureContact} from '../../apps/client/src/render/signature-contact.js';
import {signatureProfiles} from '../../apps/client/src/render/visual-signature.js';
const motifs=['silver-cut','needle','soul-arc','fist','mass','plow','sight','barb','spin','arcane','flare','crystal','rebound','bubble','rhythm'];
const row=()=>['','hit',100,200,1,0,60,'#ff0000',25,0,'basic-slash',0,3,{shape:'contact',confirmed:true,lifeSeq:2,targetLife:4,displayMs:170}];
function painter(pixi){const calls=[];const p={pixi};for(const key of ['line','arc','circle'])p[key]=(...args)=>calls.push([key,...args]);return {p,calls};}
test('every registered attack/skill contact family has a bounded painter',()=>{
 assert.equal(signatureProfiles.size,86);
 for(const character of signatureProfiles.values())for(const kind of ['attack','skill']){
  const {p,calls}=painter(false);
  assert.equal(paintSignatureContact(p,row(),1,1,character[kind]),true,character.id+' '+kind);
  assert.ok(calls.length<=5);
 }
});
test('15 contact silhouettes share exact Canvas/Pixi commands, bounded geometry and at most five primitives',()=>{
 const traces=new Set();
 for(const motif of motifs)for(const zoom of [.25,1,2])for(const alpha of [.15,.5,1]){
  const r=row(),before=structuredClone(r),profile=Object.freeze({contact:motif,color:'#c4b5fd'}),a=painter(false),b=painter(true);
  assert.equal(paintSignatureContact(a.p,r,alpha,zoom,profile),true);
  assert.equal(paintSignatureContact(b.p,r,alpha,zoom,profile),true);assert.deepEqual(a.calls,b.calls);
  assert.ok(a.calls.length<=5);assert.deepEqual(r,before);
  for(const [type,...args]of a.calls){for(const value of args)if(typeof value==='number')assert.ok(Number.isFinite(value));
   if(type==='line')for(let i=0;i<4;i+=2)assert.ok(Math.hypot(args[i]-100,args[i+1]-200)*zoom<=38*1.15);
   else assert.ok((Math.hypot(args[0]-100,args[1]-200)+args[2])*zoom<=38*1.15);
  }
  if(zoom===1&&alpha===.5)traces.add(JSON.stringify(a.calls));
 }
 assert.equal(traces.size,15,'representative motifs are structurally distinct, not color-only');
});
test('miss, stale alpha, DOT, shield-only and unknown signatures cannot become confirmed HP contacts',()=>{
 for(const change of [r=>r[1]='swing',r=>r[8]=0,r=>r[8]=-1,r=>r[13].confirmed=false,r=>r[13].periodic=true,r=>r[13].shape='circle']){
  const r=row();change(r);const {p,calls}=painter(true);assert.equal(paintSignatureContact(p,r,.8,1,{contact:'fist'}),false);assert.deepEqual(calls,[]);
 }
 for(const [alpha,profile]of [[0,{contact:'fist'}],[1,null],[1,{contact:'unknown'}]]){const {p,calls}=painter(false);assert.equal(paintSignatureContact(p,row(),alpha,1,profile),false);assert.equal(calls.length,0);}
 const r=row();r[13].absorbed=10;const {p,calls}=painter(false);paintSignatureContact(p,r,1,1,{contact:'fist',color:'#ff0000'});assert.ok(calls.flat().includes('#67e8f9'),'partial absorption retains shield hue');
});
test('impactLevel changes bounded contact strength without inventing displacement or a damaging radius',()=>{
 const sizes=[];
 for(let level=1;level<=4;level++){const r=row();r[12]=level;const {p,calls}=painter(false);paintSignatureContact(p,r,1,1,{contact:'fist'});sizes.push(calls[0][3]);assert.equal(r[2],100);assert.equal(r[3],200);assert.equal(r[13].displayMs,170);}
 assert.ok(sizes.every((v,i)=>i===0||v>sizes[i-1]));
 const r=row();r[12]=4;r[13].heavy='fist';const {p,calls}=painter(false);paintSignatureContact(p,r,1,1,{contact:'fist'});assert.ok(calls[0][3]<sizes[3],'heavy contact respects existing smaller extent');
});
