import assert from 'node:assert/strict';

// Test-only, bounded receipts at the existing accepted-input and applied-input
// boundaries. Neither the wire handler nor the latest-intent slot is changed.
export function inputReceipts(room,limit=128){
 const w=room.world,received=[],applied=[],set=w.inputPending.set,onApplied=w.onInputApplied;
 const row=(id,c)=>({playerId:id,lifeSeq:c.lifeSeq,connectionEpoch:room.members.get(id)?.epoch,matchId:room.matchId,seq:c.seq,clientTick:c.clientTick,skillHeld:c.skillHeld===true,move:{...c.move},aim:{...c.aim}});
 const push=(list,value)=>{list.push(value);if(list.length>limit)list.shift();};
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 w.inputPending.set=function(id,c){const result=set.call(this,id,c);push(received,row(id,c));return result;};
 w.onInputApplied=c=>{onApplied?.(c);push(applied,row(c.playerId,c));};
 return {received,applied,
  receivedExact:expected=>received.some(r=>same(r,expected)),
  assertPending(expected){assert.ok(received.some(r=>same(r,expected)),'exact scoped held input was accepted');const c=w.inputPending.get(expected.playerId);assert.ok(c,'held input remains pending before fixture step');assert.deepEqual(row(expected.playerId,c),expected,'held input reaches authority before stepping');},
  assertApplied(expected){assert.ok(applied.some(r=>same(r,expected)),'exact scoped held input was applied');assert.equal(w.byId.get(expected.playerId).lastAppliedSeq,expected.seq,'the intended lease is the state used by this step');assert.equal(w.session.inputs[expected.playerId].skillHeld,expected.skillHeld,'authority held state matches the exact lease');},
  close(){w.inputPending.set=set;w.onInputApplied=onApplied;}
 };
}
