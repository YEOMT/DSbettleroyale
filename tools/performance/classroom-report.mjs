// node tools/performance/classroom-report.mjs <gh run download directory>
// Job directories are part of the pairing key. Never match two unrelated
// runs by scenario alone or select the best of multiple attempts.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

export function readClassroom(root){
 const pairs=new Map();
 for(const item of fs.readdirSync(root,{recursive:true,withFileTypes:true})){
  if(!item.isFile())continue;
  const file=path.join(item.parentPath,item.name);
  const rel=path.relative(root,file).split(path.sep).join('/');
  const match=/^(.*\/)?(candidate|control)\/artifacts\/classroom\/([^/]+\.json)$/.exec(rel);
  if(!match)continue;
  const [,prefix='',arm,name]=match,key=prefix+name;
  if(!pairs.has(key))pairs.set(key,{});
  try{
   const data=JSON.parse(fs.readFileSync(file,'utf8'));
   if(!Array.isArray(data.rows))throw Error('INVALID_ROWS');
   pairs.get(key)[arm]=data;
  }catch{
   pairs.get(key)[arm]={rows:[],status:'INFRA_FAILURE',failure:{code:'UNREADABLE_ARTIFACT'}};
  }
 }
 if(!pairs.size)throw Error('NO_CLASSROOM_ARTIFACTS');
 return [...pairs.keys()].sort().map(key=>pairs.get(key));
}

