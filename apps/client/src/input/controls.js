import {LegendaryInput} from './legendary.js';
import {actionState,legendaryLock} from './action-state.js';
import {poseFamily} from '../render/attack-pose.js';
import {screenToWorld} from '../render/viewport.js';
import {AimAssist} from './aim.js';
const tickMs=1000/60;
const editing=e=>e.isComposing||e.keyCode===229||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName)||e.target?.isContentEditable;
const movementKeys=new Set(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright']);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export class Controls{
 constructor(net,timeline){this.net=net;this.timeline=timeline;this.assist=new AimAssist(timeline);this.move={x:0,y:0};this.aim={x:1,y:0};this.lastDirection={...this.aim};this.keys=new Set();this.actions={attack:0,skill:0,legendary:0};this.sounds=new Map();this.seq=0;this.clientTick=0;this.batch=[];this.enabled=false;this.gestures=new Map();this.lastFire={};this.feedback={};this.bind();this.timer=setInterval(()=>this.tick(),tickMs);}
 bind(){
  this.legendary=new LegendaryInput(this,editing);
  addEventListener('keydown',e=>{if(!this.enabled||e.defaultPrevented||editing(e))return;if(['Enter',' '].includes(e.key)&&e.target?.closest?.('button,a,[role=button]')){const button=e.target.closest('#br-attack,#br-skill');if(button){e.preventDefault();if(!e.repeat){const kind=button.id==='br-attack'?'attack':'skill';if(kind==='skill'&&this.heldSkillEnabled())this.beginHeld('key:'+e.key.toLowerCase());else this.fire(kind,{tap:kind==='attack'});}}return;}if([' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))e.preventDefault();if(movementKeys.has(e.key.toLowerCase())&&!this.keys.has(e.key.toLowerCase())){this.keys.add(e.key.toLowerCase());this.mousePoint=null;const direction=this.rememberMove();if(!this.gestures.size)this.aim=direction;this.tick(true);}if(!e.repeat){if(e.code==='Space'||e.key==='Enter')this.fire('attack',{tap:true});if(['q','e','shift'].includes(e.key.toLowerCase())){if(this.heldSkillEnabled())this.beginHeld('key:'+e.key.toLowerCase());else this.fire('skill');}}});
  addEventListener('focusin',e=>{if(editing(e))this.neutral();});
  addEventListener('keyup',e=>{if(this.heldSkill?.source==='key:'+e.key.toLowerCase())this.endHeld('RELEASE');if(this.keys.delete(e.key.toLowerCase())){this.rememberMove();this.tick(true);}});addEventListener('blur',()=>this.neutral());document.addEventListener('visibilitychange',()=>{if(document.hidden)this.neutral();});
  const rebase=()=>{if(this.pointer!==null||this.gestures.size||this.keys.size||this.legendary.drag)this.neutral();};
  addEventListener('resize',rebase);globalThis.visualViewport?.addEventListener('resize',rebase);
  const stick=document.getElementById('br-joystick'),knob=document.getElementById('br-joystick-knob');this.stick=stick;this.stickKnob=knob;this.pointer=null;
  const move=e=>{if(e.pointerId!==this.pointer)return;const r=stick.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)/(r.width*.31),y=(e.clientY-r.top-r.height/2)/(r.height*.31),length=Math.max(1,Math.hypot(x,y));this.move={x:x/length,y:y/length};this.mousePoint=null;this.rememberMove();this.tick(true);knob.style.transform=`translate(${this.move.x*r.width*.31}px,${this.move.y*r.height*.31}px)`;};
  stick.addEventListener('pointerdown',e=>{if(!this.enabled||this.pointer!==null||e.button>0)return;this.pointer=e.pointerId;try{stick.setPointerCapture(e.pointerId);}catch{this.pointer=null;return;}move(e);e.preventDefault();});stick.addEventListener('pointermove',move);
  for(const type of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(type,e=>{if(e.pointerId===this.pointer){this.pointer=null;this.move={x:0,y:0};this.tick(true);knob.style.transform='';}});
  for(const kind of ['attack','skill']){const el=document.getElementById('br-'+kind),knob=el.querySelector('.br-aim-knob');
   const update=e=>{const g=this.gestures.get(kind);if(!g||g.id!==e.pointerId)return;const x=e.clientX-g.x,y=e.clientY-g.y,n=Math.hypot(x,y),extent=Math.max(el.clientWidth,el.clientHeight),train=kind==='skill'&&this.timeline.predicted?.abilityId==='emoji-019';if(n>10){g.aim={x:x/n,y:y/n};g.moved=true;}g.power=train?(g.moved?.18+.82*clamp((n-10)/Math.max(1,extent*.92-10),0,1):this.assist.trainPower(220,(this.timeline.predicted?.aimProfiles?.skill?.range||1480)/1480)):g.moved?clamp(n/(extent*.92),.18,1):1;if(knob)knob.style.transform=`translate(${g.aim.x*Math.min(extent*.56,n)}px,${g.aim.y*Math.min(extent*.56,n)}px)`;};
   const clear=e=>{const g=this.gestures.get(kind);if(!g||g.id!==e.pointerId)return;this.gestures.delete(kind);el.classList.remove('aiming');el.setAttribute('aria-pressed','false');if(knob)knob.style.transform='';};
   el.addEventListener('pointerdown',e=>{
    if(!this.enabled||e.button>0||this.gestures.has(kind)||legendaryLock(this.timeline.predicted))return;
    e.preventDefault();try{el.setPointerCapture(e.pointerId);}catch{return;}
    const initial=kind==='attack'?this.rememberMove():this.aim;this.mousePoint=null;
    this.gestures.set(kind,{x:e.clientX,y:e.clientY,id:e.pointerId,aim:{...initial},power:1,moved:false,at:performance.now()});
    el.classList.add('aiming');el.setAttribute('aria-pressed','true');update(e);
    if(kind==='skill'&&this.heldSkillEnabled()){this.gestures.get(kind).held=true;this.beginHeld('pointer:'+e.pointerId);}
   });
   el.addEventListener('pointermove',update);el.addEventListener('pointerup',e=>{const g=this.gestures.get(kind);if(!g||g.id!==e.pointerId)return;update(e);if(g.held)this.endHeld('RELEASE',this.gestureAim(kind,g));else this.fire(kind,{aim:this.gestureAim(kind,g),power:g.power,tap:kind==='attack'&&!g.moved&&performance.now()-g.at<=220});clear(e);});for(const type of ['pointercancel','lostpointercapture'])el.addEventListener(type,e=>{if(this.gestures.get(kind)?.id===e.pointerId){if(this.gestures.get(kind).held)this.endHeld('CANCEL');clear(e);this.setFeedback(kind,'cancelled');this.aim=this.lastDirection;}});
   el.addEventListener('contextmenu',e=>e.preventDefault());
  }
  addEventListener('pointermove',e=>{
   if(e.pointerType!=='mouse'||e.sourceCapabilities?.firesTouchEvents||!this.enabled)return;
   const point=e.target===this.renderer?.canvas?{x:e.clientX,y:e.clientY,canvas:e.target}:null;
   this.legendary.track(point);
   if(this.gestures.size||this.pointer!==null)return;
   if(e.target!==this.renderer?.canvas){if(this.mousePoint)this.aim=this.lastDirection;this.mousePoint=null;return;}
   this.mousePoint=point;
   const mouse=this.cursorAim();if(mouse)this.aim=mouse.direction;
  });
  addEventListener('pointerout',e=>{if(e.target===this.renderer?.canvas&&e.pointerType==='mouse'){this.legendary.track(null);this.mousePoint=null;this.aim=this.lastDirection;}});
 }
 heldSkillEnabled(self=this.timeline.predicted){return ['emoji-155','emoji-152'].includes(self?.abilityId);}
 heldCurrent(h=this.heldSkill){return !!h&&h.life===this.timeline.predicted?.lifeSeq&&h.epoch===this.net.scope.connectionEpoch&&h.match===this.net.scope.matchId;}
 beginHeld(source){
  if(this.heldSkill||!this.heldSkillEnabled()||!this.state('skill').canFire)return false;
  const self=this.timeline.predicted,g=this.gestures.get('skill');this.aim=g?.aim||this.cursorAim()?.direction||this.aim;
  const held=this.heldSkill={source,life:self.lifeSeq,epoch:this.net.scope.connectionEpoch,match:this.net.scope.matchId};
  this.sendHeldPhase('PRESS',held);return true;
 }
 sendHeldPhase(skillPhase,held,aim=this.aim){
  const now=performance.now(),seq=++this.actions.skill;this.aim=aim;
  // Retain confirmed skill audio without playing on an unaccepted pointer
  // press. A charge's new release sequence identifies its actual contact.
  if(skillPhase==='PRESS'&&this.timeline.predicted?.abilityId==='emoji-152'||skillPhase==='RELEASE'&&this.timeline.predicted?.abilityId==='emoji-155')this.sounds.set('skill',{life:held.life,seq,expires:now+2200,onShot:skillPhase==='RELEASE',sound:'skill',weight:skillPhase==='RELEASE'?3:2});
  const feedback={kind:'skill',seq,life:held.life,epoch:held.epoch,match:held.match,state:'sent',at:now};this.feedback.skill=feedback;
  if(skillPhase==='PRESS')this.lastFire.skill=now;
  this.onStateChange?.();
  this.net.command('ACTION',{kind:'skill',seq,skillPhase,aim,rawAim:aim,aimPower:1,castId:''}).then(()=>{if(this.feedback.skill===feedback&&this.currentFeedback(feedback)&&feedback.state==='sent'){feedback.state='queued';this.onStateChange?.();}}).catch(()=>{
   if(this.heldSkill===held)this.heldSkill=null;
   if(this.feedback.skill===feedback&&this.currentFeedback(feedback)){feedback.state='rejected';feedback.at=performance.now();this.onStateChange?.();}
  });
 }
 endHeld(phase='CANCEL',aim=this.aim,send=true){
  const held=this.heldSkill;this.heldSkill=null;if(!held)return false;
  if(send&&this.heldCurrent(held)&&this.net.ws?.readyState===1&&!this.net.restoring)this.sendHeldPhase(phase,held,aim);
  return true;
 }
 state(kind,self=this.timeline.predicted){return actionState(self,kind,{enabled:this.enabled,restoring:this.net.restoring,connected:this.net.ws?.readyState===1,profilesReady:this.net.profilesReady!==false,paused:this.timeline.paused,now:performance.now(),lastFire:this.lastFire[kind]??-Infinity,actionSeq:this.actions[kind]});}
 currentFeedback(f){return f.life===this.timeline.predicted?.lifeSeq&&f.epoch===this.net.scope.connectionEpoch&&f.match===this.net.scope.matchId;}
 setFeedback(kind,state){const now=performance.now(),old=this.feedback[kind];if(old?.state===state&&now-old.at<400)return;this.feedback[kind]={kind,state,at:now,life:this.timeline.predicted?.lifeSeq,epoch:this.net.scope.connectionEpoch,match:this.net.scope.matchId};this.onStateChange?.();}
 feedbackState(kind){const f=this.feedback[kind];if(!f)return '';if(!this.currentFeedback(f)||performance.now()-f.at>(['sent','queued'].includes(f.state)?2200:180)){delete this.feedback[kind];return '';}return f.state;}
 movement(){
  let {x,y}=this.move;
  if(this.keys.size){
   x=Number(this.keys.has('d')||this.keys.has('arrowright'))-Number(this.keys.has('a')||this.keys.has('arrowleft'));
   y=Number(this.keys.has('s')||this.keys.has('arrowdown'))-Number(this.keys.has('w')||this.keys.has('arrowup'));
  }
  const n=Math.max(1,Math.hypot(x,y));return {x:x/n,y:y/n};
 }
 rememberMove(move=this.movement()){
  const length=Math.hypot(move.x,move.y);if(length>.05)this.lastDirection={x:move.x/length,y:move.y/length};
  return this.lastDirection;
 }
 gestureAim(kind,g){return g.moved||kind==='skill'?g.aim:this.rememberMove();}
 cursorAim(point=this.mousePoint,bounded=false){
  const r=this.renderer,self=this.timeline.predicted;
  if(!point||point.canvas!==r?.canvas||!self)return null;
  const rect=r.canvas.getBoundingClientRect();
  if(bounded&&!(point.x>=rect.left&&point.y>=rect.top&&point.x<rect.left+rect.width&&point.y<rect.top+rect.height))return null;
  const world=screenToWorld(point.x,point.y,rect,r.cameraPose,innerWidth,innerHeight);
  if(!world)return null;
  const x=world.x-self.x,y=world.y-self.y,distance=Math.hypot(x,y);
  return distance>4?{direction:{x:x/distance,y:y/distance},distance}:null;
 }
 cursorPower(profile,mouse){
  return mouse&&profile&&profile.range>profile.rangeMin? .18+.82*clamp((mouse.distance-profile.rangeMin)/(profile.range-profile.rangeMin),0,1):1;
 }
 fire(kind,{aim,power,tap=false}={}){
  const self=this.timeline.predicted,state=this.state(kind);if(!state.canFire){if(state.canAim&&!state.channel)this.setFeedback(kind,'rejected');return;}
  const gesture=this.gestures.get(kind),mouse=!aim&&!gesture?this.cursorAim():null;
  aim??=gesture?this.gestureAim(kind,gesture):mouse?.direction||(kind==='attack'?this.rememberMove():this.aim);
  const profile=self.aimProfiles?.[kind];power??=gesture?.power??this.cursorPower(profile,mouse);
  const now=performance.now();
  this.aim=aim;const helped=this.assist.resolve(kind,aim,power,tap);this.lastFire[kind]=now;const seq=++this.actions[kind];
  this.timeline.preview(kind,seq,helped.aim,power);
  this.sounds.set(kind,{life:self.lifeSeq,seq,expires:now+2200,onShot:kind==='skill'&&(self.visualProfiles?.skill?.windup>0||poseFamily(self.abilityId,kind)==='recoil'),sound:kind==='skill'?(['emoji-023','emoji-074','emoji-137'].includes(self.abilityId)?'sniper':'skill'):self.visualProfiles?.attack?.close?'melee':'shoot',weight:['heavy','recoil'].includes(poseFamily(self.abilityId,kind))?3:poseFamily(self.abilityId,kind)==='quick'?1:2});
  const sent=this.lastAction={kind,seq,life:self.lifeSeq,epoch:this.net.scope.connectionEpoch,match:this.net.scope.matchId,state:'sent',at:now};this.feedback[kind]=sent;this.onStateChange?.();
  this.net.command('ACTION',{kind,seq,...helped,aimPower:power,castId:kind==='skill'?self.rw?.recast?.id||'':''}).then(()=>{if(this.feedback[kind]===sent&&this.currentFeedback(sent)&&sent.state==='sent'){sent.state='queued';sent.at=performance.now();this.onStateChange?.();}}).catch(error=>{
   if(sent.state!=='executed'){sent.state='rejected';sent.at=performance.now();sent.reason=error.message;}if(this.feedback[kind]===sent&&this.currentFeedback(sent))this.onStateChange?.();if(this.sounds.get(kind)?.seq===seq)this.sounds.delete(kind);
   if(sent.life===this.net.lifeSeq&&sent.epoch===this.net.scope.connectionEpoch)this.timeline.cancelPreview(kind,seq);
  });
 }
 markExecuted(kind,seq,life){const f=this.feedback[kind];if(f&&f.state!=='executed'&&this.currentFeedback(f)&&seq===f.seq&&life===f.life){f.state='executed';f.at=performance.now();this.onStateChange?.();}}
 confirmShot(e){
  const d=e.data,g=d.geometry,instant=e.type==='FX'&&g?.confirmed&&!g.windup&&['swing','teleport','dash','explosion','laser'].includes(d.kind);
  const shot=e.type==='SHOT_SPAWN'&&!['marker','warning'].includes(d.kind);
  if(!instant&&!shot)return;
  const kind=instant?g.kind:d.actionKind,seq=instant?g.seq:d.actionSeq,life=instant?g.lifeSeq:d.life,owner=instant?d.sourceId:d.owner;
  if(owner!==this.timeline.predicted?.id)return;
  this.markExecuted(kind,seq,life);
  const p=this.sounds.get(kind);
  if(!p?.onShot||p.seq!==seq||p.life!==life)return;
  this.sounds.delete(kind);
  if(!document.hidden&&performance.now()<p.expires)this.audio?.action(p.sound,p.weight);
 }
 confirmSounds(self){
  for(const [kind,pending] of this.sounds){
   const fired=self.actions?.[kind==='attack'?'firedAttack':'firedSkill'];
   if(self.alive&&self.lifeSeq===pending.life&&performance.now()<pending.expires&&
    ((self.actions?.[kind]||0)<pending.seq||pending.onShot&&fired===pending.seq))continue;
   this.sounds.delete(kind);
   if(!pending.onShot&&self.alive&&self.lifeSeq===pending.life&&fired===pending.seq){this.markExecuted(kind,pending.seq,pending.life);if(!document.hidden)this.audio?.action(pending.sound,pending.weight);}
  }
 }
 clearBlockedGestures(self){
  const holdingState=this.state('skill',self);
  if(this.legendary?.drag&&!this.legendary.current(self))this.legendary.cancel();
  if(this.heldSkill&&(legendaryLock(self)||!this.heldCurrent()||!holdingState.canAim&&holdingState.state!=='FROZEN'))this.endHeld('CANCEL',this.aim,!legendaryLock(self));
  for(const [kind,g] of this.gestures){
   if(!legendaryLock(self)&&(this.state(kind,self).canAim||g.held&&this.state(kind,self).state==='FROZEN'))continue;
   const el=document.getElementById('br-'+kind);
   this.gestures.delete(kind);el.classList.remove('aiming');el.setAttribute('aria-pressed','false');this.setFeedback(kind,'cancelled');const knob=el.querySelector('.br-aim-knob');if(knob)knob.style.transform='';
   try{if(el.hasPointerCapture(g.id))el.releasePointerCapture(g.id);}catch{/* Scene was detached. */}
  }
 }
 neutral(send=true){this.legendary?.cancel();this.endHeld('CANCEL',this.aim,send);const release=(el,id)=>{try{if(id!=null&&el?.hasPointerCapture(id))el.releasePointerCapture(id);}catch{/* detached element */}};
  const pointer=this.pointer;this.pointer=null;release(this.stick,pointer);if(this.stickKnob)this.stickKnob.style.transform='';
  for(const [kind,g] of [...this.gestures])release(document.getElementById('br-'+kind),g.id);
  this.mousePoint=null;this.aim=this.lastDirection;this.keys.clear();this.move={x:0,y:0};this.gestures.clear();document.querySelectorAll('.aiming').forEach(e=>{e.classList.remove('aiming');e.setAttribute('aria-pressed','false');});document.querySelectorAll('.br-aim-knob').forEach(e=>e.style.transform='');this.batch=[];if(send&&this.enabled&&this.net.session&&!this.net.restoring)this.sendSample({x:0,y:0},true);}
 sendSample(move,flush=false){this.sampleAt=performance.now();this.lastMove=move;const c={seq:++this.seq,clientTick:++this.clientTick,move,aim:this.aim,aimPower:1,aspect:clamp(innerWidth/innerHeight,.2,5)};if(this.heldSkillEnabled())c.skillHeld=this.heldCurrent();const channel=this.timeline.predicted?.rw?.channel;if(channel)c.steer={castId:channel.id};this.timeline.predict(c);this.batch.push(c);if(flush||this.batch.length>=2)this.net.send('INPUT_BATCH',{commands:this.batch.splice(0,4)});}
 tick(edgeOnly=false){if(!this.enabled||document.hidden||this.net.restoring||!this.timeline.predicted||!this.net.session||this.net.ws?.readyState!==1)return;if(this.heldSkill&&!this.heldCurrent())this.endHeld('CANCEL',this.aim,false);const move=this.movement(),direction=this.rememberMove(move),gesture=[...this.gestures.values()].find(g=>g.moved);
  this.aim=gesture?.aim||(this.mousePoint?this.cursorAim()?.direction:null)||(Math.hypot(move.x,move.y)>.05?direction:this.aim);
  const old=this.lastMove||{x:0,y:0};
  const edge=((Math.hypot(old.x,old.y)>.05)!==(Math.hypot(move.x,move.y)>.05)||old.x*move.x+old.y*move.y<0);
  const now=performance.now();
  // Borrow at most one normal input step for an edge when a busy browser delays
  // the interval. The interval cannot step again inside the borrowed tick.
  if(now<(this.nextRegularAt||0))return;
  if(edgeOnly&&(!edge||now-(this.sampleAt??-Infinity)<tickMs))return;
  if(edgeOnly)this.nextRegularAt=now+tickMs;
  this.sendSample(move,edge);}
 syncFloor(f){if(!f)return;this.restoreFloor=f;this.seq=Math.max(this.seq,f.move);this.clientTick=Math.max(this.clientTick,f.tick);for(const kind of ['attack','skill','legendary'])this.actions[kind]=Math.max(this.actions[kind]||0,f[kind]||0);}
 reset(){this.assist.scope.BRMP.aimHelpHeld=null;this.assist.targets=[];this.assist.context=null;this.restoreFloor=null;this.neutral(false);this.nextRegularAt=0;this.sampleAt=-Infinity;this.sounds.clear();this.feedback={};this.lastDirection=this.aim={x:1,y:0};this.lastAction=null;this.lastMove={x:0,y:0};this.seq=0;this.clientTick=0;this.actions={attack:0,skill:0,legendary:0};this.lastFire={};}
}
