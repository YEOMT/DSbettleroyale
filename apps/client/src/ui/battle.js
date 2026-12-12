import {observeCaptureLayout} from './capture-layout.js';
import {actionState} from '../input/action-state.js';
import {captureNotice} from './capture-notice.js';
import {LEGENDARY} from '../../../../packages/content/src/legendary-config.js';
import {supplyTypes,legendaryIcon} from '../render/supplies.js';
import {writeText,writeStyle,writeProperty,writeAttribute} from './dom-write.js';
import {manifest} from '../../../../packages/content/src/manifest.js';
const $=id=>document.getElementById(id),colors=['#3b82f6','#ef4444','#22c55e','#eab308'],names=['BLUE','RED','GREEN','YELLOW'],dots=['🔵','🔴','🟢','🟡'];
const time=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(Math.floor(n%60)).padStart(2,'0');
function legendaryHud(s,controls){
 const status=$('br-legendary-status'),button=$('br-legendary'),item=s?.alive&&s.legendary;
 if(!item&&button.hidden)return;
 if(button.hidden===!!item)status.hidden=button.hidden=!item;
 if(!item){
  for(const id of ['br-legendary-remaining','br-gauntlet-shield','br-legendary-timer','br-legendary-error'])writeText($(id),'');
  return;
 }
 const {kind,phase,end}=item,name=supplyTypes[kind].name,glove=s.gauntlet;
 if(button.getAttribute('data-kind')!==kind){
  writeAttribute(button,'data-kind',kind);
  $('br-legendary-icon').replaceChildren(legendaryIcon(kind,72));
  writeAttribute(button,'aria-label',name+(['gauntlet','shinra'].includes(kind)?' 조준 후 놓기':' 사용'));
 }
 const left=Math.max(0,end-s.rw.sourceTick),seconds=(left/60).toFixed(1)+'초';
 const state=controls?controls.state('legendary',s):actionState(s,'legendary');
 writeAttribute(button,'data-phase',phase);
 writeAttribute(button,'aria-disabled',String(!state.canFire));
 writeProperty(button,'--br-cd-angle',(Math.min(1,left/(phase==='held'?LEGENDARY.hold:LEGENDARY[kind].ticks))*360).toFixed(1)+'deg');
 writeText($('br-legendary-timer'),seconds);
 writeText($('br-legendary-ready'),state.canFire?'F':state.frames?(state.frames/60).toFixed(1):phase==='active'&&!glove?'✓':'🔒');
 writeText($('br-legendary-remaining'),name+(glove?' · '+glove.charges+'회':phase==='held'?' · 보유':' · 발동')+' · '+seconds);
 writeText($('br-gauntlet-shield'),glove?.shield>0?'임시 보호막 '+Math.ceil(glove.shield):'');
 const f=controls?.feedback?.legendary;
 const denied=f?.state==='rejected'&&f.instanceId===item.id&&performance.now()-f.at<1600;
 writeText($('br-legendary-error'),denied?({NO_SPACE:'넓은 곳에서 사용하세요',INVALID_TARGET:'지점을 다시 지정하세요'}[f.reason]||'지금은 사용할 수 없습니다'):'');
}
export function clearDetonationHud(){
 legendaryHud();
 const button=$('br-skill');if(!button?.getAttribute('data-detonation'))return;
 writeAttribute(button,'data-detonation','');writeText($('br-skill-label'),'스킬');writeText($('br-skill-count'),'');writeText($('br-skill-cd'),'');
}
export function actionHud(s,controls){
 // A confirmed-shot callback can run after Timeline accepts a snapshot but
 // before AppUI.self stores it. Labels and gating must use the same life/state.
 const current=controls?.timeline.predicted;if(current?.id===s.id&&current.lifeSeq===s.lifeSeq)s=current;
 legendaryHud(s,controls);
 const buff=s.supply && s.supply!=='gauntlet' && supplyTypes[s.supply], seconds=buff?Math.max(0,Math.ceil((s.supplyEnd-s.rw.sourceTick)/60)):0;
 writeText($('br-battle-status'),`HP ${s.hp>0?Math.max(1,Math.round(s.hp)):0} / ${Math.round(s.maxHp)} · KILL ${s.kills||0}`+(s.cover==='smoke'?(s.rw.smokeRevealEnd>s.rw.sourceTick?(s.rw.smokeRevealReason===1?' · 🌫️ 공격으로 노출':' · 🌫️ 피격으로 노출'):' · 🌫️ 은폐 중'):'')+(s.respawn?' · 🔄 ×'+s.respawn.tokens:'')+(s.respawn?.protectionFrames>0?' · 🛡 부활 보호':'')+(s.rw?.shield>0?' · 보호막 '+Math.ceil(s.rw.shield):'')+(seconds?' · '+buff.icon+' '+seconds+'초':'')+(s.rw?.buffs?.find(b=>b.kind==='ironReflect'&&b.end>s.rw.sourceTick)?' · ↪ 반사 '+Math.ceil((s.rw.buffs.find(b=>b.kind==='ironReflect').end-s.rw.sourceTick)/60)+'초':''));
 let detonation='';const bomb=['emoji-039','emoji-072','emoji-156'].includes(s.abilityId);
 for(const kind of ['attack','skill']){const state=controls?controls.state(kind,s):actionState(s,kind),{frames,max,canFire:ready,canAim,channel}=state,button=$('br-'+kind),label=$('br-'+kind+'-cd');
  if(kind==='skill'){detonation=bomb?(state.state==='RECAST'?'ready':state.state==='RECAST_WAIT'?'countdown':''):'';writeAttribute(button,'data-detonation',detonation);}
  writeProperty(button,'--br-cd-angle',(Math.max(0,Math.min(1,1-frames/max))*360).toFixed(1)+'deg');button.classList.toggle('disabled',!ready&&!channel);button.classList.toggle('br-state-locked',!canAim);label.classList.toggle('ready',ready);
  const text=({RECOVERY:'연결',PAUSED:'중지',DEAD:'🔒',STUNNED:'🔒 '+(Math.max(s.stunned||0,(s.rw?.stunEnd||0)-(s.rw?.sourceTick||0))/60).toFixed(1),CAPTURED:'🔒 '+(Math.max(0,(s.rw?.capture?.end||0)-(s.rw?.sourceTick||0))/60).toFixed(1),LOCKED:'🔒',RECAST_WAIT:'기폭 중',FROZEN:'⏳',CHANNEL:s.rw?.hold?(s.rw.hold.kind==='charge'?'차징':'채널링'):'조준',REQUEST_GUARD:'·'})[state.state];
  writeText(label,text|| (kind==='skill'&&detonation==='ready'?(s.abilityId==='emoji-156'?'기폭':'기폭!'):state.state==='RECAST'?(s.rw.recast.indefinite?'기폭':(Math.max(0,s.rw.recast.end-s.rw.sourceTick)/60).toFixed(1)):ready?'✓':(frames/60).toFixed(1)));
  writeAttribute(button,'aria-disabled',String(!ready&&!channel));writeAttribute(button,'data-action-state',state.state);writeAttribute(button,'data-feedback',controls?.feedbackState(kind)||'');
 }
 const recast=s.rw?.recast,maxRecasts=manifest.reworkDefinitions[s.abilityId]?.skill?.extraUses;
 writeText($('br-skill-count'),detonation==='ready'?(recast.indefinite?'표식 유지':(Math.max(0,recast.end-s.rw.sourceTick)/60).toFixed(1)+'초'):detonation==='countdown'?'3 → 2 → 1':recast?'재사용 '+recast.left+'/'+recast.total:maxRecasts&&s.cooldown>0?'재사용 0/'+maxRecasts:s.skillUsesLeft<0?'∞':s.skillUsesLeft+'회');
 const stunned=s.stunned>0||s.rw?.stunEnd>s.rw?.sourceTick,hardLock=!!(stunned||s.rw?.capture),channel=!!(s.rw?.channel||s.rw?.hold)&&!hardLock;
 $('br-joystick').classList.toggle('br-state-locked',!!s.rw?.locks?.move);$('br-skill').classList.toggle('br-channel-aim',channel);writeText($('br-skill-label'),hardLock?(stunned?'기절':'포획'):channel?(s.rw?.hold?(s.rw.hold.kind==='charge'?'떼어서 발사':'떼어서 종료'):'광선 조준'):detonation==='ready'?'기폭 가능':detonation==='countdown'?'기폭 중':s.visualProfiles?.skillLabel||'스킬');
 $('br-skill-count').classList.toggle('br-recast-count',!!s.rw?.recast);

}
export function captureHud(packet,host,session={},onQuality=()=>{}){
 let el=$('br-capture-scoreboard');if(!packet){el?.captureLayout?.cancel();el?.classList.add('br-hidden');document.body.classList.remove('br-capture-host','br-capture-student');session.captureNotice=null;return;}
 const entering=!el||el.classList.contains('br-hidden')||el.classList.contains('host')!==host;
 if(!el){el=document.createElement('div');el.id='br-capture-scoreboard';document.body.append(el);el.captureLayout=observeCaptureLayout(el);}el.classList.remove('br-hidden');el.classList.toggle('host',host);document.body.classList.toggle('br-capture-host',host);document.body.classList.toggle('br-capture-student',!host);
 if(el.dataset.layout!==packet.s.length+':'+host){el.dataset.layout=packet.s.length+':'+host;el.style.setProperty('--br-cap-teams',packet.s.length);el.innerHTML='<div class="br-cap-notice" data-cap-notice aria-live="polite"></div><div class="br-cap-objectives">'+packet.z.map((_,i)=>'<div data-cap-objective="'+i+'"></div>').join('')+'</div><div class="br-cap-cards">'+packet.s.map((_,i)=>`<div class="br-cap-card" style="--team:${colors[i]}"><div><b>${names[i]}</b><strong><span data-cap-value="${i}"></span><small>%</small></strong></div><div class="br-cap-track"><i data-cap-bar="${i}"></i></div></div>`).join('')+'</div><div class="br-cap-info"><span>🚩 점령전 · <b data-cap-time></b> <em data-cap-phase></em></span><span data-cap-status>거점에서 가장 많은 팀이 득점</span><button type="button" data-cap-rank>순위</button>'+(host?'<select aria-label="호스트 관전 화질" data-cap-quality><option value="high">관전 고품질</option><option value="balanced">관전 균형</option></select>':'')+'</div>';el.querySelector('[data-cap-rank]').onclick=()=>$('br-tk-host-rank').click();const quality=el.querySelector('[data-cap-quality]');if(quality){quality.value=session.captureHostQuality||'high';quality.onchange=()=>{session.captureHostQuality=quality.value;session.captureAutoBalanced=false;session.captureDecorReduced=false;session.capturePerf=null;session.captureHostFPS=quality.value==='balanced'?30:60;onQuality();};}}
 packet.s.forEach((score,i)=>{writeText(el.querySelector(`[data-cap-value="${i}"]`),(score>=100-1e-8?100:Math.floor((Math.max(0,score)+manifest.capture.epsilon)*10)/10).toFixed(1));writeStyle(el.querySelector(`[data-cap-bar="${i}"]`),'width',Math.min(100,score)+'%');writeText(el.querySelectorAll('.br-cap-card b')[i],dots[i]+' '+names[i]);});writeText(el.querySelector('[data-cap-time]'),time(Math.max(0,Math.ceil(packet.t-packet.a))));const phase=el.querySelector('[data-cap-phase]');writeText(phase,packet.ph==='FEVER'?'🔥 FEVER ×2':'A · B 활성');phase.classList.toggle('fever',packet.ph==='FEVER');writeText(el.querySelector('[data-cap-status]'),!host&&performance.now()-(session.captureReceivedAt||0)>1500?'연결 확인 중 · 마지막 확정 점수':!packet.run?'경기 일시정지':host?'전체맵 / '+(session.captureHostFPS||(session.captureHostQuality==='balanced'?30:60))+' FPS 목표'+(session.captureAutoBalanced?' · 자동 균형':''):Number.isFinite(session.capturePoints)?'내 점령 기여 '+(Math.floor((Math.max(0,session.capturePoints)+manifest.capture.epsilon)*10)/10).toFixed(1)+'%p':'거점에서 가장 많은 팀이 득점');
 const stale=!host&&performance.now()-(session.captureReceivedAt||0)>1500;
 packet.z.forEach((point,i)=>{const counts=point[2].map((n,t)=>names[t]+' '+n).join(' · '),state=stale?'현황 확인 중':point[0]==='scoring'?names[point[1]-1]+' 우세·득점 중':point[0]==='contested'?'경합·득점 정지':'중립·대기';writeText(el.querySelector('[data-cap-objective="'+i+'"]'),'AB'[i]+' | '+counts+' | '+state);});
 if(!session.captureNotice)session.captureNotice={};const notice=captureNotice(session.captureNotice,packet),banner=el.querySelector('[data-cap-notice]');writeText(banner,stale?'':notice);banner.hidden=!notice||stale;
 // Establish the first transition synchronously. Later text/font/viewport size
 // changes are resolved by RO before paint, without layout reads on every packet.
 if(entering)el.captureLayout.measure();
}
export function resultRecords(result,roster){
 const list=$('br-ranking'),rows=result.players||[],capture=result.mode==='team-capture';list.classList.add('br-tk-records');const table=document.createElement('table'),head=table.createTHead().insertRow();
 for(const title of ['순위','이름','팀','사용 이모지',capture?'점령 기여':'피해량','K / D / A','Damage','거점 K / A','득점 참여','회복 / 보호','퀴즈 / 리롤']){const cell=document.createElement('th');cell.textContent=title;head.append(cell);}
 const body=table.createTBody();for(const r of rows){const row=body.insertRow(),history=r.usedAbilities||r.abilityHistory||r.emojiHistory||[r.abilityId];const values=[r.rank,r.name,r.team||'-',Array.isArray(history)?history.map(a=>roster.find(c=>c.id===(typeof a==='string'?a:a.abilityId))?.emoji||'').join(' '):'',capture?Number(r.points||0).toFixed(3)+'%p':Math.round(r.damageDealt??r.damage??0),`${r.kills||0} / ${r.deaths||0} / ${r.assists||0}`,Math.round(r.damageDealt??r.damage??0),`${r.pointKills||0} / ${r.pointAssists||0}`,time(r.scoringSeconds||0),`${Math.floor(r.heal||0)} / ${Math.floor(r.shield||0)}`,`${r.quizCorrect||0} / ${r.rerollCount||0}`];for(const value of values)row.insertCell().textContent=value??'';}list.replaceChildren(table);
 const teams=$('br-tk-result-teams');teams.classList.toggle('br-hidden',!result.teams?.length);teams.replaceChildren(...(result.teams||[]).map(t=>{const e=document.createElement('div');e.className='br-tk-team-result';e.style.setProperty('--tk-color',colors[t.team-1]);const title=document.createElement('b'),score=document.createElement('strong');title.textContent=`${t.rank} · ${names[t.team-1]}`;score.textContent=Number(t.score||0).toFixed(1)+'%';e.append(title,score);return e;}));
}
