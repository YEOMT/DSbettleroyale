// Reporting only. Missing observations must never silently become zero/PASS.
export const closureBaselines=Object.freeze([
 {label:'v357',sha:'5585c8ca5f262d51e3732fb2115bab6e660fefd5'},
 {label:'v358',sha:'213d89a5534e2b9b595717d322edd5a45a0c0e20'},
]);
export const closureScenarios=Object.freeze([
 {renderer:'canvas',quality:'low',players:20,rounds:5},
 {renderer:'pixi',quality:'balanced',players:20,rounds:5},
 {renderer:'pixi',quality:'high',players:30,rounds:5},
]);
export function stageMetrics(stage){
 const s=stage.server,number=n=>Number.isFinite(n)?n:null;
 const values={windowMs:s.windowMs,cpuMsPerSecond:s.cpuMs.total*1000/s.windowMs,
  rss:s.memory.rss,heapUsed:s.memory.heapUsed,heapTotal:s.memory.heapTotal,
  gcCount:s.gc.count,gcMs:s.gc.count*s.gc.mean,gcP95:s.gc.p95,gcP99:s.gc.p99,
  stepP95:s.step.p95,stepP99:s.step.p99,snapshotP95:s.snapshot.p95,snapshotP99:s.snapshot.p99,
  snapshotGapP95:s.gap.p95,snapshotGapP99:s.gap.p99,sendP95:s.send.p95,sendP99:s.send.p99,
  eventLoopP95:s.eventLoop.p95,eventLoopP99:s.eventLoop.p99,
  bytesPerSecond:s.transport.bytes*1000/s.windowMs,queueBytes:s.queueBytes,bufferBytes:s.bufferBytes,
  replacedSnapshots:s.replacedSnapshots,pendingSnapshots:s.pendingSnapshots,
  inputApplyP95:stage.latency?.inputApply?.p95,inputApplyP99:stage.latency?.inputApply?.p99,
  machineCpuBusy:s.machine?.cpuBusyPercent};
 for(const [i,label]of ['host','student','secondStudent'].entries()){
  const screen=stage.screens[i];
  for(const p of ['p95','p99']){
   values[label+'Gap'+p.toUpperCase()]=screen?.gap?.[p];
   values[label+'Draw'+p.toUpperCase()]=screen?.draw?.[p];
  }
  values[label+'Frames']=screen?.draw?.n;
  values[label+'Heap']=screen?.heap;
 }
 return Object.fromEntries(Object.entries(values).map(([k,v])=>[k,number(v)]));
}
export const riskMetrics=Object.freeze(['cpuMsPerSecond','rss','heapUsed','gcMs','stepP95','stepP99',
 'snapshotP95','snapshotP99','snapshotGapP95','snapshotGapP99','bytesPerSecond','queueBytes','bufferBytes',
 ...['host','student','secondStudent'].flatMap(s=>['GapP95','GapP99','DrawP95','DrawP99'].map(k=>s+k))]);
export function compareReports(before,after){
 const rows=[];
 for(const ar of before?.rows||[]){const br=after?.rows?.find(r=>r.round===ar.round&&r.mode===ar.mode);if(!br)continue;
  for(const a of ar.stages){const b=br.stages.find(s=>s.alive===a.alive);if(!b)continue;
   const av=stageMetrics(a),bv=stageMetrics(b),ratios=Object.fromEntries(Object.keys(av).map(k=>[k,av[k]===null||bv[k]===null||av[k]===0?null:bv[k]/av[k]]));
   const risks=riskMetrics.filter(k=>av[k]!==null&&bv[k]!==null&&(av[k]===0?bv[k]>0:ratios[k]>1.20));
   rows.push({round:ar.round,mode:ar.mode,alive:a.alive,before:av,after:bv,ratios,risks,
    missing:Object.keys(av).filter(k=>av[k]===null||bv[k]===null),
    note:'window metrics except cumulative inputApply/replacedSnapshots; browser heap may be unavailable; short-window p99 may equal p95'});
  }
 }
 return rows;
}
export function performanceStatus(rows,expected){
 if(!rows.length)return 'NOT_RUN';
 // Browser memory and input diagnostics are optional availability; they remain
 // explicit nulls, not evidence of low memory/latency. Primary evidence must exist.
 const required=['windowMs',...riskMetrics];
 return rows.length!==expected||rows.some(r=>r.risks.length||required.some(k=>r.before[k]===null||r.after[k]===null)||r.before.windowMs<=0||r.after.windowMs<=0)?'PARTIAL':'PASS';
}
