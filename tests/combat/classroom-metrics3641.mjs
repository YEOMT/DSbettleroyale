// Playwright serializes each of these functions independently. The page is
// instrumented once per session; restart() drops all round-specific references.
export function active(){
 const {renderer:r,controls:c,timeline:t,net}=window.m;
 return {
  online:navigator.onLine,hidden:document.hidden,raf:window.lifetimeCounts(),heap:performance.memory?.usedJSHeapSize??null,
  sprites:r.sprites.size,textures:r.textures.size,labels:r.labels.size,poses:r.poses.active?.size,hurt:r.poses.hurts?.size,
  canvas:document.querySelectorAll('canvas').length,inputs:c.batch.length,snapshots:t.samples.length,
  pending:net.pending.size,profiles:net.profiles.values.size,connected:net.ws.readyState===1&&!net.restoring,
  quality:r.session.roomMeta.graphicsPreset,backend:r.pixi?'pixi':'canvas',
  gameRaf:r.raf!=null,turn:r.frameTurn?.pending!=null,supplemental:!!r.cueTurn,
  walls:r.poses.walls.size,contacts:r.poses.contacts.size,fired:r.poses.fired.size,
  history:t.history.length,prediction:!!t.predicted,previews:t.previews.size,fx:t.effects.length,seen:r.seenFx?.size??0,
  pendingInputs:t.pendingInputs.size,terminals:t.terminals.size,spawns:t.spawns.size,gestures:c.gestures.size,
  crates:r.crateCache?{...r.crateCache.stats,entries:r.crateCache.entries.size}:null,
  socketBytes:net.ws.bufferedAmount,field:{...r.staticFloor.field.stats},dpr:devicePixelRatio,
  viewport:[innerWidth,innerHeight],pixels:[r.canvas.width,r.canvas.height]
 };
}

export function summary(){return window.classroomSummary();}