const roles=['교사','학생 A','학생 B'],finite=Number.isFinite;
const num=x=>finite(x)?Number(x.toFixed(2)):'—';
const mb=x=>finite(x)?num(x/1048576):'—';
const rate=(n,ms)=>finite(n)&&ms>0?num(n*1000/ms):'—';
const join=values=>values.map(x=>x??'—').join(' / ');
const pct=(a,b)=>a>0&&finite(b)?num((b-a)*100/a)+'%':'—';
const quantiles=h=>h?.n?join([h.p50,h.p95,h.p99].map(num))+(h.n<100?' *':''):'—';
function warnings(section){
 const frame=section.frame,input=section.inputDraw,flags=[];
 if(!frame?.n)return '—';
 if(frame.p50>33.4)flags.push('p50');
 if(frame.n>=20&&frame.p95>50)flags.push('p95');
 if(frame.n>=100&&frame.p99>100)flags.push('p99');
 if(input?.n>=20&&input.p95>50)flags.push('입력');
 if(frame.count250)flags.push('UNRESOLVED ×'+frame.count250);
 if(frame.overflow||frame.underflow)flags.push('범위 밖');
 if(section.truncated)flags.push('상세 초과');
 return flags.join(', ')||'—';
}
function clean(x){
 return String(x??'—').replace(/[<>&|\r\n]/g,' ').slice(0,160);
}
function table(lines,heading,rows){
 const row=values=>'| '+values.map(clean).join(' | ')+' |';
 lines.push('',row(heading),row(heading.map(()=>'---')), ...rows.map(row),'');
}
function status(report){
 if(!report)return 'NOT_RUN';
 if(report.status!=='PASS')return report.status==='RUNNING'?'INCOMPLETE':report.status||'UNKNOWN';
 if(report.cleanup!=='PASS'||!report.rounds||report.rows.length!==report.rounds||
  report.rows.some((row,i)=>row.round!==i+1||row.status!=='PASS'||row.screens?.length!==3))return 'INCOMPLETE';
 return 'PASS';
}
function device(screen){
 return [screen?.backend,screen?.quality,screen?.dpr,...screen?.viewport??[],...screen?.pixels??[]];
}
function comparable(a,b){
 if(status(a)!=='PASS'||status(b)!=='PASS')return false;
 const fingerprint=r=>[r.harnessSha,r.variant,r.seed,r.backend,r.quality,r.group,r.players,r.rounds,r.browser,
  r.environment?.os,r.environment?.cpu,r.environment?.cores,r.environment?.softwareGL,r.environment?.browsers,
  r.environment?.bundle,r.environment?.authority,r.release?.protocolVersion,r.release?.contentHash,r.release?.engineRevision,
  r.contract?.damage,r.contract?.victoryMs,r.contract?.field,r.gl??'N/A'];
 const left=fingerprint(a),right=fingerprint(b);
 return !!a.release?.sourceHash&&!!b.release?.sourceHash&&a.build===a.release.buildId&&b.build===b.release.buildId&&
  !!a.build&&!!b.build&&a.build!==b.build&&left.every((v,i)=>v!=null&&v===right[i]);
}
function sameScreen(a,b,index){
 const left=device(a.live?.[index]),right=device(b.live?.[index]);
 return left.length===7&&right.length===7&&left.every((v,i)=>v!=null&&v===right[i])&&
  a.plan?.seconds>0&&a.plan.seconds===b.plan?.seconds&&a.natural===b.natural&&
  !a.screens[index].balancedMs&&!b.screens[index].balancedMs;
}
// Latency tolerances apply to ms only. Per-minute burden, counts and
// bytes must not inherit a 2 ms exemption. Never label a live pair IMPROVED.
function verdict(a,b,kind){
 if(!finite(a)||!finite(b))return 'INCOMPARABLE';
 return b-a>(kind==='ms'?Math.max(a*.1,2):0)?'REGRESSION':'NO_REGRESSION';
}
function comparisons(lines,pair){
 const {control:a,candidate:b}=pair,rows=[];
 function compare(label,prev,next,valid,kind='ms',rising=false){
  const change=finite(prev)&&finite(next)?join([num(next-prev),pct(prev,next)]):'—';
  const decision=!valid?'INCOMPARABLE':rising?'REGRESSION ↑':verdict(prev,next,kind);
  rows.push([label,num(prev),num(next),change,decision]);
 }
 if(comparable(a,b)){
  for(const [i,before] of a.rows.entries()){
   const after=b.rows[i];
   for(const role of [1,2]){
    const x=before.screens[role],y=after.screens[role],ok=sameScreen(before,after,role);
    const label=before.round+'회 '+roles[role]+' ';
    for(const [name,left,right] of [['전체',x,y],['밀집',x.segments?.dense,y.segments?.dense]]){
     compare(label+name+' p99',left?.frame?.p99,right?.frame?.p99,
      ok&&left?.frame?.n>=100&&right?.frame?.n>=100&&!left.frame.overflow&&!right.frame.overflow);
    }
    compare(label+'멈춤 부담',x.frame?.msPerMinute,y.frame?.msPerMinute,ok,'rate');
    compare(label+'입력 p95',x.inputDraw?.p95,y.inputDraw?.p95,ok&&x.inputDraw?.n>=20&&y.inputDraw?.n>=20);
    compare(label+'draw 평균',x.draw?.mean,y.draw?.mean,ok&&x.draw?.n>=100&&y.draw?.n>=100);
   }
  }
 }
 if(rows.length){
  lines.push('### 같은 실행 환경의 실시간 A/B');
  table(lines,['항목','기준판','후보판','변화량 / 비율','판정'],rows);
 }else lines.push('실시간 A/B INCOMPARABLE. 짝이 없거나 실행 상태·환경·계약·빌드 식별 조건이 맞지 않습니다.','');

 for(const [label,r] of [['기준판',a],['후보판',b]]){
  if(r?.group!=='same'||r.rounds!==10)continue;
  const rounds=[1,2,5,10].map(n=>r.rows.find(row=>row.round===n));
  const ok=status(r)==='PASS'&&rounds.every(row=>row?.plan?.seconds>=120&&(row.natural||row.battleSeconds>=120))
   &&r.naturalRounds>=2;
  const trends=[];
  function trend(name,pick,valid,kind='ms'){
   const values=rounds.map(row=>row?pick(row):null),[,base,mid,end]=values;
   const rising=finite(mid)&&base<mid&&mid<end;
   const decision=!ok||!valid?'INCOMPARABLE':rising?'REGRESSION ↑':verdict(base,end,kind);
   trends.push([name,...values.map(num),pct(base,end),decision]);
  }
  for(const role of [1,2]){
   const screen=row=>row.screens?.[role],label=roles[role]+' ';
   const equal=ok&&sameScreen(rounds[1],rounds[3],role);
   for(const section of ['전체','dense','sustain']){
    const gap=row=>(section==='전체'?screen(row):screen(row)?.segments?.[section])?.frame;
    trend(label+section+' p99',row=>gap(row)?.p99,equal&&rounds.slice(1).every(row=>gap(row)?.n>=100&&!gap(row).overflow));
   }
   trend(label+'입력 p95',row=>screen(row)?.inputDraw?.p95,equal&&rounds.slice(1).every(row=>screen(row)?.inputDraw?.n>=20));
   trend(label+'멈춤 부담',row=>screen(row)?.frame?.msPerMinute,equal,'rate');
   trend(label+'정리 후 JS heap MiB',row=>mb(row.clean?.[role]?.heap),equal,'bytes');
   trend(label+'정리 후 listener',row=>row.clean?.[role]?.raf?.listeners,equal,'count');
  }
  trend('서버 RSS MiB',row=>mb(row.metrics?.memory?.rss),true,'bytes');
  trend('서버 heap MiB',row=>mb(row.metrics?.memory?.heapUsed),true,'bytes');
  lines.push('### '+label+' 동일 방 추세','');
  table(lines,['항목','1회','2회','5회','10회','2→10','추세 경고'],trends);
 }
}

