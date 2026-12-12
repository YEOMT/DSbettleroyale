import {manifest} from '../../../../packages/content/src/manifest.js';

// Display-only, built once from the final roster. No damage/range/cooldown data
// is changed and no per-frame profile objects, particles or textures are made.
const freeze=Object.freeze;
const motion=(key,knots,shift=1,squash=1,turn=1)=>freeze({key,knots:freeze(knots.map(freeze)),shift,squash,turn});
const curves=freeze({
 cut:motion('cut',[[0,0,-.12,0],[.13,1,-.45,.8],[.35,.58,.82,-.3],[.67,-.08,-.13,-.1],[1,0,0,0]]),
 weight:motion('weight',[[0,0,-.18,0],[.18,1,-.55,1],[.43,.65,1,.48],[.72,-.16,-.2,-.18],[1,0,0,0]]),
 bullet:motion('bullet',[[0,0,-.08,0],[.09,1,.15,.7],[.28,.52,.55,.22],[.66,-.08,-.08,-.06],[1,0,0,0]],1,.85,.65),
 burst:motion('burst',[[0,0,-.28,0],[.17,.9,-.5,.2],[.38,.55,1,-.2],[.72,-.1,-.14,.06],[1,0,0,0]],1,1.25,.7),
 energy:motion('energy',[[0,0,-.2,0],[.2,.8,-.42,.3],[.42,.55,.9,-.35],[.76,-.08,-.13,.1],[1,0,0,0]],.9,1.3,.9),
 elastic:motion('elastic',[[0,0,-.2,0],[.22,1,-.8,.8],[.48,-.35,1,-.65],[.72,.16,-.3,.22],[1,0,0,0]],1.15,1.6,1),
 charge:motion('charge',[[0,0,-.22,0],[.22,.9,-.6,.4],[.52,.72,.55,.25],[.8,-.08,-.12,-.12],[1,0,0,0]],1,1.2,.8),
 support:motion('support',[[0,0,-.1,0],[.2,.45,-.4,.6],[.44,.3,.8,-.4],[.75,-.05,-.12,.12],[1,0,0,0]],.7,1.2,.8),
 rapid:motion('rapid',[[0,0,-.1,0],[.1,1,-.3,.7],[.28,.38,.65,-.2],[.58,-.08,-.1,-.05],[1,0,0,0]],.9,1,.8),
});
const reactions=freeze({
 cut:motion('cut-hit',[[0,0,.5,0],[.12,1,1,1],[.37,.15,.28,-.35],[.68,-.08,-.08,-.08],[1,0,0,0]],.9,.9,1),
 weight:motion('weight-hit',[[0,0,.55,0],[.2,1,1,.35],[.5,.25,.52,-.12],[.76,-.12,-.1,-.05],[1,0,0,0]],1,1,.65),
 bullet:motion('bullet-hit',[[0,0,.45,0],[.1,1,.82,.25],[.29,.25,.18,-.1],[.55,-.04,-.05,0],[1,0,0,0]],.7,.8,.45),
 burst:motion('burst-hit',[[0,0,.52,0],[.18,.9,1,.3],[.42,.22,-.25,-.2],[.72,-.1,.12,.04],[1,0,0,0]],1,1,.65),
 energy:motion('energy-hit',[[0,0,.45,0],[.16,.85,.9,.4],[.4,.2,-.16,-.2],[.72,-.08,.07,.04],[1,0,0,0]],.85,.95,.8),
 elastic:motion('elastic-hit',[[0,0,.5,0],[.2,1,1,.5],[.46,-.25,-.35,-.45],[.74,.12,.2,.15],[1,0,0,0]],.9,1,1),
 charge:motion('charge-hit',[[0,0,.5,0],[.2,1,1,.3],[.52,.35,.55,.12],[.8,-.07,-.08,-.05],[1,0,0,0]],1,1,.6),
 support:motion('support-hit',[[0,0,.4,0],[.16,.7,.7,.3],[.44,.12,-.1,-.2],[.76,-.04,.05,.04],[1,0,0,0]],.7,.85,.6),
});

