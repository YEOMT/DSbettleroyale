import {PracticeEntry} from './practice-entry.js';
import {localGraphics} from './local-graphics.js';
import {ClassroomBanner,positionBanner} from './classroom-banner.js';
import {ResultFlow,deathCauseText} from './result-flow.js';
import {DRAW_RULES,drawRuleText,drawRuleOdds} from '../../../../packages/content/src/battle-rules.js';
import {display} from '../../../../packages/content/src/display.js';
import {createOriginalUI} from './original-ui.js';
import {QuizClock} from './quiz-clock.js';
import {QuizLobby,quizRerolls,remainingRerolls} from './quiz-lobby.js';
import {actionHud,captureHud,clearDetonationHud} from './battle.js';
import {writeStyle} from './dom-write.js';
import {AugmentUI} from './augments.js';
import {bindBattleTouch} from '../input/battle-touch.js';
import QRCode from 'qrcode';
import {manifest} from '../../../../packages/content/src/manifest.js';
const $=id=>document.getElementById(id),text=(id,value)=>{const e=$(id);const next=String(value??'');if(e&&e.textContent!==next)e.textContent=next;},show=(id,visible=true)=>$(id)?.classList.toggle('br-hidden',!visible);
function button(label,handler,cls='br-btn br-btn-primary'){const e=document.createElement('button');e.type='button';e.className=cls;e.textContent=label;e.onclick=handler;return e;}
export class AppUI{
 constructor(net,timeline,renderer,controls,audio){Object.assign(this,{net,timeline,renderer,controls,audio});this.quizClock=new QuizClock();this.countdownClock=new QuizClock();controls.onStateChange=()=>{if(this.selfState)actionHud(this.selfState,controls);};this.boundQuiz='';this.offerId='';this.respawnId='';this.room=null;
  bindBattleTouch($('br-student-battle'));
  this.resultFlow=new ResultFlow(this);this.practice=new PracticeEntry(this);this.localGraphics=localGraphics(this);
  this.original=createOriginalUI(renderer.session,id=>this.screen(id));this.original.loadPrefs();try{renderer.focus=localStorage.getItem('dsbr-host-camera')==='combat';}catch{/* Use overview when preferences are unavailable. */}audio.effects=!renderer.session.soundMuted;controls.assist.enabled=renderer.session.aimHelpEnabled;
  this.countdownView=document.createElement('div');this.countdownView.id='br-countdown';this.countdownView.className='br-countdown br-hidden';this.countdownView.setAttribute('role','status');this.countdownView.setAttribute('aria-live','polite');document.body.append(this.countdownView);
  const classroomElement=document.createElement('div');
  classroomElement.className='br-classroom-banner';classroomElement.setAttribute('aria-live','polite');classroomElement.setAttribute('role','status');
  document.body.append(classroomElement);
  this.classroomBanner=new ClassroomBanner(classroomElement,()=>{
   if(audio.effects&&!renderer.session.soundMuted&&!document.hidden)audio.controller.sfx('elimination',1);
  },positionBanner,()=>!renderer.session.reducedMotion&&renderer.session.roomMeta?.graphicsPreset!=='low',()=>this.room?.self.id);
  const reposition=()=>{if(this.classroomBanner.current&&!classroomElement.hidden)classroomElement.hidden=!positionBanner(classroomElement);};
  window.addEventListener('resize',reposition);window.visualViewport?.addEventListener('resize',reposition);window.visualViewport?.addEventListener('scroll',reposition);document.addEventListener('dsbr-hud-layout',reposition);
  this.banner=document.createElement('div');this.banner.className='ws-connection br-hidden';document.body.append(this.banner);this.bind();this.augments=new AugmentUI(net,message=>this.toast(message),this);
  for(const type of ['room_state','full_state','snapshot','private_state','participation_state','error','status','ended','event','overload','leaderboard'])net.addEventListener(type,e=>this.receive(type,e.detail));
  net.addEventListener('static_state',e=>{this.requestedStatic=null;timeline.setStatic(e.detail);});net.addEventListener('reset',()=>{this.practice.leave();this.classroomBanner.reset();timeline.reset();renderer.reset();controls.reset();this.augments?.reset();this.offerId='';this.selfState=null;this.lastView=null;this.lastCapture=null;this.quizPending=null;this.quizSubmitting=false;this.quizUnlock=0;this.quizWrong=false;this.boundQuiz='';this.respawnId='';this.respawnPending=false;this.respawnUnlock=0;clearTimeout(this.quizNextTimer);});
  document.addEventListener('dsbr-render-fault',()=>{
   controls.neutral(false);controls.enabled=false;
   this.banner.replaceChildren('경기 화면을 그리지 못했습니다. ',button('경기 화면 복원',()=>this.run(async()=>{if(net.ws?.readyState===1)net.send('RESYNC',{});else await net.reconnect();})));
   this.banner.classList.remove('br-hidden');
  });
  net.addEventListener('maintenance',e=>this.toast(e.detail.message));
  net.addEventListener('profile_status',e=>{if(!e.detail.ready)this.clearCombatInputs();this.syncCombatState();});
  setInterval(()=>this.clock(),100);
 }
 toast(message){text('br-toast',message);$('br-toast').classList.add('show');clearTimeout(this.toastTimer);this.toastTimer=setTimeout(()=>$('br-toast').classList.remove('show'),3500);}
 async run(fn){try{await fn();}catch(e){this.toast(e.message);}}
 async ensure(){await this.net.connect();}
 bind(){
  const drawLabel=document.createElement('label');drawLabel.className='br-label';drawLabel.textContent='캐릭터 추첨 규칙';const drawSelect=document.createElement('select');drawSelect.id='br-draw-rule';drawSelect.className='br-select';for(const [value,title]of Object.entries(DRAW_RULES)){const o=document.createElement('option');o.value=value;o.textContent=title;drawSelect.append(o);}drawLabel.append(drawSelect);$('br-host-settings').prepend(drawLabel);
  for(const id of ['br-host-room','br-student-wait','br-draft','br-quiz']){const title=document.createElement('div');title.className='br-draw-rule';title.dataset.drawRule='';$(id).prepend(title);}
  const hostCard=$('br-create-btn').parentElement,auth=document.createElement('div');auth.className='ws-auth';const label=document.createElement('label');label.className='br-label';label.htmlFor='ws-host-secret';label.textContent='교사 비밀번호';const input=document.createElement('input');input.id='ws-host-secret';input.type='password';input.className='br-input';input.autocomplete='current-password';auth.append(label,input);hostCard.insertBefore(auth,$('br-create-btn'));
  $('br-create-btn').onclick=()=>this.run(async()=>{this.audio.prime();await this.ensure();await this.net.authenticate(input.value);input.value='';this.net.send('CREATE',{name:'선생님'},false);});
  $('br-join-btn').onclick=()=>this.run(async()=>{await this.ensure();this.net.send('JOIN',{code:$('br-join-code').value.trim(),name:$('br-player-name').value.trim()},false);});
  $('br-player-name').placeholder='닉네임을 입력하세요';
  const query=new URLSearchParams(location.search),code=query.get('room')||query.get('join');if(/^\d{6}$/.test(code||'')){$('br-join-code').value=code;text('br-invite-room','ROOM '+code+' · 초대받은 방');$('br-invite-room').style.display='block';}
  $('br-skip-to-draft').onclick=()=>this.run(()=>this.net.command('BEGIN_DRAFT'));
  $('br-start-battle').onclick=()=>this.run(()=>this.net.command('START_BATTLE'));
  $('br-force-end').onclick=()=>this.run(()=>this.net.command('END'));$('br-host-exit').onclick=$('br-force-end').onclick;
  $('br-rematch-room').onclick=()=>{if(this.rematchPending)return;this.rematchPending=true;$('br-rematch-room').disabled=true;this.run(async()=>{try{await this.net.command('REMATCH');}finally{this.rematchPending=false;$('br-rematch-room').disabled=false;}});};
  for(const id of ['br-close-room','br-finish-room','br-results-home'])$(id).onclick=()=>this.run(async()=>{if(this.room?.self.role==='host')await this.net.command('CLOSE_ROOM');this.net.leave();location.reload();});
  $('br-reroll-btn').onclick=()=>this.run(()=>this.net.command('DRAFT_REROLL',{draftRevision:this.room.self.draft.revision}));
  $('br-ready-btn').onclick=()=>this.run(()=>this.net.command('DRAFT_CONFIRM',{draftRevision:this.room.self.draft.revision}));
  $('br-copy-link').onclick=()=>this.run(async()=>{await navigator.clipboard.writeText($('br-join-link').value);this.toast('참가 링크를 복사했습니다.');});
  this.modeControls=()=>{const solo=$('br-mode').value==='solo',capture=$('br-mode').value==='team-capture';$('br-team-count').disabled=solo;$('br-match-seconds').disabled=!capture;$('br-quiz-seconds').disabled=capture;if(capture)$('br-quiz-seconds').value='60';text('br-start-quiz',$('br-quiz-seconds').value+'초 퀴즈 시작');show('br-tk-lobby-rules',capture);$('br-map').disabled=capture;};this.modeControls();
  this.quizLobby=new QuizLobby(this,$);
  $('br-open-encyclopedia').onclick=()=>this.practice.catalog(false);
  $('br-close-encyclopedia').onclick=()=>this.practice.closeBook();
  $('br-catalog-name').oninput=()=>this.original.catalog();
  $('br-catalog-clear').onclick=()=>{$('br-catalog-name').value='';this.original.catalog(true);};
  $('br-run-ready').onclick=()=>show('br-run-panel');$('br-run-later').onclick=()=>show('br-run-panel',false);
  $('br-tk-keep').onclick=()=>this.run(()=>this.net.command('RESPAWN',{kind:'keep'}));$('br-tk-reroll').onclick=()=>this.run(()=>this.net.command('RESPAWN',{kind:'reroll'}));
  $('br-pref-music').onclick=()=>this.audio.toggle();$('br-music-volume').oninput=e=>{this.audio.volume=Number(e.target.value)/100;};
  $('br-pref-sound').onclick=()=>{this.audio.effects=!this.audio.effects;this.renderer.session.soundMuted=!this.audio.effects;this.original.savePrefs();};
  $('br-pref-motion').onclick=()=>{this.renderer.session.reducedMotion=!this.renderer.session.reducedMotion;this.original.savePrefs();};
  $('br-pref-aim').onclick=()=>{this.controls.assist.enabled=!this.controls.assist.enabled;this.renderer.session.aimHelpEnabled=this.controls.assist.enabled;this.original.savePrefs();};
  $('br-focus-toggle').onclick=()=>{if(this.room?.config.mode==='team-capture')return;this.renderer.focus=!this.renderer.focus;try{localStorage.setItem('dsbr-host-camera',this.renderer.focus?'combat':'overview');}catch{/* Current selection still applies. */}this.cameraButton();};
  for(const id of ['br-tk-host-rank','br-tk-student-rank'])$(id).onclick=()=>this.openRank(true);$('br-tk-close-rank').onclick=()=>this.openRank(false);


  if(new URLSearchParams(location.search).has('netdebug')){const panel=document.createElement('details');panel.className='ws-debug';const summary=document.createElement('summary');summary.textContent='네트워크 진단';const copy=button('진단 복사',()=>navigator.clipboard.writeText(JSON.stringify(this.diagnostics(),null,2)));this.debug=document.createElement('pre');panel.append(summary,copy,this.debug);document.body.append(panel);}
 }
 cameraButton(){
  const button=$('br-focus-toggle'),capture=this.room?.config.mode==='team-capture';
  button.disabled=capture;button.setAttribute('aria-pressed',String(!capture&&!!this.renderer.focus));
  button.textContent=capture?'전체 관전 · 점령전 고정':this.renderer.focus?'관전: 전투 집중':'관전: 전체 관전';
  button.title=capture?'점령전은 A/B와 팀 시작 지역을 함께 표시합니다.':'전체 관전과 전투 집중 전환';
 }
 config(){return {drawRule:$('br-draw-rule').value,mapIndex:$('br-map').value==='random'?-1:Number($('br-map').value),mode:$('br-mode').value,teamCount:Number($('br-team-count').value),matchSeconds:Number($('br-match-seconds').value),quizSeconds:Number($('br-quiz-seconds').value),graphicsPreset:$('br-graphics-preset').value};}
 clearCombatInputs(){
  this.controls.enabled=false;this.controls.neutral(false);this.controls.sounds.clear();this.controls.feedback={};
  this.timeline.history=[];this.timeline.pendingInputs.clear();this.timeline.previews.clear();this.timeline.effects=this.timeline.effects.filter(e=>!e.preview);
  const authoritative=this.timeline.samples.at(-1)?.state.self;if(authoritative)this.timeline.predicted={...authoritative};this.timeline.offset={x:0,y:0};
 }
 stopBattle(){this.clearCombatInputs();this.timeline.reset();this.renderer.enabled=false;this.renderer.reset();this.audio.stop();this.lastView=null;this.lastCapture=null;this.selfState=null;clearDetonationHud();this.board=null;this.classroomBanner.reset();this.augments.reset();captureHud(null);show('br-run-panel',false);show('br-tk-leaderboard',false);}
 syncCombatState(){
  const battle=this.room?.phase==='BATTLE',paused=battle&&(this.pauseWaiting||this.room?.safePaused||this.room?.simulationFault);
  this.timeline.paused=!!paused;this.audio.pause(!!paused);
  this.controls.enabled=!!(battle&&!paused&&!this.net.combatSuspended&&this.room.self.role==='student'&&!this.net.restoring&&this.net.profilesReady!==false&&this.net.ws?.readyState===1);
  this.controls.onStateChange?.();
 }
 pauseBanner(){
  if(!this.timeline.paused)return;
  this.banner.replaceChildren(this.room?.simulationFault?'서버의 전투 계산 오류로 경기가 일시정지되었습니다.':'서버 처리 지연으로 안전 일시정지되었습니다. ');this.banner.classList.remove('br-hidden');
  if(this.room?.self.role==='host')this.banner.append(this.room.simulationFault?button('결과로 종료',()=>this.run(()=>this.net.command('END'))):button('계속',()=>this.run(()=>this.net.command('CONTINUE'))));
 }
 receive(type,p){
  if(type==='participation_state'){if(this.room?.phase==='BATTLE'&&p.playerId===this.room.self.id){this.room.self.participation=p;this.practice.sync(this.room);}return;}
  if(type==='ended'||type==='status'&&!p.connected)this.practice.leave();
  if(type==='event'&&p.type==='KO'&&this.room?.phase==='BATTLE'&&!this.net.combatSuspended){this.augments.rewards?.kill(p);return;}
  if(['snapshot','private_state','event','leaderboard'].includes(type)&&(this.room?.phase!=='BATTLE'||this.net.combatSuspended))return;
  if(type==='room_state')this.renderRoom(p);
  if(type==='leaderboard'){this.board=p;this.renderer.session.matchKey=p.matchKey;if(p.capture||this.room?.config.mode==='team-respawn')this.original.live(p,this.renderer.teacher);if(this.renderer.session.tkBoardOpen)this.original.board(p);}
  if(type==='full_state'){this.requestedStatic=null;this.controls.syncFloor(p.self?.inputFloor);if(p.static)this.timeline.setStatic(p.static);this.renderRoom(p.room,true);this.classroomBanner.reset(p.snapshot?.announcements?.seq||0);if(p.snapshot)this.receive('snapshot',{...p.snapshot,self:p.self});else if(p.self)this.self(p.self);}
  if(type==='snapshot'){if(!this.timeline.static&&this.requestedStatic!==this.net.scope.matchId){this.requestedStatic=this.net.scope.matchId;this.net.send('RESYNC',{});}const previousTick=this.timeline.samples.at(-1)?.state.serverTick;if(!this.timeline.accept(p))return;this.renderer.poses.snapshot(p,previousTick,performance.now(),e=>{this.controls.confirmShot(e);this.renderer.combatTurn(e);});this.renderer.cueTurn?.onSample?.();if(p.self)this.self(p.self);this.lastView=p;this.battleHud(p);if(p.announcements)this.classroomBanner.accept(p.announcements,p.serverTick,this.room.players,performance.now(),this.objectiveNoticeActive());}
  if(type==='private_state'&&p){
   // A legendary command is resolved on receipt. Use that private ACK to
   // close the input gate now, before the next 20 Hz world snapshot. Keep
   // movement prediction and wall reconciliation on the normal snapshot path.
   const a=this.timeline.predicted;
   if(a?.id===p.id&&a.lifeSeq===p.lifeSeq&&a.alive&&p.alive&&p.rw.sourceTick>=a.rw.sourceTick&&
    (a.legendary?.id!==p.legendary?.id||a.legendary?.phase!==p.legendary?.phase||a.gauntlet?.phase!==p.gauntlet?.phase)){
    this.timeline.predicted={...p,x:a.x,y:a.y,vx:a.vx,vy:a.vy};
   }
   this.self(p);
  }
  if(type==='event'){this.timeline.event(p);this.controls.confirmShot(p);if(this.renderer.teacher)this.renderer.camera.observe(p);this.renderer.poses.accept(p,this.timeline.samples.at(-1)?.state.actors||[],performance.now());this.renderer.combatTurn(p);this.audio.effect(p,this.net.session?.playerId,this.net.restoring?null:this.net.lifeSeq);if(p.type==='DEATH'&&p.data.playerId===this.net.session?.playerId){const c=p.data.cause,a=manifest.roster.find(a=>a.id===c?.ability),suffix={zone:'위험구역 피해로 탈락',dot:'지속 피해로 탈락',reflection:'반사 피해로 탈락',environment:'환경 피해로 탈락',unknown:'탈락 · 원인 정보 없음'}[c?.kind];text('br-death-cause',suffix||(a?a.name+'의 '+c.skill+'에 탈락':'탈락 · 원인 정보 없음'));show('br-death-cause');}}

  if(type==='error'&&p.code==='SIMULATION_PAUSED'){if(this.room)this.room.simulationFault=true;this.pauseWaiting=true;this.clearCombatInputs();this.syncCombatState();this.pauseBanner();this.practice.pause();}
  if(type==='error'&&!['SAFE_PAUSED','SIMULATION_PAUSED','PLAYER_ELIMINATED'].includes(p.code)&&!(p.code==='BATTLE_REQUIRED'&&this.room?.phase!=='BATTLE'))this.toast(p.code==='JOIN_QUIZ_CLOSED'?'퀴즈가 끝나 새 참가가 마감됐어요. 다음 경기에 참가해 주세요.':p.code);
  if(type==='ended'){this.banner.textContent=({ROOM_EXPIRED:'경기 세션이 만료되었습니다. 새 방에 참가하세요.',VERSION_MISMATCH:'버전이 바뀌었습니다. 새로고침 후 참가하세요.',SUPERSEDED:'다른 연결에서 경기를 이어가고 있습니다.'})[p]||p||'연결이 종료되었습니다. 다시 참가하세요.';this.banner.classList.remove('br-hidden');this.controls.enabled=false;if(this.net.token)this.banner.append(button('기존 경기로 다시 연결',()=>this.run(()=>this.net.reconnect())));}
  if(type==='status'){if(!p.connected){this.quizLobby.disconnected();this.classroomBanner.reset();this.renderer.poses.clear();this.clearCombatInputs();}this.banner.textContent=p.connected?'':'연결 복구 중 · 서버에서 경기는 계속됩니다';this.banner.classList.toggle('br-hidden',p.connected);if(p.connected){if(this.room?.self.role==='host')this.quizLobby.refresh();this.syncCombatState();this.pauseBanner();this.practice.pause();}}
  if(type==='overload'){if(p.paused){this.pauseWaiting=true;if(this.room){this.room.safePaused=true;this.room.simulationFault=!!p.fault;}this.clearCombatInputs();}this.syncCombatState();this.practice.pause();this.banner.classList.toggle('br-hidden',!this.timeline.paused);this.pauseBanner();}
 }
 screen(id){const battle=id==='br-student-battle',host=battle&&this.room?.self.role==='host';const bannerParent=battle&&!host?$('br-student-battle'):document.body;if(this.banner.parentElement!==bannerParent)bannerParent.append(this.banner);document.querySelectorAll('.br-screen').forEach(e=>e.classList.add('br-hidden'));show('br-student-battle',battle&&!host);show('game-screen',host);show('br-host-live',host);show(id,!host);show('br-app',!battle);if(battle){const parent=host?$('canvas-wrapper'):$('br-student-battle');if(this.renderer.canvas.parentElement!==parent)parent.prepend(this.renderer.canvas);}}

