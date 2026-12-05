// Bounded display-only v36 feedback; all durations, geometry and targets come
// from the current life-scoped authority row. No new emitter or particle pool.
export function legendsRotation(actor,renderTick,now,motions,paused=false){
 const rw=actor.rw,r=rw?.rework360,t=rw?.sourceTick||0;
 const kind=r?.crab&&t<r.crab.end?'crab':r?.moonlight&&t<r.moonlight.end?'moonlight':null;
 if(!actor.alive||actor.stunned>0||!kind||(rw.life!=null&&rw.life!==actor.lifeSeq)){motions?.delete(actor.id);return 0;}
 const state=r[kind],confirmed=Math.max(0,t-state.start);let phase=confirmed;
 if(motions){
  let m=motions.get(actor.id);
  if(!m||m.life!==actor.lifeSeq||m.kind!==kind||confirmed<m.confirmed){
   m={life:actor.lifeSeq,kind,phase:Math.max(0,Math.min(t,renderTick??t)-state.start),at:now,confirmed};
   motions.set(actor.id,m);
  }else if(!rw.frozen&&!paused){
   // Consume the existing interpolation buffer at render cadence. Never run
   // ahead of confirmed skill progress, including during a missing snapshot.
   m.phase=Math.min(confirmed,m.phase+Math.max(0,now-m.at)*.06);
  }
  m.at=now;m.confirmed=confirmed;phase=m.phase;
 }
 return kind==='crab'?phase*.48:Math.sin(phase*Math.PI/15)*.13;
}
export function timeStopVisible(actors){return actors.some(a=>a.rw?.timeStopEnd>a.rw?.sourceTick);}
export function drawLegends(r,p,view,zoom){
 const z=Math.max(.18,zoom);
 for(const a of view.actors){
  if(!a.alive)continue;const rw=a.rw||{},t=rw.sourceTick||0,s=rw.rework360;if(rw.life!=null&&rw.life!==a.lifeSeq)continue;
  if(s?.brickEnd>t){p.circle(a.x,a.y,a.radius+5/z,'#e2e8f0',.95,3/z);p.circle(a.x,a.y,a.radius+10/z,'#94a3b8',.6,1.5/z);}
  if(rw.gatesEnd>t){p.circle(a.x,a.y,a.radius*1.4,'#4ade80',.95,3/z);p.arc(a.x,a.y,a.radius*1.7,t*.18,t*.18+1.7,'#bbf7d0',.8,2/z);}
  if(rw.timeStopOwner===a.id&&rw.timeStopEnd>t){p.circle(a.x,a.y,a.radius+8/z,'#fef08a',.95,3/z);r.text(String(Math.ceil((rw.timeStopEnd-t)/60)),a.x+a.radius+14/z,a.y-a.radius-8/z,16/z,'#fff','fx-legends-world-'+a.id,true);}
  const held=rw.hold;
  if(held?.kind==='charge'){
   const dx=held.dx??1,dy=held.dy??0,ratio=Math.min(1,Math.max(0,(t-held.start)/Math.max(1,held.end-held.start)));
   const fist=Math.max(a.radius*.45,held.width*.22),back=ratio>.8?(ratio-.8)*a.radius:0;
   const x=a.x+dx*(a.radius*1.2-back),y=a.y+dy*(a.radius*1.2-back);
   p.line(a.x-dx*back,a.y-dy*back,x,y,'#fcd9b0',.85,Math.max(5/z,fist*.65));
   const flash=ratio===1&&t-held.end<8;
   p.circle(x,y,fist,flash?'#fff7d6':'#f5c99b',.95);p.circle(x,y,fist,flash?'#fde047':'#fff',.9,(flash?3:1.5)/z);
   // The endpoint and width reflect the actual server charge, never local time.
   const half=held.width/2;
   for(let side=-1;side<=1;side+=2)p.line(a.x-dy*half*side,a.y+dx*half*side,a.x+dx*held.range-dy*half*side,a.y+dy*held.range+dx*half*side,'#fde68a',.3,1.2/z);
   p.arc(a.x,a.y,a.radius+10/z,-Math.PI/2,-Math.PI/2+ratio*Math.PI*2,flash?'#fff':'#fbbf24',.95,3/z);
  }
  const pulse=s?.moonlight||s?.crab;
  if(pulse&&pulse.end>t){const color=s.moonlight?'#e9d5ff':'#fb923c',age=t-pulse.start-(pulse.pulses||0)*(s.moonlight?30:24),hit=pulse.pulses>0&&age>=0&&age<7&&!rw.frozen;p.circle(a.x,a.y,pulse.radius,color,hit?.15:.08);p.circle(a.x,a.y,pulse.radius,color,hit?.9:.56,(hit?2.5:1.8)/z);}
  const hammer=s?.hammer;
  if(hammer?.end>t){const target=view.actors.find(b=>b.id===hammer.targetId&&b.alive&&hammer.target===b.id+':'+b.lifeSeq);
   if(target){for(let i=0;i<Math.min(2,hammer.count);i++)p.circle(a.x+(i-.5)*10/z,a.y+a.radius+8/z,3/z,'#fbbf24',.95);if(hammer.count===2)p.circle(a.x,a.y,a.radius+4/z,'#fde68a',t>hammer.end-232?.45:.9,2/z);}}
  for(const mark of s?.darts||[]){if(mark.end<=t)continue;const target=view.actors.find(b=>b.id===mark.targetId&&b.alive&&b.lifeSeq===mark.life);if(!target)continue;for(let i=0;i<Math.min(2,mark.count);i++)p.circle(target.x+(i-.5)*10/z,target.y-target.radius-12/z,3/z,'#fb7185',.95);}
  const motion=rw.motion;
  if(a.abilityId==='emoji-020'&&motion?.kind==='dash'&&motion.end>t&&!rw.frozen)p.line(a.x-motion.dx*Math.min(60,a.radius*2),a.y-motion.dy*Math.min(60,a.radius*2),a.x,a.y,'#fde047',.7,3/z);
  const mark=rw.bombMark;
  if(mark&&(mark.life==null||mark.life===a.lifeSeq)){const remaining=mark.end?Math.max(0,Math.ceil((mark.end-t)/60)):0;
   if(!mark.end||remaining>0){const y=a.y-a.radius-80/z;
    if(mark.end&&mark.radius>0)p.circle(a.x,a.y,mark.radius,remaining===1?'#f97316':'#fbbf24',remaining===1?.85:.6,(remaining===1?3:2)/z);
    if(mark.end)p.circle(a.x,y,18/z,'#111827',.92);
    const key='fx-legends-mark-'+a.id;r.text(mark.end?String(remaining):'💣',a.x,y,mark.end?30/z:26/z,remaining===1?'#fff':'#fbbf24',key,true);
    // Pixi promotes fg above world labels at frame end. Keep this label above
    // its own backdrop as a child of the existing layer (no extra texture).
    if(r.pixi&&mark.end){const label=r.labels.get(key);if(label&&label.parent!==r.fg)r.fg.addChild(label);}
   }
  }
 }
}
// Existing confirmed events and their original expiry own these accents. This
// painter never queues events, guesses a hit, or extends a pose's lifetime.
export function legendsEffect(p,fx,alpha,zoom,source,target){
 const g=fx.geometry,z=Math.max(.18,zoom);
 if(!g?.confirmed||alpha<=0||alpha>1||!source?.alive||source.lifeSeq!==g.lifeSeq)return false;
 if(fx.kind==='swing'&&fx.style==='rw:elastic-charge'&&source.abilityId==='emoji-155'){
  const u=1-alpha,reach=Math.max(0,Math.min(1,u/.14,(.58-u)/.44)),dx=fx.dx||0,dy=fx.dy||0,n=Math.hypot(dx,dy)||1,x=fx.x+dx/n*fx.size*reach,y=fx.y+dy/n*fx.size*reach,r=Math.max(8/z,(g.width||0)*.22);
  if(reach>0){p.line(fx.x,fx.y,x,y,'#f5c99b',alpha,Math.max(5/z,r*.65));p.circle(x,y,r,'#f5c99b',alpha);p.circle(x,y,r,'#fff7d6',alpha,2/z);}
  return true;
 }
 if(fx.kind==='hit'&&fx.amount>0&&target?.alive&&target.lifeSeq===g.targetLife){
  if(fx.style==='crab-spin'){
   const size=Math.max(6/z,Math.min(18/z,fx.size||12)),a=Math.atan2(fx.dy||0,fx.dx||1);
   p.arc(fx.x,fx.y,size,a-.8,a+.8,'#fb923c',alpha,2/z);p.arc(fx.x,fx.y,size*.65,a+Math.PI-.8,a+Math.PI+.8,'#ffedd5',alpha,2/z);return true;
  }
  if(fx.style==='dart-third')p.circle(fx.x,fx.y,Math.max(2/z,16/z*alpha),'#fda4af',alpha,2/z);
 }
 if(fx.kind==='explosion'&&fx.style==='rw:marked-bomb'&&alpha>.65)p.circle(fx.x,fx.y,Math.min(fx.size*.18,36/z),'#fff7d6',(alpha-.65)/.35);
 return false;
}
export function legendsProjectile(p,q,zoom){
 if(!['crescent','crescent-wave'].includes(q.style))return false;
 const a=Math.atan2(q.dy,q.dx),z=Math.max(.18,zoom),radius=q.radius;
 p.arc(q.x,q.y,radius,a-Math.PI*.72,a+Math.PI*.72,'#e0e7ff',.95,Math.max(4/z,radius*.22));
 p.arc(q.x-Math.cos(a)*radius*.35,q.y-Math.sin(a)*radius*.35,radius*.85,a-Math.PI*.65,a+Math.PI*.65,'#a5b4fc',.38,Math.max(2/z,radius*.1));
 return true;
}
