import test from 'node:test';
import assert from 'node:assert/strict';
import {Timeline} from '../../apps/client/src/presentation/timeline.js';

// Opponent Pixi first-draw trace from GitHub Actions job 131261970192:
// event tick 73, then frames at 72.834 / 85.696 / 92.119, aged 116 / 249 / 366ms.
const hit={type:'FX',eventId:'hit',serverTick:73,data:{kind:'hit',sourceId:'a',targetId:'b',
 geometry:{confirmed:true,lifeSeq:2,targetLife:2,displayMs:210}}};
function frame(t,seq,serverTick,renderTick,now,life=2){
 const actors=['a','b'].map(id=>({id,alive:true,x:0,y:0,lifeSeq:life}));
 t.accept({snapshotSeq:seq,serverTick,actors,shots:[]},now-(renderTick-serverTick+4.5)/.06);
 return t.frame(now);
}
test('confirmed contact observed just before its eligible tick survives a busy Pixi draw',()=>{
 const t=new Timeline();t.event(hit,0);
 assert.equal(frame(t,1,75,72.834,116).effects.length,0);
 const fx=frame(t,2,90,85.696,249).effects[0];
 assert.ok(fx,'missing first eligible contact');assert.equal(fx.tick,73);
 assert.equal(frame(t,3,96,92.119,366).effects.length,0,'original wall lifetime elapsed');
});
test('missing, stale, other-life and periodic contacts cannot acquire another display window',()=>{
 for(const type of ['never buffered','stale authority','late frame','different life','periodic']){
  const t=new Timeline();
  t.event(type==='periodic'?{...hit,data:{...hit.data,geometry:{...hit.data.geometry,periodic:true}}}:hit,0);
  if(type!=='never buffered')frame(t,1,75,72.834,116);
  const now=type==='late frame'?900:249;
  const tick=type==='stale authority'?132:95;
  assert.equal(frame(t,2,tick,tick-4.5,now,type==='different life'?3:2).effects.length,0,type);
 }
});

// One fresh frame waited just before contact. The next eligible frame crosses
// the 240ms first-paint cutoff with a presentation age greater than displayMs.
for(const displayMs of [170,210])for(const age of [239,240,241,242,256,257]){
 test('contact at tick 108, display '+displayMs+'ms, second draw '+age+'ms',()=>{
  const t=new Timeline(),e={...hit,serverTick:108,data:{...hit.data,geometry:{...hit.data.geometry,displayMs}}};
  t.event(e,0);assert.equal(frame(t,1,111,106.884,7).effects.length,0);
  const first=frame(t,2,126,121.68,age).effects;
  assert.equal(first.length,age<=256?1:0);
  if(age>240)assert.equal(frame(t,3,127,122.68,age+16).effects.length,0);
 });
}
test('first contact rescue needs both visible lives and expires even on repeated draws',()=>{
 for(const change of ['none','source','target','hidden','match','periodic','unbuffered']){
  const t=new Timeline(),geometry={...hit.data.geometry,periodic:change==='periodic'};
  t.event({...hit,serverTick:108,data:{...hit.data,geometry}},0);
  if(change!=='unbuffered')frame(t,1,111,106.884,7);
  if(change==='match')t.reset();
  const actors=(change==='hidden'?['a']:['a','b']).map((id,i)=>({id,alive:true,x:0,y:0,
   lifeSeq:change===(i?'target':'source')?3:2}));
  t.accept({snapshotSeq:2,serverTick:126,actors,shots:[]},239);
  assert.equal(t.frame(242).effects.length,Number(change==='none'),change);
  assert.equal(t.frame(242).effects.length,0);
 }
});
