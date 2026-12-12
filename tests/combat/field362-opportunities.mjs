// Offline opportunity sample. Only normal INPUT/ACTION commands drive the
// actors. No position writes, time skips, forced spawns, hits or winners.
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {applyCommand,createWorld,destroyWorld,stepWorld} from '../../packages/engine/src/index.js';
import {manifest} from '../../packages/content/src/manifest.js';

const tiers=['S','A','B','C','F'],radius=660,cutoff=18000;
const stability=process.argv.includes('--stability');
const killRank=(w,p)=>1+[...w.byId.values()].filter(q=>q.kills>p.kills).length;
const pool=Object.fromEntries(tiers.map(t=>[t,manifest.roster.filter(a=>a.tier===t)]));
const fraction=(n,d)=>d?Number((n/d).toFixed(4)):null;
const unit=(x,y)=>{const m=Math.hypot(x,y)||1;return {x:x/m,y:y/m};};
const towards=(p,pos)=>unit(pos.x-p.pos.x,pos.y-p.pos.y);
function command(w,p,type,values){
 const seq=w.game.frame+1;
 const receipt=applyCommand(w,{type,playerId:p.remoteId,lifeSeq:p.lifeSeq,seq,clientTick:seq,...values});
 assert.ok(receipt.accepted,receipt.reason);
}
function drive(w,p,trial){
 const g=w.game,ring=g.ringGeometry,drop=g.combatSupply?.kind==='gauntlet'?g.combatSupply:null;
 const glove=p.legendary?.kind==='gauntlet'?p.legendary:null;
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
 const shot=trial?.active;
 if(trial?.evade&&shot?.aimed===p.remoteId&&trial.picker?.legendary?.punch?.start===shot.start&&
    !p.stunned&&!w.brSmokeConcealed(g.smokes,trial.picker,p,g.frame)){
  move={x:-shot.dy*shot.side,y:shot.dx*shot.side};
  shot.evadeInputs++;
 }
 command(w,p,'INPUT',{move,aim});
 if(nearest&&!p.stunned&&(glove||!p.basicCooldown)&&d<=(glove?radius:440)&&(!glove||(!glove.punch&&g.frame>=(glove.ready??0)))){
  if(trial&&glove)trial.aimed=nearest.remoteId;
  if(glove)command(w,p,'ACTION',{kind:'legendary',instanceId:glove.id,aim});
  else command(w,p,'ACTION',{kind:'attack',aim});
 }
}
function play(mapIndex,sample){
 const seed=stability?'field362-stability-'+mapIndex+'-'+sample:'field362-opportunity-'+mapIndex;
 const players=Array.from({length:20},(_,i)=>{
  const list=pool[tiers[(i+mapIndex)%tiers.length]];
  return {id:'sim'+i,name:'Sim'+i,team:0,abilityId:list[(mapIndex*4+Math.floor(i/5))%list.length].id};
 });
 const summary={mapIndex,seed,approaches:[],claimed:null,punches:[],hits:[],walls:[]};
 const trial=stability?{evade:sample===1}:null;
 if(trial){summary.evade=trial.evade;summary.traces=[];}
 const w=createWorld(undefined,{mode:'solo',drawRule:'normal',mapIndex},seed,players,e=>{
  if(e.type!=='FX')return;
  const {kind,style,amount}=e.data;
  if(kind==='hit'&&style==='gauntlet-punch')summary.hits.push({tick:e.serverTick,damage:amount});
  if(trial&&kind==='hit'&&style==='gauntlet-punch'){
   assert.ok(trial.active&&!trial.active.hit,'one HP hit per accepted punch');
   trial.active.hit=e.data.targetId;trial.active.hitTick=e.serverTick;
  }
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
   if(g.frame%6===0)for(const p of w.byId.values())if(p.alive)drive(w,p,trial);
   stepWorld(w);
   if(!summary.wave && g.combatSupply?.kind==='gauntlet'){
    summary.wave=g.combatSupply?.kind??null;
    summary.warningTick=g.frame;
    location={x:g.combatSupply.pos.x,y:g.combatSupply.pos.y};
    for(const [id,p] of w.byId)if(p.alive){
     summary.approaches.push({id,tier:p.ability.t,hp:p.hp,maxHp:p.maxHp,nearest:p.pos.dist(location)});
    }
   }
   if(location&&!picker){
    observeDistance();
    picker=g.aliveRealPlayers.find(p=>p.legendary?.kind==='gauntlet');
    if(picker)summary.claimed={id:picker.remoteId,tick:g.frame,tier:picker.ability.t,
     ability:picker.ability.id,hp:picker.hp,killsAtClaim:picker.kills,aliveAfter10s:null};
    else if(!g.combatSupply){summary.dropRemovedAt=g.frame;location=null;}
    if(picker&&trial){
     trial.picker=picker;
     Object.assign(summary.claimed,{rankAtClaim:killRank(w,picker),killsAtRelease:null,rankAtRelease:null});
    }
   }
   if(picker){
    if(picker.legendary?.punch?.start===g.frame-1)summary.punches.push(g.frame-1);
    if(trial){
     const punch=picker.legendary?.punch;
     if(punch?.start===g.frame-1){
      const {x:dx,y:dy}=punch.dir,q=w.byId.get(trial.aimed),{x,y}=picker.pos;
      const across=dx*(q.pos.y-y)-dy*(q.pos.x-x);
      trial.active={start:punch.start,aimed:q.remoteId,x,y,dx,dy,side:across<0?-1:1,evadeInputs:0,
       lateralExit:false,hit:null,initialDistance:picker.pos.dist(q.pos)};
      summary.traces.push(trial.active);
     }
     const shot=trial.active;
     if(shot){
      const q=w.byId.get(shot.aimed);
      if(q.alive&&!shot.hit&&Math.abs(shot.dx*(q.pos.y-shot.y)-shot.dy*(q.pos.x-shot.x))>picker.radius+q.radius)shot.lateralExit=true;
      if(!punch){
       if(shot.hit){
        const victim=w.byId.get(shot.hit);
        shot.observedStun=victim.alive&&victim.stunned>0;
       }
       shot.end=g.frame;trial.active=null;
      }
     }
     if(picker.legendary?.kind!=='gauntlet'&&summary.claimed.killsAtRelease===null){
      Object.assign(summary.claimed,{release:g.frame,killsAtRelease:picker.kills,rankAtRelease:killRank(w,picker)});
     }
    }
    if(g.frame===summary.claimed.tick+600)summary.claimed.aliveAfter10s=picker.alive;
   }
  }
  summary.finished=!!w.finished;summary.lastTick=g.frame;
  if(picker){
   summary.claimed.kills=picker.kills;
   summary.claimed.placement=g.winner===picker?1:picker.placement??null;
   if(trial)summary.claimed.killRankAtEnd=killRank(w,picker);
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
for(let i=0;i<5;i++)for(let sample=0;sample<(stability?2:1);sample++){
 const run=play(i,sample);runs.push(run);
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
if(stability){
 // The same style also fires on a victim pushed into cover after a hit.
 // A dash stop must terminate an unlanded punch on the exact FX tick.
 total.wallEvents=total.wallStops;
 total.wallStops=runs.reduce((n,r)=>n+r.traces.filter(s=>!s.hit&&r.walls.includes(s.end)).length,0);
 total.wallRate=fraction(total.wallStops,total.punches);
 total.steering=[false,true].map(evade=>{
  const matches=runs.filter(r=>r.evade===evade),shots=matches.flatMap(r=>r.traces);
  return {evade,shots:shots.length,hits:shots.filter(s=>s.hit).length,sideInputs:shots.filter(s=>s.evadeInputs).length,
   lateralExits:shots.filter(s=>s.evadeInputs&&s.lateralExit).length,aimedHits:shots.filter(s=>s.aimed===s.hit).length,
   consecutiveStuns:matches.filter(r=>r.traces.some((s,i)=>i>0&&s.observedStun&&r.traces[i-1].observedStun&&s.hit===r.traces[i-1].hit)).length};
 });
}
console.log(total);
await mkdir('artifacts/v36-2',{recursive:true});
await writeFile('artifacts/v36-2/'+(stability?'stability-opportunities':'opportunities')+'.json',JSON.stringify({
 sample:'Synthetic solo, '+runs.length+' fixed seeds, 20 actors (4 per tier). Not classroom telemetry or a win-rate estimate.',
 ...(stability?{evade:'Second seed on each map. The aimed-at rival sends perpendicular movement at 10 Hz while the wearer is visible and the rival is not stunned. Kill rank counts all participants strictly ahead on kills, plus one. Placement is survival order.'}:{}),
 policy:'10 Hz movement, basic attacks and dedicated punches. Orbit, chase announced gauntlet, then fight nearest smoke-visible rival. No pathfinding or manual augments.',
 approach:'Alive at warning, current HP and tier at first gauntlet warning. Within 660 world units of the drop centre through pickup/removal, regardless of intervening cover.',
 observation:'Authority punch start, hit and wall events. Total kills and rank at game end or 18000 ticks. Null means unobserved.',
 total,runs
},null,2)+'\n');
