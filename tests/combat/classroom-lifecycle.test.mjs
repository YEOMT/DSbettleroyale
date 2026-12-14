import {test} from 'node:test';
import {EventEmitter} from 'node:events';
import assert from 'node:assert/strict';
import {fixtureEnvironment,fixtureChannel,bounded} from '../fidelity-v33-2/harness.mjs';
import {classroomContract,roundPlan} from './classroom-contracts.mjs';
import {readConfig} from '../../apps/server/src/config.js';

test('independent current and historical expectations do not read the tested version',()=>{
 assert.deepEqual(classroomContract('current'),{damage:140,victoryMs:3000,field:true});
 assert.deepEqual(classroomContract('v3632'),{damage:111,victoryMs:3500,field:false});
 assert.throws(()=>classroomContract('36.4.1'));
 const series=Array.from({length:10},(_,i)=>roundPlan(20,10,'same',i+1));
 assert.ok(series.every(plan=>plan.seconds>=120));
 assert.deepEqual(series.flatMap((plan,i)=>plan.natural?[i+1]:[]),[2,10]);
 assert.equal(roundPlan(20,2,'fresh',1).seconds,120);
 assert.equal(roundPlan(30,1,'same',1).seconds,90);
 assert.equal(roundPlan(20,3,'same',1).seconds,20);
});

test('a second fixture after Vite build inherits neither production bindings nor credentials',()=>{
 const polluted={NODE_ENV:'production',HOST:'0.0.0.0',HOST_AUTH_SECRET:'operating',ADMIN_SECRET:'operating',
  ALLOWED_ORIGINS:'https://example.invalid',LOAD_BUILT:'1',CLASSROOM_UPGRADE:'1',DRAIN_ON_START:'true'};
 const config=readConfig(fixtureEnvironment(polluted));
 assert.equal(config.host,'127.0.0.1');
 assert.equal(config.hostSecret,'test-host');
 assert.equal(config.drainOnStart,false);
 assert.ok(config.origins.includes('http://localhost:5173'));
 assert.notEqual(config.adminSecret,readConfig(fixtureEnvironment(polluted)).adminSecret);
 assert.throws(()=>readConfig(polluted));
});

test('fixture child startup, in-flight and future RPCs reject on child errors',async()=>{
 for(const event of ['error','exit','disconnect']){
  const child=Object.assign(new EventEmitter(),{connected:true,send(){}});
  const ch=fixtureChannel(child);
  const wait=assert.rejects(ch.started,/FIXTURE/);
  const pending=assert.rejects(ch.rpc('x'),/FIXTURE/);
  child.emit(event,Error('exit'));
  await Promise.all([wait,pending,assert.rejects(ch.rpc('later'),/FIXTURE/)]);
 }
 await assert.rejects(bounded(new Promise(()=>{}),5,'PREPARE_TIMEOUT'),/PREPARE_TIMEOUT/);
});
