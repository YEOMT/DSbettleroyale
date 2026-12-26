import {CEREMONY_VERSION,awardUnits,validAward} from '../../../../packages/protocol/src/ceremony.js';

// Called exactly once after the engine has ranked the match. Never sort or
// mutate the official rows and never derive a winning team from winnerId.
export function finalizeCeremony(result,room,natural){
 const rows=result.players,players=new Map(rows.map(p=>[p.id,p]));
 const awards=[],solo=result.mode==='solo',winner=result.teamWinner;
 const win=winner>0&&rows.some(p=>p.team===winner)&&
  (!result.tiedTeams?.length||result.tiedTeams.length===1&&result.tiedTeams[0]===winner);
 const endKind=!natural?'manual':solo?(room.resultPresentation?'solo-last':'solo-no-survivor'):win?'team-win':'team-draw';
 const metadata={endKind,ceremony:{version:CEREMONY_VERSION,awards}};
 if(!natural)return metadata;

 function add(key,ids,value){
  if(!Array.isArray(ids)||!ids.every(id=>players.has(id)))return;
  const ordered=[...new Set(ids)].sort((a,b)=>players.get(a).rank-players.get(b).rank||a.localeCompare(b));
  const award={key,ids:ordered,value,unit:awardUnits[key]};
  if(validAward(award,players))awards.push(award);
 }
 function leaders(key,score,secondary=()=>0,min=1){
  const valid=rows.filter(p=>Number.isFinite(score(p))&&score(p)>=min);
  if(!valid.length)return;
  const best=Math.max(...valid.map(score)),tied=valid.filter(p=>score(p)===best);
  const tie=Math.max(...tied.map(secondary));
  add(key,tied.filter(p=>secondary(p)===tie).map(p=>p.id),best);
 }
 if(result.mode==='team-respawn'){
  // Use the engine's five existing major winners, including its tie-breaks.
  const categories=[
   ['MVP','mvp',p=>p.kills*100+p.damage*.025-p.deaths*25+p.lateKills*15],
   ['CLUTCH PLAYER','clutch',p=>p.bestStreak],
   ['DAMAGE KING','damage',p=>p.damage],
   ['SURVIVAL KING','survival',p=>p.longestLife],
   ['KILL KING','kills',p=>p.kills]
  ];
  if(rows.some(p=>p.kills>0||p.damage>0))for(const [label,key,value] of categories){
   const row=players.get(result.awards.find(a=>a.label===label)?.id);
   if(row)add(key,[row.id],value(row));
  }
  return metadata;
 }
 if(result.mode==='team-capture'){
  // BRCapture.awards owns the EPS comparison and the complete tie list.
  for(const [key,value] of [['capture',p=>p.points],['support',p=>p.heal+p.shield],['combat',p=>p.pointKills+p.pointAssists]]){
   const ids=result.awards.find(a=>a.key===key)?.ids;
   if(ids?.length&&ids.every(id=>players.has(id)))add(key,ids,Math.max(...ids.map(id=>value(players.get(id)))));
  }
 }else{
  if(!solo&&win){
   const ace=players.get(result.awards.find(a=>a.label==='CHAMPION ACE')?.id);
   if(ace?.team===winner)add('ace',[ace.id],ace.rank);
  }
  leaders('kills',p=>p.kills,p=>p.damage);
  leaders('damage',p=>p.damage,p=>p.kills);
  if(solo&&result.drawRule==='normal'&&rows.length>=6){
   const comeback=rows.find(p=>p.rank>=1&&p.rank<=5&&p.tier==='F'&&p.build?.wanggui===3);
   if(comeback)add('comeback',[comeback.id],comeback.rank);
  }
  leaders('burst',p=>room.world.byId.get(p.id)?.bestBurst,undefined,2);
 }
 // QUIZ_ANSWER is restricted to the initial QUIZ phase. The retained
 // member score is immutable in battle, unlike tkStats.quizCorrect.
 const score=p=>room.members.get(p.id)?.quiz?.score;
 if(new Set(rows.map(score).filter(Number.isFinite)).size>1)leaders('quiz',score);
 const first=room.world.game.firstBlood;
 if(result.mode!=='team-capture'&&first&&first.tick<=result.finalizedTick)add('first',[first.id],first.tick);
 return metadata;
}
