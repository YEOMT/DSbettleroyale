import {drawRuleText} from '../../../../packages/content/src/battle-rules.js';
import {manifest} from '../../../../packages/content/src/manifest.js';
import {clearPanels,renderPanels,selectPanel} from './ceremony.js';
import {victoryField} from './victory.js';
import {QuizClock} from './quiz-clock.js';
const $=id=>document.getElementById(id);
function node(tag,text,cls){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=String(text);return e;}
export function deathCauseText(c){
 if(!c)return '원인 정보 없음';
 const kind={zone:'자기장',dot:'지속 피해',reflection:'반사 피해',environment:'환경 피해',wall:'벽 충돌',unknown:'원인 정보 없음'}[c.kind];
 const a=manifest.roster.find(a=>a.id===c.ability);
 return (kind||[a?.name,c.skill].filter(Boolean).join(' ')||'공격')+(c.sourceName?' · '+c.sourceName:'');
}
// Remember at most one ID per stage. Storage may be disabled on school devices.
function firstView(key,id){
 try{
  if(sessionStorage.getItem(key)===id)return false;
  sessionStorage.setItem(key,id);
 }catch{ /* in-memory resultId and presentationId still deduplicate */ }
 return true;
}
function recordsCard(s,mode,final=false){
 const card=node('section',undefined,'br-personal-card');
 card.append(node('div',(s.emoji||s.abilityEmoji||'')+' '+s.name,'br-personal-name'));
 card.append(node('small',manifest.roster.find(a=>a.id===s.abilityId)?.name||s.abilityName||''));
 card.append(node('p',mode==='solo'?(s.rank?String(s.rank)+'위':'순위 확정 대기'):(final?'팀 '+s.team+' 경기 결과':'개인 탈락 · 팀 경기 진행 중')));
 card.append(node('strong','처치 '+s.kills+' · 도달 Lv.'+s.level));
 if(final&&s.points!==undefined)card.append(node('p','점령 기여 '+Number(s.points).toFixed(3)+'%p'+(s.assists!==undefined?' · 도움 '+s.assists:'')));
 if(!final)card.append(node('p',deathCauseText(s.cause),'br-personal-cause'),node('small','탈락 당시 기록 · 남아 있는 공격의 추가 기록은 최종 결과에 반영됩니다.'));
 return card;
}
export class ResultFlow{
 constructor(ui){this.ui=ui;this.clock=new QuizClock();this.presentationId='';this.fanfareId='';
  $('br-see-ceremony').onclick=()=>selectPanel(true);
  $('br-see-records').onclick=()=>{this.stopMotion();selectPanel(false);};
  document.addEventListener?.('visibilitychange',()=>{
   if(document.hidden)this.stopMotion();
   else if(this.presentationId&&this.ui.room?.phase==='RESULTS')this.accept(this.ui.room);
  });
  for(const id of ['br-eliminated','br-victory']){const e=node('section',undefined,'br-screen br-hidden br-post-battle');e.id=id;$('br-app').append(e);}
 }
 stopMotion(){
  $('br-ceremony').classList?.remove('podium-enter');
  $('br-victory').classList?.remove('victory-enter');
 }
 reset(matchId){
  if(this.matchId===matchId)return;
  this.matchId=matchId;this.clock.reset();this.presentationId='';this.fanfareId='';this.resultId='';
  this.stopMotion();clearPanels();
  for(const id of ['br-eliminated','br-victory'])$(id).replaceChildren();
 }
 eliminated(participation){
  const ui=this.ui;if(ui.room?.phase!=='BATTLE'||participation.state!=='eliminated')return;
  ui.stopBattle();const s=participation.summary,card=$('br-eliminated');card.replaceChildren(node('h1','이번 경기에서 탈락했어요'));
  if(s)card.append(recordsCard(s,ui.room.config.mode));
  card.append(node('p','교실 화면에서 이어서 관전하세요.'),node('p','결과와 같은 방 재경기를 기다리고 있어요.'),node('small',drawRuleText(ui.room.config.drawRule)));
  ui.screen('br-eliminated');
 }
 accept(room){
  this.reset(room.matchId);
  const p=room.resultPresentation,r=room.result;
  if(!p||this.resultId&&this.resultId===r?.resultId||r?.endKind&&(
    r.endKind!=='solo-last'||p.id!==r.resultId||p.finalizedTick!==r.finalizedTick||p.winnerId!==r.winnerId
  )){
   this.clock.reset();return this.showResults(room);
  }
  const serverNow=Math.max(room.serverTime,performance.now()+(this.ui.net.serverWallOffset??-Infinity));
  this.clock.accept({phase:'QUIZ',matchId:room.matchId,quizEndsAt:p.showResultsAt,serverTime:serverNow,config:{quizSeconds:3}});
  const left=this.clock.remaining();
  if(!left)return this.showResults(room);
  if(this.presentationId===p.id)return;
  this.presentationId=p.id;
  const elapsed=3000-left,card=$('br-victory'),winner=r?.players?.find(row=>row.id===p.winnerId);
  const fresh=firstView('dsbr-result-sound',p.id)&&!document.hidden;
  let field;
  try{field=victoryField(p);}catch{ /* A failed canvas cannot delay results. */ }
  if(field&&winner){
   const frame=node('div',undefined,'victory-frame');
   frame.style.setProperty('--hero-offset',field.style.getPropertyValue('--hero-offset'));
   frame.append(field,node('span','', 'victory-ripple'),node('span','👑','victory-crown'));
   const info=node('div',undefined,'victory-info');
   info.append(node('h1','최후의 생존자'),node('h2',p.winnerName),node('p',winner.tier+'급 · '+winner.abilityName));
   const comeback=winner.tier==='F'&&winner.build?.wanggui===3;
   info.append(node('p','Lv.'+winner.level+' · '+winner.kills+'처치'+(comeback?' · 왕귀 III로 우승':''),'victory-stats'));
   card.replaceChildren(frame,info);
   card.style.setProperty('--elapsed',-elapsed+'ms');
   card.classList.toggle('victory-enter',fresh);
  }else{
   card.replaceChildren(node('div',p.emoji,'br-winner-emoji'),node('h2',p.winnerName));
  }
  $('br-app').scrollTop=0;
  this.ui.screen('br-victory');$('br-rematch-room').disabled=true;
  if(fresh&&this.fanfareId!==p.id&&room.self.role==='host'&&elapsed<1000){
   this.fanfareId=p.id;
   this.ui.audio.victory(Math.max(0,300-elapsed)/1000);
  }
 }
 advance(){
  const room=this.ui.room;
  if(room?.phase==='RESULTS'&&this.presentationId&&!this.clock.remaining())this.showResults(room);
 }
 showResults(room){
  this.presentationId='';$('br-victory').replaceChildren();this.ui.screen('br-results');
  $('br-rematch-room').disabled=!!this.ui.rematchPending;
  if(this.resultId!==room.result?.resultId){this.resultId=room.result?.resultId;this.ui.results(room.result);}
 }
 decorate(result){
  const fresh=firstView('dsbr-ceremony',result.resultId)&&!document.hidden;
  const celebrate=renderPanels(result,this.ui);
  $('br-ceremony').classList.toggle('podium-enter',fresh&&celebrate);
  if(fresh&&celebrate&&this.ui.room.self.role==='host')this.ui.audio.reward('medal');
 }
}
