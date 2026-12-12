// Observer only: wraps the actual renderer; never drives a pose/render frame.
export function installSignatureCaptureQueue({root=globalThis,encode,limit=5}={}){
 const jobs=new Set();encode??=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>{if(!blob)return reject(Error('EMPTY_CANVAS_BLOB'));const reader=new root.FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error||Error('PNG_READ_FAILED'));reader.readAsDataURL(blob);},'image/png'));
 root.signatureCaptureQueue={jobs,enqueue(canvas,row,rows,errors){
  if(jobs.size>=limit){errors.push('CAPTURE_QUEUE_LIMIT');return false;}
  const job=Promise.resolve().then(()=>encode(canvas)).then(png=>rows.push({...row,png}),error=>errors.push(String(error.message||error))).finally(()=>jobs.delete(job));jobs.add(job);return true;
 },drain:()=>Promise.all([...jobs])};
}
export function installOrderedReceiveDelay({net=globalThis.auditApp.net,now=()=>performance.now(),schedule=setTimeout,gaps=[25,110,40,160]}={}){
 const receive=net.receive.bind(net);let due=0,seq=0,dispatching=false;
 net.receive=message=>{
  // EVENT_BATCH expands synchronously through this.receive. Delay each wire
  // message once; recursively delaying children would reorder them after a
  // later wire snapshot and falsely trip the real event cursor protection.
  if(dispatching)return receive(message);
  due=Math.max(due+1,now()+gaps[seq++%gaps.length]);
  schedule(()=>{dispatching=true;try{receive(message);}finally{dispatching=false;}},Math.max(0,due-now()));
 };
}
export async function installSignatureObserver(page,{capture=false,lag=false,trace=process.env.SIGNATURE_TRACE==='1'}={}){
 if(lag){const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:6});}
 if(trace)await page.waitForFunction(()=>!!auditApp.renderer.frameTurn);
 await page.evaluate(installSignatureCaptureQueue);
 await page.evaluate(async({capture,lag,trace})=>{
  window.m=await import('/src/main.js');const r=m.renderer;
  const push=(array,row,cap)=>{array.push(row);if(array.length>cap)array.shift();};
  window.signatureObserved={events:[],draws:[],contacts:[],frames:[],accepted:[],captures:[],captureErrors:[],effectTrace:[],caseKey:'',captureBins:[],capturePending:null};
  const o=signatureObserved;
  if(trace){
   o.scheduling=[];o.longTasks=[];
   new PerformanceObserver(list=>{for(const e of list.getEntries())push(o.longTasks,{at:e.startTime,ms:e.duration},120);}).observe({type:'longtask',buffered:true});
   const turn=r.frameTurn,request=turn.request.bind(turn),deliver=turn.deliver.bind(turn),frame=r.frame.bind(r);
   turn.request=()=>{push(o.scheduling,{kind:'request',at:performance.now()},180);return request();};
   turn.deliver=ticket=>{push(o.scheduling,{kind:'deliver',at:performance.now()},180);return deliver(ticket);};
   r.frame=t=>{push(o.scheduling,{kind:'frame',at:performance.now(),timestamp:t},180);return frame(t);};
  }
  m.net.addEventListener('event',e=>push(o.events,{...e.detail,receivedAt:performance.now()},600));
  const accept=r.poses.accept.bind(r.poses);
  r.poses.accept=(event,actors,now)=>{accept(event,actors,now);const id=event.data?.owner||event.data?.sourceId;
   const hit=r.poses.hurts.get(event.data?.targetId);
   if(hit&&hit.tick===event.serverTick)push(o.accepted,{id:event.data.targetId,at:now,tick:hit.tick,life:hit.life,channel:'hurt',eventId:event.eventId,impact:hit.impact||0},200);
   const e=r.poses.active.get(id);if(e)push(o.accepted,{id,at:now,tick:e.tick,life:e.life,seq:e.seq,kind:e.kind,family:e.family,signature:e.signature?.key||null,event:event.type},200);
  };
  const paint=r.paint.brPaintAttack;
  r.paint.brPaintAttack=(...args)=>{const result=paint(...args),row=args[1],signature=args[4];
   if(row?.[1]==='hit'&&row[13]?.confirmed)push(o.contacts,{painted:!!result,at:performance.now(),renderTick:r.poseTick,alpha:args[2],x:row[2],y:row[3],kind:row[1],style:row[10],life:row[13].lifeSeq,targetLife:row[13].targetLife,periodic:!!row[13].periodic,signature:signature?.key||null,signatureId:signature?.id||null,signatureKind:signature?.kind||null,motif:signature?.contact||null},300);
   return result;
  };
  let actor=null;const body=r.actorBody.bind(r),image=r.image.bind(r),draw=r.draw.bind(r);
  r.actorBody=(src,a,...rest)=>{actor=a;try{return body(src,a,...rest);}finally{actor=null;}};
  r.image=(...args)=>{const result=image(...args);if(!actor)return result;
   const [src,x,y,radius,key,angle,alpha,squash,pose]=args,z=r.cameraPose?.zoom||1;
   if(!pose||!Number.isFinite(x+y+angle+squash))return result;
   const sprite=r.sprites.get(key),surface=sprite?{visible:sprite.visible,renderable:sprite.renderable,alpha:sprite.alpha,
    transform:[sprite.x,sprite.y,sprite.scale.x,sprite.scale.y,sprite.rotation]}:null;
   for(const channel of ['active','hurts','walls']){
    const e=r.poses[channel].get(actor.id);if(!e||e.shownAt==null||e.life!==actor.lifeSeq)continue;
    if(channel==='hurts'&&!pose.hurt&&!pose.reflection||channel==='walls'&&!pose.wall)continue;
    const ms=e.family==='hit'?[0,80,105,135,160][e.level]:({quick:85,slash:105,heavy:205,recoil:160,burst:100,orbit:100,field:130,travel:95,wall:175,reflection:110}[e.family]);
    const now=performance.now(),u=(now-e.shownAt)/ms;
    push(o.draws,{id:actor.id,abilityId:actor.abilityId,life:actor.lifeSeq,seq:e.seq,kind:e.kind,channel,family:e.family,signature:e.signature?.key||null,signatureId:e.signature?.id||null,signatureKind:e.signature?.kind||null,impact:e.signature?.impact||null,tick:e.tick,renderTick:r.poseTick,at:now,age:now-e.born,u,dxCss:(x-actor.x)*z,dyCss:(y-actor.y)*z,angle,squash,axisX:pose.axisX,axisY:pose.axisY,hurt:!!pose.hurt,wall:!!pose.wall,reflection:!!pose.reflection},900);
    o.draws.at(-1).surface=surface;
    if(capture&&channel==='active'&&actor.id===o.captureActor&&o.caseKey&&u>=0&&u<1){const bin=Math.min(4,Math.floor(u*5));if(!o.captureBins.includes(bin)){o.captureBins.push(bin);o.capturePending={caseKey:o.caseKey,bin,u,signature:e.signature?.key||null};}}
   }return result;
  };
  const sample=m.timeline.frame.bind(m.timeline);m.timeline.frame=(...args)=>{
   const at=performance.now(),before=m.timeline.effects.filter(e=>e.kind==='hit'&&!e.geometry?.periodic).map(e=>({id:e.id,tick:e.tick,receivedAt:e.receivedAt,firstVisibleAt:e.firstVisibleAt,displayTick:e.displayTick,waitingTick:e.waitingTick,waitingAt:e.waitingAt,source:e.sourceId,target:e.targetId,life:e.geometry?.lifeSeq,targetLife:e.geometry?.targetLife,style:e.style}));
   const result=sample(...args);if(before.length)push(o.effectTrace,{at,renderTick:result.renderTick,sourceTick:m.timeline.samples.at(-1)?.state.serverTick,before,visible:result.effects.filter(e=>e.kind==='hit').map(e=>({id:e.id,firstVisibleAt:e.firstVisibleAt,displayTick:e.displayTick})),retained:m.timeline.effects.filter(e=>e.kind==='hit').map(e=>e.id)},100);return result;
  };
  // A pose lookup or a call to brPaintAttack alone does not imply submission.
  // Bind rows to the actual completed Canvas draw or Pixi app.render call.
  let submitted=0;
  if(r.pixi){const render=r.app.render.bind(r.app);r.app.render=(...args)=>{const result=render(...args);submitted++;return result;};}
  r.draw=(view,t)=>{const start=performance.now(),previous=submitted;draw(view,t);
   const end=performance.now();
   for(const rows of [o.contacts,o.draws])for(let i=rows.length-1;i>=0&&rows[i].submittedAt==null&&rows[i].at>=start;i--){
    const row=rows[i];row.submittedAt=!r.pixi||submitted>previous?end:null;
    row.drawStart=start;row.renderTick=view.renderTick;
   }
   push(o.frames,{at:start,tick:view.renderTick,sourceTick:m.timeline.samples.at(-1)?.state.serverTick,ms:performance.now()-start,shots:view.shots.map(s=>({id:s.id,owner:s.owner,life:s.life,kind:s.kind,actionKind:s.actionKind,actionSeq:s.actionSeq,start:s.start,returned:s.returned,dx:s.dx,dy:s.dy})),effects:view.effects.map(e=>({kind:e.kind,style:e.style,life:e.geometry?.lifeSeq,targetLife:e.geometry?.targetLife}))},160);
   if(o.capturePending){const captureRow=o.capturePending;o.capturePending=null;signatureCaptureQueue.enqueue(r.canvas,captureRow,o.captures,o.captureErrors);}
  };
 },{capture,lag,trace});
 if(lag)await page.evaluate(installOrderedReceiveDelay);
}
