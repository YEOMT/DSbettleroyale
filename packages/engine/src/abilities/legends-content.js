// Mountain changes its draw/display rank only. Its existing S-kit coefficients
// stay explicit, including constructor role multipliers and basic shot cadence.
export function applyLegendsContent(S){
 const a=S.EMOJI_DB.find(a=>a.id==='emoji-142'),combat={...a,t:'S'};
 a.t='A';S.BRRework.defs[a.id].rank='A';
 const Base=S.Participant;
 S.Participant=class extends Base{
  constructor(id,name,ability,...rest){super(id,name,ability.id===a.id?combat:ability,...rest);if(ability.id===a.id)this.ability=ability;}
 };
 for(const name of ['brBasicCombatProfile','brBasicAttackFrames','brBasicShotSize','getRangedCombatProfile','brRangedPowerProfile']){
  const original=S[name];if(original)S[name]=(ability,...args)=>original(ability?.id===a.id?combat:ability,...args);
 }
 const attack=S.brBasicAttack;
 S.brBasicAttack=(p,...args)=>{if(p.ability.id!==a.id)return attack(p,...args);const display=p.ability;p.ability=combat;try{return attack(p,...args);}finally{p.ability=display;}};
 const measured=S.brRunMeasured;
 S.brRunMeasured=(p,...args)=>{if(p.ability.id!==a.id)return measured(p,...args);const display=p.ability;p.ability=combat;try{return measured(p,...args);}finally{p.ability=display;}};
 const eligible=S.brRunEligible;
 S.brRunEligible=(p,id)=>p.ability.id===a.id&&id==='wanggui'?false:eligible(p,id);
 for(const a of S.EMOJI_DB){const d=S.BRRework.defs[a.id];if(d?.skill?.description){a.skillSummary=a.skillDesc=d.skill.description;a.skillLabel=d.skill.label||a.n;}}
 const basicText={'emoji-042':'같은 적에게 4초 안에 3타 적중 · 3타 피해 ×1.6 / 범위 ×1.35 · 평타 기절 없음','emoji-070':'관통 다트 · 중앙 피해 ×1.5 · 같은 대상 4초 내 3타: 최대 HP 5%, 추가 피해 상한 60','emoji-094':'평타 3회마다 보라 특수탄 · 크기 ×1.5 / 피해 ×1.2'};
 for(const [id,text]of Object.entries(basicText)){const a=S.EMOJI_DB.find(a=>a.id===id);a.basicSummary=text;if(S.BRRework.defs[id])S.BRRework.defs[id].basicSummary=text;}
 for(const id of ['emoji-039','emoji-072']){const a=S.EMOJI_DB.find(a=>a.id===id),s=S.BRRework.defs[id].skill;s.description+=' · 재입력 시 현재 위치에서 한 번 즉시 기폭';a.skillSummary=a.skillDesc=s.description;}
 for(const id of ['emoji-004','emoji-038']){const a=S.EMOJI_DB.find(a=>a.id===id);a.skillSummary=a.skillDesc+=' · 직접 스킬 처치 시 3초 동안 한 번 재사용';if(S.BRRework.defs[id])S.BRRework.defs[id].skill.description=a.skillDesc;}
 S.BR_ROSTER_VERSION='emoji91-v36';
}
