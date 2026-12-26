import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceFixture} from '../../tools/ci/practice-graph.mjs';
import {classify} from '../../tools/ci/plan.mjs';

test('practice entry remains isolated for executable imports, re-exports and aliases',()=>{
 const live='apps/client/src/practice/arena.js',local='apps/practice/worker.js';
 for(const ref of ['../../../../packages/engine/src/index.js','../../../practice/worker.js','@engine/internal']){
  for(const code of ['import '+JSON.stringify(ref),'export * from '+JSON.stringify(ref),'export {x} from '+JSON.stringify(ref),'import('+JSON.stringify(ref)+')']){
   assert.throws(()=>sourceFixture(live,code),/engine/);
  }
 }
 for(const code of ["export * from '../server/src/main.js'","import('ws')","import x from '../client/src/main.js'",'import(name)','fetch(url)','self["indexedDB"]','sessionStorage.setItem()']){
  assert.throws(()=>sourceFixture(local,code),/Forbidden|Unresolved/);
 }
 assert.doesNotThrow(()=>sourceFixture(local,"import '../../packages/engine/src/practice/index.js'"));
 assert.doesNotThrow(()=>sourceFixture(live,"import '../../../../packages/engine/src/movement/prediction.js'"));
 for(const file of [local,live,'packages/engine/src/practice/presets.js']){
  const plan=classify([file]);assert.ok(plan.common&&plan.combat&&plan.focused.practice);
 }
});
