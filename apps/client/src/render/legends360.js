// Bounded display-only v36 feedback; all durations, geometry and targets come
// from the current life-scoped authority row. No new emitter or particle pool.
export function legendsRotation(actor){
 const rw=actor.rw,r=rw?.rework360,t=rw?.sourceTick||0;
 if(!actor.alive)return 0;
 if(r?.crab&&t<r.crab.end)return (t-r.crab.start)*.48;
 if(r?.moonlight&&t<r.moonlight.end)return Math.sin((t-r.moonlight.start)*Math.PI/15)*.13;
 return 0;
}
export function timeStopVisible(actors){return actors.some(a=>a.rw?.timeStopEnd>a.rw?.sourceTick);}
export function drawLegends(r,p,view,zoom){
 const z=Math.max(.18,zoom);
 for(const a of view.actors){
  if(!a.alive)continue;const rw=a.rw||{},t=rw.sourceTick||0,s=rw.rework360;
  if(s?.brickEnd>t){p.circle(a.x,a.y,a.radius+5/z,'#e2e8f0',.95,3/z);p.circle(a.x,a.y,a.radius+10/z,'#94a3b8',.6,1.5/z);}
  if(rw.gatesEnd>t){p.circle(a.x,a.y,a.radius*1.4,'#4ade80',.8,3/z);p.arc(a.x,a.y,a.radius*1.7,t*.18,t*.18+1.7,'#bbf7d0',.65,2/z);}
  const held=rw.hold;
  if(held?.kind==='charge'){
   const dx=held.dx??1,dy=held.dy??0,ratio=Math.min(1,Math.max(0,(t-held.start)/Math.max(1,held.end-held.start)));
   const fist=Math.max(a.radius*.45,held.width*.22),back=ratio>.8?(ratio-.8)*a.radius:0;
   const x=a.x+dx*(a.radius*1.2-back),y=a.y+dy*(a.radius*1.2-back);
   p.line(a.x-dx*back,a.y-dy*back,x,y,'#fcd9b0',.85,Math.max(5/z,fist*.65));
   p.circle(x,y,fist,'#f5c99b',.95);p.circle(x,y,fist,'#fff',.8,1.5/z);
   // The endpoint and width reflect the actual server charge, never local time.
   p.line(a.x,a.y,a.x+dx*held.range,a.y+dy*held.range,'#fde68a',.3,1.2/z);
  }
  const pulse=s?.moonlight||s?.crab;
  if(pulse&&pulse.end>t){const color=s.moonlight?'#e9d5ff':'#fb923c';p.circle(a.x,a.y,pulse.radius,color,.08);p.circle(a.x,a.y,pulse.radius,color,.56,1.8/z);}
  const mark=rw.bombMark;
  if(mark){const remaining=mark.end?Math.max(0,Math.ceil((mark.end-t)/60)):0;
   if(!mark.end||remaining>0)r.text(mark.end?String(remaining):'💣',a.x,a.y-a.radius-80/z,26/z,'#fbbf24','fx-legends-mark-'+a.id,true);
  }
 }
}
export function legendsProjectile(p,q,zoom){
 if(!['crescent','crescent-wave'].includes(q.style))return false;
 const a=Math.atan2(q.dy,q.dx),z=Math.max(.18,zoom),radius=q.radius;
 p.arc(q.x,q.y,radius,a-Math.PI*.72,a+Math.PI*.72,'#e0e7ff',.95,Math.max(4/z,radius*.22));
 p.arc(q.x-Math.cos(a)*radius*.35,q.y-Math.sin(a)*radius*.35,radius*.85,a-Math.PI*.65,a+Math.PI*.65,'#a5b4fc',.38,Math.max(2/z,radius*.1));
 return true;
}