function details(lines,r,label){
 lines.push('### '+label+' '+status(r),'');
 if(!r)return;
 const env=r.environment||{},release=r.release||{};
 const meta=[
  ['실행',join([r.version,r.build,r.variant])],
  ['소스 / 콘텐츠 hash',join([release.sourceHash,release.contentHash])],
  ['하네스 / 시드',join([r.harnessSha,r.seed])],
  ['환경',join([env.os,env.cpu,env.cores,r.browser,r.gl,env.softwareGL==null?null:env.softwareGL?'software GL':'기본 GL'])],
  ['브라우저 / 참가자 / WS',join([env.browsers,r.players,env.ws])],
  ['조건',r.scenario],['완료 / 계획 / 자연 종료 / 총 전투 초',join([r.rows.filter(x=>x.status==='PASS').length,r.rounds,r.naturalRounds,num(r.battleSeconds)])],
  ['종료 정리',r.cleanup]
 ];
 if(status(r)!=='PASS')meta.push(['마지막 단계 / 실패 코드',join([r.failure?.stage??r.current?.stage,r.failure?.code])]);
 table(lines,['기록','값'],meta);
 const server=[],samples=[],resources=[],network=[],inputs=[],worst=new Map();
 for(const row of r.rows){
  const m=row.metrics,mem=m?.memory;
  const rolling=h=>h?.count?join([num(h.p95),num(h.p99)]):'—';
  server.push([row.round,row.status,row.natural==null?null:row.natural?'자연':'fixture',num(row.battleSeconds),
   rate(row.cpuMs,row.elapsedMs),join([mb(mem?.rss),mb(mem?.heapUsed)]),rate(row.bytes,row.elapsedMs),
   rolling(m?.stepCpu),rolling(m?.snapshotCpu),rolling(m?.snapshotGap),m?.overloads,m?.bufferHighWatermark]);
  const screens=row.screens??(row===r.rows.at(-1)?r.failure?.screens:null);
  if(!screens)continue;
  for(const [i,s] of screens.entries()){
   const id=row.round+' '+roles[i],live=row.live?.[i],end=row.clean?.[i],field=live?.field,loop=end?.raf;
   resources.push([id,join(device(live)),join([s.high?.fieldBytes,field?.tiles,field?.stamps,field?.builds]),
    join([s.high?.bytes,s.high?.pending,s.high?.inputs,s.high?.history,s.high?.fx]),
    join([mb(live?.heap),mb(end?.heap)]),join([loop?.raf,loop?.intervals,loop?.timeouts,loop?.listeners]),
    join([end?.sprites,end?.textures,end?.labels,end?.snapshots,end?.poses,end?.seen,end?.pending])]);
   network.push([id,quantiles(s.arrivals),quantiles(s.sourceGap),quantiles(s.age),num(s.rtt),quantiles(s.correction),
    join([s.corrections,s.warps]),s.long?.n??'UNAVAILABLE',s.hidden,s.lost,
    s.close?.map(([code,cause])=>code+' '+cause).join(', ')||'—',s.restores?.map(num).join(', ')||'—']);
   if(i)inputs.push([id,quantiles(s.inputQueue),quantiles(s.inputDraw),s.inputDraw?.n,
    ...['moveStart','moveStop','moveReverse','aim','attack','skill'].map(k=>quantiles(s.inputs?.[k])),
    join([s.coalesced,s.unmatched,s.unavailableInput])]);
   for(const [scene,part] of [['전체',s],...Object.entries(s.segments??{})]){
    const f=part.frame;
    samples.push([id,scene,num(part.durationMs/1000),f?.n,quantiles(f),quantiles(part.opportunity),
     part.inputDraw?.n,quantiles(part.inputDraw),quantiles(part.confirmedDraw),part.confirmedSupplemental?.n,
     join([num(part.timeline?.mean),num(part.draw?.mean),num(part.ui?.mean)]),
     f?.perMinute?.map(num).join(' / ')??'—',num(f?.msPerMinute),num(f?.max),num(part.balancedMs),i?warnings(part):'—']);
    if(i&&scene==='전체'){
     for(const [key,value] of [['p99',f?.p99],['입력 p95',part.inputDraw?.p95],['멈춤 부담',f?.msPerMinute],['최대 gap',f?.max]]){
      if(finite(value)&&(!worst.has(key)||worst.get(key).value<value))worst.set(key,{id,value});
     }
    }
   }
  }
 }
 lines.push('학생별 최악 관측값은 '+([...worst].map(([k,v])=>k+' '+num(v.value)+' ('+v.id+')').join(', ')||'미측정')+'.','');
 table(lines,['회','기능','종료','초','CPU ms/s','RSS / heap MiB','B/s','step 95/99','snapshot 95/99','수신 전 생성 간격 95/99','과부하','송신 최대 B'],server);
 lines.push('<details><summary>화면별 전체 경기와 구간별 측정치</summary>','');
 table(lines,['회 / 화면','구간','초','정규 n','draw gap','rAF','입력 n','입력 반응','확정 타격','보조 타격 n','평균 timeline / draw / HUD','분당 100 / 250 / 500','부담','최대','자동 조정 ms','학생 경고'],samples);
 table(lines,['회 / 학생','입력 대기','반응','반응 n','시작','정지','반전','조준','평타','스킬','합쳐짐 / 미관측 / 시계 미지원'],inputs);
 table(lines,['회 / 화면','도착','원본 tick 간격','보정된 age','RTT','보정 거리','보정 / 워프','긴 작업','숨김','GL 손실','종료','복구 ms'],network);
 table(lines,['회 / 화면','backend / 품질 / DPR / 화면 W H / 내부 W H','field 최대 B / tile / stamp / 누적 생성','대기 최대 B / 명령 / 입력 / 예측 / FX','전투 / 정리 후 JS MiB','정리 후 rAF / interval / timeout / listener','정리 후 sprite / texture / label / snapshot / pose / seen / pending'],resources);
 lines.push('</details>','');
}

