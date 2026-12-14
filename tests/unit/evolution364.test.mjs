import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,destroyWorld,getStaticState,getVisibleState,applyCommand,stepWorld} from '../../packages/engine/src/index.js';
import {giveLegendary} from '../../packages/engine/src/combat/legendary.js';
import {scheduleSoloSupplies,updateSoloSupplies} from '../../packages/engine/src/farm/combat-supplies.js';
import {updateEscape} from '../../packages/engine/src/world/escape.js';
import {validPadClocks} from '../../packages/protocol/src/escape.js';

function setup(t,count=6,options={}){
 const w=createWorld(undefined,{mode:'solo',mapIndex:0,...options},'closure'+count,
  Array.from({length:count},(_,i)=>({id:'p'+i,name:'test',abilityId:'emoji-003',team:i%2+1})));
 t.after(()=>destroyWorld(w));return w;
}
for(const n of [5,4,3,2])for(const prior of ['none','warning','ground','claimed','expired']){
 test('6 to '+n+' with '+prior+' preserves identity and one final opportunity',t=>{
  const w=setup(t),g=w.game,s=g.soloSupplies;
  const wave=()=>{g.refreshAliveCache();scheduleSoloSupplies(w,g);return g.combatSupply;};
  g.supplyDropSpawnFrame=Infinity;s.roll=()=>0;
  g.frame=1500;
  const existing=prior==='none'?null:wave();
  if(existing){
   assert.ok(!existing.final);assert.ok(existing.pos.dist(g.center)<=g.worldRadius*.65);
   if(prior==='ground'||prior==='claimed'){
    g.frame=existing.landAt;
    if(prior==='claimed'){g.participants[0].pos=existing.pos;g.rebuildSpatialGrid();}
    updateSoloSupplies(w,g);assert.equal(!!g.combatSupply,prior==='ground');
   }
   if(prior==='expired'){g.frame=existing.expires;updateSoloSupplies(w,g);}
  }
  for(const p of g.participants.slice(n))p.alive=false;
  const d=wave();assert.ok(d.final);assert.equal(wave(),d);
  assert.equal(d.landAt,g.frame+180);assert.equal(d.expires,d.landAt+1080);
  if(['warning','ground'].includes(prior)){assert.equal(s.count,1);assert.equal(d.id,existing.id);assert.equal(d.kind,existing.kind);}
  else assert.equal(s.count,existing?2:1);
  if(prior==='claimed')assert.equal(g.participants[0].legendary.kind,existing.kind);
  g.frame=d.expires;updateSoloSupplies(w,g);
  assert.equal(s.final.state,'resolved');g.frame+=3000;assert.equal(wave(),null);
 });
}
test('moving centre, clone exclusion, no possible ground, no open-ended retries',t=>{
 const w=setup(t),g=w.game;w.brFarm.dispose(g);g.walls=[];g.escapeBlocks=null;
 g.ring.plan={...g.ring.plan,cx:315,cy:190,tick:1};g.participants.at(-1).isClone=true;g.frame=1;
 scheduleSoloSupplies(w,g);assert.equal(g.combatSupply.pos.x,315);assert.equal(g.combatSupply.pos.y,190);
 const b=setup(t,2),q=b.game;q.ring.plan.radius=45;
 for(q.frame=1;q.frame<500;q.frame++)scheduleSoloSupplies(b,q);
 assert.equal(q.soloSupplies.final.attempts,8);assert.equal(q.soloSupplies.final.reason,'NO_SAFE_LANDING');
 assert.equal(q.soloSupplies.count,0);assert.equal(q.combatSupply,null);
});
test('six independent clocks on every arena and no new team drops or timers',t=>{
 for(let mapIndex=0;mapIndex<6;mapIndex++)for(const count of [10,20,30]){
  const w=setup(t,count,{mapIndex}),g=w.game,p=g.participants[0],map=getStaticState(w);
  assert.equal(map.escapeMap.pads.length,6);assert.ok(validPadClocks(map.escapeState));
  assert.equal(g.nextHealCrateFrame,1020);assert.equal(g.nextXpCrateFrame,1020);
  p.spawnProtectionUntilFrame=0;
  for(const [i,pad] of g.escapeMap.pads.entries()){
   g.frame=1+i;p.pos=new w.Vec2(pad.x,pad.y);updateEscape(w,e=>assert.ok(validPadClocks(e)));
   assert.equal(g.escape.pads[i],g.frame+900);assert.equal(p.escapeBoostUntil,g.frame+180);
  }
 }
 for(const mode of ['team-elim','team-respawn','team-capture']){
  const g=setup(t,20,{mode}).game;
  assert.equal(g.nextHealCrateFrame,1200);assert.equal(g.nextXpCrateFrame,1200);
  assert.ok(!g.soloSupplies&&!g.escape);
 }
});
test('giant walk is shared with prediction, composes with pad once and expires',t=>{
 const w=setup(t),g=w.game,p=g.participants[0];g.walls=[];p.pos=new w.Vec2(0,0);
 const base=w.brHumanMoveSpeed(p);giveLegendary(w,g,p,'giant');
 assert.ok(applyCommand(w,{type:'ACTION',kind:'legendary',playerId:p.remoteId,seq:1,lifeSeq:0,instanceId:p.legendary.id}).accepted);
 p.escapeBoostUntil=60;
 assert.equal(w.brHumanMoveSpeed(p),base*1.30*1.15);
 assert.equal(getVisibleState(w,p.remoteId).self.moveSpeed,w.brHumanMoveSpeed(p));
 g.frame=479;stepWorld(w);assert.equal(w.brHumanMoveSpeed(p),base);
});
