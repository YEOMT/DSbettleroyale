// Extracted from v32.1. Room-scoped bindings; see docs/source-map.json.
import {drawTier,validDrawRule} from '../../../content/src/battle-rules.js';
export function install(__brScope){
__brScope.brNow = function brNow(){return __brScope.now();};

__brScope.brClamp = function brClamp(v,a,b) { return Math.max(a,Math.min(b,v)); };

__brScope.brShuffle = function brShuffle(arr, randomFn) {
            var out=arr.slice(), rnd=randomFn||__brScope.random;
            for(var i=out.length-1;i>0;i--){var j=Math.floor(rnd()*(i+1));var t=out[i];out[i]=out[j];out[j]=t;}
            return out;
        };

__brScope.brNormalizeQuizText = function brNormalizeQuizText(value) {
            var text=String(value==null?'':value);
            try{text=text.normalize('NFKC');}catch(e){}
            return text.replace(/[\u200B-\u200D\uFEFF]/g,'').replace(/\s+/g,' ').trim().toLocaleLowerCase('ko-KR');
        };

__brScope.brQuizHash = function brQuizHash(value) {
            var text=__brScope.brNormalizeQuizText(value),h=2166136261>>>0;
            for(var i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}
            return (h>>>0).toString(36);
        };

__brScope.brPrepareQuizQuestion = function brPrepareQuizQuestion(raw,index) {
            var prompt='',values=[];
            if(Array.isArray(raw)){prompt=raw[0];values=raw.slice(1,5);}
            else if(raw&&typeof raw==='object'&&Object.prototype.hasOwnProperty.call(raw,'0')){
                prompt=raw[0];values=[raw[1],raw[2],raw[3],raw[4]];
            }
            else if(raw&&typeof raw==='object'){
                prompt=raw.prompt||raw.word||'';
                values=Array.isArray(raw.options)?raw.options.slice(0,4):[raw.answer,raw.wrong1,raw.wrong2,raw.wrong3];
            }
            prompt=String(prompt==null?'':prompt).trim();
            var correctText=String(values[0]==null?'':values[0]).trim(),correctNorm=__brScope.brNormalizeQuizText(correctText);
            var qid='q-'+index+'-'+__brScope.brQuizHash(prompt+'|'+correctNorm),seen=new Set(),answers=[];
            values.forEach(function(value,optionIndex){
                var text=String(value==null?'':value).trim(),normalized=__brScope.brNormalizeQuizText(text);
                if(!normalized||seen.has(normalized))return;
                seen.add(normalized);
                answers.push({id:qid+(optionIndex===0?':answer':':choice-'+optionIndex),text:text,normalized:normalized,isCorrect:normalized===correctNorm});
            });
            if(!prompt||!correctNorm||answers.length<2)return null;
            return {id:qid,prompt:prompt,correctId:qid+':answer',correctNormalized:correctNorm,answers:answers};
        };

__brScope.brHashRandom = function brHashRandom(seedText) {
            var h=2166136261>>>0;
            for(var i=0;i<seedText.length;i++){h^=seedText.charCodeAt(i);h=Math.imul(h,16777619);}
            return function(){h+=0x6D2B79F5;var t=h;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};
        };

__brScope.brUid = function brUid(prefix){return prefix+":"+(++__brScope.idSequence);};

__brScope.brFormatTime = function brFormatTime(totalSec) {
            totalSec=Math.max(0,Math.ceil(totalSec||0));
            return String(Math.floor(totalSec/60)).padStart(2,'0')+':'+String(totalSec%60).padStart(2,'0');
        };

__brScope.brValidateQuestionText = function brValidateQuestionText(text) {
            var lines=String(text||'').replace(/^\uFEFF/,'').split(/\r\n|\n|\r/),questions=[],errors=[],nonEmpty=0;
            lines.forEach(function(raw,lineIndex){
                var line=String(raw||'').trim();if(!line)return;
                nonEmpty++;
                if(questions.length>=500){errors.push({line:lineIndex+1,message:'최대 500문제까지만 불러올 수 있습니다.'});return;}
                var parts=line.split('|').map(function(value){return String(value||'').trim();});
                if(parts.length!==5){errors.push({line:lineIndex+1,message:'항목 수 오류 · 문제, 정답, 오답 3개가 필요합니다.'});return;}
                if(parts.some(function(value){return !__brScope.brNormalizeQuizText(value);})){
                    errors.push({line:lineIndex+1,message:'빈 항목이 있습니다.'});return;
                }
                var optionKeys=parts.slice(1).map(__brScope.brNormalizeQuizText);
                if(new Set(optionKeys).size!==4){errors.push({line:lineIndex+1,message:'정답과 오답 보기는 서로 달라야 합니다.'});return;}
                if(!__brScope.brPrepareQuizQuestion(parts,questions.length)){
                    errors.push({line:lineIndex+1,message:'문제 형식을 읽을 수 없습니다.'});return;
                }
                questions.push(parts);
            });
            return {questions:questions,errors:errors,total:nonEmpty};
        };

__brScope.brRollTier = function brRollTier(rnd) {
            var r=Number((rnd||__brScope.random)());
            if(!Number.isFinite(r)||r<0||r>=1)throw new Error('등급 추첨 난수가 잘못되었습니다.');
            var cumulative=0;
            for(var i=0;i<__brScope.BR_TIER_CHANCES.length;i++){
                cumulative+=__brScope.BR_TIER_CHANCES[i][1];
                if(r<Math.round(cumulative*100)/100||i===__brScope.BR_TIER_CHANCES.length-1)return __brScope.BR_TIER_CHANCES[i][0];
            }
        };

__brScope.brAbilityIndex = function brAbilityIndex(mode, excludeIndex, unusedEmojiSet, rnd, rule='normal') {
            rnd=rnd||__brScope.random;
            if(!validDrawRule(rule))throw Error('INVALID_DRAW_RULE');
            // Select the rank before a character. Exclusion never changes that rank's odds.
            var tier=drawTier(rule)||__brScope.brRollTier(rnd),pool=[];
            for(var i=0;i<__brScope.EMOJI_DB.length;i++){
                var a=__brScope.EMOJI_DB[i];
                if(a.t!==tier||(mode==='solo'&&a.teamOnly))continue;
                pool.push(i);
            }
            if(!pool.length)throw new Error('추첨 가능한 '+tier+'급 캐릭터가 없습니다. 로스터 설정을 확인하세요.');
            if(pool.length>1&&pool.indexOf(excludeIndex)>=0)pool=pool.filter(function(i){return i!==excludeIndex;});
            var choice=Number(rnd());
            if(!Number.isFinite(choice)||choice<0||choice>=1)throw new Error('캐릭터 추첨 난수가 잘못되었습니다.');
            return pool[Math.floor(choice*pool.length)];
        };

__brScope.brBuildResults = function brBuildResults() {
            if(__brScope.brCaptureMode())return __brScope.brCaptureResults();
            if(__brScope.session.roomMeta.mode==='team-respawn')return __brScope.brTKBuildResults();
            var players=__brScope.game.participants.filter(function(p){return p.id!==999;});
            var mode=__brScope.session.roomMeta.mode, teamWinner=0;
            if(__brScope.brRespawnMode(mode)) {
                var scores={};
                players.forEach(function(p){scores[p.team]=Number(scores[p.team]||0)+Number(p.kills||0);});
                teamWinner=Number(Object.keys(scores).sort(function(a,b){return scores[b]-scores[a]||Number(a)-Number(b);})[0]||0);
                players.sort(function(a,b){return (b.kills-a.kills)||(a.deaths-b.deaths)||(b.damageDealt-a.damageDealt);});
            } else {
                if(mode==='team-elim') {
                    var aliveTeams=new Set(players.filter(function(p){return p.alive&&p.team;}).map(function(p){return Number(p.team);}));
                    var teamLastElimination={};
                    players.forEach(function(p){
                        var t=Number(p.team||0);if(!t)return;
                        teamLastElimination[t]=Math.max(Number(teamLastElimination[t]||0),Number(p.eliminationSeq||0));
                    });
                    teamWinner=aliveTeams.size===1?Number(Array.from(aliveTeams)[0]):Number(Object.keys(teamLastElimination).sort(function(a,b){return teamLastElimination[b]-teamLastElimination[a]||Number(a)-Number(b);})[0]||0);
                }
                players.sort(__brScope.compareSurvivalOrder);
            }
            var rows=players.map(function(p,i){
                if(!__brScope.brRespawnMode(mode))p.placement=i+1;
                return {rank:i+1,id:p.remoteId||('player-'+p.id),name:p.name,abilityIndex:Number(p.abilityIndex||0),abilityId:p.ability.id,abilityName:p.ability.n,abilityEmoji:p.ability.e,rosterVersion:__brScope.BR_ROSTER_VERSION,
                    tier:p.ability.t,team:Number(p.team||0),kills:Number(p.kills||0),deaths:Number(p.deaths||0),
                    damage:Math.round(p.damageDealt||0),taken:Math.round(p.damageTaken||0),
                    lastDeathCause:p.lastDeathCause||null,level:Number(p.run?.level||1),build:p.run?Object.assign({},p.run.paths):{},
                    survival:Math.round((p.alive?__brScope.game.frame:Number(p.deathFrame||p.survivalFrames||0))/60),alive:!!p.alive,eliminationSeq:Number(p.eliminationSeq||0)};
            });
            var winningPool=teamWinner?rows.filter(function(r){return r.team===teamWinner;}):rows;
            var champion=__brScope.brRespawnMode(mode)?(winningPool.slice().sort(function(a,b){return (b.kills-a.kills)||(b.damage-a.damage)||(a.rank-b.rank);})[0]||rows[0]):(winningPool.slice().sort(function(a,b){return a.rank-b.rank;})[0]||rows[0]);
            var mostKills=rows.slice().sort(function(a,b){return (b.kills-a.kills)||(b.damage-a.damage);})[0];
            var mostDamage=rows.slice().sort(function(a,b){return (b.damage-a.damage)||(b.kills-a.kills);})[0];
            var ironWall=rows.slice().sort(function(a,b){return (b.taken-a.taken)||(a.deaths-b.deaths);})[0];
            var awards=[
                {icon:'🏆',label:teamWinner?'CHAMPION ACE':'WINNER',id:champion&&champion.id,detail:teamWinner?(__brScope.BR_TEAM_LABELS[teamWinner]||('팀 '+teamWinner)):'최종 1위'},
                {icon:'⚔️',label:'MOST KILLS',id:mostKills&&mostKills.id,detail:(mostKills?mostKills.kills:0)+' Kills'},
                {icon:'💥',label:'MOST DAMAGE',id:mostDamage&&mostDamage.id,detail:(mostDamage?mostDamage.damage:0)+' Damage'},
                {icon:'🛡️',label:'IRON WALL',id:ironWall&&ironWall.id,detail:'받은 피해 '+(ironWall?ironWall.taken:0)}
            ];
            return {matchKey:__brScope.brRingKey(),rosterVersion:__brScope.BR_ROSTER_VERSION,mode:mode,teamWinner:teamWinner,winnerId:champion&&champion.id,players:rows,awards:awards,
                duration:Math.round(__brScope.game.frame/60),createdAt:__brScope.brNow()};
        };

__brScope.brCapturePacket = function brCapturePacket(g){const c=g.capture;return {v:__brScope.BR_CAPTURE_RULES.version,k:c.key,m:c.map.revision,n:c.count,q:(c.wireSeq=Number(c.wireSeq||0)+1),f:g.frame,a:c.active,t:c.seconds,ph:c.phase,am:c.activeMask,fv:c.fever,h:__brScope.now(),p:Number(c.hostAt||__brScope.now()),run:!(g.paused||g.ringSuspended||g.isGameOver),s:c.scores.slice(1),r:c.rates.slice(1),z:c.points.map(z=>[z.state,z.team,z.counts.slice(1),z.rate]),w:c.winners.slice(),end:c.reason};};
}
export const initializers=[
[1005,__brScope=>{ __brScope.BR_TEAM_LABELS = ['개인','BLUE','RED','GREEN','YELLOW'];;}],
[1007,__brScope=>{ __brScope.BR_TIER_COLOR = {S:'#ff3859',A:'#facc15',B:'#60a5fa',C:'#34d399',F:'#cbd5e1'};;}],
[1009,__brScope=>{ __brScope.BR_TIER_CHANCES=Object.freeze([['S',.10],['A',.20],['B',.25],['C',.30],['F',.15]]);;}],
[1010,__brScope=>{ __brScope.BR_DEFAULT_QUESTIONS = [
            ['borrow','빌리다','빌려주다','돌려주다','갚다'],
            ['choose','고르다','모으다','나누다','바꾸다'],
            ['arrive','도착하다','출발하다','기다리다','지나가다'],
            ['invite','초대하다','소개하다','축하하다','방문하다'],
            ['forget','잊다','기억하다','믿다','배우다'],
            ['protect','보호하다','공격하다','발견하다','따라가다'],
            ['spend','소비하다','아끼다','벌다','빌리다'],
            ['carry','나르다','던지다','줍다','걸다'],
            ['healthy','건강한','배고픈','피곤한','외로운'],
            ['enough','충분한','부족한','비슷한','다양한'],
            ['dangerous','위험한','안전한','불편한','지루한'],
            ['different','다른','같은','가까운','간단한'],
            ['weather','날씨','계절','온도','하늘'],
            ['neighbor','이웃','친척','손님','주인'],
            ['mistake','실수','습관','약속','기회'],
            ['reason','이유','결과','계획','목표'],
            ['future','미래','과거','현재','기간'],
            ['village','마을','거리','건물','농장'],
            ['achieve','달성하다','시도하다','포기하다','준비하다'],
            ['avoid','피하다','선택하다','받아들이다','견디다'],
            ['compare','비교하다','설명하다','결정하다','조사하다'],
            ['increase','증가하다','감소하다','사라지다','유지되다'],
            ['improve','개선하다','유지하다','방해하다','측정하다'],
            ['suggest','제안하다','요청하다','거절하다','예방하다'],
            ['provide','제공하다','요구하다','회수하다','선택하다'],
            ['encourage','격려하다','비난하다','의심하다','용서하다'],
            ['necessary','필요한','가능한','일반적인','편리한'],
            ['similar','비슷한','특별한','정확한','복잡한'],
            ['local','지역의','국제적인','개인의','공통의'],
            ['confident','자신 있는','걱정스러운','호기심 많은','참을성 있는'],
            ['environment','환경','자원','에너지','오염'],
            ['experience','경험','지식','능력','노력'],
            ['opportunity','기회','선택','위험','조건'],
            ['direction','방향','거리','속도','높이'],
            ['purpose','목적','수단','과정','영향'],
            ['advantage','이점','단점','차이','책임'],
            ['analyze','분석하다','추측하다','기록하다','반복하다'],
            ['predict','예측하다','증명하다','요약하다','확인하다'],
            ['require','필요로 하다','제공하다','허락하다','거절하다'],
            ['maintain','유지하다','교체하다','제한하다','제거하다'],
            ['contribute','기여하다','경쟁하다','의존하다','반대하다'],
            ['distinguish','구별하다','결합하다','나열하다','모방하다'],
            ['significant','중요한','일시적인','독립적인','평범한'],
            ['efficient','효율적인','협력적인','창의적인','전통적인'],
            ['accurate','정확한','모호한','우연한','전반적인'],
            ['evidence','증거','가설','결론','의견'],
            ['consequence','결과','원인','의도','절차'],
            ['perspective','관점','편견','주장','신념'],
            ['responsibility','책임','권리','자유','능력'],
            ['variety','다양성','유사성','공통점','가능성']
        ];;}],
[1435,__brScope=>{ __brScope.BR_AIM_HELP=Object.freeze({searchMs:80,freshMs:450,tapMs:220,
            ranged:Object.freeze({cone:12,max:4,gain:.30,tap:35}),
            melee:Object.freeze({cone:25,max:10,gain:.40,tap:50}),
            precision:Object.freeze({cone:8,max:2.5,gain:.25,tap:0}),
            skill:Object.freeze({cone:10,max:3,gain:.30,tap:0})});;}]
];