 renderRoom(room,restored=false){
  this.quizLobby.sync(room,restored);
  const changed=!this.room||this.room.phase!==room.phase||this.room.matchId!==room.matchId;this.room=room;this.resultFlow.reset(room.matchId);this.roomAt=performance.now();document.querySelectorAll('[data-draw-rule]').forEach(e=>e.textContent=drawRuleText(room.config.drawRule));this.quizClock.accept(room);this.countdownClock.accept(room.countdown?{...room,phase:'QUIZ',quizEndsAt:room.countdown.endsAt,config:{quizSeconds:5}}:{phase:'LOBBY'});this.audio.sync(room);if(this.countdownId&&!room.countdown&&room.phase==='QUIZ')this.toast('퀴즈 시작!');this.countdownId=room.countdown?.id;this.countdown();this.localGraphics(room);
  if(restored||room.phase!=='BATTLE')this.pauseWaiting=!!room.safePaused;if(room.safePaused||room.simulationFault){this.pauseWaiting=true;this.clearCombatInputs();}
  const host=room.self.role==='host';this.renderer.teacher=host;this.renderer.enabled=room.phase==='BATTLE'&&!this.net.combatSuspended;this.syncCombatState();this.pauseBanner();const musicVisible=host?['LOBBY','QUIZ','DRAFT','BATTLE'].includes(room.phase):room.phase==='LOBBY';show('br-music-controls',musicVisible);$('br-music-controls').classList.toggle('br-music-host',host);document.body.classList.toggle('br-host-music-visible',host&&musicVisible);
  show('br-tk-host-bar',host&&room.phase==='BATTLE'&&room.config.mode==='team-respawn');if(room.phase!=='BATTLE'){show('br-tk-leaderboard',false);captureHud(null);}
  if(changed){this.classroomBanner.reset();this.original.reset();this.board=null;clearTimeout(this.quizNextTimer);this.quizPending=null;this.boundQuiz='';if(room.phase!=='BATTLE'){this.timeline.reset();this.controls.reset();this.renderer.reset();clearDetonationHud();}}
  this.practice.sync(room);
  if(room.phase==='RESULTS'){clearTimeout(this.toastTimer);$('br-toast').classList.remove('show');this.banner.classList.add('br-hidden');this.resultFlow.accept(room);return;}
  if(room.phase==='BATTLE'){if(room.self.participation?.state==='eliminated')return;this.cameraButton();if(changed)this.renderer.hudInsets=null;if(room.simulationFault)this.receive('error',{code:'SIMULATION_PAUSED'});this.screen('br-student-battle');$('br-live-room').querySelector('[data-room-digits]').textContent=room.code;for(const id of ['br-attack','br-skill','br-joystick'])show(id,!host);return;}
  if(host){this.screen('br-host-room');text('br-room-code',room.code);show('br-host-clock',room.phase==='QUIZ');show('br-host-settings',room.phase==='LOBBY'&&!room.countdown);show('br-start-quiz',room.phase==='LOBBY');show('br-skip-to-draft',room.phase==='QUIZ');show('br-start-battle',room.phase==='DRAFT');
   this.original.stage(room.phase.toLowerCase());text('br-online-pill','● ONLINE · PLAYER ONLY');$('br-online-pill').className='br-pill br-pill-live';
   const titles={LOBBY:['학생 입장 대기','설정을 확인하고 학생들이 모두 들어오면 퀴즈를 시작하세요.'],QUIZ:['영단어 퀴즈 진행 중','학생 화면에서 문제가 진행됩니다. 시간 종료 후 자동으로 뽑기 단계로 이동합니다.'],DRAFT:['이모지 뽑기 진행 중','학생들이 리롤을 마치고 이모지를 확정하는 중입니다.']};text('br-host-phase-title',titles[room.phase][0]);text('br-host-phase-desc',titles[room.phase][1]);$('br-host-summary').innerHTML=`참가자 <b>${room.players.filter(p=>p.connected).length}명</b><br>준비 완료 <b>${room.players.filter(p=>p.ready).length}명</b><br>누적 정답 <b>${room.players.reduce((n,p)=>n+p.score,0)}개</b><br>리롤권 기준 <b>${room.config.rerollEvery}문제당 1개</b>`;
   this.quizLobby.refresh();$('br-start-battle').disabled=room.players.length<2;
   $('br-host-roster').replaceChildren(...room.players.slice().sort((a,b)=>(a.team||0)-(b.team||0)).map(p=>{const row=document.createElement('div');row.className='br-player-row';row.style.gridTemplateColumns='34px minmax(80px,1fr) auto auto auto';const a=manifest.roster.find(a=>a.id===p.draft?.abilityId),icon=document.createElement('span');icon.style.cssText='font-size:23px;text-align:center';icon.textContent=room.phase==='DRAFT'?a?.emoji||'🙂':'🙂';const body=document.createElement('div'),name=document.createElement('b'),detail=document.createElement('div');name.textContent=p.name;detail.className='br-small';detail.textContent=room.phase==='QUIZ'?'정답 '+p.score+'개':room.phase==='DRAFT'?(a?a.tier+'급 '+a.name:'배정 복구 필요')+(p.ready?' · 확정':' · 선택 중')+' · 리롤 '+(p.draft?.rerolls||0)+'개':p.team?this.original.team(p.team).name:'';body.append(name,detail);const connection=document.createElement('span'),dot=document.createElement('span');connection.className='br-small';connection.textContent=p.connected?'접속':'이탈';dot.className='br-dot '+(p.connected?'on':'');const kick=button('퇴장',()=>this.run(()=>this.net.command('KICK',{playerId:p.id})),'br-btn br-kick');kick.setAttribute('aria-label',p.name+' 퇴장');row.append(icon,body,connection,dot,kick);if(room.phase==='DRAFT'){const repair=button('배정 복구',()=>this.run(()=>this.net.command('DRAFT_RECOVER',{playerId:p.id})),'br-btn');repair.style.cssText='padding:7px 9px;font-size:12px;white-space:nowrap';row.append(repair);row.style.gridTemplateColumns='34px minmax(80px,1fr) auto auto auto auto';}if(room.phase==='LOBBY'&&!room.countdown&&room.config.mode==='team-capture'&&p.connected){const select=document.createElement('select');select.className='br-select';select.style.cssText='width:112px;padding:7px;color:'+this.original.team(p.team).color;select.setAttribute('aria-label',p.name+' 팀 변경');for(let t=1;t<=room.config.teamCount;t++){const option=document.createElement('option');option.value=t;option.textContent=this.original.team(t).name;option.selected=p.team===t;select.append(option);}select.onchange=()=>this.run(async()=>{const target=Number(select.value),teams={[p.id]:target},counts=Array(room.config.teamCount+1).fill(0);for(const q of room.players)counts[q.team]++;counts[p.team]--;counts[target]++;if(Math.max(...counts.slice(1))-Math.min(...counts.slice(1))>1){const swap=room.players.slice().reverse().find(q=>q.id!==p.id&&q.team===target);if(swap)teams[swap.id]=p.team;}await this.net.command('CONFIGURE',{teams});});connection.replaceWith(select);row.style.borderLeft='3px solid '+this.original.team(p.team).color;}return row;}));
   if(room.phase==='LOBBY'&&room.config.mode==='team-capture'){const counts=Array(room.config.teamCount+1).fill(0);for(const p of room.players)if(p.connected&&p.team>0)counts[p.team]++;$('br-host-summary').innerHTML+='<hr style="border:0;border-top:1px solid #334155;margin:10px 0">'+counts.slice(1).map((n,i)=>'<span style="color:'+this.original.team(i+1).color+'">'+this.original.team(i+1).name+' '+n+'명</span>').join(' · ')+'<br><span class="br-small">팀 변경 시 인원이 맞지 않으면 상대 팀 학생과 교환됩니다.</span>';}
   const join=new URL(location.href);join.search='';join.searchParams.set('room',room.code);$('br-join-link').value=join.href;if(this.qrCode!==room.code){this.qrCode=room.code;const canvas=document.createElement('canvas');$('br-qr').replaceChildren(canvas);QRCode.toCanvas(canvas,join.href,{width:180,margin:1}).catch(()=>{});}return;
  }
  text('br-student-room-pill','ROOM '+room.code);const summary=$('br-self-summary'),name=document.createElement('b');name.textContent=room.self.name;summary.replaceChildren(name,document.createElement('br'),document.createTextNode('참가 완료'));if(room.config.mode==='team-capture'&&room.self.team){const team=document.createElement('b');team.style.color=this.original.team(room.self.team).color;team.textContent=this.original.team(room.self.team).name+' TEAM';summary.append(document.createElement('br'),team);}summary.append(document.createElement('br'),document.createTextNode('방 그래픽 '+({low:'저사양',balanced:'균형',high:'고품질'}[room.config.graphicsPreset])));
  if(room.phase==='LOBBY'){this.screen('br-student-wait');text('br-wait-icon','🙌');text('br-wait-title','참가 완료!');text('br-wait-desc','선생님이 퀴즈를 시작할 때까지 기다려 주세요.');}
  if(room.phase==='QUIZ'){this.screen('br-quiz');text('br-quiz-room','ROOM '+room.code);this.quiz(room.self.quiz);}
  if(room.phase==='DRAFT'){this.screen('br-draft');const d=room.self.draft,a=manifest.roster.find(a=>a.id===d?.abilityId);let recovery=$('br-draft-recovery');if(!recovery){recovery=document.createElement('div');recovery.id='br-draft-recovery';recovery.className='br-notice';const status=document.createElement('div');status.id='br-draft-recovery-text';status.setAttribute('role','status');const check=button('배정 다시 확인',()=>this.run(()=>this.net.command('DRAFT_RECOVER',{})),'br-btn');check.id='br-draft-recheck';recovery.append(status,check);$('br-draft-card').append(recovery);}text('br-draft-recovery-text',d?.ready?'확정 완료':a?'서버 배정 확인 완료':'배정 확인이 필요합니다.');if(!a){text('br-draft-name','배정 확인 중');text('br-draft-desc','배정 다시 확인 버튼을 눌러 주세요.');text('br-draft-skill','');show('br-draft-actions',false);show('br-draft-wait',false);return;}
   text('br-draft-room','ROOM '+room.code);text('br-draft-emoji',a.emoji);text('br-draft-tier',a.tier);$('br-draft-tier').className='br-tier br-tier-'+a.tier;text('br-draft-name',a.name);const info=display.cards[a.id];text('br-draft-desc',(a.ability.concept?a.ability.concept+' · ':'')+info.basic);const skill=$('br-draft-skill'),label=document.createElement('b');label.textContent=info.label;skill.replaceChildren(label,document.createTextNode(' · '+info.cooldown),document.createElement('br'),document.createTextNode(info.skill));if(info.passive){const small=document.createElement('small');small.textContent=info.passive;skill.append(document.createElement('br'),small);}text('br-reroll-count',remainingRerolls(d.rerolls,room.config,manifest.respawn.tokenCap));text('br-draw-odds',drawRuleOdds(room.config.drawRule,display.odds));$('br-reroll-btn').disabled=d.ready||d.rerolls===0;$('br-ready-btn').disabled=d.ready;show('br-draft-wait',d.ready);show('br-draft-actions',!d.ready);
  }
 }
 quiz(q){if(!q?.question)return;text('br-quiz-score',q.score);text('br-quiz-rerolls',quizRerolls(q.score,this.room.config,manifest.respawn.tokenCap));
  if(this.quizSubmitting||performance.now()<(this.quizUnlock||0)&&this.boundQuiz&&this.boundQuiz!==q.question.id){this.quizPending=q;return;}
  this.quizUnlock=performance.now()+q.lockRemainingMs;
  if(this.boundQuiz!==q.question.id){this.boundQuiz=q.question.id;text('br-quiz-progress','문제 '+q.attempt);text('br-quiz-word',q.question.prompt);this.quizFeedback('정답을 선택하세요');$('br-quiz-choices').replaceChildren(...q.question.answers.map(a=>{const b=button(a.text,()=>this.run(async()=>{
   const matchId=this.net.scope.matchId,epoch=this.net.scope.connectionEpoch,current=()=>this.net.scope.matchId===matchId&&this.net.scope.connectionEpoch===epoch&&this.room?.phase==='QUIZ';this.quizSubmitting=true;this.clock();try{const r=await this.net.command('QUIZ_ANSWER',{questionId:q.question.id,attemptId:q.question.attemptId,answerId:a.id});if(!current())return;this.quizUnlock=performance.now()+r.lockMs;this.quizWrong=!r.correct;b.classList.add(r.correct?'correct':'wrong');this.quizFeedback(r.correct?'CORRECT':'TRY AGAIN · 1.5',r.correct?'correct':'wrong');text('br-quiz-score',r.score);text('br-quiz-rerolls',quizRerolls(r.score,this.room.config,manifest.respawn.tokenCap));clearTimeout(this.quizNextTimer);this.quizNextTimer=setTimeout(()=>{if(!current())return;this.quizUnlock=0;this.quizWrong=false;b.classList.remove('wrong');if(this.quizPending){const next=this.quizPending;this.quizPending=null;this.quiz({...next,lockRemainingMs:0});}else this.quizFeedback('다시 선택하세요');this.clock();},r.lockMs);
   }finally{if(current()){this.quizSubmitting=false;this.clock();}}
  }),'br-btn br-choice');b.dataset.answerId=a.id;return b;}));}
 }
 quizFeedback(value,state=''){text('br-quiz-feedback',value);$('br-quiz-feedback').className='br-quiz-feedback'+(state?' '+state:'');}

