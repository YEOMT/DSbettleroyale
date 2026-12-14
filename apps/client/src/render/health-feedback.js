// The local actor uses the latest snapshot, while remote HP follows Timeline.
// Join a confirmed direct hit with the *observed* drop in either order. Never
// retain the event, create a second health timeline, or renew an active pulse.
export const FLASH_MS=90;
export function markHealthHit(r,f,now,level,renderTick){
 const hp=r.hpTrails?.get(f.targetId),g=f.geometry;
 if(!hp||hp.life!==g?.targetLife||!g?.confirmed||g.periodic||f.preview||f.kind!=='hit'||!(f.amount>0)||!(level>=3)||r.session?.reducedMotion)return;
 const age=Math.max(0,now-(f.firstVisibleAt??now),(renderTick-(f.impactOrigin??f.tick))/.06,
   f.impactOrigin==null?0:now-f.receivedAt);
 if(!(age<FLASH_MS))return;
 const tick=g.hostFrame??f.tick;
 // A held release can run between steps, at the tick of the last pre-hit
 // snapshot. Allow the next actual loss, never an unchanged later snapshot.
 if(hp.lossAfter<=tick&&tick<=hp.lossTick&&now-hp.lossAt<FLASH_MS){
  flash(hp,now,level,f.amount,now+FLASH_MS-age);
 }else if(tick>=hp.tick){
  const merge=hp.pendingUntil>now;
  hp.pendingTick=tick;
  hp.pendingAmount=(merge?hp.pendingAmount:0)+f.amount;
  hp.pendingLevel=Math.max(merge?hp.pendingLevel:0,level);
  if(!merge)hp.pendingUntil=now+FLASH_MS-age;
 }
}

function flash(hp,now,level,amount,until){
 const top=Math.min(hp.lossTop,hp.current+amount);
 if(hp.flashUntil>now){
  hp.flashTop=Math.max(hp.flashTop,top);
  hp.level=Math.max(hp.level,level);
 }else{
  hp.flashUntil=until;
  hp.flashTop=top;
  hp.level=level;
 }
}

function track(r,a,now){
 const trails=r.hpTrails??=new Map(),tick=a.rw?.sourceTick??a.statusTick;
 let hp=trails.get(a.id);
 if(!hp||hp.life!==a.lifeSeq||hp.max!==a.maxHp||hp.ability!==a.abilityId){
  hp={id:a.id,life:a.lifeSeq,max:a.maxHp,ability:a.abilityId,current:a.hp,value:a.hp,at:now,hold:now,tick,flashUntil:0,pendingUntil:0};
  trails.set(a.id,hp);
  return hp;
 }
 const before=hp.current;
 hp.current=a.hp;
 if(before>a.hp){
  hp.hold=now+250;
  hp.lossTop=before;
  hp.lossAt=now;
  hp.lossAfter=hp.tick;
  hp.lossTick=tick;
  if(hp.pendingUntil>now&&hp.pendingTick<=tick)flash(hp,now,hp.pendingLevel,hp.pendingAmount,now+FLASH_MS);
  else hp.flashUntil=0;
 }else if(before<a.hp||r.session?.reducedMotion){
  hp.lossTick=hp.pendingUntil=hp.flashUntil=0;
 }
 if(hp.pendingTick<tick||before>a.hp)hp.pendingUntil=0;
 if(!r.teacher){
  if(now>hp.hold)hp.value+=(a.hp-hp.value)*(1-Math.exp(-(now-hp.at)/430));
  hp.value=Math.max(a.hp,hp.value);
 }
 hp.tick=tick;
 hp.at=now;
 return hp;
}

function drawFlash(r,p,hp,x,y,w,h,now){
 if(!(hp.flashUntil>now)||r.session?.reducedMotion)return;
 const pose=r.cameraPose;
 if(pose){
  const sx=pose.screenX+(x-r.cam.x)*pose.zoom,sy=pose.screenY+(y-r.cam.y)*pose.zoom;
  if(sx+w*pose.zoom<0||sx>innerWidth||sy+h*pose.zoom<0||sy>innerHeight)return;
 }
 const loss=(hp.flashTop-hp.current)/hp.max;
 if(loss>0)p.rect(x+w*hp.current/hp.max,y,w*loss,h,'#fff7cd',(hp.level>=4?.82:.60)+Math.min(.12,loss*.4));
}

export function drawStudentHealth(r,p,a,zoom,now){
 const hp=track(r,a,now);
 const info=r.actorLayouts?.get(a.id);
 if(info?.hpVisible===false)return;
 const bar=info?.hp;
 const w=bar?.w??Math.max(a.radius*1.65,64/zoom),x=bar?.x??a.x-w/2,y=bar?.y??a.y+a.radius+15/zoom,h=8/zoom;
 const trail=w*hp.value/a.maxHp,current=w*a.hp/a.maxHp,color=a.hp/a.maxHp>.35?'#34d399':'#fb4b63';
 if(p.healthBar)p.healthBar(x,y,w,h,trail,current,color);
 else{
  p.rect(x,y,w,h,'#1f2937',1);
  p.rect(x,y,trail,h,'#ef4444',1);
  p.rect(x,y,current,h,color,1);
 }
 drawFlash(r,p,hp,x,y,w,h,now);
}

export function drawHostHealthFlash(r,p,a,bar,now){
 const hp=track(r,a,now);
 if(r.actorLayouts?.get(a.id)?.hpVisible===false)return;
 drawFlash(r,p,hp,bar.x,bar.y,bar.w,bar.h,now);
}

export function pruneHealthTrails(r,now){
 if(r.hpTrails)for(const hp of r.hpTrails.values())if(hp.at!==now)r.hpTrails.delete(hp.id);
}
