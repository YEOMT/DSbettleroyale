// Observer only: wraps the actual renderer; never drives a pose/render frame.
export async function installSignatureObserver(page,{capture=false,lag=false}={}){
 if(lag){const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:6});}
 await page.evaluate(async({capture,lag})=>{
  window.m=await import('/src/main.js');const r=m.renderer;
  const push=(array,row,cap)=>{array.push(row);if(array.length>cap)array.shift();};
  window.signatureObserved={events:[],draws:[],contacts:[],frames:[],accepted:[],captures:[],caseKey:'',captureBins:[],capturePending:null};
  const o=signatureObserved;
  if(lag){const receive=m.net.receive.bind(m.net);let due=0,seq=0;const gaps=[25,110,40,160];m.net.receive=message=>{due=Math.max(due+1,performance.now()+gaps[seq++%4]);setTimeout(()=>receive(message),Math.max(0,due-performance.now()));};}
  m.net.addEventListener('event',e=>push(o.events,{...e.detail,receivedAt:performance.now()},600));
  const accept=r.poses.accept.bind(r.poses);
  r.poses.accept=(event,actors,now)=>{accept(event,actors,now);const id=event.data?.owner||event.data?.sourceId;
   const e=r.poses.active.get(id);if(e)push(o.accepted,{id,at:now,tick:e.tick,life:e.life,seq:e.seq,kind:e.kind,family:e.family,signature:e.signature?.key||null,event:event.type},200);
  };
  const paint=r.paint.brPaintAttack;
  r.paint.brPaintAttack=(...args)=>{const result=paint(...args),row=args[1],signature=args[4];
   if(result&&row?.[1]==='hit'&&row[13]?.confirmed)push(o.contacts,{x:row[2],y:row[3],kind:row[1],style:row[10],life:row[13].lifeSeq,targetLife:row[13].targetLife,periodic:!!row[13].periodic,signature:signature?.key||null,signatureId:signature?.id||null,signatureKind:signature?.kind||null,motif:signature?.contact||null},300);
   return result;
  };
  let actor=null;const body=r.actorBody.bind(r),image=r.image.bind(r),draw=r.draw.bind(r);
  r.actorBody=(src,a,...rest)=>{actor=a;try{return body(src,a,...rest);}finally{actor=null;}};
  r.image=(...args)=>{const result=image(...args);if(!actor)return result;
   const [src,x,y,radius,key,angle,alpha,squash,pose]=args,z=r.cameraPose?.zoom||1;
   if(!pose||!Number.isFinite(x+y+angle+squash))return result;
   for(const channel of ['active','hurts','walls']){
    const e=r.poses[channel].get(actor.id);if(!e||e.shownAt==null||e.life!==actor.lifeSeq)continue;
    if(channel==='hurts'&&!pose.hurt&&!pose.reflection||channel==='walls'&&!pose.wall)continue;
    const ms=e.family==='hit'?[0,80,105,135,160][e.level]:({quick:85,slash:105,heavy:205,recoil:160,burst:100,orbit:100,field:130,travel:95,wall:175,reflection:110}[e.family]);
    const now=performance.now(),u=(now-e.shownAt)/ms;
    push(o.draws,{id:actor.id,abilityId:actor.abilityId,life:actor.lifeSeq,seq:e.seq,kind:e.kind,channel,family:e.family,signature:e.signature?.key||null,signatureId:e.signature?.id||null,signatureKind:e.signature?.kind||null,impact:e.signature?.impact||null,tick:e.tick,renderTick:r.poseTick,at:now,age:now-e.born,u,dxCss:(x-actor.x)*z,dyCss:(y-actor.y)*z,angle,squash,axisX:pose.axisX,axisY:pose.axisY,hurt:!!pose.hurt,wall:!!pose.wall,reflection:!!pose.reflection},900);
    if(capture&&channel==='active'&&actor.id===o.captureActor&&o.caseKey&&u>=0&&u<1){const bin=Math.min(4,Math.floor(u*5));if(!o.captureBins.includes(bin)){o.captureBins.push(bin);o.capturePending={caseKey:o.caseKey,bin,u,signature:e.signature?.key||null};}}
   }return result;
  };
  r.draw=(view,t)=>{const start=performance.now();draw(view,t);
   push(o.frames,{tick:view.renderTick,sourceTick:m.timeline.samples.at(-1)?.state.serverTick,ms:performance.now()-start,shots:view.shots.map(s=>({id:s.id,owner:s.owner,life:s.life,kind:s.kind,actionKind:s.actionKind,actionSeq:s.actionSeq,start:s.start,returned:s.returned,dx:s.dx,dy:s.dy})),effects:view.effects.map(e=>({kind:e.kind,style:e.style,life:e.geometry?.lifeSeq,targetLife:e.geometry?.targetLife}))},160);
   if(o.capturePending){const captureRow=o.capturePending;o.capturePending=null;push(o.captures,{...captureRow,png:r.canvas.toDataURL('image/png')},5);}
  };
 },{capture,lag});
}
