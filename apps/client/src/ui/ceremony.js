import {readCeremony} from '../../../../packages/protocol/src/ceremony.js';
import {drawRuleText} from '../../../../packages/content/src/battle-rules.js';
import {manifest} from '../../../../packages/content/src/manifest.js';

const $=id=>document.getElementById(id);
function tag(type,text,cls){
 const e=document.createElement(type);
 if(cls)e.className=cls;
 if(text!=null)e.textContent=String(text);
 return e;
}
const medals={
 kills:['전장의 지배자','⚔️',n=>n+'처치 · 이번 경기 최다'],
 damage:['파괴왕','💥',n=>'적에게 준 피해 '+n],
 comeback:['대기만성','🌱',n=>'F급 왕귀 III · 최종 '+n+'위'],
 burst:['폭풍 연타','⚡',n=>'6초 이내로 '+n+'연속 처치'],
 first:['포문을 열다','🔥',n=>'시작 '+n+'초 만에 첫 처치'],
 quiz:['단어 달인','📚',n=>'시작 퀴즈 '+n+'정답'],
 ace:['승리 팀 에이스','🏅',n=>'팀 내 최고 · 개인 '+n+'위'],
 capture:['점령 MVP','🚩',n=>'점령 기여 '+n+'%p'],
 support:['팀 지원왕','🛡️',n=>'아군 회복 및 보호 '+n+' HP'],
 combat:['거점 전투왕','⚔️',n=>'거점 처치 및 도움 '+n+'회'],
 mvp:['MVP','🏆',n=>'종합 기여 점수 '+n],
 clutch:['클러치','⚡',n=>'최고 '+n+'연속 처치'],
 survival:['생존왕','⏳',n=>'한 생명으로 '+n+'초 생존']
};
function reason(a){
 const value=a.key==='first'?a.value/60:a.value;
 const n=value.toLocaleString('ko-KR',{maximumFractionDigits:a.key==='capture'?8:3});
 return medals[a.key][2](n);
}