export function classroomReport(pairs){
 const lines=['# 교실 실시간 경기 계측','','학생 A·B와 교사 탭을 분리했다. 고정 장면의 3쌍 개선 판정과 CI 소요 시간은 별도 자료다. 실기기·학교망 인증은 NOT_RUN이다.','',
  '- 학생 경고는 정규 draw p50/95/99 33.4/50/100ms, 입력 반응 p95 50ms 초과와 250ms 이상 지연이다. 경고가 없어도 표본이 부족하면 성능을 확정하지 않는다.',
  '- 단위는 ms이며 세 값은 p50 / p95 / p99다. *는 100개 미만의 참고 표본이며 —는 자료 없음이다. p95 비교는 최소 20개, p99는 최소 100개가 필요하다.',
  '- 정규 rAF 경로의 draw 시작 간격을 사용한다. 보조 draw는 제출 횟수에서 분리하고 입력 및 확정 반응 시간에 포함한다. 브라우저 제출 완료와 액정 표시 시점은 다르다.',
  '- 전체 온라인 히스토그램은 최근접 순위로 200ms까지 0.1ms, 이후 1초까지 1ms 간격이다. 범위 밖 분위수는 경계로 제한되며 최대값과 누계는 보존된다.',
  '- 100ms 초과분의 합을 활성 분으로 나눈 값이 멈춤 부담이다. 100 / 250 / 500은 해당 기준 이상 간격의 분당 횟수다. 원인 불명은 UNRESOLVED로 보존한다.',
  '- 시간 회귀는 max(10%, 2ms) 초과, 부담·횟수·메모리는 증가 자체를 조사 대상으로 본다. ↑는 2·5·10회 연속 증가 경고다. 메모리 증가는 누수 확정을 뜻하지 않는다.',
  '- 서버 CPU·전송량은 회차 전체의 초당 값이다. 서버 단계 95/99는 해당 시점 최근 최대 4096개 표본이며 클라이언트의 전체 회차 누계와 구분한다.',''];
 for(const [i,pair] of pairs.entries()){
  const r=pair.candidate??pair.control;
  lines.push('## '+(i+1)+'. '+clean(join([r.backend,r.quality,r.players,r.group])),'');
  comparisons(lines,pair);
  details(lines,pair.control,'기준판');details(lines,pair.candidate,'후보판');
 }
 return lines.join('\n');
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(!process.argv[2])throw Error('Usage: node tools/performance/classroom-report.mjs <download-root>');
 process.stdout.write(classroomReport(readClassroom(process.argv[2])));
}
