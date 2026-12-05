import test from 'node:test';import assert from 'node:assert/strict';
import {createGameServer} from '../../apps/server/src/main.js';
import {stepWorld} from '../../packages/engine/src/index.js';
import {envelope} from '../../packages/protocol/src/index.js';
import {Controls} from '../../apps/client/src/input/controls.js';
import {AppUI} from '../../apps/client/src/ui/app.js';
import {connect} from './client.mjs';import {freezeableFixture} from '../simulation-fixture.mjs';
import {inputReceipts} from '../fidelity-v33-2/input-receipts.mjs';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function controlsFixture(t,net,actor){
 const elements=new Map(),make=()=>({style:{},classList:{add(){},remove(){}},setAttribute(){},addEventListener(){},querySelector(){return null;},hasPointerCapture(){return false;}});
 const document={hidden:false,querySelectorAll:()=>[],addEventListener(){},getElementById:id=>{if(!elements.has(id))elements.set(id,make());return elements.get(id);}};
 for(const [key,value]of Object.entries({document,addEventListener(){},innerWidth:1280,innerHeight:720})){const old=Object.getOwnPropertyDescriptor(globalThis,key);Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);}
 const timeline={predicted:{id:actor.remoteId,abilityId:actor.abilityId,lifeSeq:actor.lifeSeq,alive:true,cooldown:0,basicCooldown:0,rw:{}},predict(){}};
 const controls=new Controls(net,timeline);clearInterval(controls.timer);
 return {controls,timeline};
}
test('manual held fixture cannot mistake a competing real Controls sample for its exact received/applied lease',{timeout:45000},async t=>{
 const app=await createGameServer({port:0,hostSecret:'test-host'});t.after(()=>app.close());
 const host=await(await connect(app)).host(),room=freezeableFixture(app,app.manager.rooms.get(host.room.code));
 const a=await(await connect(app)).join(room.code,'Synthetic holder'),b=await(await connect(app)).join(room.code,'Synthetic target');
 t.after(async()=>{await a.close();await b.close();await host.close();});
 await host.command('CONFIGURE',{mode:'team-capture'});await host.command('START_QUIZ');await host.command('BEGIN_DRAFT');
 room.members.get(a.session.playerId).draft.abilityId='emoji-155';await host.command('START_BATTLE');await a.phase('BATTLE');await a.next('SNAPSHOT');room.fixtureFrozen=true;
 const w=room.world,p=w.byId.get(a.session.playerId),receipts=inputReceipts(room);t.after(()=>receipts.close());
 const {controls:c,timeline}=controlsFixture(t,a,p),ui={room:{phase:'BATTLE',self:{role:'student'}},net:a,controls:c,timeline,audio:{pause(){}}};
 const expected=(seq,skillHeld)=>({playerId:p.remoteId,lifeSeq:p.lifeSeq,connectionEpoch:a.scope.connectionEpoch,matchId:a.scope.matchId,seq,clientTick:seq,skillHeld,move:{x:0,y:0},aim:{x:1,y:0}});
 async function awaitReceipt(e){for(let n=0;n<40&&!receipts.receivedExact(e);n++)await delay(10);assert.ok(receipts.receivedExact(e),'exact wire intention received inside the original 400ms bound');}
 const send=e=>a.send('INPUT_BATCH',{commands:[{seq:e.seq,clientTick:e.clientTick,move:e.move,aim:e.aim,skillHeld:e.skillHeld}]});

 // Recreate the failing interleaving without relying on scheduler luck: the
 // fixture disables controls, then a normal room refresh re-enables them.
 c.enabled=false;c.seq=c.clientTick=100;const held=expected(100,true);send(held);await awaitReceipt(held);
 AppUI.prototype.syncCombatState.call(ui);assert.equal(c.enabled,true,'BATTLE UI refresh legitimately enables the live input producer');
 c.tick();c.tick();const replacement=expected(102,false);await awaitReceipt(replacement);
 assert.equal(p.lastReceivedSeq,102);assert.equal(p.replacedInputSeq,101);
 assert.throws(()=>receipts.assertPending(held),/held input reaches authority before stepping/,'newer neutral input must never satisfy the exact held assertion');
 stepWorld(w);receipts.assertApplied(replacement);
 assert.throws(()=>receipts.assertApplied(held),/exact scoped held input was applied/);

 // The fixed manual fixture has one producer; UI eligibility may still change.
 // Receipt identity and the actual applied state must both match, not >= seq.
 c.neutral(false);c.enabled=false;AppUI.prototype.syncCombatState.call(ui);
 const fresh=expected(110,true);send(fresh);await awaitReceipt(fresh);receipts.assertPending(fresh);stepWorld(w);receipts.assertApplied(fresh);
 const count=receipts.received.length,invalid={commands:[{seq:120,clientTick:120,move:fresh.move,aim:fresh.aim,skillHeld:true}]};
 a.ws.send(JSON.stringify(envelope('INPUT_BATCH',invalid,{...a.scope,connectionEpoch:a.scope.connectionEpoch-1,lifeSeq:p.lifeSeq})));
 assert.equal((await a.next('ERROR')).payload.code,'SCOPE_MISMATCH');
 a.ws.send(JSON.stringify(envelope('INPUT_BATCH',invalid,{...a.scope,lifeSeq:p.lifeSeq+1})));
 assert.equal((await a.next('ERROR')).payload.code,'LIFE_MISMATCH');assert.equal(receipts.received.length,count);
 const released=expected(120,false);send(released);await awaitReceipt(released);receipts.assertPending(released);stepWorld(w);receipts.assertApplied(released);
 assert.equal(w.session.inputs[p.remoteId].skillHeld,false);
 t.diagnostic(JSON.stringify({observed:[held,replacement,fresh,released].map(e=>({seq:e.seq,life:e.lifeSeq,epoch:e.connectionEpoch,held:e.skillHeld,received:receipts.receivedExact(e),applied:receipts.applied.some(r=>r.seq===e.seq)})),invalidScopeRejected:true,invalidLifeRejected:true}));
});
