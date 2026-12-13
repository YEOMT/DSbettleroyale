import test from 'node:test';
import assert from 'node:assert/strict';
import {cancelCombatTurn,requestCombatTurn} from '../../apps/client/src/render/frame-turn.js';
import {Timeline} from '../../apps/client/src/presentation/timeline.js';
test('only a current confirmed Shinra burst can take the stalled Pixi turn, coalesced across spheres',async t=>{
 const {r,timeline,now,draws,cancel}=fixture(t);
 const fx={type:'FX',serverTick:251,eventId:'sand1',data:{kind:'explosion',style:'shinra-burst',geometry:{displayMs:300}}};
 requestCombatTurn(r,{...fx,serverTick:240},now);
 requestCombatTurn(r,{...fx,data:{...fx.data,style:'other'}},now);
 requestCombatTurn(r,{...fx,preview:true},now);
 assert.equal(r.cueTurn,undefined);
 for(const eventId of ['sand1','sand2']){
  const event={...fx,eventId};timeline.event(event,now);requestCombatTurn(r,event,now);
 }
 await Promise.resolve();
 assert.deepEqual(cancel,[45]);assert.equal(draws.length,1);
 assert.deepEqual(draws[0].effects.filter(e=>e.style==='shinra-burst').map(e=>e.id),['sand1','sand2']);
 assert.ok(draws[0].renderTick>251&&draws[0].renderTick<269);
});

const hit={type:'FX',serverTick:251,eventId:'server-1',data:{kind:'hit',sourceId:'a',targetId:'b',geometry:{
 confirmed:true,lifeSeq:2,targetLife:2,periodic:false,displayMs:210
}}};
test('queued snapshots crossing a burst wake it once before the next WS task, never early or after expiry',async t=>{
 const {r,timeline,draws,now,cancel}=fixture(t);
 const event={type:'FX',serverTick:251,eventId:'sand',data:{kind:'explosion',style:'shinra-burst',geometry:{displayMs:300}}};
 timeline.renderTick=246;timeline.samples[0].clockAt=now;
 timeline.event(event,now);requestCombatTurn(r,event,now);
 const tick=serverTick=>{timeline.accept({serverTick,snapshotSeq:serverTick,actors:[],shots:[]},performance.now());r.cueTurn?.onSample?.();};
 tick(252);await Promise.resolve();assert.equal(draws.length,0);
 tick(258);await Promise.resolve();
 assert.deepEqual(cancel,[45]);assert.equal(draws.length,1);
 assert.ok(draws[0].renderTick>251&&draws[0].renderTick<269);
 assert.ok(draws[0].effects.some(e=>e.id==='sand'));
 tick(276);await Promise.resolve();assert.equal(draws.length,1);
 assert.equal(timeline.frame(now+400).effects.length,0);
});
function fixture(t){
 const now=performance.now(),timeline=new Timeline(),draws=[],cancel=[];
 globalThis.document={hidden:false};
 globalThis.cancelAnimationFrame=id=>cancel.push(id);
 t.after(()=>{delete globalThis.document;delete globalThis.cancelAnimationFrame;});
 const actors=['a','b'].map(id=>({id,lifeSeq:2,alive:true,x:0,y:0}));
 timeline.accept({snapshotSeq:1,serverTick:249,actors,shots:[]},now-355);
 timeline.frame(now-201);
 timeline.event(hit,now);
 const r={enabled:true,pixi:true,lastRendered:now-201,frameTimes:[220],raf:45,timeline,
  frame(at){draws.push(timeline.frame(at));}};
 return {r,timeline,now,draws,cancel};
}

test('a fresh batched contact replaces one stalled rAF without shifting the render clock or expiry',async t=>{
 const {r,timeline,now,draws,cancel}=fixture(t);
 requestCombatTurn(r,hit,now);requestCombatTurn(r,hit,now);
 await Promise.resolve();
 assert.deepEqual(cancel,[45]);assert.equal(draws.length,1);
 assert.equal(draws[0].renderTick,253.5);
 assert.deepEqual(draws[0].effects.map(e=>e.id),[hit.eventId]);
 const effect=draws[0].effects[0];
 assert.equal(timeline.frame(effect.firstVisibleAt+211).effects.length,0);
 assert.equal(timeline.frame(now+359).effects.length,0);
});
test('no new frame chain for healthy, Canvas, hidden, paused, periodic, preview or stale events',async t=>{
 const {r,timeline,draws,now,cancel}=fixture(t);
 requestCombatTurn({...r,frameTimes:[16],lastRendered:now-10},hit,now);
 requestCombatTurn({...r,pixi:false},hit,now);
 document.hidden=true;requestCombatTurn(r,hit,now);document.hidden=false;
 timeline.paused=true;requestCombatTurn(r,hit,now);timeline.paused=false;
 requestCombatTurn(r,{...hit,data:{...hit.data,geometry:{confirmed:true,periodic:true}}},now);
 requestCombatTurn(r,{...hit,preview:true},now);
 requestCombatTurn(r,{...hit,serverTick:1},now);
 await Promise.resolve();
 assert.equal(draws.length,0);assert.deepEqual(cancel,[]);
 assert.equal(timeline.frame(now+359).effects.length,0,'late first paint still expires');
});
test('normal delivery, end or rematch can cancel both immediate and interpolated combat turns',async t=>{
 const {r,draws,now}=fixture(t);
 requestCombatTurn(r,hit,now);assert.ok(r.cueTurn);cancelCombatTurn(r);
 r.timeline.renderTick=249;r.timeline.samples[0].clockAt=now;
 requestCombatTurn(r,hit,now);assert.ok(r.cueTurn.timer);cancelCombatTurn(r);
 await Promise.resolve();assert.equal(r.cueTurn,null);assert.equal(draws.length,0);
});

test('already visible hit arriving 11ms after a stalled Pixi launch beats the compositor task',async t=>{
 const {r,timeline,now,draws,cancel}=fixture(t);
 timeline.reset();
 timeline.accept({snapshotSeq:1,serverTick:6,actors:['a','b'].map(id=>({id,lifeSeq:2,alive:true,x:0,y:0})),shots:[]},now-405);
 assert.equal(timeline.frame(now-11).renderTick,10.5);
 r.lastRendered=now-11;r.frameTimes=[406];
 const contact={...hit,serverTick:8};
 timeline.event(contact,now);
 requestCombatTurn(r,contact,now);
 requestCombatTurn(r,contact,now);
 await Promise.resolve();
 assert.deepEqual(cancel,[45]);
 assert.equal(draws.length,1);
 assert.deepEqual(draws[0].effects.map(e=>e.id),[contact.eventId]);
 assert.equal(timeline.frame(now+839).effects.length,0);
});
