import {ROSTER10_BASES} from './roster10.js';

// Bounded authority state. Nothing here owns the 60 Hz clock or a network timer.
export const LEGENDS360=Object.freeze({world:154,nika:155,kira:156,gates:157,crescent:158});
export function applyLegends360(S){
 const R=S.BRRework,V=(x=0,y=0)=>new S.Vec2(x,y),now=g=>g.frame;
 const caps=extra=>({damage:false,projectile:false,multicast:false,expandable:false,area:false,cc:false,heal:false,shield:false,dash:false,summon:false,trap:false,duration:false,utility:true,signatureRange:false,signatureDuration:false,...extra});
 const rows=[
  [154,'⏳','더 월드','S',550,1.65,'주먹 타격'],[155,'🦾','니카','S',550,1.65,'탄성 주먹'],
  [156,'💣','키라','A',400,1.78,'근접 타격'],[157,'🥋','나뭇잎의 푸른 맹수','A',400,1.78,'체술'],[158,'🌙','사신 대행','A',400,1.78,'근접 검격']
 ];
 function register(n,skill,handler){
  const [,emoji,name,tier,hp,speed,text]=rows.find(r=>r[0]===n),id='emoji-'+n;
  if(S.EMOJI_DB.some(a=>a.id===id))throw Error('ROSTER_ID_COLLISION:'+id);
  skill={...skill,key:'rework-'+id,label:skill.label||name,cooldown:skill.cooldownFrames,duration:skill.durationFrames||0,windup:0,interval:skill.intervalFrames||0,stun:0,units:{time:'frames@60Hz',distance:'world units',width:'full width',speed:'world units/frame',damage:'base coefficient before rank/run modifiers'}};
  skill.caps=skill.capabilities;skill.cancelPolicy='owner death/life change/match end; held actions cancel on stale input, stun or forced movement';
  const a={id,legacyIndex:n,timingSeed:'legends360-'+n,t:tier,e:emoji,n:name,type:'MELEE',sub:'LEGENDS_'+n,sizeMult:1,category:'근접형',desc:skill.description,concept:skill.description,basicSummary:text,skillSummary:skill.description,pTrail:'#c4b5fd',projEmoji:emoji};
  S.EMOJI_DB.push(a);R.register(id,{referenceName:name,rank:tier,role:'근접형',category:'근접형',statType:'MELEE',tankRole:false,basic:{close:true,description:text,style:'slash',rangeBonus:86,halfAngle:1.18,cooldownScale:1,damageScale:1,pushScale:.28,stun:0,reward:''},skill,stats:{...ROSTER10_BASES[tier+'_melee'],finalBaseHp:hp,speed}},c=>handler(c,skill));
 }
 const connected=p=>p.connected!==false&&S.session.players?.[R.pid(p)]?.connected!==false;
 R.isTimeFrozen=(g,p)=>!!(p&&g?.timeStop360&&g.timeStop360.end>g.frame&&g.timeStop360.owner!==p);
 // Explicit absolute deadlines only. Decrementing durations are naturally held
 // by skipping their update; never clone a world or roll back damage/HP.
 R.pauseTimed=(o,g)=>{
  if(!o||o._pause360===g.frame)return;o._pause360=g.frame;
  for(const key of ['start','end','nextTick','nextShot','nextSearch','nextHomingRefresh','recastEnd','trafficSlowUntil','escapeBoostUntil','spawnProtectionUntilFrame','basicContactUntilFrame','basicFloorEnd','flashUntilFrame','smokeRevealEnd','smokeAttackEnd'])if(Number.isFinite(o[key])&&(o[key]>0||['start','nextTick','nextShot','nextSearch','nextHomingRefresh'].includes(key)&&o[key]===0))o[key]++;
  if(o.nextHits instanceof Map)for(const [key,value]of o.nextHits)if(Number.isFinite(value))o.nextHits.set(key,value+1);
  if(o.hitMemory)for(const key of Object.keys(o.hitMemory))if(Number.isFinite(o.hitMemory[key]))o.hitMemory[key]++;
 };
 function pausePlayer(p,g){
  R.pauseTimed(p,g);const s=R.state(p);R.pauseTimed(s,g);if(Number.isFinite(p.run?.lastDamageFrame)&&p.run.lastDamageFrame>=0)p.run.lastDamageFrame++;
  for(const list of [s.buffs,s.shields,s.dots,s.marks,p.guardLayers])for(const x of list||[])R.pauseTimed(x,g);
  for(const b of s.buffs)if(b.end>g.frame){if(b.kind==='ironReflect')g.rw.ironUntil=Math.max(g.rw.ironUntil||0,b.end);if(b.kind==='panParry')g.rw.parryUntil=Math.max(g.rw.parryUntil||0,b.end);}
  for(const x of [s.lock,s.recast,s.impulse,s.held360,s.gates360,p.combatBuff,p.legendary])R.pauseTimed(x,g);
  if(p.legendary?.ready!=null){p.legendary.ready++;R.pauseTimed(p.legendary.punch,g);}
  if(s.mark360?.countdownEnd)s.mark360.countdownEnd++;const extra=s.rework360;if(extra){if(extra.brickEnd>g.frame-1)extra.brickEnd++;R.pauseTimed(extra.crab,g);R.pauseTimed(extra.hammer,g);for(const mark of extra.darts?.values?.()||[])R.pauseTimed(mark,g);}
 }
 const update=S.Participant.prototype.update;
 S.Participant.prototype.update=function(g){if(R.isTimeFrozen(g,this))return;return update.call(this,g);};
 const locks=R.inputLocks;
 R.inputLocks=(p,g)=>R.isTimeFrozen(g,p)?{move:true,attack:true,skill:true,steerAllowed:false}:locks(p,g);
 R.holdHandlers={};
 function cancelHold(p,g,reason='cancel'){
  const s=R.state(p),h=s.held360;if(!h)return false;s.held360=null;
  R.holdHandlers[R.aid(p)]?.cancel?.(h.ctx,h,reason);return true;
 }
 R.cancelHeld360=cancelHold;
 R.heldSkill=(p,g,phase,aim,meta={})=>{
  if(!['emoji-155','emoji-152'].includes(R.aid(p)))return false;
  const s=R.state(p),h=s.held360;
  if(phase==='CANCEL')return cancelHold(p,g,'input-cancel');
  if(phase==='RELEASE'){
   if(!h||!R.validContext(h.ctx))return false;if(R.isTimeFrozen(g,p))return cancelHold(p,g,'frozen-release');
   h.ctx.aim=R.norm(aim);s.held360=null;
   if(p.stunned>0||s.force||s.impulse?.hard||!connected(p)){R.holdHandlers[R.aid(p)]?.cancel?.(h.ctx,h,'interrupted');return false;}
   // Nika's hit belongs to the release intention, not the already-expired
   // press feedback. Keep the cast/life and single cooldown/use consumption.
   if(R.aid(p)==='emoji-155'){h.ctx.actionSeq=meta.seq||h.ctx.actionSeq;p.firedSkillSeq=h.ctx.actionSeq;p.resolvedSkillSeq=h.ctx.actionSeq;}
   R.holdHandlers[R.aid(p)]?.release?.(h.ctx,h);return true;
  }
  if(phase!=='PRESS'||h||p.skillUsesLeft===0||R.isTimeFrozen(g,p))return false;
  const command=p.activeInputCommand;p.activeInputCommand={kind:'skill',seq:meta.seq||0};
  let ok;try{ok=R.cast(p,g,aim,meta.power??1);}finally{p.activeInputCommand=command;}
  if(ok){if(s.held360)s.held360.lastHeldAt=S.timeMs;p.firedSkillSeq=meta.seq||p.firedSkillSeq;p.resolvedSkillSeq=meta.seq||p.resolvedSkillSeq;if(p.skillUsesLeft>0)p.skillUsesLeft--;}
  return ok;
 };
 register(154,{kind:'time-stop',shape:'circle',range:0,radius:0,durationFrames:120,cooldownFrames:1800,description:'전장 시간정지 2초 · 자신만 이동·평타 가능 · 중첩/연장 없음',capabilities:caps()},c=>{
  if(c.g.timeStop360?.end>now(c.g))return;
  c.g.timeStop360={owner:c.owner,ownerLife:c.ownerLifeSeq,start:now(c.g),end:now(c.g)+120};
 });
 register(155,{kind:'elastic-charge',shape:'line',range:850,minRange:280,width:260,minWidth:100,chargeFrames:120,maxTargets:5,damage:45,maxDamage:110,knockback:6,maxKnockback:24,cooldownFrames:900,holdMode:'charge',description:'최대 2초 차징 · 전방 280~850/폭 100~260 탄성 펀치 · 최대 5명 · 45~110 피해',capabilities:caps({damage:true,area:true,expandable:true,cc:true,signatureRange:true})},(c,s)=>{
  R.state(c.owner).held360={kind:'charge',ctx:c,start:now(c.g),end:now(c.g)+s.chargeFrames,range:R.ranged(c,s.minRange),width:R.sized(c,s.minWidth),warp:c.owner.warpSeq||0};
 });
 R.holdHandlers['emoji-155']={
  tick(c,h){const s=R.defs[c.abilityId].skill,u=Math.max(0,Math.min(1,(now(c.g)-h.start)/s.chargeFrames));h.range=R.ranged(c,s.minRange+(s.range-s.minRange)*u);h.width=R.sized(c,s.minWidth+(s.width-s.minWidth)*u);},
  release(c,h){const s=R.defs[c.abilityId].skill,u=Math.max(0,Math.min(1,(now(c.g)-h.start)/s.chargeFrames));R.front(c,{range:s.minRange+(s.range-s.minRange)*u,width:s.minWidth+(s.width-s.minWidth)*u,damage:s.damage+(s.maxDamage-s.damage)*u,knockback:s.knockback+(s.maxKnockback-s.knockback)*u,maxTargets:s.maxTargets,stun:0,color:'#fde68a'});}
 };
 function closeMark(p,g,reason){const s=R.state(p),m=s.mark360;if(!m)return;s.mark360=null;if(m.target.rw?.bombMark360===m)m.target.rw.bombMark360=null;R.closeRecast(p,g,reason);}
 register(156,{kind:'marked-bomb',shape:'line',range:150,width:100,radius:240,damage:100,countdownFrames:180,cooldownFrames:900,description:'전방 150 적 1명 무피해 표식 · 재시전 시 3초 뒤 현재 위치 반경 240 폭발 · 피해 100',capabilities:caps({damage:true,area:true,expandable:true,signatureRange:true})},(c,s)=>{
  const p=c.owner,range=R.ranged(c,s.range),width=R.sized(c,s.width),dir=R.norm(c.aim),from=p.pos;
  // Mark acquisition is a selection, never a zero-damage hit/parry/contact.
  const target=R.enemies(c,from,range+width).map(target=>{const dx=target.pos.x-from.x,dy=target.pos.y-from.y,along=dx*dir.x+dy*dir.y,lateral=Math.abs(dx*dir.y-dy*dir.x);return {target,along,lateral};}).filter(x=>x.along>=0&&Math.hypot(Math.max(0,x.along-range),Math.max(0,x.lateral-width/2))<=x.target.radius&&!c.g.checkWallBetween(from,x.target.pos)).sort((a,b)=>Math.max(0,a.along-a.target.radius)-Math.max(0,b.along-b.target.radius)||R.pid(a.target).localeCompare(R.pid(b.target)))[0]?.target;
  if(!target||target.isReworkTurret)return;
  const m={ctx:c,target,targetLife:R.life(target),countdownEnd:0};R.state(p).mark360=m;R.state(target).bombMark360=m;
  R.openRecast(c,{duration:1,cooldownFrames:s.cooldownFrames,handler:()=>{m.countdownEnd=now(c.g)+s.countdownFrames;}});
  // Null is serialized distinctly from a finite deadline; no extra timer.
  const r=R.state(p).recast;r.end=Infinity;r.keepCooldown=true;
 });
 register(157,{kind:'eight-gates',shape:'circle',range:0,radius:0,durationFrames:300,cooldownFrames:1200,healthCost:.60,intervalFrames:60,description:'5초 이동·평타속도·평타범위 2배 · 매초 최대 HP 12%, 총 60% 소모(보호막 무시)',capabilities:caps()},(c,s)=>{
  const fixed={...c,run:{...c.run,duration:1}},p=c.owner,start=now(c.g);
  const payments=s.durationFrames/s.intervalFrames;
  R.state(p).gates360={ctx:c,start,end:start+s.durationFrames,nextTick:start+s.intervalFrames,
   interval:s.intervalFrames,payments,fraction:s.healthCost/payments,paid:0};
  R.buff(fixed,p,'moveHaste',2,301);R.buff(fixed,p,'basicHaste',2,301);
 });
 register(158,{kind:'crescent-wave',shape:'line',range:1350,width:130,speed:24,damage:65,maxTargets:3,knockback:3,cooldownFrames:840,description:'전방 1350/폭 130 초승달 검기 1발 · 최대 3명 관통 · 대상당 65 피해 1회 · 벽 차단',capabilities:caps({damage:true,projectile:true,expandable:true,signatureRange:true})},(c,s)=>{
  R.projectile(c,{range:s.range,radius:s.width/2,speed:s.speed,damage:s.damage,pierce:true,knockback:s.knockback,stun:0,displayEmoji:'🌙',color:'#c4b5fd',style:'crescent-wave',onHit(ctx,p,result,e){if(e.hits.size>=s.maxTargets)R.end(e,'target-cap');}});
 });
 const basicAttempt=R.basicAttempt;R.basicAttempt=(p,g,aim)=>{const b=basicAttempt(p,g,aim);if(p.rw?.gates360?.end>g.frame)b.rangeScale=(b.rangeScale||1)*2;return b;};
 const walking=S.brHumanMoveSpeed;S.brHumanMoveSpeed=p=>{const speed=walking(p);return p.rw?.gates360?.end>(S.game?.frame||0)?Math.min(speed,S.brBaseWalkingSpeed(p)*(p.ability.walkDriveScale||1)*4):speed;};
 function costDeath(p,g){
  p.hp=0;p.alive=false;p.combatBuff=null;p.lastDeathCause={kind:'skill-cost',source:'',ability:R.aid(p),skill:'eight-gates'};p.deathFrame=g.frame;p.deathVisualUntilFrame=g.frame+45;p.deathVisualUntilAt=S.now()+750;
  R.onDeath(p,g);g.recordElimination(p);g.retireParticipantFromCombat(p);
  g.emitStudentFx('elimination',p.pos,{size:Math.max(70,p.radius*2.2),color:'#86efac',targetId:R.pid(p),sourceId:'',style:'skill-cost'});
 }
 const before=R.beforeTick;
 R.beforeTick=g=>{
  before?.(g);const stop=g.timeStop360;
  if(stop&&(g.frame>=stop.end||!stop.owner.alive||R.life(stop.owner)!==stop.ownerLife||!connected(stop.owner)||g.isGameOver))g.timeStop360=null;
  for(const p of g.participants){const s=R.state(p);if(!p.alive)continue;
   const h=s.held360,input=S.session.inputs[R.pid(p)];if(h&&input?.skillHeld)h.lastHeldAt=Math.max(h.lastHeldAt??-Infinity,input._receivedAt??-Infinity);const stale=h&&S.timeMs-(h.lastHeldAt??-Infinity)>=250;
   if(R.isTimeFrozen(g,p)){if(h&&(!connected(p)||stale))cancelHold(p,g,'frozen-input-lost');pausePlayer(p,g);continue;}
   if(g.timeStop360)for(const list of [s.buffs,s.shields,s.dots,s.marks])for(const x of list||[])if(R.isTimeFrozen(g,x.ctx?.owner))R.pauseTimed(x,g);
   if(h){
    if(!R.validContext(h.ctx)||p.stunned>0||s.force||s.impulse?.hard||!connected(p)||stale||(p.warpSeq||0)!==(h.warp??h.ctx.warpSeq))cancelHold(p,g,'interrupted');
    else{h.ctx.aim=R.norm(p.lastAimDir||h.ctx.aim);R.holdHandlers[R.aid(p)]?.tick?.(h.ctx,h);if(h.kind==='channel'&&g.frame>=h.end){s.held360=null;R.holdHandlers[R.aid(p)]?.release?.(h.ctx,h);}}
   }
   const m=s.mark360;if(m){if(!R.validContext(m.ctx)||!m.target.alive||R.life(m.target)!==m.targetLife){closeMark(p,g,'life');}
    else if(m.countdownEnd&&g.frame>=m.countdownEnd){const pos=R.copy(m.target.pos);R.area(m.ctx,pos,240,100,{stun:0,knockback:0,color:'#fbbf24'});closeMark(p,g,'detonated');}}
   const b=s.gates360;
   if(b&&g.frame>=b.nextTick){
    // Pay from current maximum HP after growth or a change of form. Shields do not absorb costs.
    b.nextTick+=b.interval;b.paid++;
    p.hp=Math.max(0,p.hp-p.maxHp*b.fraction);
    if(p.hp<=0)costDeath(p,g);
    else if(b.paid>=b.payments){s.gates360=null;s.buffs=s.buffs.filter(x=>x.ctx.castId!==b.ctx.castId);}
   }
  }
 };
 const cleanup=R.cleanup;R.cleanup=(p,g,reason)=>{cancelHold(p,g,reason);closeMark(p,g,reason);if(p.rw?.bombMark360)closeMark(p.rw.bombMark360.ctx.owner,g,reason);if(g?.timeStop360?.owner===p)g.timeStop360=null;if(p.rw)p.rw.gates360=null;return cleanup(p,g,reason);};
 // Native bridge invokes cleanup through R.onDeath; reset's lexical cleanup
 // cannot retain custom state because this wrapper clears it before reset.
 const reset=R.clearWorld;R.clearWorld=(g,reason)=>{if(g){g.timeStop360=null;for(const p of g.participants||[])R.cleanup(p,g,reason);}return reset(g,reason);};
 const cancel=R.cancelAction;R.cancelAction=(p,g,reason)=>{cancelHold(p,g,reason);return cancel(p,g,reason);};
 const wire=R.wirePlayer;R.wirePlayer=(p,g)=>{const row=wire(p,g),s=R.state(p),h=s.held360,m=s.bombMark360,stop=g.timeStop360;
  if(stop){row.timeStopEnd=stop.end;row.timeStopOwner=R.pid(stop.owner);row.frozen=R.isTimeFrozen(g,p);if(row.frozen){row.locks={move:true,attack:true,skill:true,steerAllowed:false};row.moveRate=0;}}
  if(h)row.hold={kind:h.kind,start:h.start,end:h.end,range:h.range||h.radius||0,width:h.width||0,castId:h.ctx.castId,dx:h.ctx.aim.x,dy:h.ctx.aim.y};
  if(m)row.bombMark={owner:m.ctx.ownerId,life:m.targetLife,end:m.countdownEnd,radius:R.sized(m.ctx,R.defs[m.ctx.abilityId].skill.radius)};
  if(s.gates360)row.gatesEnd=s.gates360.end;
  if(s.mark360&&row.recast){row.recast.end=null;row.recast.indefinite=true;row.recast.left=s.mark360.countdownEnd?0:1;}
  return row;
 };
 const entities=R.wireEntities;R.wireEntities=(g,...args)=>{const rows=entities(g,...args),stop=g.timeStop360;if(!stop||stop.end<=g.frame)return rows;const owner=R.pid(stop.owner);return rows.map(row=>row.owner!==owner?{...row,paused:true,speed:0,vx:0,vy:0}:row);};
 S.BR_ROSTER_VERSION='emoji91-v36';
}
