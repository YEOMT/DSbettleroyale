import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parse} from 'yaml';
import {closureBaselines,closureScenarios,stageMetrics,compareReports,performanceStatus} from '../../tools/ci/closure3581-metrics.mjs';
const stats={p95:1,p99:2,count:10,mean:1},screen={draw:{...stats,n:100},gap:stats,heap:100};
const stage=()=>({alive:20,server:{windowMs:1000,cpuMs:{total:50},memory:{rss:100,heapUsed:60,heapTotal:80},
 gc:stats,step:stats,snapshot:stats,gap:stats,send:stats,eventLoop:stats,transport:{bytes:1200},
 queueBytes:0,bufferBytes:0,replacedSnapshots:0,pendingSnapshots:0,machine:{cpuBusyPercent:30}},
 screens:[structuredClone(screen),structuredClone(screen),structuredClone(screen)]});
const report=s=>({rows:[{round:1,mode:'solo',stages:[s]}]});

test('closure compares exact production/main snapshots and all three five-round full-population scenarios',()=>{
 assert.deepEqual(closureBaselines.map(x=>x.sha),['5585c8ca5f262d51e3732fb2115bab6e660fefd5','213d89a5534e2b9b595717d322edd5a45a0c0e20']);
 const workflow=parse(fs.readFileSync('.github/workflows/closure3581.yml','utf8'));
 assert.equal(workflow.permissions.contents,'read');assert.equal(workflow.jobs.triple.strategy['fail-fast'],false);
 assert.deepEqual(workflow.jobs.triple.strategy.matrix.include,closureScenarios.map(({rounds,...s})=>s));
 assert.ok(closureScenarios.every(s=>s.rounds===5));
 assert.equal(workflow.jobs.triple.steps.find(s=>s.env?.POLISH_ROUNDS).env.POLISH_ROUNDS,'5');
});

test('three-surface p99, heap/GC, queue and CPU units preserve measured values and explicit missing input',()=>{
 const metrics=stageMetrics(stage());assert.equal(metrics.cpuMsPerSecond,50);assert.equal(metrics.bytesPerSecond,1200);
 assert.equal(metrics.heapUsed,60);assert.equal(metrics.gcMs,10);assert.equal(metrics.snapshotP99,2);
 assert.equal(metrics.secondStudentGapP99,2);assert.equal(metrics.inputApplyP95,null);
 const s=stage();s.latency={inputApply:{p95:30,p99:60}};assert.equal(stageMetrics(s).inputApplyP99,60);
});

test('missing comparisons and >20% worsening remain PARTIAL; a zero baseline queue cannot hide positive backlog',()=>{
 const before=stage(),after=stage();after.server.cpuMs.total=65;after.server.queueBytes=10;
 const rows=compareReports(report(before),report(after));assert.deepEqual(rows[0].risks,['cpuMsPerSecond','queueBytes']);
 assert.equal(performanceStatus(rows,1),'PARTIAL');
 const same=compareReports(report(before),report(before));assert.equal(performanceStatus(same,1),'PASS');
 assert.equal(performanceStatus(same,9),'PARTIAL');assert.equal(performanceStatus([],9),'NOT_RUN');
 const incomplete=stage();delete incomplete.server.snapshot.p99;
 assert.equal(performanceStatus(compareReports(report(before),report(incomplete)),1),'PARTIAL');
});