export function observe({test=false}={}){
 // Nearest-rank quantiles. 0.1 ms to 200 ms, then 1 ms to 1 s.
 // The tails saturate only in quantiles. Counts, maxima and excess stay exact.
 function histogram(){
  const bins=new Uint32Array(2802);
  let n=0,sum=0,max=-Infinity,count100=0,count250=0,count500=0,excessMs=0;
  function add(x){
   if(!Number.isFinite(x))return;
   n++;sum+=x;max=Math.max(max,x);
   if(x>=100){count100++;excessMs+=x-100;}
   if(x>=250)count250++;
   if(x>=500)count500++;
   bins[x<0?0:x>1000?2801:x<=200?1+Math.round(x*10):1801+Math.round(x)]++;
  }
  function q(fraction){
   if(!n)return null;
   let target=Math.ceil(n*fraction);
   for(let i=0;i<bins.length;i++)if((target-=bins[i])<=0)return i<=2001?Math.max(0,i-1)/10:i-1801;
  }
  function stats(durationMs){
   const rate=v=>durationMs>0?v*60000/durationMs:null;
   return {n,durationMs,p50:q(.5),p95:q(.95),p99:q(.99),reliableP99:n>=100,max:n?max:null,mean:n?sum/n:null,
    underflow:bins[0],overflow:bins[2801],stall:count250,count100,count250,count500,excessMs,
    perMinute:[rate(count100),rate(count250),rate(count500)],msPerMinute:rate(excessMs)};
  }
  return {add,stats};
 }
 if(test)return histogram;
 const m=window.m=window.auditApp,{renderer:r,timeline:t,net,controls:c,ui}=m;
 const supported=window.PerformanceObserver?.supportedEntryTypes?.includes('longtask');
 const clock=()=>performance.now();
 const group=()=>({metrics:Object.create(null),durationMs:0,balancedMs:0});
 const bounded=(list,x,max=128)=>{if(list.length<max)list.push(x);else state.truncated++;};
 const pending=new Map();
 let start,at,phase,stageName,parts,total,state,segment,playing,previous,down=null,balanced;
 function rotate(now){
  const elapsed=now-at;
  segment.durationMs+=elapsed;
  if(playing)total.durationMs+=elapsed;
  if(balanced){segment.balancedMs+=elapsed;if(playing)total.balancedMs+=elapsed;}
  balanced=!!r.session.captureAutoBalanced;
  at=now;
  const battle=ui.room?.phase==='BATTLE';
  const next=document.hidden?'hidden':down!=null||net.restoring?'recovery':stageName==='rematch'&&!battle?'rematch':
   ui.room?.phase==='RESULTS'?'results':battle?(r.enabled?(stageName||'entry'):'inactive'):'loading';
  const live=battle&&r.enabled&&!document.hidden&&down==null&&!net.restoring;
  if(phase!==next){
   // Retain gaps across two adjacent active scenes. Never bridge hidden,
   // disconnected or non-playing intervals into the foreground denominator.
   if(!live||!playing){previous=Object.create(null);state.unmatched+=pending.size;pending.clear();}
   phase=next;segment=parts[next]??=group();
  }
  playing=live;
 }
 const stages=new Set(['battle','legend','dense','growth','sustain','late','results','rematch']);
 window.stage=name=>{
  if(!stages.has(name))throw Error('Unknown classroom segment');
  stageName=name;rotate(clock());
 };
 window.restart=()=>{
  pending.clear();phase=stageName=null;playing=balanced=false;start=at=clock();
  parts=Object.create(null);total=segment=group();
  state=window.samples={winner:[],close:[],lost:0,hidden:0,restores:[],received:0,unavailableInput:0,
   unmatched:0,coalesced:0,warps:0,corrections:0,stalls:[],truncated:0,high:{bytes:0,pending:0,inputs:0,history:0,fx:0,fieldBytes:0}};
  rotate(at);
 };
 window.restart();
 function record(name,x){
  (segment.metrics[name]??=histogram()).add(x);
  if(playing)(total.metrics[name]??=histogram()).add(x);
 }
 function gap(name,now){
  const last=previous[name];previous[name]=now;
  if(last==null)return;
  const ms=now-last;record(name,ms);
  if(ms>=100)bounded(state.stalls,{name,phase,atMs:now-start,ms,cause:'UNRESOLVED'},16384);
 }
 function watermarks(){
  const h=state.high;
  h.bytes=Math.max(h.bytes,net.ws.bufferedAmount);h.pending=Math.max(h.pending,net.pending.size);
  h.inputs=Math.max(h.inputs,c.batch.length);h.history=Math.max(h.history,t.history.length);
  h.fx=Math.max(h.fx,t.effects.length);h.fieldBytes=Math.max(h.fieldBytes,r.staticFloor.field.stats.bytes);
 }
 const send=net.send;
 net.send=function(...args){const result=send.apply(this,args);watermarks();return result;};
 // Bind to the application's own rAF chain. A combat turn also calls
 // renderer.frame(), but does so in a task or microtask outside this stack.
 const raf=window.requestAnimationFrame.bind(window),frame=r.frame;
 let inRaf=false;
 window.requestAnimationFrame=fn=>raf(time=>{
  inRaf=true;try{return fn(time);}finally{inRaf=false;}
 });
 r.frame=function(time){
  const now=clock();rotate(now);
  if(inRaf)gap('opportunity',now);
  return frame.call(this,time);
 };
 const accept=t.accept;
 t.accept=function(s,now=clock()){
  const prev=this.samples.at(-1),old=this.predicted;
  const ok=accept.call(this,s,now);
  if(!ok)return ok;
  rotate(now);
  if(prev){
   record('arrivals',now-prev.at);record('sourceGap',(s.serverTick-prev.state.serverTick)*1000/60);
  }
  if(net.clock.rtt>0&&Number.isFinite(s.serverNow)){
   record('age',now+net.clock.offset-s.serverNow);record('roundTrip',net.clock.rtt);
  }
  if(old&&s.self&&s.self.lifeSeq===old.lifeSeq&&s.self.alive===old.alive){
   if(s.self.warpSeq===old.warpSeq){
    const distance=this.metrics.corrections.at(-1);
    if(distance>0)state.corrections++;
    record('correction',distance);
   }
   else state.warps++;
  }
  return ok;
 };
 function timed(obj,key,name){
  const original=obj[key];
  obj[key]=function(...args){
   const begin=clock(),result=original.apply(this,args);
   record(name,clock()-begin);
   return result;
  };
 }
 timed(t,'frame','timeline');
 timed(r,'drawCrates','crate');timed(r.staticFloor.field,'bake','fieldBake');
 timed(ui,'battleHud','ui');timed(ui,'self','ui');
 // The capture handler is the queue boundary. Validate the local response
 // against the actual prediction, guide or command/button feedback at draw.
 function input(e){
  if(!c.enabled||e.repeat)return;
  const now=clock();
  let type,button;
  if(e.type.startsWith('key')){
   if(/^(?:[wasd]|Arrow(?:Up|Down|Left|Right))$/i.test(e.key))type=e.type==='keyup'?'moveStop':'moveStart';
   else if(e.type==='keydown')type=e.code==='Space'||e.key==='Enter'?'attack':/^(q|e|shift)$/i.test(e.key)?'skill':null;
  }else{
   const node=e.target.closest?.('#br-joystick,#br-attack,#br-skill');
   if(node?.id==='br-joystick')type=e.type==='pointerup'?'moveStop':'moveStart';
   else if(node){
    button=node.id==='br-attack'?'attack':'skill';
    if(e.type==='pointermove'&&!c.gestures.has(button))return;
    type=e.type==='pointerup'?button:'aim';
   }else if(e.target===r.canvas&&e.type==='pointermove'&&e.pointerType==='mouse')type='aim';
  }
  if(!type)return;
  rotate(now);
  const stamp=e.timeStamp>1e12?e.timeStamp-performance.timeOrigin:e.timeStamp;
  if(!(stamp>0&&stamp<=now)){state.unavailableInput++;return;}
  record('inputQueue',now-stamp);
  const action=type==='attack'||type==='skill',key=type.startsWith('move')?'move':type;
  if(pending.has(key))state.coalesced++;
  pending.set(key,{stamp,type,button,seq:action?c.actions[type]:c.seq,life:t.lifeKey,epoch:net.scope.connectionEpoch,
   was:c.lastMove,applied:false});
 }
 for(const event of ['keydown','keyup','pointerdown','pointermove','pointerup'])window.addEventListener(event,input,true);
 const predict=t.predict;
 t.predict=function(command){
  const result=predict.call(this,command),p=pending.get('move');
  if(p&&!p.applied&&command.seq>p.seq&&this.history.at(-1)===command){
   const {x,y}=command.move,was=p.was;
   if(!was||x!==was.x||y!==was.y){
    p.applied=true;
    p.type=Math.hypot(x,y)<=.05?'moveStop':!was||Math.hypot(was.x,was.y)<=.05?'moveStart':
     was.x*x+was.y*y<0?'moveReverse':'moveChange';
   }
  }
  return result;
 };
 function reactions(view,end){
  for(const [key,p] of pending){
   const f=c.feedback[p.type];
   const ready=key==='move'?p.applied:
    key==='aim'?r.aimGuide&&(p.button?c.gestures.has(p.button):c.mousePoint):
    f&&f.seq>p.seq&&f.state!=='rejected'&&document.getElementById('br-'+p.type)?.dataset.feedback;
   if(p.life!==t.lifeKey||p.epoch!==net.scope.connectionEpoch||!view.self?.alive){
    state.unmatched++;pending.delete(key);
   }else if(ready){
    const ms=end-p.stamp;
    record('inputDraw',ms);record('input.'+p.type,ms);pending.delete(key);
   }else if(end-p.stamp>3000||key==='aim'&&p.button&&!c.gestures.has(p.button)){
    state.unmatched++;pending.delete(key);
   }
  }
 }
 // feedback sees the Timeline's life-checked FX before paint. Record only
 // confirmed first submissions, never a prediction, replay or periodic cue.
 const contacts=[],feedback=r.feedback,draw=r.draw;
 r.feedback=function(view,now){
  for(const fx of view.effects)if(fx.kind==='hit'&&fx.geometry?.confirmed&&!fx.geometry.periodic&&!fx.preview&&fx.id&&
     !this.seenFx?.has(fx.id)&&Number.isFinite(fx.receivedAt))contacts.push(fx);
  return feedback.call(this,view,now);
 };
 r.draw=function(view,time){
  contacts.length=0;
  const begin=clock(),result=draw.call(this,view,time),end=clock();
  gap('allDrawGap',begin);
  if(inRaf)gap('frame',begin);
  record(inRaf?'regularDraw':'supplementalDraw',end-begin);
  record('draw',end-begin);watermarks();
  if(t.samples.length)record('behind',t.samples.at(-1).state.serverTick-view.renderTick);
  if(pending.size)reactions(view,end);
  if(contacts.length){
   for(const fx of contacts)if(this.seenFx.has(fx.id)){
    record('confirmedDraw',end-fx.receivedAt);
    record(inRaf?'confirmedRegular':'confirmedSupplemental',end-fx.receivedAt);
   }
   contacts.length=0;
  }
  return result;
 };
 const show=ui.screen;
 ui.screen=function(id,...args){
  const result=show.call(this,id,...args);rotate(clock());
  if(id==='br-victory'){
   const canvas=document.querySelector('#br-victory canvas');
   bounded(state.winner,{field:canvas?Number(canvas.dataset.tick):null,tick:this.room.result.finalizedTick,
    visible:!!document.querySelector('#br-victory').offsetWidth});
  }
  return result;
 };
 net.addEventListener('status',e=>{
  const {connected,code,reason}=e.detail,now=clock();
  if(!connected&&code!=null){
   down??=now;
   const cause=reason==='TEST_TRANSITION_RESUME'?'fixture':code===4009?'superseded':code===1006?'abnormal':
    reason==='SLOW_RECEIVER_RESYNC'?'slow':code===1008||code>=4000?'policy':code===1000?'normal':'other';
   bounded(state.close,[code,cause]);
  }else if(connected&&down!=null){bounded(state.restores,now-down);down=null;}
  rotate(now);
 });
 net.addEventListener('snapshot',()=>state.received++);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)state.hidden++;rotate(clock());});
 document.addEventListener('webglcontextlost',()=>state.lost++,true);
 if(supported)new PerformanceObserver(list=>{
  for(const e of list.getEntries())if(e.startTime>=start)record('long',e.duration);
 }).observe({type:'longtask'});
 function describe(group){
  const result={durationMs:group.durationMs,balancedMs:group.balancedMs,inputs:{}};
  for(const [name,h] of Object.entries(group.metrics)){
   const stats=h.stats(group.durationMs);
   if(name.startsWith('input.'))result.inputs[name.slice(6)]=stats;
   else result[name]=stats;
  }
  return result;
 }
 window.classroomSummary=()=>{
  rotate(clock());
  const out=describe(total),empty=histogram().stats(total.durationMs);
  for(const name of ['frame','draw','opportunity','allDrawGap','behind','arrivals','sourceGap','correction','age',
   'inputDraw','inputQueue','confirmedDraw','timeline','ui','long'])out[name]??=empty;
  if(!supported)out.long=null;
  return {...state,...out,unmatched:state.unmatched+pending.size,elapsedMs:at-start,
   seq:t.lastSeq,rtt:net.clock.rtt||null,clockUncertainty:net.clock.rtt?net.clock.uncertainty:null,
   segments:Object.fromEntries(Object.entries(parts).map(([name,g])=>[name,describe(g)]))};
 };
}
