import test from 'node:test';
import assert from 'node:assert/strict';
import {eligible,PracticeEntry,rival} from '../../apps/client/src/ui/practice-entry.js';

const fixture=(mode='solo',drawRule='normal')=>({
 phase:'BATTLE',config:{mode,drawRule},matchId:'test-10',
 self:{role:'student',id:'test-player',participation:{state:'eliminated',playerId:'test-player',lifeSeq:4,summary:null}}
});
test('P01–P02 permanent participation, independent of draft rarity and damage prediction',()=>{
 for(const rule of ['normal','f-only','s-only']){
  for(const mode of ['solo','team-elim','team-capture','team-respawn']){
   const room=fixture(mode,rule);
   assert.equal(eligible(room),['solo','team-elim'].includes(mode));
   for(const state of ['active','respawn'])assert.equal(eligible({...room,self:{...room.self,participation:{...room.self.participation,state}}}),false);
   assert.equal(eligible({...room,self:{...room.self,role:'host'}}),false);
   assert.equal(eligible({...room,self:{...room.self,id:'other'}}),false);
   for(const phase of ['LOBBY','QUIZ','DRAFT','RESULTS','CLOSED'])assert.equal(eligible({...room,phase}),false);
  }
 }
 const summary={playerId:'me',cause:{source:'opponent',sourceName:'target',ability:'emoji-042',kind:'basic'}};
 assert.equal(rival(summary).id,'emoji-042');
 for(const fields of [{source:'me'},{sourceName:''},{kind:'environment'},{kind:'zone'},{kind:'unknown'},{ability:'emoji-999'}]){
  assert.ok(!rival({...summary,cause:{...summary.cause,...fields}}));
 }
});
test('P10–P12 same-turn invalidation while loading, choosing, holding, recasting or stopping time',t=>{
 const noop=()=>{};
 const node=()=>({replaceChildren:noop,append:noop,remove:noop,classList:{add:noop}});
 const old=globalThis.document;
 globalThis.document={getElementById:node,createElement:node};
 t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document;});
 for(const phase of ['RESULTS','CLOSED','LOBBY','DRAFT','BATTLE']){
  for(const scenario of ['loading','catalog','held','recast','time-stop']){
   const room=fixture('team-elim');
   let records=0,disposals=0,terminated=0;
   const entry=Object.assign(Object.create(PracticeEntry.prototype),{
    generation:1,book:{classList:{add:noop},removeAttribute:noop},intro:{},
    ui:{room,resultFlow:{eliminated(){records++;}},
     net:{scope:{roomInstanceId:'test'},ws:{readyState:1},combatSuspended:true}}
   });
   entry.sync(room);
   const gen=entry.generation;
   const active=!['loading','catalog'].includes(scenario);
   if(active)entry.active={pause:noop,dispose(){disposals++;}};
   else entry.idleWorker={terminate(){terminated++;}};
   if(scenario!=='catalog')entry.panel=node();
   entry.sync(room);assert.equal(records,1);
   room.self.participation.summary={id:'receipt-4',abilityId:'emoji-042'};
   entry.sync(room);entry.sync(room);
   assert.equal(records,2);assert.equal(entry.generation,gen);assert.equal(disposals,0);
   room.phase=phase;
   if(phase==='BATTLE')room.self.participation.state='active';
   entry.sync(room);
   assert.equal(entry.generation,gen+1);assert.ok(!entry.allowed());
   assert.equal(disposals+terminated,1);assert.ok(!entry.active&&!entry.panel&&!entry.idleWorker);
   entry.sync(room);assert.equal(entry.generation,gen+1);
  }
 }
});