 self(s){if(this.selfState&&this.selfState.lifeSeq!==s.lifeSeq){this.controls.neutral(false);this.controls.lastFire={};this.controls.feedback={};this.controls.sounds.clear();this.controls.lastDirection=this.controls.aim={x:1,y:0};}this.controls.confirmSounds(s);this.controls.clearBlockedGestures(s);this.controls.syncFloor(s.inputFloor);if(s.alive)show('br-death-cause',false);this.selfState=s;this.net.lifeSeq=s.lifeSeq;text('br-battle-self',s.emoji+' '+s.name+' · '+s.tier+'급');writeStyle($('br-battle-hp'),'width',Math.max(0,s.hp/s.maxHp*100)+'%');
  actionHud(s,this.controls);this.augments.render(s);
  const q=s.respawn;if(!s.alive&&q&&s.participation?.summary){const d=s.participation.summary;text('br-death-cause','이번 생명 종료 · '+deathCauseText(d.cause)+' · 처치 '+d.kills+' / Lv.'+d.level);show('br-death-cause');}show('br-tk-quiz',!s.alive&&!!q);show('br-respawn',!s.alive&&!q);if(!s.alive&&q){this.respawnUnlock=performance.now()+Math.max(0,(q.lockUntil||0)-(q.hostAt||0));text('br-tk-progress',q.correct+' / '+q.needed+' CORRECT');text('br-tk-quiz-tokens','🔄 ×'+q.tokens+' · 정답 3개마다 리롤권 +1 (최대 '+manifest.respawn.tokenCap+'개)');text('br-tk-word',q.correct>=q.needed?'다시 전장으로!':q.question?.prompt||'문제를 받는 중…');show('br-tk-choice',q.correct>=3);$('br-tk-reroll').disabled=q.tokens<=0;
   if(this.respawnId!==q.question?.id){this.respawnId=q.question?.id;$('br-tk-options').replaceChildren(...(q.question?.answers||[]).map(a=>button(a.text,()=>this.run(async()=>{this.respawnPending=true;try{await this.net.command('RESPAWN',{kind:'answer',questionId:q.question.id,answerId:a.id});}finally{this.respawnPending=false;}}))));}}
 }
 battleHud(v){text('br-battle-time',Math.floor(v.simTime/60000)+':'+String(Math.floor(v.simTime/1000)%60).padStart(2,'0'));text('br-battle-alive',v.aliveCount+' / '+(this.room?.players.length||v.actors.length)+'명');text('br-battle-mode',drawRuleText(this.room?.config.drawRule)+' · '+(v.self?.flags&64?'🔥 FINAL 3 BURNING · ':'')+(this.room?.config.mode==='team-capture'?'팀 점령전':this.room?.config.mode==='team-elim'?'팀 생존전':'개인전')+(innerWidth>600&&this.timeline.static?.mapName?' · '+this.timeline.static.mapName:''));if(v.capture)text('br-zone-text',v.capture?v.capture.ph==='FEVER'?'FEVER ×2':'A · B 활성':v.ring?'안전구역 '+Math.round(v.ring.radius):'');
  this.lastCapture=v.capture;this.renderer.session.captureReceivedAt=this.timeline.samples.at(-1)?.at||performance.now();this.renderer.session.capturePoints=v.self?.capturePoints;captureHud(v.capture,this.renderer.teacher,this.renderer.session,()=>this.renderer.resize());if(this.renderer.teacher){text('hud-mode-title',drawRuleText(this.room.config.drawRule)+' · 🏆 '+({solo:'개인전','team-elim':'팀 생존전','team-capture':'팀 점령전'}[this.room.config.mode]||this.room.config.mode)+' · '+(this.timeline.static?.mapName||''));text('alive-count',v.aliveCount);text('total-count',this.room.players.length);text('game-time',$('br-battle-time').textContent);const p=v.presentation||{},overlay=$('br-host-overlay');overlay.style.paddingTop=this.renderer.cameraPose?.lod==='broadcast'?'10%':'4%';text('br-host-headline',!v.capture&&p.announcementLife>0?p.announcement:'');const feed=$('br-host-feed'),items=p.feed||[];
   while(feed.children.length>items.length)feed.lastElementChild.remove();
   items.forEach((f,i)=>{const row=feed.children[i]||feed.appendChild(document.createElement('div'));if(row.textContent!==f.text)row.textContent=f.text;row.style.color=f.color||'#fff';row.style.opacity=Math.min(1,f.life/30);});}
 }
 results(result){if(result){this.original.results(structuredClone(result));this.resultFlow.decorate(result);}}
 openRank(open){this.renderer.session.tkBoardOpen=open;show('br-tk-leaderboard',open);for(const id of ['br-tk-host-rank','br-tk-student-rank'])$(id).setAttribute('aria-expanded',String(open));if(open&&this.board)this.original.board(this.board);}
 encyclopedia(){this.practice.catalog(false);}

