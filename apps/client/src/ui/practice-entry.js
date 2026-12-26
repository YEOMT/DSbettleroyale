import {manifest} from '../../../../packages/content/src/manifest.js';
import './practice-entry.css';

const el=id=>document.getElementById(id);
function button(label,click,primary=false){
 const b=document.createElement('button');
 b.type='button';b.textContent=label;b.onclick=click;b.className='br-btn '+(primary?'br-btn-primary':'br-btn-ghost');
 return b;
}
const find=id=>manifest.roster.find(a=>a.id===id);
export function eligible(room){
 const self=room?.self,p=self?.participation;
 return room?.phase==='BATTLE'&&self.role==='student'&&p?.state==='eliminated'&&
  p.playerId===self.id&&['solo','team-elim'].includes(room.config.mode);
}
export function rival(summary){
 const c=summary?.cause;
 return c?.source&&c.source!==summary.playerId&&c.sourceName&&!['zone','environment','unknown'].includes(c.kind)&&find(c.ability);
}
// The only bridge with the live UI. Neither the room nor Controls crosses it.
export class PracticeEntry{
 constructor(ui){
  this.ui=ui;this.generation=0;
  this.book=el('br-encyclopedia');
  this.intro=this.book.querySelector('.br-small');
  this.originalText=this.intro.textContent;
  el('br-encyclopedia-grid').addEventListener('click',event=>{
   const target=event.target.closest('[data-practice-id]');
   if(target&&this.book.hasAttribute('data-practice')&&!this.book.classList.contains('br-hidden')){
    this.focus=target;this.scroll=this.book.querySelector('.br-encyclopedia-body').scrollTop;
    this.open(target.dataset.practiceId);
   }
  });
  addEventListener('pagehide',()=>this.stop());
  addEventListener('blur',()=>{this.blurred=true;this.pause();});
  addEventListener('focus',()=>{this.blurred=false;this.pause();});
  document.addEventListener('visibilitychange',()=>this.pause());
 }
 sync(room){
  if(!eligible(room)){
   this.leave();
   if(room.phase==='BATTLE'&&room.self.participation?.state==='eliminated')this.ui.resultFlow.eliminated(room.self.participation);
   return;
  }
  const p=room.self.participation,s=p.summary;
  const key=JSON.stringify([this.ui.net.scope.roomInstanceId,room.matchId,p.playerId,p.lifeSeq]);
  if(this.key!==key||this.summaryId&&s&&s.id!==this.summaryId)this.leave();
  if(!this.key||s&&!this.summaryId){
   this.key=key;this.summaryId=s?.id;
   this.ui.resultFlow.eliminated(p);
   const row=document.createElement('div');row.className='br-practice-actions';
   row.append(this.base=button('📖 도감에서 연습하기',()=>this.catalog(true),true));
   const other=rival(s),own=find(s?.abilityId||room.self.draft?.abilityId);
   if(other||own)row.append(button(other?other.emoji+' 방금 만난 '+other.name+' 써보기':'내 캐릭터 다시 연습',()=>this.open((other||own).id)));
   el('br-eliminated').append(row);
  }
  this.pause();
 }
 allowed(){
  const {net,room}=this.ui;
  return this.key&&eligible(room)&&!net.restoring&&net.ws?.readyState===1&&net.combatSuspended;
 }
 pause(){
  if(this.panel&&!this.allowed())this.stop();
  this.active?.pause(!!(this.blurred||document.hidden||this.ui.pauseWaiting||this.ui.room?.safePaused||this.ui.room?.simulationFault));
 }
 catalog(practice,restore=false){
  if(practice&&!this.allowed())return;
  this.stop(restore);
  this.book.toggleAttribute('data-practice',practice);
  this.intro.textContent=practice?'연습은 내 기기에서만 진행돼요. 경기가 끝나면 자동으로 결과를 보여줘요.':this.originalText;
  this.book.classList.remove('br-hidden');
  if(restore&&this.focus?.isConnected){
   this.book.querySelector('.br-encyclopedia-body').scrollTop=this.scroll;
   this.focus.focus({preventScroll:true});
  }else{this.ui.original.catalog();el('br-close-encyclopedia').focus();}
 }
 closeBook(){
  this.stop();this.book.classList.add('br-hidden');
  (this.key?this.base:el('br-open-encyclopedia'))?.focus();
 }
 open(id,mode='recommended'){
  if(!this.allowed()||!find(id))return;
  this.stop(true);this.book.classList.add('br-hidden');
  const generation=this.generation,live=()=>this.generation===generation;
  const panel=this.panel=document.createElement('section');
  panel.id='practice-panel';panel.setAttribute('aria-label','개인 연습장');panel.tabIndex=-1;
  const back=()=>{if(live()){this.stop();this.base?.focus();}};
  const fail=()=>{
   if(!live())return;
   this.stop();this.panel=panel;
   const retry=this.generation;
   panel.replaceChildren('연습장을 열지 못했어요. 경기는 계속되고 있어요.',
    button('다시 시도',()=>{if(retry===this.generation)this.open(id,mode);},true),
    button('닫기',()=>{if(retry===this.generation){this.stop();this.base?.focus();}}));
   document.body.append(panel);panel.focus();
  };
  panel.append('개인 연습장을 준비하고 있어요…',button('닫기',back));
  document.body.append(panel);panel.focus();
  this.timer=setTimeout(fail,5000);
  import('../practice/arena.js').then(({start})=>{
   if(!live())return;
   if(!this.allowed())return this.stop();
   this.active=start(panel,id,mode,generation,{
    ready:()=>{if(live())clearTimeout(this.timer);},back,fail,
    change:()=>{if(live())this.catalog(true,true);},
    restart:next=>{if(live())this.open(id,next);}
   },{assist:this.ui.controls.assist.enabled,reducedMotion:this.ui.renderer.session.reducedMotion},this.idleWorker);
   this.idleWorker=null;
   this.pause();
  }).catch(fail);
 }
 stop(reuse=false){
  ++this.generation;clearTimeout(this.timer);
  if(this.active)this.idleWorker=this.active.dispose(reuse);
  if(!reuse){this.idleWorker?.terminate();this.idleWorker=null;}
  this.active=null;
  this.panel?.remove();this.panel=null;
 }
 leave(){
  if(!this.key)return;
  this.stop();this.key=this.summaryId=this.focus=this.base=null;
  this.book.classList.add('br-hidden');this.book.removeAttribute('data-practice');
  this.intro.textContent=this.originalText;
  el('br-encyclopedia-grid').replaceChildren();el('br-catalog-name').value='';
  el('br-eliminated').replaceChildren();
 }
}
