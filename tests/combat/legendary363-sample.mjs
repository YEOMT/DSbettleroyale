// Offline, deterministic mechanics samples only. No production I/O or player data.
import assert from 'node:assert/strict';
import {applyCommand, createWorld, destroyWorld, stepWorld} from '../../packages/engine/src/index.js';
import {giveLegendary, stepSpheres, clearLegendary} from '../../packages/engine/src/combat/legendary.js';
import {scheduleSoloSupplies, updateSoloSupplies} from '../../packages/engine/src/farm/combat-supplies.js';
import {LEGENDARY as L, LEGENDARY_KINDS} from '../../packages/content/src/legendary-config.js';

const seed='legendary363-sample', hz=60;
function scene(run) {
  const players=Array.from({length:6},(_,i)=>({id:'p'+i,name:'P'+i,abilityId:i===1?'emoji-013':'emoji-003'}));
  const w=createWorld(undefined,{mode:'solo',mapIndex:0,matchId:'sample:1'},seed,players);
  try {
    const g=w.game,[p,q,...shooters]=g.participants,v=(x,y=0)=>new w.Vec2(x,y);
    w.brFarm.dispose(g);g.walls=[];g.smokes=[];
    const points=[v(0),v(520),v(-520),v(-260,450),v(-260,-450),v(0,520)];
    g.participants.forEach((a,i)=>{
      a.pos=points[i];a.vel=v(0);a.spawnProtectionUntilFrame=0;a.cooldown=a.basicCooldown=0;
    });
    g.rebuildSpatialGrid();
    function use(){
      const seq=(p.receivedLegendarySeq||0)+1;
      const result=applyCommand(w,{type:'ACTION',kind:'legendary',playerId:p.remoteId,lifeSeq:p.lifeSeq,
        instanceId:p.legendary.id,aim:v(1),distance:500,seq});
      assert.equal(result.accepted,true,result.reason);
      assert.equal(p.firedLegendarySeq,seq);
    }
    return run({w,g,p,q,shooters,v,use});
  }finally{destroyWorld(w);}
}

// Advance only the real seeded supply scheduler. Leave the fourth warning
// unclaimed and hold the third item unused so the three counts are distinct.
function supplies({w,g,p,v,use}) {
  const rows=[];
  g.supplyDropSpawnFrame=Infinity;
  const notice=(kind,supply)=>g.classroomAnnouncements?.events.some(e=>
    e.frame===g.frame&&e.kind===kind&&e.supply===supply);
  let slots=0;
  while(slots<16&&rows.length<L.limit){
    slots++;g.frame=g.soloSupplies.nextCombat;scheduleSoloSupplies(w,g);
    const drop=g.combatSupply;
    if(!drop)continue;
    if(LEGENDARY_KINDS.includes(drop.kind)){
      const row={kind:drop.kind,tick:g.frame,warned:notice('supply-incoming',drop.kind),claimed:false,used:false};
      assert.ok(row.warned);rows.push(row);
      if(rows.length<=3){
        g.frame=drop.landAt;p.pos=v(drop.pos.x,drop.pos.y);g.rebuildSpatialGrid();
        updateSoloSupplies(w,g);
        row.claimed=notice('supply-claimed',drop.kind)&&p.legendary?.kind===drop.kind;
        assert.ok(row.claimed);
        p.pos=v(0);g.rebuildSpatialGrid();
        if(rows.length<=2){use();row.used=p.legendary.phase==='active';assert.ok(row.used);}
        clearLegendary(w,g,p);
      }
    }
    g.frame=drop.expires;updateSoloSupplies(w,g);
  }
  const count=field=>rows.filter(row=>row[field]).length;
  return {slots,warnings:count('warned'),pickups:count('claimed'),uses:count('used'),rows};
}

// Matched open-field fights. All attacks go through ACTION, cooldowns and
// the native projectile path. Count confirmed offensive contacts, not casts.
function duel(giant) {
  return scene(({w,g,p,q,shooters,use})=>{
    if(giant){assert.ok(giveLegendary(w,g,p,'giant'));use();}
    const cap=hz*18;
    let contacts=0,firstEightSeconds=0;
    for(let tick=1;tick<=cap&&p.alive&&!w.finished;tick++){
      if(tick%hz===2){
        for(const source of [p,...shooters]){
          const target=source===p?q:p;
          if(!source.alive||!target.alive)continue;
          const result=applyCommand(w,{type:'ACTION',kind:'attack',playerId:source.remoteId,
            lifeSeq:source.lifeSeq,seq:tick,aim:target.pos.sub(source.pos).norm(),aimPower:1});
          assert.equal(result.accepted,true,result.reason);
        }
      }
      const before=q.hp;stepWorld(w);
      // This stationary target receives only p's single, non-periodic bullet.
      if(q.hp<before){contacts++;if(g.frame<L.giant.ticks)firstEightSeconds++;}
    }
    assert.ok(contacts>0);
    return {survivalTicksObserved:g.frame,secondsObserved:g.frame/hz,censored:p.alive,
      basicHits:contacts,basicHitsInFirstEightSeconds:firstEightSeconds};
  });
}

// Isolate the authoritative sphere pass. Measure actual inward displacements
// around that pass, excluding the scripted escape motion before each step.
function sphere({w,g,p,q,shooters,v,use}) {
  const targets=[q,...shooters],center=v(500);
  const positions=[v(920),v(500,840),v(500,-930),v(1370),v(1700)];
  targets.forEach((a,i)=>{a.pos=positions[i];});
  g.rebuildSpatialGrid();
  assert.ok(giveLegendary(w,g,p,'shinra'));use();
  const pulled=new Set(),hit=new Set();
  for(g.frame=1;g.frame<=L.shinra.ticks;g.frame++){
    if(g.frame>L.shinra.pullStart)targets[3].pos.x+=4;
    const before=targets.map(a=>({d:a.pos.dist(center),hp:a.hp}));
    stepSpheres(w,g);
    targets.forEach((a,i)=>{
      if(a.pos.dist(center)<before[i].d) pulled.add(a);
      if(a.hp<before[i].hp) hit.add(a);
    });
  }
  assert.ok(pulled.size>0&&hit.size>0);
  const both=[...hit].filter(a=>pulled.has(a)).length;
  return {targets:targets.length,pulled:pulled.size,blastHit:hit.size,hitAmongPulled:both,ratio:both/pulled.size};
}

console.log(JSON.stringify({
  scope:'Offline synthetic SOLO fixtures, six actors, one sample per condition. Not classroom statistics.',
  seed,hz,
  supplies:{conditions:'Scheduler only, fixed ring, scripted pickup and use, clear effects between waves.',...scene(supplies)},
  giant:{conditions:'One emitter vs stationary target, four incoming shooters, one attack each per second. 18 s observation cap.',
    untreated:duel(false),usedAtTickZero:duel(true)},
  shinra:{conditions:'One isolated cast, five targets, one scripted escape at 4 units/tick, one outside pull range.',...scene(sphere)}
},null,2));