 countdown(){const active=!!this.room?.countdown,seconds=Math.max(1,Math.ceil(this.countdownClock.remaining()/1000));this.countdownView.classList.toggle('br-hidden',!active);if(active){const label='퀴즈 준비 '+seconds;if(this.countdownView.textContent!==label)this.countdownView.textContent=label;this.audio.countdown(this.room.countdown.id,seconds,this.room.self.role==='host'&&this.net.ws?.readyState===1&&!this.net.restoring);}else this.audio.countdown(null,0,false);}
 objectiveNoticeActive(){return !!(this.lastCapture&&this.renderer.session.captureNotice?.until>this.lastCapture.a);}
 clock(){this.resultFlow.advance();if(this.room?.phase==='BATTLE'&&(this.controls.feedback.attack||this.controls.feedback.skill))this.controls.onStateChange?.();this.classroomBanner.advance(performance.now(),this.objectiveNoticeActive());this.countdown();if(this.room?.phase==='BATTLE'&&this.lastCapture)captureHud(this.lastCapture,this.renderer.teacher,this.renderer.session,()=>this.renderer.resize());if(this.room?.phase==='QUIZ'){const remaining=this.quizClock.draw($('br-host-clock'),$('br-quiz-timer'));const locked=!!this.quizSubmitting||remaining<=0||performance.now()<this.quizUnlock;$('br-quiz-choices').classList.toggle('locked',locked);for(const b of $('br-quiz-choices').children)b.disabled=locked;if(this.quizWrong&&locked)this.quizFeedback('TRY AGAIN · '+Math.max(0,(this.quizUnlock-performance.now())/1000).toFixed(1),'wrong');}if(this.selfState?.respawn&&!this.selfState.alive){const q=this.selfState.respawn,lock=Math.max(0,(this.respawnUnlock||0)-performance.now());for(const b of $('br-tk-options').children)b.disabled=!!this.respawnPending||lock>0;text('br-tk-feedback',this.respawnPending?'확인 중…':lock>0?'TRY AGAIN · '+(lock/1000).toFixed(1)+'초 후 다시 선택':q.correct>=q.needed?'KEEP: 현재 캐릭터 · REROLL: 무작위 캐릭터 (등급 상승 보장 없음 · '+drawRuleOdds(this.room?.config.drawRule,display.odds)+')':q.ack?.message||'정답 3개를 맞히면 부활할 수 있습니다.');}if(this.debug)this.debug.textContent=JSON.stringify(this.diagnostics(),null,2);}
 diagnostics(){const stats=a=>{const n=a.slice().sort((a,b)=>a-b);return {count:n.length,avg:n.reduce((a,b)=>a+b,0)/(n.length||1),p95:n[Math.floor(n.length*.95)]||0,max:n.at(-1)||0};};const s=this.timeline.predicted,c=this.controls;return {입력:{pointer:c.pointer,gestures:c.gestures.size,vector:c.lastMove,sent:c.seq,resumeReceived:c.restoreFloor?.move,applied:s?.lastAppliedSeq,requested:c.lastAction,actions:s?.actions,life:s?.lifeSeq,epoch:this.net.scope.connectionEpoch,locks:s?.rw?.locks,lockEnd:s?.rw?.lockEnd},표시:{seq:this.timeline.lastSeq,actors:this.lastView?.actors?.length,shots:this.lastView?.shots?.length,renderError:this.renderer.lastRenderError},판정:'로컬 계측 · 실제 교실 미검증',renderer:this.renderer.pixi?'Pixi 8.20.1':'Canvas',frameMs:stats(this.renderer.frameTimes),appRttMs:this.net.clock.rtt,clockUncertaintyMs:this.net.clock.uncertainty,acceptedTickGapMs:stats(this.timeline.metrics.sourceGaps),arrivalGapMs:stats(this.timeline.metrics.arrivalGaps),selfCorrectionWorldUnits:stats(this.timeline.metrics.corrections),holdFrames:this.timeline.metrics.holds,viewport:[innerWidth,innerHeight],DPR:devicePixelRatio,quality:this.renderer.session.roomMeta?.graphicsPreset,audio:this.audio.diagnostics()};}
}




