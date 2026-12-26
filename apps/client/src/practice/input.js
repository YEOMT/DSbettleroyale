import {AimAssist} from '../input/aim.js';
import {actionState} from '../input/action-state.js';
import {screenToWorld} from '../render/viewport.js';

const walk=['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright'];
const edit=e=>e.isComposing||e.target.closest?.('button,input,select,textarea,[contenteditable]');
const unit=(x,y)=>{const n=Math.max(1,Math.hypot(x,y));return {x:x/n,y:y/n};};

// Local ownership only. No socket, live sequence number or document-wide gameplay listeners.
export class ArenaInput{
 constructor(root,renderer,enabled,send,signal){
  this.timeline=renderer.timeline;this.renderer=renderer;
  this.assist=new AimAssist(this.timeline);this.assist.enabled=enabled;
  this.send=send;this.keys=new Set();this.gestures=new Map();
  this.aim={x:1,y:0};this.move=unit(0,0);this.enabled=false;
  this.root=root;this.knob=root.querySelector('.dojo-stick i');
  const on=(target,type,handler)=>target.addEventListener(type,handler,{signal});
  on(root,'keydown',e=>{
   if(!this.enabled||edit(e))return;
   const key=e.key.toLowerCase();
   if(!walk.includes(key)&&![' ','enter','q','e','shift','escape'].includes(key))return;
   e.preventDefault();
   if(e.repeat)return;
   if(key==='escape')return this.neutral();
   if(walk.includes(key)){this.keys.add(key);this.mousePoint=null;this.sample();return;}
   const kind=[' ','enter'].includes(key)?'attack':'skill';
   if(this.gestures.has(kind))return;
   if(kind==='skill'&&this.holdable())this.press(key);
   else this.fire(kind);
  });
  on(root,'keyup',e=>{
   const key=e.key.toLowerCase();
   if(this.keys.delete(key))this.sample();
   if(this.heldSkill?.source===key)this.finish('RELEASE');
  });
  on(root,'focusin',e=>{if(edit(e))this.neutral();});
  on(renderer.canvas,'pointermove',e=>{
   if(e.pointerType==='mouse'&&this.enabled&&!this.gestures.size&&!this.stick)this.mousePoint={x:e.clientX,y:e.clientY};
  });
  on(renderer.canvas,'pointerleave',()=>{this.mousePoint=null;});
  on(renderer.canvas,'pointerdown',()=>root.focus({preventScroll:true}));
  for(const kind of ['stick','attack','skill']){
   const el=root.querySelector('.dojo-'+kind);
   const get=()=>kind==='stick'?this.stick:this.gestures.get(kind);
   const update=e=>{
    const g=get();if(!g||g.id!==e.pointerId)return;
    if(kind==='stick'){
     const r=el.getBoundingClientRect(),d=r.width*.31;
     this.move=unit((e.clientX-r.left-r.width/2)/d,(e.clientY-r.top-r.height/2)/d);
     this.knob.style.transform='translate('+this.move.x*d+'px,'+this.move.y*d+'px)';
    }else{
     const dx=e.clientX-g.x,dy=e.clientY-g.y,d=Math.hypot(dx,dy),extent=el.clientWidth;
     if(d>10){
      g.moved=true;g.aim=unit(dx,dy);
      g.power=kind==='skill'&&this.self.abilityId==='emoji-019'?.18+.82*Math.min(1,(d-10)/(extent*.92-10)):Math.max(.18,Math.min(1,d/(extent*.92)));
     }
     g.cancel=d>20&&Math.hypot(e.clientX-this.cancelX,e.clientY-this.cancelY)<36;
     el.classList.toggle('cancel',g.cancel);
    }
    this.sample();
   };
   on(el,'pointerdown',e=>{
    if(!this.enabled||e.button>0||get()||kind==='skill'&&this.heldSkill)return;
    e.preventDefault();this.root.focus({preventScroll:true});this.mousePoint=null;
    try{el.setPointerCapture(e.pointerId);}catch{return;}
    const g={el,id:e.pointerId,x:e.clientX,y:e.clientY,aim:this.aim,power:1,at:performance.now()};
    if(kind==='stick')this.stick=g;
    else{
     if(kind==='skill'&&this.self.abilityId==='emoji-019')g.power=this.assist.trainPower(220,(this.self.aimProfiles?.skill?.range||1480)/1480);
     this.gestures.set(kind,g);el.setAttribute('aria-pressed','true');
     root.classList.add('dragging');
     const rect=root.querySelector('.dojo-cancel').getBoundingClientRect();
     this.cancelX=rect.left+rect.width/2;this.cancelY=rect.top+rect.height/2;
     if(kind==='skill'&&this.holdable())this.press(e.pointerId);
    }
    update(e);
   });
   on(el,'pointermove',update);
   for(const type of ['pointerup','pointercancel','lostpointercapture'])on(el,type,e=>{
    const g=get();if(!g||g.id!==e.pointerId)return;
    if(type==='pointerup')update(e);
    const cancel=g.cancel||type!=='pointerup';
    if(kind==='stick'){this.stick=null;this.move=unit(0,0);this.knob.style.transform='';}
    else{
     if(this.heldSkill?.source===g.id)this.finish(cancel?'CANCEL':'RELEASE',g.aim);
     else if(!cancel&&!(kind==='skill'&&this.holdable()))this.fire(kind,g);
     this.gestures.delete(kind);el.setAttribute('aria-pressed','false');el.classList.remove('cancel');
     root.classList.toggle('dragging',!!this.gestures.size);
    }
    this.sample();
   });
  }
 }
 get self(){return this.timeline.predicted;}
 state(kind){return actionState(this.self,kind,{enabled:this.enabled});}
 holdable(){return ['emoji-155','emoji-152'].includes(this.self.abilityId);}
 press(source){
  if(!this.state('skill').canFire||this.heldSkill)return;
  this.heldSkill={source,life:this.self.lifeSeq};
  this.sample({kind:'skill',skillPhase:'PRESS',aim:this.aim,rawAim:this.aim,aimPower:1,castId:''});
 }
 finish(skillPhase,aim=this.aim){
  const h=this.heldSkill;this.heldSkill=null;
  if(h&&h.life===this.self?.lifeSeq)this.sample({kind:'skill',skillPhase,aim,rawAim:aim,aimPower:1,castId:''});
 }
 cursorAim(){
  const c=this.renderer.canvas,m=this.mousePoint;
  if(!m)return;
  const p=screenToWorld(m.x,m.y,c.getBoundingClientRect(),this.renderer.cameraPose,innerWidth,innerHeight);
  if(!p)return;
  const x=p.x-this.self.x,y=p.y-this.self.y,distance=Math.hypot(x,y);
  if(distance>4)return {direction:unit(x,y),distance};
 }
 cursorPower(profile,m){
  return m&&profile&&profile.range>profile.rangeMin ? .18+.82*Math.max(0,Math.min(1,(m.distance-profile.rangeMin)/(profile.range-profile.rangeMin))) : 1;
 }
 gestureAim(kind,g){return g.moved||kind==='skill'?g.aim:this.aim;}
 fire(kind,g){
  if(!this.state(kind).canFire)return;
  const m=this.cursorAim(),aim=g?this.gestureAim(kind,g):m?.direction||this.aim;
  const power=g?.power??this.cursorPower(this.self.aimProfiles?.[kind],m);
  this.sample({kind,...this.assist.resolve(kind,aim,power,kind==='attack'&&(!g||!g.moved&&performance.now()-g.at<=220)),
   aimPower:power,castId:kind==='skill'?this.self.rw?.recast?.id||'':''});
 }
 sample(action){
  if(!this.enabled||!this.self)return;
  const k=this.keys,axis=(a,b)=>+(k.has(a)||k.has('arrow'+b));
  const move=k.size?unit(axis('d','right')-axis('a','left'),axis('s','down')-axis('w','up')):this.move;
  const drag=this.gestures.get('skill')||this.gestures.get('attack'),channel=this.self.rw?.channel;
  this.aim=(drag?.moved&&drag.aim)||this.cursorAim()?.direction||(Math.hypot(move.x,move.y)>.05?unit(move.x*100,move.y*100):this.aim);
  this.lastMove=move;
  this.send({move,aim:this.aim,aimPower:1,skillHeld:!!this.heldSkill,...(channel?{steer:{castId:channel.id}}:{})},action);
 }
 neutral(){
  const tracked=[this.stick,...this.gestures.values()];
  this.keys.clear();this.gestures.clear();this.stick=this.mousePoint=null;
  this.knob.style.transform='';this.move=unit(0,0);this.root.classList.remove('dragging');
  for(const g of tracked)if(g){
   g.el.setAttribute('aria-pressed','false');g.el.classList.remove('cancel');
   if(g.el.hasPointerCapture(g.id))g.el.releasePointerCapture(g.id);
  }
  if(this.heldSkill)this.finish('CANCEL');else this.sample();
 }
}
