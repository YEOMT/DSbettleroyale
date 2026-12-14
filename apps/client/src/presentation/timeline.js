import {MAX_ESCAPE_PADS,validPadClocks} from '../../../../packages/protocol/src/escape.js';
import {effectTick} from './effect-status.js';
import {effectLife,firstContactFrame} from './effect-life.js';
import {shotKey,previewShots,previewCue,terminalPoints} from './previews.js';
import {createMovementKernel,predictMovement} from '../../../../packages/engine/src/movement/prediction.js';
import {sampleFlight} from './flight.js';

// The right sample may already contain a burst while the displayed clock
// is still in the last 1–3 warning ticks. Only carry a naturally expiring
// sphere across that boundary. Cancellation and visibility loss stay final.
function sampleSpheres(left,right,tick,alpha){
 let rows=right.spheres;
 if(tick>=right.serverTick||!left.spheres?.length)return rows;
 for(const prev of left.spheres){
  const index=rows?.findIndex(s=>s.id===prev.id)??-1;
  if(index<0){
   if(prev.end<=right.serverTick&&prev.end>tick)rows=(rows||[]).concat(prev);
  }else if(prev.start!==rows[index].start){
   // A personal time stop moves both endpoints forward by the frozen ticks.
   const next=rows[index],shift=(next.start-prev.start)*alpha;
   if(rows===right.spheres)rows=rows.slice();
   rows[index]={...next,start:prev.start+shift,end:prev.end+shift};
  }
 }
 return rows;
}
function byId(rows){const index=new Map();for(const row of rows)index.set(row.id,row);return index;}
// Snapshot rows remain immutable after hydration. Cache only the playback and
// newest samples, not all 40 history entries; reset drops these references too.
function indexes(timeline,sample){const cached=timeline.sampleIndexes.find(index=>index.sample===sample);if(cached)return cached;const index={sample,actors:byId(sample.state.actors),shots:byId(sample.state.shots)};timeline.sampleIndexes.push(index);if(timeline.sampleIndexes.length>3)timeline.sampleIndexes.shift();return index;}
export class Timeline{
 constructor(){this.kernel=createMovementKernel();this.reset();this.metrics={accepted:0,discarded:0,corrections:[],arrivalGaps:[],sourceGaps:[],holds:0,interpolated:0};}
 reset(){this.escape=null;this.static=null;this.walls=[];this.staticWalls=[];this.dynamicRevision=-1;this.collisionCache=null;this.samples=[];this.history=[];this.predicted=null;this.lastSeq=0;this.renderTick=0;this.lifeKey='';this.effects=[];this.terminals=new Map();this.spawns=new Map();this.previews=new Map();this.pendingInputs=new Map();this.offset={x:0,y:0};this.correctedAt=0;this.sampleIndexes=[];this.frameActors=new Map();this.visibleShots=new Set();this.handedShots=new Set();}
 displayOffset(now){const k=.8**(Math.max(0,now-this.correctedAt)*.06);return {x:this.offset.x*k,y:this.offset.y*k};}
 setStatic(data){if(data.escapeMap&&(data.escapeMap.pads?.length!==MAX_ESCAPE_PADS||!validPadClocks(data.escapeState)))return;this.static=data;this.escape=data.escapeState||null;this.staticWalls=(data.walls||[]).map(w=>({...w,pos:{x:w.x,y:w.y},width:w.w,height:w.h}));this.walls=this.staticWalls;this.dynamicRevision=-1;this.collisionCache=null;}
 accept(s,now=performance.now()){
  if(s.snapshotSeq<=this.lastSeq){this.metrics.discarded++;return false;}this.lastSeq=s.snapshotSeq;this.metrics.accepted++;
  const prev=this.samples.at(-1);if(prev){this.metrics.arrivalGaps.push(now-prev.at);this.metrics.sourceGaps.push((s.serverTick-prev.state.serverTick)*1000/60);}
  for(const q of s.shots){const spawn=this.spawns.get(q.id);if(spawn)spawn.seenInSnapshot=true;}
  // A regular authority tick can arrive late, followed by a short gap on
  // the same ordered socket. Re-anchoring playback to both arrival times
  // alternately freezes and accelerates every remote actor and projectile.
  let clockAt=now;
  if(prev){
   const ticks=s.serverTick-prev.state.serverTick;
   const expected=prev.clockAt+ticks*(1000/60),error=now-expected;
   if(ticks>0&&ticks<=4&&Math.abs(error)<75)clockAt=expected+error/8;
  }
  this.samples.push({at:now,clockAt,state:s});if(this.samples.length>40)this.samples.shift();
  if(this.dynamicRevision!==(s.dynamicWalls?.revision??0)){this.dynamicRevision=s.dynamicWalls?.revision??0;this.walls=this.staticWalls.concat((s.dynamicWalls?.walls||[]).filter(w=>w.end>s.serverTick).map(w=>({...w,pos:{x:w.x,y:w.y},width:w.w,height:w.h})));this.collisionCache=null;}
  for(const key of ['arrivalGaps','sourceGaps','corrections'])if(this.metrics[key].length>1200)this.metrics[key].splice(0,this.metrics[key].length-1200);
  for(const [index,angle]of s.movingWalls||[]){if(this.static?.walls[index])this.static.walls[index].angle=angle;if(this.walls?.[index])this.walls[index].angle=angle;}
  if(s.self){const key=s.self.lifeSeq+':'+s.self.warpSeq,changed=key!==this.lifeKey||s.self.alive!==this.predicted?.alive;if(changed){this.history=[];this.offset={x:0,y:0};this.lifeKey=key;this.previews.clear();this.pendingInputs.clear();this.effects=this.effects.filter(f=>!f.preview);}
   const before=this.predicted;this.history=this.history.filter(i=>i.seq>s.self.lastAppliedSeq&&i.clientTick>s.self.lastAppliedClientTick+(s.self.heldTicks||0));
   let corrected={...s.self};for(const input of this.history.slice(-12))corrected=predictMovement(this.kernel,corrected,input,this.collisionWalls(s),this.static);
   if(before&&!changed){const distance=Math.hypot(before.x-corrected.x,before.y-corrected.y);this.metrics.corrections.push(distance);
    const previous=this.displayOffset(now),x=previous.x+before.x-corrected.x,y=previous.y+before.y-corrected.y;
    // The server already moved the attacker. Show its melee step on this ACK.
    const step=s.self.visualProfiles?.attack?.step>0&&s.self.actions?.firedAttack>before.actions?.firedAttack;
    const punch=s.self.gauntlet?.start||before.gauntlet?.start;
    this.offset=!punch&&!step&&distance<50&&Math.hypot(x,y)<50?{x,y}:{x:0,y:0};
    this.correctedAt=now;}
   for(const [key,q]of this.pendingInputs){const resolved=s.self.actions?.[q.kind]||0,fired=s.self.actions?.[q.kind==='attack'?'firedAttack':'firedSkill']||0;if(!s.self.alive||s.self.stunned>0||resolved>=q.seq&&fired!==q.seq)this.cancelPreview(q.kind,q.seq);else if(resolved>=q.seq||now>q.until)this.pendingInputs.delete(key);}
   this.predicted=corrected;
   for(const [id,q]of this.previews){const resolved=s.self.actions?.[q.actionKind]||0,fired=s.self.actions?.[q.actionKind==='attack'?'firedAttack':'firedSkill']||0;if(!s.self.alive||s.self.stunned>0||resolved>=q.actionSeq&&fired!==q.actionSeq)this.cancelPreview(q.actionKind,q.actionSeq);}
  }return true;
 }
 collisionWalls(s=this.samples.at(-1)?.state){const boxes=s?.farm?.b,old=this.collisionCache;if(old?.walls===this.walls&&old.boxes===boxes)return old.value;const value=this.walls.concat((boxes||[]).filter(b=>b[3]>0).map(b=>({x:b[1],y:b[2],w:2*b[5],h:2*b[5],angle:0})));this.collisionCache={walls:this.walls,boxes,value};return value;}
 predict(input){if(this.paused||!this.predicted)return;this.history.push(input);if(this.history.length>120)this.history.shift();this.predicted=predictMovement(this.kernel,this.predicted,input,this.collisionWalls(),this.static);}
 preview(kind,seq,aim,power=1){const self=this.predicted;if(this.paused||!self)return;const now=performance.now();this.pendingInputs.set(kind+':'+seq,{kind,seq,until:now+3000});for(const q of previewShots(self,kind,seq,aim,now,power))this.previews.set(shotKey(q),q);const cue=previewCue(self,kind,seq,aim,this.renderTick);if(cue)this.effects.push(cue);}
 cancelPreview(kind,seq){this.pendingInputs.delete(kind+':'+seq);for(const [id,q]of this.previews)if(q.actionKind===kind&&q.actionSeq===seq)this.previews.delete(id);this.effects=this.effects.filter(f=>!f.preview||f.actionKind!==kind||f.actionSeq!==seq);}
 event(e,now=performance.now()){const d=e.data;if(e.type==='ESCAPE_STATE'){if(validPadClocks(d)&&(!this.escape||d.revision>this.escape.revision))this.escape=d;return;}if(e.type==='SHOT_SPAWN'||e.type==='SHOT_TURN'){this.spawns.set(d.id,{...d,tick:e.serverTick,seenInSnapshot:false});}else if(e.type==='SHOT_END')this.terminals.set(d.id,{...d,tick:e.serverTick});else if(e.type==='FX'){if(d.sourceId===this.predicted?.id&&d.geometry?.seq)this.effects=this.effects.filter(f=>!f.preview||f.actionKind!==d.geometry.kind||f.actionSeq!==d.geometry.seq);this.effects.push({...d,id:e.eventId,tick:e.serverTick,receivedAt:now});}if(this.effects.length>300)this.effects.splice(0,this.effects.length-300);for(const map of [this.terminals,this.spawns])while(map.size>2048)map.delete(map.keys().next().value);}
 nextRenderTick(now){
  const last=this.samples.at(-1);
  return Math.max(this.renderTick,last.state.serverTick+Math.min(150,now-last.clockAt)*.06-4.5);
 }
 frame(now=performance.now()){
  const last=this.samples.at(-1);if(!last)return null;
  this.renderTick=this.nextRenderTick(now);
  let left=this.samples[0],right=last;for(let i=1;i<this.samples.length;i++)if(this.samples[i].state.serverTick>=this.renderTick){left=this.samples[i-1];right=this.samples[i];break;}
  const span=right.state.serverTick-left.state.serverTick,alpha=span?Math.max(0,Math.min(1,(this.renderTick-left.state.serverTick)/span)):1;
  const {actors:priorActors,shots:priorShots}=indexes(this,left),statusTick=effectTick(this.renderTick,last.state.serverTick),actors=[];
  for(const a of right.state.actors){const row=priorActors.get(a.id),old=row?.lifeSeq===a.lifeSeq&&row?.warpSeq===a.warpSeq?row:null,past=this.renderTick<right.state.serverTick,base=past?old:a;if(base)actors.push({...base,x:old?old.x+(a.x-old.x)*alpha:a.x,y:old?old.y+(a.y-old.y)*alpha:a.y,statusTick});}
  if(now-last.at>150)this.metrics.holds++;else this.metrics.interpolated++;
  if(this.predicted){const index=actors.findIndex(a=>a.id===this.predicted.id);const offset=this.displayOffset(now);const self={...this.predicted,x:this.predicted.x+offset.x,y:this.predicted.y+offset.y,statusTick:last.state.serverTick};if(index>=0)actors[index]=self;else actors.push(self);}
  const selfId=this.predicted?.id,shots=[],residuals=[];
  const ownedPersistent=row=>row.owner===selfId&&['decoy','grapple','mushroom','poison','ring-wall'].includes(row.kind);
  for(const row of right.state.shots){if(ownedPersistent(row))continue;const target=row.owner===selfId?last.state.serverTick:this.renderTick,end=this.terminals.get(row.id);if(end&&end.tick<=target)continue;if(row.kind==='transit'&&this.terminals.has(row.terminal)&&this.spawns.has(row.terminal))continue;if(row.start>target)continue;shots.push(sampleFlight(row,priorShots.get(row.id),right.state.serverTick,target,left.state.serverTick));}
  // The local actor already uses the newest authority tick. A short rope can
  // begin and end before the remote interpolation clock reaches its snapshot.
  for(const row of last.state.shots){if(!ownedPersistent(row)||row.start>last.state.serverTick)continue;const end=this.terminals.get(row.id);if(end&&end.tick<=last.state.serverTick)continue;shots.push(row);}
  const visibleIds=this.visibleShots;visibleIds.clear();for(const shot of shots)visibleIds.add(shot.id);
  const currentOwners=this.spawns.size?indexes(this,last).actors:null;
  for(const [id,born]of this.spawns){
   const owner=currentOwners.get(born.owner);
   if(owner&&owner.lifeSeq!==born.life){this.spawns.delete(id);this.terminals.delete(id);continue;}
   const end=this.terminals.get(id),target=born.owner===selfId?Math.max(this.renderTick,last.state.serverTick):this.renderTick;
   if(target-born.tick>120&&!end||end&&target-end.tick>30){this.spawns.delete(id);if(end)this.terminals.delete(id);continue;}
   if(visibleIds.has(id)||born.tick>target)continue;
   if(!end||target<end.tick){if(!end&&born.seenInSnapshot||born.type==='ORBIT'||born.kind==='orbit'||!end&&target-born.tick>4.5)continue;const source=end?{...born,...end,path:end.path}:born;if(end&&!end.path?.length&&(end.curved||end.turn))continue;shots.push(sampleFlight(source,born,end?.tick??born.tick,target,born.tick));}
   else if(born.type!=='ORBIT'&&target-end.tick<(born.crit!==undefined?9:12)&&['projectile','hook','lob','bomb',undefined].includes(born.kind)){const points=terminalPoints(end,born);if(points.length>=4)residuals.push({kind:'transit',tick:end.tick,x:end.x,y:end.y,color:end.color,geometry:{points,width:born.crit!==undefined?2:Math.min(5,end.radius*.4),displayMs:born.crit!==undefined?150:200},terminal:id});}
  }
  for(const [id,end] of this.terminals)if(this.renderTick-end.tick>30)this.terminals.delete(id);
  const handed=this.handedShots;handed.clear();
  if(this.previews.size){
   for(const q of shots)if(['projectile','hook','lob','bomb'].includes(q.kind))handed.add(shotKey(q));
   for(const e of this.terminals.values())handed.add(shotKey(e));
   for(const [id,q]of this.previews){if(handed.has(id)||now>q.expires){this.previews.delete(id);continue;}if(now<q.bornAt)continue;const ticks=Math.min((now-q.bornAt)*.06,q.rangeRemaining/Math.max(1,Math.hypot(q.dx,q.dy)));shots.push({...q,x:q.x+q.dx*ticks,y:q.y+q.dy*ticks});}
  }
  const frameActors=this.frameActors;frameActors.clear();if(this.effects.length)for(const a of actors)frameActors.set(a.id,a);
  this.effects=this.effects.filter(e=>{
   const target=frameActors.get(e.targetId),source=frameActors.get(e.sourceId);
   const targetLife=e.geometry?.targetLife,sourceLife=e.geometry?.lifeSeq;
   const targetMismatch=target&&targetLife!=null&&target.lifeSeq!==targetLife,sourceMismatch=source&&sourceLife!=null&&source.lifeSeq!==sourceLife;
   if(targetMismatch||sourceMismatch){
    // Buffered old actors cannot retire an event accepted for the newest life.
    // Keep it hidden until its tick; the existing freshness/expiry gates below
    // still apply, and an actually newer authority life always invalidates it.
    const newest=indexes(this,last).actors;
    if(this.renderTick>=e.tick||targetMismatch&&(target.lifeSeq>targetLife||newest.get(e.targetId)?.lifeSeq!==targetLife)||sourceMismatch&&(source.lifeSeq>sourceLife||newest.get(e.sourceId)?.lifeSeq!==sourceLife))return false;
   }
   // A busy first paint must not discard a newly received confirmed contact.
   // Only its display clock is adjusted, once; server tick/position and all
   // attack/warning timings remain authoritative. Old/replayed FX never renew.
   if(e.style==='sniper-critical'&&e.firstVisibleAt==null&&e.tick<=this.renderTick){
    // A single short confirmed cue must receive a first paint even on software
    // WebGL. Do not resurrect old combat or extend it on subsequent frames.
    // Bound freshness by authoritative progress. Slow software painting
    // can consume a second while only a handful of new ticks arrive.
    if(Math.max(this.renderTick,last.state.serverTick)-e.tick>45||now-e.receivedAt>3000)return false;
    e.firstVisibleAt=now;e.displayTick=this.renderTick;
   }
   if(e.kind==='hit'&&e.geometry?.confirmed&&!e.geometry.periodic&&e.firstVisibleAt==null){
    const freshUntil=e.receivedAt+240;
    if(this.renderTick<e.tick){
     if(now<=freshUntil){e.waitingTick=this.renderTick;e.waitingAt=now;}
    }else{
     let visibleAt=now;
     if(now>freshUntil&&e.waitingAt!=null){
      // A previous draw already saw this fresh event in the interpolation buffer.
      // Charge the time since its tick crossed between draws to its display life.
      // A respawning actor can be absent from the interpolated draw list.
      const newest=indexes(this,last).actors,target=newest.get(e.targetId),source=newest.get(e.sourceId);
      if(target&&e.geometry.targetLife!=null&&target.lifeSeq!==e.geometry.targetLife||source&&e.geometry.lifeSeq!=null&&source.lifeSeq!==e.geometry.lifeSeq)return false;
      const fraction=(e.tick-e.waitingTick)/(this.renderTick-e.waitingTick);
      visibleAt=e.waitingAt+(now-e.waitingAt)*fraction;
     }
     if(visibleAt>freshUntil||Math.max(this.renderTick,last.state.serverTick)-e.tick>45)return false;
     if(now-visibleAt>=effectLife(e)){
      if(e.waitingAt==null||!firstContactFrame(e,now-e.receivedAt,frameActors,indexes(this,last).actors))return false;
      // This paint only. Keep the expired wall origin so it cannot restart.
      e.firstVisibleAt=visibleAt;e.displayTick=this.renderTick-2;
      return true;
     }
     e.firstVisibleAt=visibleAt;e.displayTick=Math.max(e.tick,this.renderTick-Math.max(2,(now-visibleAt)*.06));
    }
   }
   return this.renderTick-(e.displayTick??e.tick)<effectLife(e)*.06&&(e.firstVisibleAt==null||now-e.firstVisibleAt<effectLife(e));
  });return {...right.state,escape:this.escape,actors,shots,spheres:sampleSpheres(left.state,right.state,statusTick,alpha),effectTick:statusTick,renderTick:this.renderTick,effects:this.effects.filter(e=>e.tick<=this.renderTick).concat(residuals)};
 }
}
