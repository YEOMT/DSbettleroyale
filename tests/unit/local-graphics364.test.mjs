import test from 'node:test';
import assert from 'node:assert/strict';
import {effectivePreset} from '../../apps/client/src/ui/local-graphics.js';
test('local device settings never upgrade, change the room or lower another screen',()=>{
 for(const role of ['host','student'])for(const graphicsPreset of ['low','balanced','high']){
  const room={self:{role},config:Object.freeze({graphicsPreset})};
  assert.equal(effectivePreset(room,'room'),graphicsPreset);
  assert.equal(effectivePreset(room,'high'),graphicsPreset);
  assert.equal(effectivePreset(room,'low'),role==='student'?'low':graphicsPreset);
 }
});
