// Offline opportunity sample. Only normal INPUT/ACTION commands drive the
// actors. No position writes, time skips, forced spawns, hits or winners.
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {applyCommand,createWorld,destroyWorld,stepWorld} from '../../packages/engine/src/index.js';
import {manifest} from '../../packages/content/src/manifest.js';

const tiers=['S','A','B','C','F'],radius=660,cutoff=18000;
const pool=Object.fromEntries(tiers.map(t=>[t,manifest.roster.filter(a=>a.tier===t)]));
const fraction=(n,d)=>d?Number((n/d).toFixed(4)):null;
const unit=(x,y)=>{const m=Math.hypot(x,y)||1;return {x:x/m,y:y/m};};
const towards=(p,pos)=>unit(pos.x-p.pos.x,pos.y-p.pos.y);
function command(w,p,type,values){
 const seq=w.game.frame+1;
 const receipt=applyCommand(w,{type,playerId:p.remoteId,lifeSeq:p.lifeSeq,seq,clientTick:seq,...values});
 assert.ok(receipt.accepted,receipt.reason);
}
function drive(w,p){
 const g=w.game,ring=g.ringGeometry,drop=g.combatSupply?.kind==='gauntlet'?g.combatSupply:null;
 const glove=p.combatBuff?.kind==='gauntlet'?p.combatBuff:null;
 let nearest=null,d=Infinity;
 for(const q of g.aliveRealPlayers){
  if(p===q||w.brSmokeConcealed(g.smokes,q,p,g.frame))continue;
  const distance=p.pos.dist(q.pos);
  if(distance<d){nearest=q;d=distance;}
 }
 const inward=ring?unit(ring.cx-p.pos.x,ring.cy-p.pos.y):unit(-p.pos.x,-p.pos.y);
 const aim=nearest?towards(p,nearest.pos):inward;
 let move=aim;
 if(drop)move=p.pos.dist(drop.pos)<38?{x:0,y:0}:towards(p,drop.pos);
 else if(ring&&Math.hypot(ring.cx-p.pos.x,ring.cy-p.pos.y)>ring.radius-160)move=inward;
 else if(g.frame<3000)move=p.id%2?{x:-inward.y,y:inward.x}:{x:inward.y,y:-inward.x};
 command(w,p,'INPUT',{move,aim});
 if(nearest&&!p.stunned&&!p.basicCooldown&&d<=(glove?radius:440)&&(!glove||(!glove.punch&&g.frame>=glove.ready))){
  command(w,p,'ACTION',{kind:'attack',aim,gauntlet:!!glove});
 }
}
function play(mapIndex){
 const seed='field362-opportunity-'+mapIndex;
 const players=Array.from({length:20},(_,i)=>{
  const list=pool[tiers[(i+mapIndex)%tiers.length]];
  return {id:'sim'+i,name:'Sim'+i,team:0,abilityId:list[(mapIndex*4+Math.floor(i/5))%list.length].id};
 });
 const summary={mapIndex,seed,approaches:[],claimed:null,punches:[],hits:[],walls:[]};
 const w=createWorld(undefined,{mode:'solo',drawRule:'normal',mapIndex},seed,players,e=>{
  if(e.type!=='FX')return;
  const {kind,style,amount}=e.data;
  if(kind==='hit'&&style==='gauntlet-punch')summary.hits.push({tick:e.serverTick,damage:amount});
  if(style==='gauntlet-wall')summary.walls.push(e.serverTick);
 });
 try{
  const g=w.game;
  let location,picker;
  function observeDistance(){
   for(const a of summary.approaches){
    const p=w.byId.get(a.id);
    if(p.alive)a.nearest=Math.min(a.nearest,p.pos.dist(location));
   }
  }
  for(let i=0;i<cutoff&&!w.finished;i++){
   if(g.frame%6===0)for(const p of w.byId.values())if(p.alive)drive(w,p);
   stepWorld(w);
   if(g.frame===3000){
    summary.wave=g.combatSupply?.kind??null;
    if(summary.wave!=='gauntlet')continue;
    location={x:g.combatSupply.pos.x,y:g.combatSupply.pos.y};
    for(const [id,p] of w.byId)if(p.alive){
     summary.approaches.push({id,tier:p.ability.t,hp:p.hp,maxHp:p.maxHp,nearest:p.pos.dist(location)});
    }
   }
   if(location&&!picker){
    observeDistance();
    picker=g.aliveRealPlayers.find(p=>p.combatBuff?.kind==='gauntlet');
    if(picker)summary.claimed={id:picker.remoteId,tick:g.frame,tier:picker.ability.t,
     ability:picker.ability.id,hp:picker.hp,killsAtClaim:picker.kills,aliveAfter10s:null};
    else if(!g.combatSupply){summary.dropRemovedAt=g.frame;location=null;}
   }
   if(picker){
    if(picker.combatBuff?.punch?.start===g.frame)summary.punches.push(g.frame);
    if(g.frame===summary.claimed.tick+600)summary.claimed.aliveAfter10s=picker.alive;
   }
  }
  summary.finished=!!w.finished;summary.lastTick=g.frame;
  if(picker){
   summary.claimed.kills=picker.kills;
   summary.claimed.placement=g.winner===picker?1:picker.placement??null;
  }
  for(const row of summary.approaches){
   row.approached=row.nearest<=radius;
   row.nearest=Math.round(row.nearest);
   row.claimed=row.id===summary.claimed?.id;
   const p=w.byId.get(row.id);
   row.kills=p.kills;row.placement=g.winner===p?1:p.placement??null;
  }
  return summary;
 }finally{destroyWorld(w);}
}

const runs=[];
for(let i=0;i<5;i++){
 const run=play(i);runs.push(run);
 console.log(i,run.lastTick,run.wave,run.claimed,run.punches,run.hits,run.walls);
}
function opportunities(group){
 const groups={};
 for(const row of runs.flatMap(run=>run.approaches)){
  const g=groups[group(row)]??={alive:0,approached:0,claimed:0};
  g.alive++;g.approached+=Number(row.approached);g.claimed+=Number(row.claimed);
  g.claimPerApproach=fraction(g.claimed,g.approached);
 }
 return groups;
}
const count=name=>runs.reduce((sum,r)=>sum+r[name].length,0);
const total={warnings:runs.filter(r=>r.wave==='gauntlet').length,claims:runs.filter(r=>r.claimed).length,
 punches:count('punches'),hits:count('hits'),wallStops:count('walls'),wallRate:fraction(count('walls'),count('punches')),
 surviving10s:runs.filter(r=>r.claimed?.aliveAfter10s).length,
 observed10s:runs.filter(r=>r.claimed?.aliveAfter10s!=null).length,
 byTier:opportunities(a=>a.tier),byHp:opportunities(a=>a.hp<=200?'<=200':a.hp<=300?'201-300':a.hp<=400?'301-400':'>400')};
console.log(total);
await mkdir('artifacts/v36-2',{recursive:true});
await writeFile('artifacts/v36-2/opportunities.json',JSON.stringify({
 sample:'Synthetic solo, 5 fixed seeds, 20 actors (4 per tier). Not classroom telemetry or a win-rate estimate.',
 policy:'10 Hz movement and basic attacks only. Orbit, chase announced gauntlet, then fight nearest smoke-visible rival. No pathfinding or manual augments.',
 approach:'Alive at warning, current HP and tier at tick 3000. Within 660 world units of the drop centre through pickup/removal, regardless of intervening cover.',
 observation:'Authority punch start, hit and wall events. Total kills and rank at game end or 18000 ticks. Null means unobserved.',
 total,runs
},null,2)+'\n');
