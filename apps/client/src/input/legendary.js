import {LEGENDARY} from '../../../../packages/content/src/legendary-config.js';

const directed=kind=>kind==='shinra'||kind==='gauntlet';
const isF=e=>e.code==='KeyF'||e.key.toLowerCase()==='f';
const outside=e=>e.clientX<0||e.clientY<0||e.clientX>=innerWidth||e.clientY>=innerHeight;

// This gesture never participates in movement, native attack aim assist or
// predicted attacks. Only a release belonging to this slot and life can commit.
export class LegendaryInput {
 constructor(controls,editing){
  this.c=controls;
  const el=this.el=document.getElementById('br-legendary');
  this.knob=el.querySelector('.br-aim-knob');
  addEventListener('keydown',e=>{
   if(e.key==='Escape'){this.cancel();return;}
   if(!isF(e)||e.repeat||e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||editing(e))return;
   if(this.begin('key')){
    e.preventDefault();
    if(!directed(this.drag.kind))this.release();
   }
  });
  addEventListener('keyup',e=>{
   if(this.drag?.id==='key'&&isF(e)){
    if(editing(e)||e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey)this.cancel();
    else this.release();
   }
  });
  addEventListener('pointerout',e=>{
   if(e.pointerType==='mouse'&&!e.relatedTarget&&this.drag?.id==='key')this.cancel();
  });
  el.addEventListener('pointerdown',e=>{
   if(e.button>0||!this.begin(e.pointerId,e))return;
   e.preventDefault();
   try{el.setPointerCapture(e.pointerId);}catch{this.cancel();}
  });
  el.addEventListener('pointermove',e=>this.update(e));
  el.addEventListener('pointerup',e=>{if(this.update(e))this.release();});
  for(const type of ['pointercancel','lostpointercapture'])
   el.addEventListener(type,e=>{if(e.pointerId===this.drag?.id)this.cancel();});
  el.addEventListener('contextmenu',e=>e.preventDefault());
 }
 begin(id,e){
  const c=this.c,self=c.timeline.predicted,item=self?.legendary;
  if(this.drag||this.el.hidden||!c.state('legendary').canFire)return false;
  const cursor=id==='key'&&directed(item.kind)?c.mousePoint:null;
  if(id==='key'&&directed(item.kind)&&(!cursor||!c.cursorAim(cursor,true)))return false;
  this.drag={id,cursor,kind:item.kind,instanceId:item.id,life:self.lifeSeq,
   epoch:c.net.scope.connectionEpoch,match:c.net.scope.matchId,
   x:e?.clientX,y:e?.clientY,extent:this.el.clientWidth};
  this.el.classList.add('aiming');this.el.setAttribute('aria-pressed','true');
  return true;
 }
 track(point){
  const g=this.drag;
  if(!g?.cursor)return;
  if(point?.canvas!==g.cursor.canvas||!this.c.cursorAim(point,true))this.cancel();
  else g.cursor=point;
 }
 update(e){
  const g=this.drag;
  if(!g||g.id!==e.pointerId)return false;
  if(outside(e)){this.cancel();return false;}
  const x=e.clientX-g.x,y=e.clientY-g.y,n=Math.hypot(x,y);
  if(!directed(g.kind)){g.cancel=n>g.extent*.62;return true;}
  // Returning to the centre is a deliberate cancel, even after a valid drag.
  g.aim=n>10?{x:x/n,y:y/n}:null;
  g.power=Math.min(1,Math.max(0,(n-10)/(g.extent*.75-10)));
  const scale=Math.min(1,g.extent*.5/(n||1));
  this.knob.style.transform='translate('+x*scale+'px,'+y*scale+'px)';
  return true;
 }
 current(self=this.c.timeline.predicted){
  const g=this.drag;
  return g&&this.c.currentFeedback(g)&&self?.legendary?.id===g.instanceId&&
   self.legendary.kind===g.kind&&this.c.state('legendary',self).canFire;
 }
 target(){
  const g=this.drag;
  if(!g||!directed(g.kind))return null;
  if(g.id==='key'){
   const mouse=this.current()&&this.c.cursorAim(g.cursor,true);
   if(!mouse){this.cancel();return null;}
   return mouse&&{aim:mouse.direction,power:Math.min(1,mouse.distance/LEGENDARY.shinra.range)};
  }
  return g.aim?g:null;
 }
 cancel(){
  const g=this.drag;if(!g)return;
  this.drag=null;
  this.el.classList.remove('aiming');this.el.setAttribute('aria-pressed','false');
  this.knob.style.transform='';
  if(g.id!=='key'&&this.el.hasPointerCapture(g.id))this.el.releasePointerCapture(g.id);
 }
 release(){
  const c=this.c,g=this.drag,target=this.target();
  if(!g)return;
  const valid=this.current()&&!g.cancel&&(!directed(g.kind)||target);
  this.cancel();
  if(!valid)return;
  const seq=++c.actions.legendary,aim=target?.aim||c.aim;
  const command={kind:'legendary',instanceId:g.instanceId,seq,aim,aimPower:1};
  if(g.kind==='shinra'){
   command.aimPower=target.power;
   command.distance=target.power*LEGENDARY.shinra.range;
  }
  const sent=c.feedback.legendary={kind:g.kind,instanceId:g.instanceId,life:g.life,epoch:g.epoch,match:g.match,seq,state:'sent',at:performance.now()};
  c.lastFire.legendary=sent.at;
  c.onStateChange?.();
  const settle=error=>{
   if(c.feedback.legendary!==sent||!c.currentFeedback(sent)||
     c.timeline.predicted?.legendary?.id!==sent.instanceId)return;
   sent.state=error?'rejected':'queued';
   sent.reason=error?.message;sent.at=performance.now();
   if(error)delete c.lastFire.legendary;
   c.onStateChange?.();
  };
  c.net.command('ACTION',command).then(()=>settle(),settle);
 }
}