// Only the fifteen requested identities have explicit curve data. These are
// normalized body trajectories, not duplicated combat implementations.
const featured=freeze({
 'emoji-006':{key:'silver-cut',contact:'silver-cut',color:'#e2e8f0',motion:motion('silver-cut',[[0,0,-.15,0],[.14,1,-.36,1],[.33,.6,.78,-.6],[.62,-.08,-.12,-.2],[1,0,0,0]]),hit:.94},
 'emoji-004':{key:'void-needle',contact:'needle',color:'#a78bfa',motion:motion('void-needle',[[0,0,-.2,0],[.09,1,-.5,-.65],[.25,.42,.65,.4],[.55,-.06,-.08,.06],[1,0,0,0]],.95,1,.9),hit:.86},
 'emoji-133':{key:'soul-arc',contact:'soul-arc',color:'#c4b5fd',motion:motion('soul-arc',[[0,0,-.12,0],[.24,.95,-.32,.7],[.46,.62,.75,-.8],[.77,-.1,-.16,-.25],[1,0,0,0]],1,1,1),hit:.97},
 'emoji-025':{key:'fist-drive',contact:'fist',color:'#fb923c',motion:motion('fist-drive',[[0,0,-.2,0],[.07,.28,-.8,.18],[.18,1,-.55,1],[.43,.65,1,.4],[.72,-.16,-.2,-.22],[1,0,0,0]]),hit:1},
 'emoji-140':{key:'beast-mass',contact:'mass',color:'#a8a29e',motion:motion('beast-mass',[[0,0,-.25,0],[.23,.92,-.7,-.6],[.49,.78,.92,.38],[.79,-.12,-.16,.08],[1,0,0,0]],1,1.1,.9),hit:1.03},
 'emoji-033':{key:'plow-brace',contact:'plow',color:'#facc15',motion:motion('plow-brace',[[0,0,-.3,0],[.19,.85,-.7,.3],[.55,.8,.44,.2],[.82,-.04,-.1,-.08],[1,0,0,0]],1,1.2,.6),hit:1.01},
 'emoji-023':{key:'precision-sight',contact:'sight',color:'#f8fafc',motion:motion('precision-sight',[[0,0,-.08,0],[.07,1,.32,-.45],[.24,.52,.48,-.18],[.6,-.045,-.06,.03],[1,0,0,0]],1.1,.9,.65),hit:.82},
 'emoji-087':{key:'arrow-release',contact:'barb',color:'#bbf7d0',motion:motion('arrow-release',[[0,0,-.18,0],[.12,.95,-.55,.55],[.3,.48,.65,-.28],[.62,-.1,-.12,.06],[1,0,0,0]],1.05,1.2,.9),hit:.88},
 'emoji-034':{key:'bowling-roll',contact:'spin',color:'#c4b5fd',motion:motion('bowling-roll',[[0,0,-.22,0],[.25,.92,-.58,-.8],[.51,.55,.8,.65],[.79,-.15,-.14,.15],[1,0,0,0]],1.15,1.35,1.2),hit:1.02},
 'emoji-003':{key:'arcane-pulse',contact:'arcane',color:'#e879f9',motion:motion('arcane-pulse',[[0,0,-.2,0],[.15,.9,-.45,.45],[.34,.48,.85,-.32],[.64,-.1,-.14,.1],[1,0,0,0]],1,1.35,1.1),hit:.93},
 'emoji-000':{key:'dragon-flare',contact:'flare',color:'#fb923c',motion:motion('dragon-flare',[[0,0,-.26,0],[.21,1,-.62,.4],[.46,.68,1,-.25],[.78,-.13,-.18,.1],[1,0,0,0]],1.12,1.25,.9),hit:1.04},
 'emoji-026':{key:'crystal-break',contact:'crystal',color:'#7dd3fc',motion:motion('crystal-break',[[0,0,-.1,0],[.11,.9,-.42,-.3],[.29,.44,.78,.48],[.61,-.07,-.1,-.08],[1,0,0,0]],.95,1.2,.85),hit:.91},
 'emoji-022':{key:'yoyo-return',contact:'rebound',color:'#a5f3fc',motion:motion('yoyo-return',[[0,0,-.18,0],[.2,1,-.65,.7],[.45,-.38,.85,-.9],[.73,.16,-.24,.3],[1,0,0,0]],1.2,1.5,1.3),hit:.96},
 'emoji-056':{key:'bubble-bounce',contact:'bubble',color:'#a5f3fc',motion:motion('bubble-bounce',[[0,0,-.15,0],[.28,.8,-.75,-.35],[.51,-.27,.92,.7],[.78,.13,-.3,-.15],[1,0,0,0]],.9,1.8,1.2),hit:.89},
 'emoji-152':{key:'star-rhythm',contact:'rhythm',color:'#fde68a',motion:motion('star-rhythm',[[0,0,-.14,0],[.16,.82,-.44,.9],[.37,.35,.7,-.8],[.64,-.12,-.18,.28],[1,0,0,0]],.95,1.4,1.4),hit:.92},
});
export const featuredSignatureIds=freeze(Object.keys(featured));
// The same received force has a different compression/rebound/settle cadence.
// Only normalized knots change; hitDuration and server contact ticks do not.
const hitClocks=freeze({
 'emoji-006':[.08,.32,.60], 'emoji-004':[.06,.25,.52], 'emoji-133':[.16,.42,.74],
 'emoji-025':[.20,.52,.80], 'emoji-140':[.24,.58,.83], 'emoji-033':[.22,.55,.86],
 'emoji-023':[.07,.22,.48], 'emoji-087':[.09,.28,.56], 'emoji-034':[.21,.48,.77],
 'emoji-003':[.14,.39,.70], 'emoji-000':[.23,.50,.81], 'emoji-026':[.10,.30,.58],
 'emoji-022':[.19,.46,.76], 'emoji-056':[.27,.56,.85], 'emoji-152':[.15,.35,.65],
});
function contactMotion(row,type){
 const base=reactions[type],clock=hitClocks[row.id];if(!clock)return base;
 return motion(featured[row.id].key+'-hit',base.knots.map((k,i)=>[i>0&&i<4?clock[i-1]:k[0],k[1],k[2],k[3]]),base.shift,base.squash,base.turn);
}
function impact(row,kind){
 const a=row.ability,b=row.basic||{},s=row.skill||{},k=s.kind||'',sub=a.sub||'',caps=s.caps||s.capabilities||{};
 if(kind==='attack'){
  if(b.close)return /slash|soul|blood|scissor/.test(b.style)?'cut':'weight';
  if(b.explode>0||b.style==='bomber')return 'burst';
  if(b.style==='boomerang'||b.bounces>0||a.wobble||/bubble|yoyo/.test(k))return 'elastic';
  // Trail/impact colors are decorative: an arrow, pin or sniper remains a
  // physical projectile. Only actual elemental/status metadata selects energy.
  if(/ARCANE|EYE|ICE|NOVA|STING/.test(sub)||k==='homing-eyes'||b.status)return 'energy';
  return 'bullet';
 }
 if(caps.dash||a.type==='DASH'||a.type==='TELEPORT')return /soul|finisher|SWORD|BACKSTAB|ASSASSIN/.test(k+sub)?'cut':'charge';
 if(/yoyo|boomerang|bubble|bounce|basketball/.test(k)||sub==='BOOMERANG')return 'elastic';
 if(/front|hammer|bowling|power-shot|rock-fan|guard-strike/.test(k)||/HEAVY_PUNCH|HAMMER|BEAST_ROCKS|TANK_TURTLE|TANK_HEDGEHOG/.test(sub))return 'weight';
 if(/lob|bomb|fireball|nuclear|thorn-pot|apple-fragments/.test(k)||/GIANT_FIREBALL|CRACKER/.test(sub))return 'burst';
 if(/soul|chainsaw|orbit-finisher|scissor|sweep/.test(k)||a.type==='ORBIT'||a.type==='MELEE'&&!caps.utility&&!caps.heal)return 'cut';
 if(!caps.damage&&(caps.heal||caps.shield||caps.utility)||a.type==='BUFF')return 'support';
 if(/sniper|precision|hunter-mark|shotgun|pin-traps|hook/.test(k)||/SNIPE|AIMED_SHOT/.test(sub))return 'bullet';
 return 'energy';
}
// Exact hit styles emitted by these actual skill handlers. R.hit without an
// explicit style falls back to TYPE:SUB in Participant.takeDamage; close and
// ranged basics use their own basic-* / ranged-basic style. Do not infer an
// arbitrary TYPE:SUB as a skill, or a castId alone as a basic/skill discriminator.
const skillHitStyles=freeze({
 'blink-finisher':freeze(['finisher']),
 'orbit-finisher':freeze(['ORBIT:SWORD_ORBIT']),
 'soul-dash':freeze(['MELEE:SOUL_CLEAVE']),
 'elastic-charge':freeze(['MELEE:LEGENDS_155']),
 front:freeze(['MELEE:HEAVY_PUNCH']),
 plow:freeze(['DASH:BULLDOZER_DASH']),
 fireball:freeze(['fire-impact']),
 freeze:freeze(['PROJ:ICE_SHARD']),
});
function profile(row,kind){
 const s=row.skill||{},b=row.basic||{},a=row.ability,f=featured[row.id],type=impact(row,kind),repeated=kind==='skill'?(s.count>1&&s.interval>0):b.cooldownScale<.9;
 const rhythm=repeated?'continuous':kind==='attack'&&b.cooldownScale<1?'fast':type==='weight'||type==='burst'?'heavy':'normal';
 const c=curves[repeated?'rapid':type];
 return freeze({key:(f?.key||row.id+':'+type)+':'+kind,id:row.id,kind,featured:!!f,rhythm,impact:type,
  body:type==='cut'?'rotate':type==='bullet'?'recoil':type==='elastic'?'spring':type==='burst'||type==='energy'?'expand':'compress',
  focus:type==='charge'?'movement':type==='support'?'sustain':type==='elastic'?'return':kind==='attack'&&b.close?'contact':'launch',
  color:f?.color||a.pImpact||a.pTrail||s.color||'#e2e8f0',shape:kind==='attack'?(b.close?'cone':'line'):s.shape||(/DASH|TELEPORT/.test(a.type)?'dash':a.type==='ORBIT'?'circle':'line'),
  contact:f?.contact||type,motion:f?.motion||c,hit:contactMotion(row,type),hitWeight:f?.hit||1,
  // Metadata is observational only; never used to schedule or manufacture fire.
  windup:kind==='skill'?Number(s.windupFrames??s.windup??0):0,actualKind:kind==='skill'?s.kind||a.sub||a.type:b.style||'standard',
  hitStyles:kind==='skill'?skillHitStyles[s.kind]||null:null,
 });
}
const wallHeavy=motion('wall-brace',[[0,0,.6,0],[.22,.24,1,.4],[.56,-.8,-.12,-.35],[.8,-.2,-.02,-.1],[1,0,0,0]],.85,1,.8);
const wallLight=motion('wall-spring',[[0,0,.5,0],[.17,.35,1,.65],[.5,-1,-.22,-.55],[.76,.1,.08,.1],[1,0,0,0]],1,1,1);
export const signatureProfiles=new Map(manifest.roster.map(row=>{
 const attack=profile(row,'attack'),skill=profile(row,'skill'),heavy=(row.ability.sizeMult||1)>=1.4||/^TANK_/.test(row.ability.sub||'');
 return [row.id,freeze({id:row.id,featured:attack.featured,attack,skill,wall:freeze({...attack,key:row.id+':wall',motion:heavy?wallHeavy:wallLight})})];
}));
export function signatureProfile(id,kind='attack'){return signatureProfiles.get(id)?.[kind]||null;}
const basicStyle=/^basic[-:]/,skillStyle=/^rw:|^skill[-:]/;
export function signatureForHit(id,style='',geometry={}){
 const p=signatureProfiles.get(id);if(!p||geometry.periodic)return null;
 if(geometry.kind==='attack'||style==='ranged-basic'||style==='body-check'||style==='dart-center'&&p.skill.actualKind==='dart-haste'||basicStyle.test(style)||String(geometry.castId||'').endsWith(':basic'))return p.attack;
 if(geometry.kind==='skill'||style==='ranged-power'||style==='rw-projectile'||style==='skill'||skillStyle.test(style)||style===p.skill.actualKind||p.skill.hitStyles?.includes(style)||geometry.heavy)return p.skill;
 // Legacy TYPE:SUB cannot distinguish a native skill from its basic. Only
 // reuse a profile when both really share the same contact characteristic.
 if(style.includes(':')&&p.attack.impact===p.skill.impact)return p.attack;
 return null;
}
export function signatureEnvelope(profile,family,u,out){
 const curve=family==='hit'?profile.hit:profile.motion;if(!curve||family==='reflection')return out;
 if(u<0||u>=1){out.shift=out.squash=out.turn=0;return out;}
 const knots=curve.knots;let i=1;while(i<knots.length-1&&u>knots[i][0])i++;
 const a=knots[i-1],b=knots[i],t=(u-a[0])/(b[0]-a[0]);
 out.shift=(a[1]+(b[1]-a[1])*t)*curve.shift;
 out.squash=(a[2]+(b[2]-a[2])*t)*curve.squash*(family==='hit'?profile.hitWeight:1);
 out.turn=(a[3]+(b[3]-a[3])*t)*curve.turn;
 return out;
}
