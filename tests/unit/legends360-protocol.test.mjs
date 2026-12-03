import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeClient,PROTOCOL_VERSION} from '../../packages/protocol/src/index.js';
const decode=(type,payload)=>decodeClient(JSON.stringify({type,payload,protocolVersion:PROTOCOL_VERSION}));
const action={kind:'skill',seq:1,aim:{x:1,y:0}};
test('held-skill phases use the existing strict action envelope, not client duration/damage',()=>{
 for(const skillPhase of ['PRESS','RELEASE','CANCEL'])assert.equal(decode('ACTION',{...action,skillPhase}).payload.skillPhase,skillPhase);
 for(const payload of [{...action,skillPhase:'HOLD'},{...action,skillPhase:'PRESS',kind:'attack'},{...action,skillPhase:'RELEASE',charge:120},{...action,skillPhase:'PRESS',damage:999}])assert.throws(()=>decode('ACTION',payload),/INVALID_MESSAGE/);
 assert.deepEqual(decode('ACTION',action).payload,action,'all existing release actions remain valid');
});
test('held lease is a bounded boolean on the existing four-input batch',()=>{
 const c={seq:1,clientTick:1,move:{x:0,y:1},aim:{x:1,y:0},skillHeld:true};
 assert.equal(decode('INPUT_BATCH',{commands:[c]}).payload.commands[0].skillHeld,true);
 for(const commands of [[{...c,skillHeld:120}],[{...c,holdDuration:120}],Array(5).fill(c)])assert.throws(()=>decode('INPUT_BATCH',{commands}),/INVALID_MESSAGE/);
});
