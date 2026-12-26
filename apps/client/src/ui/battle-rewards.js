import {manifest} from '../../../../packages/content/src/manifest.js';
import {classroomName} from '../../../../packages/protocol/src/player-name.js';
import {positionBanner} from './classroom-banner.js';

const $=id=>document.getElementById(id);
const priority={ko:4,max:3,level:2,chosen:1};
const combo=['','K.O.!','DOUBLE KILL!','TRIPLE KILL!'];
const tier=['','I','II','III'];

export function totalXP(run){
 let sum=run.level<manifest.maxLevel?run.xp:0;
 for(let level=1;level<run.level&&level<manifest.maxLevel;level++)sum+=manifest.xp[level];
 return sum;
}

// One record per victim and a small event cursor, scoped to a single life.
// No dependency on public eliminations, HUD kill deltas or the FX timeline.
export class KillLedger{
 constructor(){this.events=new Set();this.victims=new Map();this.tick=-1;}
 record(event,match,id,life){
  const d=event?.data;
  if(event?.type!=='KO'||!d||typeof event.eventId!=='string'||!event.eventId.startsWith(match+':')||
   !Number.isSafeInteger(event.serverTick)||event.serverTick<0||event.serverTick<this.tick||
   d.ownerId!==id||d.lifeSeq!==life||!d.victimId||d.victimId===id||
   !Number.isSafeInteger(d.victimLife)||d.victimLife<0||!Number.isSafeInteger(d.burst)||d.burst<1||
   this.events.has(event.eventId)||(this.victims.get(d.victimId)?.life??-1)>=d.victimLife)return false;
  this.tick=event.serverTick;
  this.events.add(event.eventId);this.victims.set(d.victimId,{life:d.victimLife,tick:event.serverTick});
  for(const list of [this.events,this.victims])if(list.size>64)list.delete(list.keys().next().value);
  return true;
 }
}

