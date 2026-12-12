// A rendering opportunity can block in the browser compositor after our draw
// has returned (notably software WebGL). Re-arming rAF immediately can then
// starve socket/input tasks. Give the task queues a turn before the next rAF;
// there is no timer, frame cap, skipped draw or change to animation duration.
export class FrameTurn{
 constructor(ready,channel=new MessageChannel(),postTask=globalThis.scheduler?.postTask?.bind(globalThis.scheduler)){
  this.channel=channel;this.ready=ready;this.postTask=postTask;this.serial=0;this.pending=null;
  channel.port1.onmessage=event=>this.deliver(event.data);
 }
 deliver(ticket){if(ticket!==this.pending)return;this.pending=null;this.ready();}
 request(){
  if(this.pending!=null)return;const ticket=this.pending=++this.serial;
  // Prefer pending socket/input tasks over re-arming rendering. A normal
  // posted message alone can still alternate one old WS frame per GPU paint.
  // Browsers without the Scheduling API keep the ordinary task-turn fallback.
  if(this.postTask)this.postTask(()=>this.deliver(ticket),{priority:'background'}).catch(()=>{if(this.pending===ticket)this.channel.port2.postMessage(ticket);});
  else this.channel.port2.postMessage(ticket);
 }
 cancel(){this.pending=null;}
}

// Some WebGL compositors stall for hundreds of milliseconds between rAF
// callbacks while socket tasks still run. Give a newly confirmed, short
// action one chance to take the pending frame. Keep the normal timeline
// cursor, life guards, pose clocks and expiry in charge of what can paint.
export function requestCombatTurn(r,event,now=performance.now()){
 if(!r.enabled||!r.pixi||r.timeline.paused||r.renderBlocked||document.hidden)return;
 const quiet=now-r.lastRendered;
 if(!(quiet>100||r.frameTimes.at(-1)>100))return;
 const d=event.data,g=d?.geometry;
 if(!d||d.preview||event.preview||g?.periodic||g?.windup)return;
 const launch=event.type==='SHOT_SPAWN'&&d.actionSeq;
 const cue=event.type==='FX'&&(g?.seq||g?.confirmed&&(d.kind==='hit'||g.stage==='wall'));
 if(!launch&&!cue)return;
 const sample=r.timeline.samples.at(-1),tick=event.serverTick;
 if(!sample||!Number.isFinite(tick)||sample.state.serverTick>tick+3)return;
 const past=r.timeline.renderTick>=tick;
 const due=past?now:sample.clockAt+(tick-sample.state.serverTick+4.5)/.06;
 // At most one ticket per renderer. Coalesce a synchronous EVENT_BATCH
 // before drawing, and do not submit extra frames on a healthy display.
 if(due-now>150||tick>sample.state.serverTick+4.5)return;
 if(r.cueTurn&&r.cueTurn.due<=due)return;
 cancelCombatTurn(r);
 const ticket=r.cueTurn={due,tick};
 const run=()=>{
  if(r.cueTurn!==ticket)return;
  r.cueTurn=null;
  const at=performance.now();
  if(!r.enabled||!r.pixi||r.timeline.paused||r.renderBlocked||document.hidden||
     at-now>200||r.timeline.samples.at(-1)?.state.serverTick>tick+3)return;
  // A regular rAF that already drew this tick retired the ticket. Otherwise
  // replace its outstanding callback, without creating a second rAF chain.
  r.frameTurn?.cancel();
  if(r.raf!=null)cancelAnimationFrame(r.raf);
  r.frame(at);
 };
 const wait=Math.ceil(Math.max(due-now,16-quiet));
 if(wait>0)ticket.timer=setTimeout(run,wait);
 else queueMicrotask(run);
}
export function cancelCombatTurn(r){
 if(r.cueTurn?.timer!=null)clearTimeout(r.cueTurn.timer);
 r.cueTurn=null;
}
