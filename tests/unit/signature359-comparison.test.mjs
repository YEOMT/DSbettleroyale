import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parse} from 'yaml';
import {signatureBaseline,signatureScenarios,signatureOverlays,signatureStageMetrics,compareSignatureReports,performanceStatus,lifecycleSummary} from '../../tools/ci/signature359-metrics.mjs';
const stats={p95:1,p99:2,count:10,mean:1},resources={sprites:2,textures:3,labels:4,poses:1,effects:1,pooledSprites:0,samples:40,pending:0},screen={draw:{...stats,n:100},gap:stats,heap:100,resources};
const stage=()=>({alive:20,server:{windowMs:1000,cpuMs:{total:50},memory:{rss:100,heapUsed:60,heapTotal:80},
 gc:stats,step:stats,snapshot:stats,gap:stats,send:stats,eventLoop:stats,transport:{bytes:1200},queueBytes:0,bufferBytes:0,replacedSnapshots:0,pendingSnapshots:0,machine:{cpuBusyPercent:30}},
 traffic:[{events:2},{events:3}],screens:[structuredClone(screen),structuredClone(screen),structuredClone(screen)]});
const report=s=>({rows:[{round:1,mode:'solo',stages:[s]}]});

test('signature comparison pins exact v35.8.1 and full five-round 20/30-player scenarios',()=>{
 assert.equal(signatureBaseline.sha,'b2cc565cb747036c4aae2acd04eeef410cb67642');
 const workflow=parse(fs.readFileSync('.github/workflows/signature359-performance.yml','utf8'));
 assert.equal(workflow.permissions.contents,'read');assert.equal(workflow.jobs.paired.strategy['fail-fast'],false);
 assert.deepEqual(workflow.jobs.paired.strategy.matrix.include,signatureScenarios.map(({rounds,...row})=>row));
 assert.ok(signatureScenarios.every(row=>row.rounds===5));
 assert.equal(workflow.jobs.paired.steps.find(s=>s.env?.POLISH_ROUNDS).env.POLISH_ROUNDS,'5');
 assert.ok(signatureOverlays.includes('tests/v35-7/scenario.mjs'));
 assert.ok(signatureOverlays.includes('tests/combat/polish354-authority.mjs'));
 assert.ok(signatureOverlays.every(file=>file.startsWith('tests/')&&fs.existsSync(file)));
});

test('event envelopes, three-screen resources and missing observations stay distinct',()=>{
 const metrics=signatureStageMetrics(stage());assert.equal(metrics.eventEnvelopesPerSecond,5);assert.equal(metrics.secondStudent_poses,1);
 assert.equal(metrics.host_textures,3);assert.equal(metrics.snapshotP99,2);
 const missing=stage();delete missing.screens[2].resources;delete missing.traffic;
 assert.equal(signatureStageMetrics(missing).eventEnvelopesPerSecond,null);assert.equal(signatureStageMetrics(missing).secondStudent_poses,null);
 assert.equal(performanceStatus(compareSignatureReports(report(stage()),report(missing)),1),'PARTIAL');
});

test('increased CPU/events/resource counts are risks and cleanup assertions are not inferred from empty reports',()=>{
 const before=stage(),after=stage();after.server.cpuMs.total=70;after.traffic[0].events=10;after.screens[1].resources.pooledSprites=1;
 after.server.send={...stats,p99:3};before.latency={inputApply:stats};after.latency={inputApply:{...stats,p95:2}};
 const rows=compareSignatureReports(report(before),report(after));assert.ok(rows[0].risks.includes('cpuMsPerSecond'));
 assert.ok(rows[0].risks.includes('eventEnvelopesPerSecond'));assert.ok(rows[0].risks.includes('student_pooledSprites'));
 assert.ok(rows[0].risks.includes('sendP99'));assert.ok(rows[0].risks.includes('inputApplyP95'));
 assert.equal(performanceStatus(rows,1),'PARTIAL');assert.equal(performanceStatus([],9),'NOT_RUN');
 assert.equal(performanceStatus(compareSignatureReports(report(before),report(before)),1),'PASS');
 assert.equal(lifecycleSummary(undefined),null);
 const lifecycle=lifecycleSummary({rows:[{round:1,mode:'solo',inputCheck:{clicksPerAction:1},serverClean:{disposed:{world:true}},clean:[{resources:{poses:0},lifetime:{intervals:4},raf:null}]}]});
 assert.equal(lifecycle[0].serverClean.disposed.world,true);assert.equal(lifecycle[0].screens[0].resources.poses,0);
 assert.equal(lifecycle[0].respawn,'NOT_APPLICABLE');
 const interrupted=lifecycleSummary({players:20,rows:[{round:1,mode:'solo'},{round:3,mode:'team-capture'}]});
 assert.equal(interrupted[0].winnerCheck.status,'NOT_RUN');assert.equal(interrupted[1].respawn,'NOT_RUN');
 assert.equal(interrupted[1].screens,null);assert.equal(interrupted[1].results,null);assert.equal(interrupted[1].serverClean,null);
});
