import {manifest} from '../../../../packages/content/src/manifest.js';
import {signatureProfile,signatureForHit,signatureEnvelope} from './visual-signature.js';
import {strongImpact} from './impact-feel.js';
const abilities=new Map(manifest.roster.map(a=>[a.id,a.ability]));
// CSS pixels, milliseconds, radians. These values only transform the emoji bitmap.
const poses={
 heavy:[205,9.6,.17,.216],slash:[105,5,.12,.11],quick:[85,2.8,.085,.075],
 recoil:[160,-8,-.13,.12],burst:[100,-1.1,-.025,.05],orbit:[100,0,.065,.035],
 field:[130,0,0,.065],travel:[95,1.4,.045,.05],hit:[100,2,.024,.07],
 wall:[175,3.2,.065,.19],reflection:[110,1.6,.035,.065]
};
// A short forceful stroke, then a separately timed return. No actor/world data
// is written, and no render pause or velocity is added to the input path.
const lerp=(a,b,t)=>a+(b-a)*t;
export function poseEnvelope(family,u,out={shift:0,squash:0}){
 if(u<0||u>=1){out.shift=out.squash=0;return out;}
 if(family==='heavy'){
  if(u<.18){out.shift=1-(1-u/.18)**3;out.squash=-.55*u/.18;}
  else if(u<.43){out.shift=lerp(1,.65,(u-.18)/.25);out.squash=lerp(-.55,1,(u-.18)/.25);}
  else if(u<.72){out.shift=lerp(.65,-.16,(u-.43)/.29);out.squash=lerp(1,-.2,(u-.43)/.29);}
  else{out.shift=-.16*((1-u)/.28)**2;out.squash=-.2*((1-u)/.28)**2;}
 }else if(family==='hit'){
  // Incoming force compresses immediately, then releases once. This is not the
  // attack's anticipatory stretch and cannot delay/cancel an executed attack.
  out.shift=u<.22?1-(1-u/.22)**2:u<.55?lerp(1,-.12,(u-.22)/.33):-.12*((1-u)/.45)**2;
  out.squash=u<.18?.45+.55*u/.18:u<.60?lerp(1,-.12,(u-.18)/.42):-.12*((1-u)/.40)**2;
 }else if(family==='wall'){
  out.shift=u<.28?.35*u/.28:u<.55?lerp(.35,-1,(u-.28)/.27):-(((1-u)/.45)**2);
  out.squash=u<.20?.55+.45*u/.20:u<.58?lerp(1,-.16,(u-.20)/.38):-.16*((1-u)/.42)**2;
 }else if(family==='recoil'||family==='reflection'){
  out.shift=u<.12?u/.12:((1-u)/.88)**2;out.squash=Math.sin(Math.PI*u)*(1-u);
 }else if(family==='slash'||family==='quick'){
  out.shift=u<.16?u/.16:((1-u)/.84)**2;out.squash=Math.sin(Math.PI*u)*(1-u);
 }else{
  const wave=Math.min(1,(u+.08)/.26)*(1-u)**2;out.shift=wave;out.squash=wave;
 }
 return out;
}
export function poseFamily(abilityId,kind,style=''){
 const a=abilities.get(abilityId);
 if(!a)return 'quick';
 if(kind==='skill'){
  const actual=manifest.reworkDefinitions[abilityId]?.skill?.kind;
  if(['sequential-barrage','scissor-volley'].includes(actual))return 'burst';
  if(['spotlight','red-light','mirror','iron-reflect','moonlight-channel','time-stop','eight-gates','bomb-mark'].includes(actual))return 'field';
  if(actual==='elastic-charge')return 'heavy';
  if(actual==='crab-spin')return 'orbit';
  if(actual==='safe-dash')return 'travel';
  if(['emoji-023','emoji-074','emoji-137'].includes(abilityId)||['SNIPE','AIMED_SHOT','GIANT_FIREBALL'].includes(a.sub)||/^skill-(sniper|heavy|bomber)$/.test(style))return 'recoil';
  if(a.type==='ORBIT')return 'orbit';
  if(['ZONE','BUFF','TURRET','AREA','PULL'].includes(a.type))return 'field';
  if(['TELEPORT','DASH'].includes(a.type))return 'travel';
 }
 if(/hammer|punch/.test(style)||/HAMMER|PUNCH|^TANK_/.test(a.sub))return 'heavy';
 if(/scissor/.test(style)||a.sub==='SCISSOR_DASH')return 'quick';
 if(/slash|soul/.test(style)||['MELEE','TELEPORT','DASH','PULL','ORBIT'].includes(a.type))return 'slash';
 return 'burst';
}
const bounded=(map,key,value,cap=96)=>{map.set(key,value);if(map.size>cap)map.delete(map.keys().next().value);};
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const hitDuration=[0,95,105,145,160],hitOffset=[0,1.4,2.2,3.1,4],hitSquash=[0,.09,.11,.18,.20];
const impactProfiles=new Set(['fist','hammer','bowling','train']);
// Exact execution signals only. Nova's subsequent radial shots and Soul's
// warning both carry the skill sequence, but neither is the forward dash.
const smears={
 'emoji-004':{style:'rw:blink-finisher',kind:'teleport',ms:24,stretch:1.25},
 'emoji-038':{style:'teleport-assassin',kind:'teleport',ms:22,stretch:1.18},
 'emoji-020':{kind:'dash',ms:28,stretch:1.21},
 'emoji-133':{kind:'dash',ms:33,stretch:1.30},
 'emoji-155':{style:'rw:elastic-charge',kind:'swing',ms:35,stretch:1.32},
 'emoji-025':{style:'rw:front',kind:'swing',ms:26,stretch:1.23}
};
function holdPeak(s,level,now){
 if(!s?.signature||s.holdMs||level<3)return;
 const hit=s.family==='hit',id=s.signature.id,curve=hit?s.signature.hit:s.signature.motion;
 // Use the signature's own peak, including the fist's preparatory knot.
 let peak=curve.knots[1];for(const k of curve.knots)if(k[1]>peak[1])peak=k;
 const at=peak[0]*(hit?hitDuration[s.level]:poses[s.family][0]);
 if(s.shownAt!=null&&now-s.shownAt>=at)return; // late confirmation cannot rewind a stroke
 s.peak=peak[0];s.holdAt=Math.max(at,s.smear?.ms||0);
 s.holdMs=id==='emoji-004'?(level===4?40:30):id==='emoji-025'?(level===4?45:35):(level===4?42:32);
}
function holdAttack(attack,contact,now){
 // Front punches resolve damage before their swing FX; hammers emit the
 // swing first. Link either order, never the next basic or a later projectile.
 if(contact?.level&&attack?.life===contact.life&&attack.tick===contact.tick&&attack.kind===contact.kind&&
    (!attack.castId||attack.castId===contact.castId))holdPeak(attack,contact.level,now);
}
export class AttackPoses{
 constructor(){this.clear();}
 clear(){
  this.authorityTick=this.renderedTick=undefined;
  this.active=new Map();this.hurts=new Map();this.walls=new Map();this.fired=new Map();this.contacts=new Map();
  this.hurtLedger=new Map();this.wallLedger=new Map();this.contactLedger=new Map();this.outputs=new Map();
  this.channels=[this.active,this.hurts,this.walls,this.contacts,this.outputs];
 }
 snapshot(s,previousTick,now,onSpawn){
  // Off-screen/dead/life-changed objects cannot retain poses indefinitely. No
  // per-frame actor Map/Set is built; the snapshot's existing array is reused.
  for(const map of this.channels)for(const [id,entry]of map){
   const a=s.actors.find(a=>a.id===id);
   if(!a?.alive||a.lifeSeq!==entry.life||(entry.born!=null&&now-entry.born>1000))map.delete(id);
  }
  if(previousTick==null){this.authorityTick=s.serverTick;return;}
  // A dash first becomes visible in the snapshot covering its start. Only
  // the preceding snapshot was available to the previous display frame.
  this.authorityTick=s.serverTick-previousTick<=3?previousTick:s.serverTick;
  for(const q of s.shots){
   if(!['gravity','dash','safe-dash','leap','channel'].includes(q.kind)||q.start<previousTick||q.start>s.serverTick||s.serverTick-q.start>8)continue;
   const event={type:'SHOT_SPAWN',data:q,serverTick:q.start};this.accept(event,s.actors,now);onSpawn?.(event);
  }
  this.authorityTick=s.serverTick;
 }
 entry(event,actor,family,life,id,now,signature){
  const d=event.data,g=d.geometry,dx=Number(d.dx)||0,dy=Number(d.dy)||0,length=Math.hypot(dx,dy);
  // A gap in snapshots can leave the display cursor extrapolating *past*
  // the next confirmed action. Time already drawn before the action existed
  // cannot consume its first frame. Never adjust a late authority event.
  const ahead=this.renderedTick-event.serverTick;
  const origin=this.authorityTick<=event.serverTick&&ahead>0&&ahead<=4.5?this.renderedTick:null;
  return {family,life,id,dx:length?dx/length:0,dy:length?dy/length:0,born:now,tick:event.serverTick,origin,
   kind:d.actionKind||g?.kind,seq:d.actionSeq||g?.seq,level:clamp(Math.round(d.impactLevel||1),1,4),
   wave:{shift:0,squash:0,turn:0},signature:signature??signatureProfile(actor.abilityId,d.actionKind||g?.kind||'attack'),castId:g?.castId||d.id||'',lifeOfSource:g?.lifeSeq};
 }
 impactLevel(fx,now,renderTick,windowMs=45){
  const s=this.hurts.get(fx.targetId);
  if(!s?.impact||!s.eventId||s.eventId!==fx.id||s.tick!==fx.tick||s.life!==fx.geometry?.targetLife||
     s.lifeOfSource!==fx.geometry.lifeSeq||s.sourceId!==fx.sourceId)return 0;
  const age=s.origin==null?(renderTick-fx.tick)*1000/60:Math.max(now-s.born,(renderTick-s.origin)*1000/60);
  return renderTick>=fx.tick&&age<windowMs&&now-s.born<=200?s.impact:0;
 }
 accept(event,actors,now){
  const d=event.data;if(!d||d.preview||event.preview||!Number.isFinite(event.serverTick))return;
  const g=d.geometry,shot=event.type==='SHOT_SPAWN',fx=event.type==='FX';
  // Native Backstab has no geometry or input sequence. Only a fresh server
  // teleport with its own event ID can drive this very short stretch.
  const blink=fx&&d.kind==='teleport'&&d.style==='teleport-assassin'&&!g&&!!event.eventId;
  const hit=fx&&d.kind==='hit'&&g?.confirmed;
  const punch=hit&&d.style==='gauntlet-punch';
  const wall=fx&&g?.confirmed&&g.stage==='wall'&&(d.style==='heavy-wall'&&impactProfiles.has(g.profile)||d.style==='gauntlet-wall'&&d.kind==='impact');
  const reflect=event.type==='SHOT_TURN'&&d.returned===true||fx&&d.style==='pan-contact'&&g?.confirmed;
  if(!shot&&!hit&&!wall&&!reflect&&!blink&&!(fx&&['attack','skill'].includes(g?.kind)&&g.seq))return;
  if(hit&&g.periodic)return; // Existing rim/flash still shows DOT; no whole-body tremor.
  if(!hit&&!wall&&!reflect&&fx&&g?.windup)return;
  if(punch&&!(d.amount>0))return;
  if(hit&&!punch){
   const source=actors.find(p=>p.id===d.sourceId),old=this.contacts.get(d.sourceId),last=this.contactLedger.get(d.sourceId);
   const contactKey=[d.targetId,g.targetLife,g.castId,g.projectileId,g.ordinal,event.serverTick].join(':');
   const family=source&&poseFamily(source.abilityId,'attack',d.style);
   if(source?.alive&&source.lifeSeq===g.lifeSeq&&['heavy','slash','quick'].includes(family)&&
    !(last?.life===source.lifeSeq&&(last.key===contactKey||event.serverTick<last.tick))){
    bounded(this.contactLedger,source.id,{life:source.lifeSeq,key:contactKey,tick:event.serverTick});
    if(!old||old.life!==source.lifeSeq||now-old.born>=85)bounded(this.contacts,source.id,{life:source.lifeSeq,born:now,tick:event.serverTick,weight:signatureForHit(source.abilityId,d.style,g)?.hitWeight||1});
   }
   if(!(d.amount>0))return; // Pure shield absorption has its existing rim, never HP hurt.
  }
  const id=shot||event.type==='SHOT_TURN'?d.owner:hit||wall?d.targetId:d.sourceId;
  const actor=actors.find(p=>p.id===id),life=shot||event.type==='SHOT_TURN'?d.life:hit||wall?g.targetLife:blink?actor?.lifeSeq:g.lifeSeq;
  if(!actor?.alive||actor.lifeSeq!==life)return;
  if(blink&&(actor.abilityId!=='emoji-038'||!(d.size>0)||!(actor.rw?.sourceTick<=event.serverTick)))return;
  if(wall){
   if(!g.castId)return;
   const old=this.wallLedger.get(id);
   if(old?.life===life&&(old.castId===g.castId||event.serverTick<=old.tick))return;
   const entry=this.entry(event,actor,'wall',life,id,now,signatureProfile(actor.abilityId,'wall'));
   if(d.style==='gauntlet-wall'){entry.signature=null;entry.gauntlet=true;}
   bounded(this.wallLedger,id,{life,castId:g.castId,tick:event.serverTick});bounded(this.walls,id,entry);return;
  }
  if(hit||reflect){
   const old=this.hurtLedger.get(id),key=reflect?(d.id||g.castId):[g.castId,g.projectileId,g.ordinal,event.serverTick,d.sourceId].join(':');
   const level=clamp(Math.round(d.impactLevel||1),1,4),current=this.hurts.get(id);
   if(old?.life===life&&(event.serverTick<=old.tick||key===old.key)){
    if(event.serverTick===old.tick&&hit&&current?.life===life&&current.family==='hit'&&level>current.level&&now-current.born<160)current.level=level;
    return;
   }
   // Coalesce bursts without extending the envelope's lifetime. A stronger
   // actual HP hit may increase the existing compression, never queue another.
   if(current?.life===life&&!(hit&&current.family==='reflection')&&now-current.born<Math.max(160,hitDuration[current.level])){
    if(hit&&current.family==='hit'&&level>current.level)current.level=level;
    bounded(this.hurtLedger,id,{life,key,tick:event.serverTick});return;
   }
   bounded(this.hurtLedger,id,{life,key,tick:event.serverTick});
   const source=hit&&actors.find(p=>p.id===d.sourceId&&p.lifeSeq===g.lifeSeq);
   const signature=hit?(source&&!punch?signatureForHit(source.abilityId,d.style,g):null):signatureProfile(actor.abilityId,'skill');
   // Unknown/cull-hidden sources retain the neutral confirmed hit. Never bind
   // incoming damage to the victim's own attack or a different source life.
   const entry=this.entry(event,actor,hit?'hit':'reflection',life,id,now,signature);entry.signature=signature;
   if(punch){
    entry.gauntlet=true;entry.level=4;
    if(source?.alive&&!d.preview){
     entry.impact=4;entry.eventId=event.eventId;entry.sourceId=source.id;
    }
   }
   const strong=hit&&!punch&&source?.alive&&strongImpact(d,source,actor,event.serverTick);
   if(strong){
    entry.impact=strong;entry.eventId=event.eventId;entry.sourceId=source.id;
    holdPeak(entry,strong,now);
    const contact=this.contacts.get(source.id);
    if(contact?.life===source.lifeSeq&&contact.tick===event.serverTick&&!contact.level&&signature){
     contact.kind=signature.kind;contact.castId=g.castId;contact.level=strong;
     holdAttack(this.active.get(source.id),contact,now);
    }
   }
   bounded(this.hurts,id,entry);return;
  }
  const kind=shot?d.actionKind:blink?'skill':g.kind,seq=shot?d.actionSeq:blink?event.serverTick:g.seq;
  if(!['skill','attack'].includes(kind)||!seq)return;
  const key=id+'/'+(blink?'teleport':kind),last=this.fired.get(key);
  if(last?.life===life&&seq<=last.seq)return;
  bounded(this.fired,key,{seq,life},192);
  const family=shot&&['dash','safe-dash','leap'].includes(d.kind)?'travel':poseFamily(actor.abilityId,kind,d.style);
  const entry=this.entry(event,actor,family,life,id,now);entry.kind=kind;entry.seq=seq;
  const smear=kind==='skill'&&smears[actor.abilityId];
  if(smear&&smear.kind===d.kind&&(entry.dx||entry.dy)&&
     (shot?!smear.style:smear.style===d.style&&(blink||g.confirmed===true)))entry.smear=smear;
  if(blink)entry.smearOnly=true;
  holdAttack(entry,this.contacts.get(id),now);
  bounded(this.active,id,entry);
 }
 update(map,actor,zoom,tick,now){
  const s=map.get(actor.id);if(!s)return null;
  const profile=poses[s.family],ms=s.family==='hit'?hitDuration[s.level]:s.gauntlet?100:profile[0];
  const age=s.origin!=null&&(s.smear||s.holdMs)?Math.max(now-s.born,(tick-s.origin)*1000/60):(tick-s.tick)*1000/60;
  // Events validate against the newest authority snapshot, while this actor
  // can still belong to the previous life in the interpolation buffer. That
  // older draw must neither display nor retire the accepted new-life event.
  // Keep the existing freshness bound; authority snapshots still invalidate
  // genuinely retired lives, and no shown/expired envelope is restarted.
  if(s.shownAt==null&&actor.lifeSeq<s.life&&tick<s.tick&&now-s.born<=500)return null;
  if(!actor.alive||actor.lifeSeq!==s.life||(s.shownAt==null?(now-s.born>500||age>750):now-s.shownAt>=ms)){
   map.delete(actor.id);return null;
  }
  if(tick<s.tick)return null;
  if(s.shownAt==null){
   // Interpolation intentionally buffers events. Don't replay a short accent
   // if the first draw has already missed it, even when base motion is fresh.
   if(s.holdMs&&now-s.born>200)s.holdMs=0;
   if(s.smear&&(now-s.born>200||age>=s.smear.ms))s.smear=null;
   s.shownAt=now-Math.min(age,ms*.25);
  }
  const elapsed=Math.max(0,now-s.shownAt);
  if(s.smear&&(age>=s.smear.ms||elapsed>=s.smear.ms))s.smear=null;
  if(elapsed>=ms||s.smearOnly&&!s.smear){map.delete(actor.id);return null;}
  let u=elapsed/ms;s.freezeMs=0;
  if(s.holdMs){
   // The dwell borrows time from the return, never from the next action.
   const end=s.holdAt+s.holdMs;
   if(age>=end&&elapsed<end)s.holdMs=0; // a render-cursor jump already crossed the accent
   else if(elapsed<s.holdAt)u=s.peak*elapsed/s.holdAt;
   else if(elapsed<end){u=s.peak;s.freezeMs=s.holdMs;}
   else u=lerp(s.peak,1,(elapsed-end)/(ms-end));
  }
  if(s.smearOnly){s.shift=s.squash=s.rotation=0;return s;}
  const wave=s.signature&&s.family!=='reflection'?signatureEnvelope(s.signature,s.family,u,s.wave):poseEnvelope(s.family,u,s.wave),px=s.family==='hit'?hitOffset[s.level]:profile[1];
  s.shift=Math.min(Math.abs(px),actor.radius*zoom*.30)*Math.sign(px)*wave.shift;
  s.squash=(s.gauntlet?(s.family==='hit'?.21:.09):s.family==='hit'?hitSquash[s.level]:profile[3])*wave.squash;
  s.rotation=(s.family==='hit'?.035*s.level:profile[2]||.035)*(s.dx||1)*(s.signature&&s.family!=='reflection'?wave.turn:wave.shift);
  return s;
 }
 sample(actor,zoom,tick,now,reduced,low,host=false){
  zoom=Math.max(.05,zoom);
  const a=this.update(this.active,actor,zoom,tick,now),h=this.update(this.hurts,actor,zoom,tick,now),w=this.update(this.walls,actor,zoom,tick,now);
  const contact=this.contacts.get(actor.id);let compression=0;
  if(contact){let t=(now-contact.born)/100;
   if(actor.lifeSeq<contact.life&&tick<contact.tick&&t<1){/* Wait for this life; the original100ms expiry still applies. */}
   else if(!actor.alive||contact.life!==actor.lifeSeq||t>=1)this.contacts.delete(actor.id);
   else if(tick>=contact.tick){
    // Keep the existing contact squeeze still on the same peak, without
    // extending its independent 100ms limit when interpolation consumes it.
    if(a?.holdMs&&a.tick===contact.tick){
     const start=(a.shownAt-contact.born+a.holdAt)/100,end=start+a.holdMs/100;
     if(end>=1&&start<1)t=Math.min(1,t/Math.max(.01,start));
     else if(t>=start)t=t<end?start:lerp(start,1,(t-end)/(1-end));
    }
    compression=.12*(contact.weight||1)*Math.sin(Math.PI*Math.max(0,t));
   }}
  const rw=actor.rw,force=actor.alive&&rw&&(rw.life==null||rw.life===actor.lifeSeq)&&rw.impulseEnd>Math.max(tick,rw.sourceTick||0)?Math.hypot(rw.impulseX||0,rw.impulseY||0):0;
  const impulse=force>.15?Math.min(1,force/12)*Math.min(1,(rw.impulseEnd-Math.max(tick,rw.sourceTick||0))/6):0;
  if(reduced||!a&&!h&&!w&&!compression&&!impulse){this.outputs.delete(actor.id);return null;}
  let out=this.outputs.get(actor.id);if(!out){out={life:actor.lifeSeq};bounded(this.outputs,actor.id,out);}
  const reaction=w||h,primary=reaction||a,attackWeight=w ? .35 : h ? .65 : 1;
  let x=(a?.dx||0)*(a?.shift||0)*attackWeight+(reaction?.dx||0)*(reaction?.shift||0);
  let y=(a?.dy||0)*(a?.shift||0)*attackWeight+(reaction?.dy||0)*(reaction?.shift||0);
  let rotation=(a?.rotation||0)*attackWeight+(reaction?.rotation||0),squash=(reaction?.squash||0)+(a?.squash||0)*(reaction ? .35 : 1)+compression;
  // Attack stretches along execution; incoming hurt/wall compresses along the
  // contact axis. The emoji itself stays upright except for the small rotation.
  let axisX=primary?.dx||0,axisY=primary?.dy||0;
  if(!reaction){const swap=axisX;axisX=-axisY;axisY=swap;}
  if(!axisX&&!axisY)axisY=1;
  if(impulse){
   const dx=rw.impulseX/force,dy=rw.impulseY/force;
   if(!low){x-=dx*2*impulse;y-=dy*2*impulse;}
   rotation+=clamp(dx*.10*impulse,-.10,.10);
   if(!primary){axisX=-dy;axisY=dx;}if(!reaction?.gauntlet)squash+=.055*impulse;
  }
  const lod=host&&zoom<.7?.60:1,limit=Math.min(w?4:10,actor.radius*zoom*.30),length=Math.hypot(x,y),scale=length>limit?limit/length:1;
  out.life=actor.lifeSeq;out.x=x*scale*lod/zoom;out.y=y*scale*lod/zoom;out.rotation=clamp(rotation,-.18,.18)*lod;
  out.squash=clamp(squash,-.22,.26)*(reaction?.gauntlet?1:lod);out.axisX=axisX;out.axisY=axisY;
  out.smear=!reaction&&a?.smear?a.smear.stretch:0;out.freezeMs=primary?.freezeMs||0;
  out.hurt=h?.family==='hit';out.reflection=h?.family==='reflection';out.wall=!!w;out.impulse=!!impulse;
  return out;
 }
}