// Placement only. Never rank players, substitute the runner-up, or split a tie.
export function arrangePodium(winnerId,awards){
 const cards=[],owners=new Map(),champion=[];
 if(winnerId)owners.set(winnerId,champion);
 for(const award of awards){
  const id=award.ids[0],existing=owners.get(id);
  if(award.ids.length===1&&existing){existing.push(award);continue;}
  if(cards.length===4)continue;
  const card={award,extra:[]};
  cards.push(card);
  for(const recipient of award.ids)if(!owners.has(recipient))owners.set(recipient,card.extra);
 }
 return {champion,cards};
}
function accolades(parent,extra,players){
 if(!extra.length)return;
 const strip=tag('div',null,'podium-badges');
 for(const award of extra){
  const [title,icon]=medals[award.key];
  const name=parent.classList.contains('podium-card')&&parent.dataset.joint?players.get(award.ids[0]).name+' · ':'';
  const badge=tag('span',icon+' '+name+title);
  badge.title=reason(award);
  strip.append(badge);
 }
 parent.append(strip);
}
function label(p){
 return [p.tier&&p.tier+'급',p.abilityName].filter(Boolean).join(' ');
}
function podium(result,players,who,awards,team){
 const hero=$('br-result-winner'),list=$('br-awards'),all=$('br-award-list');
 const top=result.endKind==='solo-last'?players.get(result.winnerId):null;
 const {champion,cards}=arrangePodium(top?.id,awards);
 const box=tag('div',null,'podium-lead'),names=new Map();
 for(const p of players.values())names.set(p.name,(names.get(p.name)||0)+1);
 const name=p=>names.get(p.name)>1?p.name+' · '+p.rank+'위':p.name;
 box.append(tag('div',drawRuleText(result.drawRule)+'   /   오늘의 시상식','podium-kicker'));
 if(top){
  const figure=tag('div',top.abilityEmoji,'podium-hero');
  figure.prepend(tag('span','👑'));
  hero.append(figure);
  box.append(tag('h1',name(top)),tag('p','최후의 생존자 · '+label(top)+' · Lv.'+top.level+' · '+top.kills+'처치'));
  if(top.id===who)hero.classList.add('is-mine');
 }else if(result.endKind==='team-win'){
  hero.append(tag('div','🏆','podium-hero'));
  const winner=team(result.teamWinner);
  box.append(tag('h1',winner.name+' 승리'),tag('p',result.players.filter(p=>p.team===result.teamWinner).map(p=>p.abilityEmoji).join(' ')));
 }else box.append(tag('h1',result.endKind==='team-draw'?'무승부 · 경기 종료':'동시 탈락 · 경기 종료'));
 accolades(box,champion,players);
 hero.append(box);
 for(const [index,{award:a,extra}] of cards.entries()){
  const [title]=medals[a.key],winners=a.ids.map(id=>players.get(id));
  const card=tag('article',null,'podium-card');
  card.dataset.category=a.key;
  if(a.ids.length>1)card.dataset.joint='yes';
  card.style.setProperty('--order',index);
  const mine=a.ids.includes(who),many=winners.length>2;
  const caption=many?name(winners[0])+' 외 '+(winners.length-1)+'명 · 공동 수상':winners.map(name).join(' · ');
  const figure=tag('div',winners.slice(0,2).map(p=>p.abilityEmoji).join(''),'podium-figure');
  figure.append(tag('span','★','podium-star'));
  card.append(figure,tag('h2',title),tag('strong',caption),tag('p',reason(a)));
  if(mine){card.classList.add('is-mine');card.append(tag('span','내 수상','podium-mine'));}
  if(many)card.append(tag('a','전체 보기','podium-more'));
  accolades(card,extra,players);
  list.append(card);
 }
 for(const a of awards){
  const row=tag('div'),[title,icon]=medals[a.key];
  row.id='br-medal-'+a.key;
  row.tabIndex=-1;
  row.append(tag('b',icon+' '+title+(a.ids.length>1?' · 공동 수상':'')),tag('small',reason(a)));
  const winners=tag('p');
  for(const id of a.ids)winners.append(tag('span',name(players.get(id))+(id===who?' (나)':''),id===who?'podium-own':''));
  row.append(winners);all.append(row);
 }
 for(const link of list.querySelectorAll('.podium-more')){
  link.href='#br-medal-'+link.parentNode.dataset.category;
  link.onclick=e=>{
   e.preventDefault();$('br-all-awards').open=true;
   document.getElementById(link.hash.slice(1)).focus();
  };
 }
 $('br-all-awards').hidden=!awards.length;
}

