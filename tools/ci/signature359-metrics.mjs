// Reporting only: one fixed baseline/candidate attempt, no speed assertions.
import {stageMetrics,compareReports,performanceStatus as corePerformanceStatus} from './closure3581-metrics.mjs';
export const signatureBaseline=Object.freeze({label:'v3581',sha:'b2cc565cb747036c4aae2acd04eeef410cb67642'});
export const signatureScenarios=Object.freeze([
 {renderer:'canvas',quality:'low',players:20,rounds:5},
 {renderer:'pixi',quality:'balanced',players:20,rounds:5},
 {renderer:'pixi',quality:'high',players:30,rounds:5},
]);
export const signatureOverlays=Object.freeze([
 'tests/combat/recovery356-live.mjs','tests/combat/recovery356-browser-meter.mjs',
 'tests/combat/recovery357-probe.mjs','tests/combat/transport-probe.mjs','tests/combat/delivery-probe.mjs',
 'tests/combat/recovery356-profiler.mjs','tests/v35-7/scenario.mjs','tests/combat/polish354-authority.mjs',
 'tests/combat/input-window-probe.mjs',
]);
const measuredResources=['sprites','textures','labels','poses','effects','pooledSprites','samples','pending'];
const signatureMetrics=['eventEnvelopesPerSecond',...['host','student','secondStudent'].flatMap(role=>measuredResources.map(key=>role+'_'+key))];
const extraRiskMetrics=['gcP95','gcP99','sendP95','sendP99','eventLoopP95','eventLoopP99','inputApplyP95','inputApplyP99',...signatureMetrics];
export function signatureStageMetrics(stage){
 const out=stageMetrics(stage),seconds=stage.server.windowMs/1000;
 const finite=values=>values.every(Number.isFinite)?values.reduce((sum,n)=>sum+n,0):null;
 const events=Array.isArray(stage.traffic)?finite(stage.traffic.map(t=>t.events)):null;
 // The existing fixture counts EVENT/EVENT_BATCH envelopes per recipient.
 // A batch can contain many events; this is neither event count nor unique hits.
 out.eventEnvelopesPerSecond=events!==null&&seconds>0?events/seconds:null;
 for(const [i,role]of ['host','student','secondStudent'].entries()){
  const resources=stage.screens[i]?.resources;
  for(const key of measuredResources)out[role+'_'+key]=Number.isFinite(resources?.[key])?resources[key]:null;
 }
 return out;
}
export function compareSignatureReports(before,after){
 const rows=compareReports(before,after);
 for(const row of rows){
  const stage=(report)=>report.rows.find(r=>r.round===row.round&&r.mode===row.mode).stages.find(s=>s.alive===row.alive);
  row.before=signatureStageMetrics(stage(before));row.after=signatureStageMetrics(stage(after));
  for(const key of Object.keys(row.before))row.ratios[key]=row.before[key]===null||row.after[key]===null||row.before[key]===0?null:row.after[key]/row.before[key];
  row.risks.push(...extraRiskMetrics.filter(key=>row.before[key]!==null&&row.after[key]!==null&&(row.before[key]===0?row.after[key]>0:row.ratios[key]>1.20)));
  row.missing=Object.keys(row.before).filter(k=>row.before[k]===null||row.after[k]===null);
  row.note+='; EVENT/EVENT_BATCH envelopes count recipients, not individual combat events; resource counts are window-end snapshots, not allocation rates';
 }
 return rows;
}
export function performanceStatus(rows,expected){
 const status=corePerformanceStatus(rows,expected);
 return status==='PASS'&&rows.some(row=>signatureMetrics.some(key=>row.before[key]===null||row.after[key]===null))?'PARTIAL':status;
}
export function lifecycleSummary(report){
 if(!report)return null;
 return report.rows.map(row=>({round:row.round,mode:row.mode,inputCheck:row.inputCheck??{status:'NOT_RUN'},respawn:row.respawn??(row.mode==='team-capture'?'NOT_RUN':'NOT_APPLICABLE'),
  winnerCheck:row.winnerCheck??{status:row.mode==='solo'&&report.players<=20?'NOT_RUN':'NOT_APPLICABLE'},results:row.results??null,serverClean:row.serverClean??null,
  screens:row.clean?.map(screen=>({connected:screen.connected,phase:screen.phase,resources:screen.resources,lifetime:screen.lifetime,raf:screen.raf}))??null,
  growth:row.growth?.builds?.map(build=>({ability:build.ability,choices:build.choices,paths:build.paths}))??null,
 }));
}
