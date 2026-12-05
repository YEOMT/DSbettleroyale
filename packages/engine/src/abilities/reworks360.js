// v36.0 approved kit changes. Reuse the authority's bounded entities, hit
// ledgers and lifecycle; none of these states runs a wall-clock timer.
export function applyReworks360(S){
 const R=S.BRRework,now=g=>g?.frame||0,copy=p=>new S.Vec2(p.x,p.y),id=p=>p.ability.id,key=p=>R.pid(p)+':'+R.life(p);
 const caps=extra=>({damage:false,projectile:false,multicast:false,expandable:false,area:false,cc:false,heal:false,shield:false,dash:false,duration:false,utility:false,...extra});
 const skill=(id,patch,handler)=>{const d=R.defs[id];Object.assign(d.skill,patch);d.skill.caps=d.skill.capabilities;if(handler)R.handlers[id]=c=>handler(c,d.skill);};
 const state=p=>{const s=R.state(p);return s.rework360??=( {hammer:null,darts:new Map(),crayon:0,brickEnd:0,crab:null} );};
 const basic=R.basicAttempt;R.basicAttempt=(p,g,aim)=>{const snap=basic(p,g,aim);if(!['emoji-042','emoji-094'].includes(id(p)))return snap;const s=state(p);
  if(id(p)==='emoji-042'){if(s.hammer?.end<=now(g))s.hammer=null;snap.hammerTarget=s.hammer?.count===2?s.hammer.target:null;if(snap.hammerTarget)snap.rangeScale=(snap.rangeScale||1)*1.35;}
  if(id(p)==='emoji-094'){s.crayon=(s.crayon+1)%3;if(s.crayon===0){snap.crayonSpecial=true;snap.mult*=1.2;}}
  return snap;
 };
 const basicDamage=R.basicDamage;R.basicDamage=(p,target,base,attackId,snap)=>{
  const amount=basicDamage(p,target,base,attackId,snap);return snap?.hammerTarget===key(target)?amount*1.6:amount;
 };
 const basicHit=R.basicHit;R.basicHit=(p,target,result,snap)=>{
  const duplicate=snap?.hits?.has(key(target));basicHit(p,target,result,snap);
  if(!snap||duplicate||!result?.valid||target.isReworkTurret||!['emoji-042','emoji-070'].includes(id(p)))return;
  const s=state(p),tick=now(snap.ctx.g);
  if(id(p)==='emoji-042'&&!snap.hammerCounted){snap.hammerCounted=true;const same=s.hammer?.target===key(target)&&s.hammer.end>tick,count=same?s.hammer.count+1:1;s.hammer=count===3?null:{target:key(target),targetId:R.pid(target),count,end:tick+240};}
  if(id(p)==='emoji-070'){
   // At most one mark per target/life/action, not per projectile.
   for(const [k,m]of s.darts)if(m.end<=tick)s.darts.delete(k);
   const k=key(target),old=s.darts.get(k);if(old?.action===snap.id)return;
   const n=(old?.end>tick?old.count:0)+1;
   if(n===3){s.darts.delete(k);if(target.alive)R.hit({...snap.ctx,actionKind:'attack'},target,Math.min(60,target.maxHp*.05),{scaled:true,secondary:true,stun:0,knockback:0,style:'dart-third'});}
   else{if(s.darts.size>=64&&!s.darts.has(k))s.darts.delete(s.darts.keys().next().value);s.darts.set(k,{targetId:R.pid(target),life:R.life(target),count:n,end:tick+240,action:snap.id});}
  }
 };
 const basicAttack=S.brBasicAttack;S.brBasicAttack=(p,g,...args)=>{const ok=basicAttack(p,g,...args);if(ok&&id(p)==='emoji-042'&&!R.state(p).lastBasic?.hits.size)state(p).hammer=null;return ok;};
 Object.assign(R.defs['emoji-042'].basic,{comboWindow:240,thirdDamage:1.6,thirdRange:1.35});
 Object.assign(R.defs['emoji-070'].basic,{comboWindow:240,thirdMaxHp:.05,thirdDamageCap:60});

 // Preserve the 42-tick flight and blast coefficients. A landed interval gives
 // a deliberate second touch a bounded window without another launch event.
 function openBomb(c,e,s){
  R.openRecast(c,{duration:e.duration+1,cooldownFrames:s.cooldownFrames,handler:()=>{if(!e.dead&&R.validContext(e.ctx)&&e.ctx.owner===c.owner&&e.ctx.castId===c.castId&&e.ctx.ownerLifeSeq===R.life(c.owner))R.end(e,'manual');}});
 }
 skill('emoji-039',{manualDetonation:true,landedFrames:42,autoExplodeFrames:84,description:'42틱 비행 후 착지 유지42틱 · 총84틱(1.4초) 후 반경245 폭발30.45 · 중심105 피해49.35 · 벽 차단'},(c,s)=>{
  const from=copy(c.owner.pos),to=R.groundPoint(c,R.targetPoint(c,s.range),18),duration=s.autoExplodeFrames||s.flightFrames+(s.landedFrames||0);
  const marker=R.marker(c,{pos:to,shape:'circle',radius:s.radius,duration,color:s.color});
  const e=R.entity(c,'lob',{pos:from,targetPos:to,endPos:to,radius:18,height:0,damage:0,cancelOnStun:false,duration,color:s.color,emoji:s.emoji,onEnd:(ctx,shot,reason)=>{
   R.end(marker,'completed');if(R.state(ctx.owner).recast?.ctx.castId===ctx.castId)R.closeRecast(ctx.owner,ctx.g,reason);
   if(!['expired','manual'].includes(reason)||shot.detonated360)return;shot.detonated360=true;const pos=copy(reason==='manual'?shot.pos:shot.targetPos);
   R.area(ctx,pos,s.radius,t=>pos.dist(t.pos)<=R.sized(ctx,s.innerRadius)?s.centerDamage:s.damage,{knockback:s.knockback,visual:false});R.confirmedBlast(ctx,pos,s.radius,s.innerRadius,shot.id,s.color);
  }},(ctx,shot)=>{const t=Math.min(1,shot.age/s.flightFrames);shot.pos.x=from.x+(to.x-from.x)*t;shot.pos.y=from.y+(to.y-from.y)*t;shot.height=Math.sin(t*Math.PI)*125;});
  openBomb(c,e,s);
 });
 skill('emoji-072',{manualDetonation:true,rangeHoldFrames:30,description:'탄산탄1발 · 적·벽 접촉 즉시 폭발 · 사거리 종점에서30틱(0.5초) 유지 후 반경255 폭발 피해계수22 · 넉백25 · 기절 없음'},(c,s)=>{
  const e=R.projectile(c,{speed:s.speed,range:s.range,radius:s.radius,damage:0,knockback:0,stun:0,color:s.color,emoji:s.emoji,onRange:(ctx,shot)=>{
   if(!(s.rangeHoldFrames>0))return false;
   // Retain this shot's identity: parking is not another shot or cast. Walls
   // and enemies already ended the projectile before this range-only branch.
   shot.speed=0;shot.tick=null;shot.phase='landed';shot.end=now(ctx.g)+s.rangeHoldFrames;shot.duration=shot.end-shot.start;
   const recast=R.state(c.owner).recast;if(recast?.ctx.castId===c.castId)recast.end=shot.end+1;
   return true;
  },onEnd:(ctx,shot,reason)=>{
   if(R.state(ctx.owner).recast?.ctx.castId===ctx.castId)R.closeRecast(ctx.owner,ctx.g,reason);
   if(!['hit','wall','range','expired','manual'].includes(reason)||shot.detonated360)return;shot.detonated360=true;R.area(ctx,copy(shot.pos),s.blastRadius,s.damage,{knockback:s.knockback});
  }});openBomb(c,e,s);
 });

 // Defensive immunity is distinct from the capped reduction/shield pipeline.
 // Returning a valid zero-damage contact leaves the existing CC route intact.
 const brick=S.EMOJI_DB.find(a=>a.id==='emoji-052');
 R.register(brick.id,{rank:brick.t,role:brick.category,basic:{},skill:{label:'철괴',kind:'absolute-defense',shape:'self',cooldown:720,cooldownFrames:720,duration:120,durationFrames:120,damage:0,range:0,capabilities:caps({utility:true}),description:'정확히 2초 외부 피해 무효화 · 제어 효과와 이동은 유지 · 밀침·기절 공격 없음'}},c=>{state(c.owner).brickEnd=now(c.g)+120;});
 const takeDamage=S.Participant.prototype.takeDamage;
 S.Participant.prototype.takeDamage=function(amount,attacker,reflected,direction,context){
  if(this.alive&&Number.isFinite(amount)&&amount>=0&&attacker!==this&&id(this)==='emoji-052'&&this.rw?.rework360?.brickEnd>now(S.game)){
   this._lastDamageResult={valid:true,shieldAbsorbed:0,hpDamage:0,killed:false,immune:true};return 0;
  }
  const wasAlive=this.alive,result=takeDamage.call(this,amount,attacker,reflected,direction,context);
  if(wasAlive&&!this.alive&&attacker?.alive&&['emoji-004','emoji-038'].includes(id(attacker))&&!reflected&&!context?.periodic&&!context?.basic&&!context?.secondary&&
   (context?.ctx?.actionKind==='skill'||attacker._directSkill360===R.life(attacker)))state(attacker).killReset=true;
  return result;
 };

 // Existing native and rework assassin routines remain intact. Only an actual
 // direct skill kill earns one 3s recast; repeated kills replace that one slot.
 const originalCast=S.brCastPlayerSkill,originalRecast=R.recast;
 const grant=(p,g,aim)=>{const s=state(p);if(!s.killReset)return;s.killReset=false;const c=R.context(p,g,aim,1),cd=R.defs[id(p)]?.skill.cooldownFrames??S.brGetPlayableSkillInfo(p.ability).cooldown;
  R.openRecast(c,{duration:180,cooldownFrames:cd,handler:ctx=>{R.state(p).recast=null;p.cooldown=0;S.brCastPlayerSkill(p,g,ctx.aim,ctx.power);}});
 };
 S.brCastPlayerSkill=(p,g,aim,...args)=>{
  if(!['emoji-004','emoji-038'].includes(id(p)))return originalCast(p,g,aim,...args);
  p._directSkill360=R.life(p);let ok;try{ok=originalCast(p,g,aim,...args);}finally{delete p._directSkill360;}
  if(ok!==false&&!p._recast360)grant(p,g,aim);return ok;
 };
 R.recast=(p,g,aim,...args)=>{if(!['emoji-004','emoji-038'].includes(id(p)))return originalRecast(p,g,aim,...args);
  p._recast360=true;let ok;try{ok=originalRecast(p,g,aim,...args);}finally{delete p._recast360;}if(ok)grant(p,g,aim);return ok;
 };
 skill('emoji-004',{killResetWindow:180});

 skill('emoji-113',{label:'집게 회오리',kind:'crab-spin',shape:'circle',duration:150,durationFrames:150,interval:24,intervalFrames:24,radius:150,damage:8,count:6,knockback:0,stun:0,stunFrames:0,shield:0,shieldDuration:0,moveRate:1.25,capabilities:caps({damage:true,area:true,expandable:true}),description:'2.5초 이동속도 25% 증가 · 반경150 회전 타격 0.4초마다8씩 최대6회 · 보호막·기절 없음'},(c,s)=>{
  const status=state(c.owner).crab={start:now(c.g),end:now(c.g)+150,radius:R.sized(c,s.radius),pulses:0};
  R.entity(c,'orbit',{pos:c.owner.pos,radius:status.radius,damage:s.damage,count:1,duration:150,color:'#67e8f9',style:'crab-spin',onEnd:()=>{if(c.owner.rw?.rework360?.crab===status)c.owner.rw.rework360.crab=null;}},(ctx,e)=>{
   e.pos.x=ctx.owner.pos.x;e.pos.y=ctx.owner.pos.y;if(e.age>0&&e.age%24===0&&status.pulses<6){status.pulses++;R.area(ctx,e.pos,status.radius,s.damage,{geometryScaled:true,periodic:true,stun:0,knockback:0,style:'crab-spin'});}
  });
 });

 skill('emoji-152',{label:'MOONLIGHT PERFORMANCE',kind:'moonlight-channel',shape:'circle',inputMode:'hold',holdMode:'channel',duration:180,durationFrames:180,interval:30,intervalFrames:30,windup:0,windupFrames:0,radius:220,maxRadius:500,damage:12,count:6,moveRate:.5,stun:0,stunFrames:0,stunCap:0,capabilities:caps({damage:true,area:true,expandable:true}),description:'누르는 동안 최대3초 채널링 · 0.5초마다12씩6회 · 반경220→500 · 이동속도50% · 해제/제어/사망에 종료 · 기절 없음'},(c,s)=>{
  state(c.owner);R.state(c.owner).held360={kind:'channel',ctx:c,start:now(c.g),end:now(c.g)+180,radius:R.sized(c,s.radius),maxRadius:R.sized(c,s.maxRadius),pulses:0,warp:c.owner.warpSeq||0};
 });
 R.holdHandlers??={};R.holdHandlers['emoji-152']={
  tick(c,h){const age=now(c.g)-h.start;h.radius=R.sized(c,220+280*Math.min(1,age/180));if(age>0&&age%30===0&&h.pulses<6){h.pulses++;R.area(c,c.owner.pos,h.radius,12,{geometryScaled:true,periodic:true,stun:0,knockback:0,style:'moonlight-channel'});R.confirmedSkillFx(c,c.owner.pos,'pulse',h.radius,{shape:'circle'},'#fde68a');}},
  release(){},cancel(){}
 };
 const moveRate=R.moveRate;R.moveRate=p=>{const s=p.rw?.rework360,h=p.rw?.held360;return moveRate(p)*(s?.crab?.end>now(S.game)?1.25:1)*(id(p)==='emoji-152'&&h?.kind==='channel'?.5:1);};

 // The two wave origins are fixed at the *actual* dash landing. This adds no
 // damage or invulnerability to travel and creates exactly the old shot count.
 skill('emoji-020',{dashRange:160,dashSpeed:24,description:'조준 방향160 무피해 대시 후 실제 도착점에서6방향 별 파동2회 · 간격21틱 · 방향수상한10'},(c,s)=>{
  const travel={...c,run:{...c.run,range:1},aimRangeFactor:1};
  R.dash(travel,{range:160,speed:24,width:c.owner.radius*2,travelOnly:true,damage:0,stun:0,knockback:0,onEnd:(ctx,e,reason)=>{
   if(!['expired','wall','hit','boundary'].includes(reason)||!R.validContext(c)||c.owner.stunned>0)return;
   const center=copy(c.owner.pos),count=R.count(c,s.count,s.countCap),base=Math.atan2(c.aim.y,c.aim.x);
   for(let wave=0;wave<s.waves;wave++)R.schedule(c,wave*s.intervalFrames,()=>{S.brSmokeAttack(c,true);for(let i=0;i<count;i++){const a=base+i*Math.PI*2/count+(wave?Math.PI/count:0);R.projectile(c,{pos:center,dir:{x:Math.cos(a),y:Math.sin(a)},range:s.range,speed:s.speed,radius:s.width/2,damage:s.damage,pierce:true,knockback:s.knockback,stun:0,shotIndex:wave*count+i,color:'#fde047',emoji:'🌟'});}},{cancelOnStun:true});
  }});
 });
 const cleanup=R.cleanup;R.cleanup=(p,g,...args)=>{const result=cleanup(p,g,...args);if(p.rw)delete p.rw.rework360;delete p._directSkill360;return result;};
 const wire=R.wirePlayer;R.wirePlayer=(p,g)=>{const row=wire(p,g),s=p.rw?.rework360;if(!s)return row;const h=p.rw.held360;row.rework360={...(s.hammer?.end>now(g)?{hammer:{...s.hammer}}:{}),...(id(p)==='emoji-070'?{darts:[...s.darts.values()].filter(x=>x.end>now(g)).map(({action,...m})=>m)}:{}),...(id(p)==='emoji-094'?{crayonCount:s.crayon}:{}),...(s.brickEnd>now(g)?{brickEnd:s.brickEnd}:{}),...(s.crab?{crab:{...s.crab}}:{}),...(id(p)==='emoji-152'&&h?.kind==='channel'?{moonlight:{start:h.start,end:h.end,radius:h.radius,maxRadius:h.maxRadius,pulses:h.pulses}}:{})};return row;};
}
