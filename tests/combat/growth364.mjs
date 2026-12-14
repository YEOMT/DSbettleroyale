// Fixed, equal-turn pickup fixture. Isolates farm availability from movement,
// aiming, the shrinking circle and character DPS. No production switches.
import assert from 'node:assert/strict';
import {createWorld,destroyWorld} from '../../packages/engine/src/index.js';
const seed='growth-control-364';
const w=createWorld(undefined,{mode:'solo',mapIndex:0},seed,
 Array.from({length:20},(_,i)=>({id:'p'+i,name:'test',abilityId:'emoji-003',team:i%2+1})));
const g=w.game,players=[...w.byId.values()],farm=w.brFarm;
const stats={seed,initial:g.farmBoxes.length,firstLevelTick:null,levelAt60:{},levelAt120:{},maxBoxes:0,maxDrops:0,
 generated:{xp:0,heal:0},claimed:{xp:0,heal:0},lost:0,remaining:0,peakFarmBytes:0};
const seen=new Set(),order={xp:0,heal:0};
const countLevels=t=>{for(const p of players)t[p.run.level]=(t[p.run.level]||0)+1;};
try{
 for(let tick=0;tick<=7200;tick++){
  g.frame=tick;
  const before=g.xpBundles.slice();
  farm.update(g);
  for(const d of before)if(!g.xpBundles.includes(d)){
   if(g.frame-d.born>5400)stats.lost++;
   else stats.claimed[d.source===2?'heal':'xp']++;
  }
  if(!stats.firstLevelTick&&players.some(p=>p.run.level>1))stats.firstLevelTick=tick;
  if(tick===3600)countLevels(stats.levelAt60);
  if(tick===7200)countLevels(stats.levelAt120);
  for(const box of g.farmBoxes)if(!seen.has(box.id)){seen.add(box.id);stats.generated[box.kind]++;}
  stats.maxBoxes=Math.max(stats.maxBoxes,g.farmBoxes.length);
  stats.maxDrops=Math.max(stats.maxDrops,g.xpBundles.length);
  if(tick%3===0)stats.peakFarmBytes=Math.max(stats.peakFarmBytes,Buffer.byteLength(JSON.stringify(farm.snapshot(g))));
  if(!tick||tick%48||tick===7200)continue;
  const box=g.farmBoxes[0];if(!box)continue;
  const actor=players[order[box.kind]++%players.length];
  actor.pos=new w.Vec2(box.pos.x,box.pos.y);
  if(box.kind==='heal')actor.hp=actor.maxHp*.5;
  g.rebuildSpatialGrid();assert.equal(farm.damage(g,box,actor,box.hp,'break-'+tick),true);
 }
 stats.remaining=g.farmBoxes.length+g.xpBundles.length;
 assert.equal(stats.generated.xp+stats.generated.heal,stats.claimed.xp+stats.claimed.heal+stats.remaining+stats.lost);
 assert.ok(stats.firstLevelTick&&stats.claimed.heal>0);
 console.log(JSON.stringify(stats));
}finally{destroyWorld(w);}
