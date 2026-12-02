import test from 'node:test';import assert from 'node:assert/strict';
import {Samples} from '../../apps/server/src/diagnostics/metrics.js';
import {inputWindowProbe} from '../combat/input-window-probe.mjs';
test('live latency windows preserve cumulative failures and identify fixture suspension separately',()=>{
 let now=0,suspended=false;const app={metrics:{inputApply:new Samples()},simulation:{suspend(){suspended=true;},resume(){suspended=false;}}};
 const sample=inputWindowProbe(app,()=>now);app.simulation.suspend();now=900;app.simulation.resume();assert.equal(suspended,false);
 now=910;app.metrics.inputApply.add(810);const prior=sample();assert.equal(prior.max,810);assert.deepEqual(prior.stalls[0].fixturePause,{start:0,end:900});
 now=950;app.metrics.inputApply.add(12);const live=sample();assert.equal(live.max,12);assert.deepEqual(live.stalls,[]);assert.equal(app.metrics.inputApply.report().max,810,'original bad tail remains reported');
 now=1300;app.metrics.inputApply.add(200);assert.equal(sample().stalls[0].fixturePause,null,'a real live stall is not attributed to an earlier fixture pause');
 for(let i=0;i<100;i++)app.metrics.inputApply.add(201);assert.equal(sample().stalls.length,64,'diagnostics stay bounded');
});