function records(result,players,team){
 const rows=[...players.values()],capture=result.mode==='team-capture';
 const table=tag('table'),titles=table.createTHead().insertRow(),body=table.createTBody();
 const columns=[
  ['rank','순위'],['name','이름'],['team','팀'],['abilityId','캐릭터'],['level','레벨'],
  ['kills','처치'],['deaths','사망'],['damage','피해량'],['damageDealt','누적 피해량'],
  ['taken','받은 피해'],['points','점령 기여'],['assists','도움'],['pointKills','거점 처치'],
  ['pointAssists','거점 도움'],['scoringSeconds','득점 참여'],['heal','회복'],['shield','보호'],
  ['quizCorrect','퀴즈 정답'],['rerollCount','리롤'],['survival','생존 시간'],
  ['bestStreak','최고 연속 처치'],['longestLife','최장 생존'],['lifeAverage','평균 생존']
 ].filter(([key])=>(key!=='damageDealt'||!rows.some(r=>r.damage!==undefined))&&rows.some(r=>r[key]!=null));
 for(const [,title]of columns)titles.append(tag('th',title));
 for(const r of rows){
  const row=body.insertRow();
  for(const [key]of columns){
   let value=r[key];
   if(key==='abilityId')value=(r.usedAbilities?.length?r.usedAbilities:r.abilityHistory||r.emojiHistory||[r.abilityId]).map(a=>{
    const item=manifest.roster.find(c=>c.id===(typeof a==='string'?a:a?.abilityId));
    return item?item.emoji+' '+item.name:r.abilityName;
   }).join(' · ');
   if(key==='points'&&Number.isFinite(value))value=value.toFixed(3)+'%p';
   row.insertCell().textContent=value==null?'—':typeof value==='number'&&!Number.isInteger(value)?value.toFixed(1):String(value);
  }
 }
 $('br-ranking').classList.add('br-tk-records');
 $('br-ranking').replaceChildren(table);
 $('br-ranking-title').textContent=capture?'개인 점령 기여와 경기 기록':result.mode==='team-respawn'?'개인 전체 기록':'전체 순위';
 const teams=$('br-tk-result-teams');
 teams.classList.toggle('br-hidden',!result.teams?.length);
 for(const t of result.teams||[]){
  const meta=team(t.team),el=tag('div',null,'br-tk-team-result');
  el.style.setProperty('--tk-color',meta.color);
  el.append(tag('b',t.rank+' · '+meta.name),tag('strong',capture?Number(t.score).toFixed(3)+'%':t.score+' KILLS'));
  teams.append(el);
 }
}

export function clearPanels(){
 for(const id of ['br-result-winner','br-awards','br-award-list','br-personal-result','br-tk-fun-awards','br-ranking','br-tk-result-teams'])$(id).replaceChildren();
 $('br-all-awards').open=false;
}
export function selectPanel(awards){
 $('br-ceremony').classList.toggle('br-hidden',!awards);
 $('br-records').classList.toggle('br-hidden',awards);
 $('br-see-ceremony').setAttribute('aria-pressed',String(awards));
 $('br-see-records').setAttribute('aria-pressed',String(!awards));
 $('br-app').scrollTop=0;
}
export function renderPanels(result,ui){
 clearPanels();
 const {role,id}=ui.room.self,host=role==='host',team=ui.original.team;
 $('br-host-result-actions').classList.toggle('br-hidden',!host);
 $('br-results-home').classList.toggle('br-hidden',host);
 const players=new Map((result.players||[]).map(p=>[p.id,p]));
 const own=players.get(id),head=$('br-personal-result');
 const awards=readCeremony(result,players);
 $('br-result-tabs').classList.add('br-hidden');
 selectPanel(false);
 if(result.endKind==='manual')head.append(tag('b','선생님이 경기를 종료했어요'));
 if(!host&&own){
  const solo=result.mode==='solo',win=result.endKind==='team-win';
  const place=solo?own.rank+'위':team(own.team).name+(win?(own.team===result.teamWinner?' 승리':' 패배'):result.endKind==='team-draw'?' 무승부':'');
  const stat=own.points!=null?'점령 '+own.points.toFixed(3)+'%p · 도움 '+own.assists:'피해 '+own.damage;
  head.append(tag('strong',own.abilityEmoji+' '+own.name+' · '+place),tag('span','Lv.'+own.level+' · '+own.kills+'처치 · '+stat));
  const mine=awards?.filter(a=>a.ids.includes(id)).map(a=>medals[a.key][0])||[];
  if(result.endKind==='solo-last'&&result.winnerId===id)mine.unshift('최후의 생존자');
  if(mine.length)head.append(tag('b','★ 내 수상 · '+mine.join(' · '),'podium-own'));
 }
 records(result,players,team);
 if(!awards)return false;
 try{
  podium(result,players,id,awards,team);
  $('br-result-tabs').classList.remove('br-hidden');
  selectPanel(true);
  return awards.length>0;
 }catch{
  // Optional celebration must not block authoritative records or host actions.
  selectPanel(false);
  return false;
 }
}