// All rewards share the frame already being drawn. This coalesces a batch of
// simultaneous kills and lets RESULTS, death and input hazards interrupt it.
export class BattleRewards{
 constructor(ui){
  this.ui=ui;
  this.chip=$('br-run-level-alert');
  this.chip.className='br-reward-chip';
  this.reset();
  const move=()=>{if(this.active)this.place();};
  window.addEventListener('resize',move);
  window.visualViewport?.addEventListener('resize',move);
  document.addEventListener('dsbr-hud-layout',move);
  document.addEventListener('visibilitychange',()=>this.reset());
  ui.net.addEventListener('status',e=>{if(!e.detail.connected)this.reset();});
  ui.net.addEventListener('overload',e=>{if(e.detail.paused)this.reset();});
 }
 reset(){
  this.run=this.ledger=this.pending=this.active=this.nextKill=null;
  this.levelAt=this.xpAt=-Infinity;
  this.sounded=-1;this.chip.hidden=true;
  this.chip.textContent='';
  this.animation?.cancel();this.animation=null;
  this.pulse?.cancel();this.pulse=null;
  this.ui.renderer.session.killConfirm=null;
 }
 get quiet(){return this.ui.renderer.session.reducedMotion||window.matchMedia('(prefers-reduced-motion:reduce)').matches;}
 get live(){
  const {net,room,timeline}=this.ui;
  return !document.hidden&&!net.restoring&&!timeline.paused&&!net.combatSuspended&&room?.phase==='BATTLE';
 }
 kill(event){
  const {net,room,lastView}=this.ui;
  if(!this.live||!this.run||this.epoch!==net.scope.connectionEpoch||
   !this.ledger.record(event,net.scope.matchId,room.self.id,this.life)||
   this.life!==net.lifeSeq||event.serverTick<(lastView?.serverTick??0))return;
  const d=event.data,actor=lastView?.actors.find(a=>a.id===d.victimId&&a.lifeSeq===d.victimLife);
  const player=room.players.find(a=>a.id===d.victimId);
  const label=player?classroomName(player.name):'';
  const text=(combo[d.burst]||'RAMPAGE! ×'+d.burst)+(label?'　'+(actor?.emoji||'')+' '+label:'');
  if(!this.nextKill||this.nextKill.tick!==event.serverTick||d.burst>this.nextKill.burst)
   this.nextKill={kind:'ko',text,burst:d.burst,tick:event.serverTick,at:performance.now()};
 }
 sample(self){
  const run=self.run,prior=this.run,epoch=this.ui.net.scope.connectionEpoch;
  if(!run||!self.alive||!this.live||run.matchKey!==this.ui.net.scope.matchId){
   if(prior)this.reset();
   return;
  }
  if(!prior||this.life!==self.lifeSeq||this.epoch!==epoch||prior.matchKey!==run.matchKey){
   this.reset();this.life=self.lifeSeq;this.epoch=epoch;this.run=run;this.ledger=new KillLedger();
   return;
  }
  if(run.revision<=prior.revision)return;
  this.run=run;
  const at=performance.now();
  if(totalXP(run)>totalXP(prior)){
   this.xpAt=at;
   const fill=$('br-run-xp-fill');
   this.pulse?.cancel();
   this.pulse=fill.animate?.([{backgroundColor:'#fef9c3'},{backgroundColor:'#38e6e0'}],{duration:160});
   if(run.level>prior.level){
    this.levelAt=at;
    this.offer({kind:'level',text:'⬆ LEVEL UP! · Lv.'+run.level,at});
   }
  }
  for(const c of run.chips||[]){
   if(c.tier!==run.paths[c.id]||c.tier<=(prior.paths[c.id]||0))continue;
   // The engine already publishes overdrive world FX and the F awakening
   // announcement. Neither a world effect nor an ACK can start this cue.
   const max=c.tier===3;
   this.offer({kind:max?'max':'chosen',path:c.id,text:c.icon+' '+c.name+' '+tier[c.tier]+(max?' · 완성!':' 적용'),at});
  }
 }
 offer(item){
  if(!this.pending||priority[item.kind]>=priority[this.pending.kind])this.pending=item;
 }
 place(){
  const reserved=',#br-run-ready,#br-run-panel,.br-classroom-banner,#br-tk-quiz,#br-zone-warning,.ws-connection';
  this.banner=this.ui.classroomBanner.current;
  // reposition if an upgrade arrives while a combo is on screen
  this.offerId=this.run.offer?.id;
  this.chip.hidden=!positionBanner(this.chip,reserved,true)&&!positionBanner(this.chip,reserved);
 }
 show(item,now){
  const {renderer,audio}=this.ui;
  this.active=item;
  item.until=now+(item.kind==='chosen'?460:700);
  this.chip.dataset.kind=item.kind;
  this.chip.style.fontSize=(14+Math.min(3,(item.burst||1)-1))+'px';
  this.chip.textContent=item.text;
  this.place();
  const play=item.kind!=='ko'||this.sounded!==item.tick;
  if(!play)return;
  if(item.kind==='ko'){
   this.sounded=item.tick;
   renderer.session.killConfirm={until:now+240,duration:240,heavy:true,confirmed:true,elimination:true};
  }
  if(item.kind!=='chosen')audio.reward(item.kind,item.burst);
  const accent=item.kind==='level'?$('br-run-level'):item.kind==='ko'?$('br-battle-status'):
   $('br-run-owned').querySelector('[data-path="'+item.path+'"]');
  this.animation?.cancel();
  const motion=this.quiet?[{color:'#fff'},{color:'#fde047'}]:
   [{transform:'scale(1)'},{transform:'scale(1.12)',color:'#ffe75b'},{transform:'scale(1)'}];
  this.animation=accent?.animate?.(motion,{duration:item.kind==='level'?180:160});
 }
 advance(now){
  if(!this.run)return;
  if(!this.live){this.reset();return;}
  if(this.active&&now>=this.active.until){this.active=null;this.chip.hidden=true;}
  if(this.active&&(this.banner!==this.ui.classroomBanner.current||this.offerId!==this.run.offer?.id))this.place();
  if(this.pending&&now-this.pending.at>1000)this.pending=null;
  if(this.nextKill){
   const item=this.nextKill;
   this.nextKill=null;
   if(now-item.at<1000)this.show(item,now);
  }else if(this.pending&&(!this.active||priority[this.pending.kind]>priority[this.active.kind])){
   this.show(this.pending,now);this.pending=null;
  }
 }
}
