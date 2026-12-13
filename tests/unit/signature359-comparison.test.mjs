import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {manifest} from '../../packages/content/src/manifest.js';
const upgradeContent=[{...manifest,questions:JSON.parse(fs.readFileSync(new URL('../baseline/content.json',import.meta.url))).questions},manifest];
import {parse} from 'yaml';
import {signatureBaseline,signatureScenarios,signatureOverlays,signatureStageMetrics,compareSignatureReports,performanceStatus,lifecycleSummary} from '../../tools/ci/signature359-metrics.mjs';
import {signatureCohort,verifySignatureBuild,verifySignaturePair,verifySignatureWorkload} from '../../tools/ci/signature359-cohorts.mjs';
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
 assert.equal(workflow.jobs.paired.env.SIGNATURE_PAIR,'history');
 assert.equal(workflow.jobs.upgrade.env.SIGNATURE_PAIR,'upgrade');
 assert.deepEqual(workflow.jobs.upgrade.strategy,workflow.jobs.paired.strategy);
 assert.deepEqual(workflow.jobs.upgrade.steps,workflow.jobs.paired.steps);
 assert.equal(workflow.jobs.upgrade.steps[0].with['persist-credentials'],false);
 assert.match(workflow.jobs.upgrade.steps[0].with.ref,/pull_request.head.sha/);
});

test('two fixed comparison cohorts cannot mix content, protocol, either engine revision or unpaired clients',()=>{
 const head='b'.repeat(40);
 const history=signatureCohort('history',head),upgrade=signatureCohort('upgrade',head);
 assert.equal(history.base.sha,signatureBaseline.sha);
 assert.equal(history.candidate.sha,'85f10af366a547b0c4b4eb1f7c65ade66471a81a');
 assert.equal(upgrade.base.sha,'18e759efdf3e6efb8a6135025f92a81482165011');
 assert.equal(upgrade.candidate.sha,head);
 assert.throws(()=>signatureCohort('latest',head),/INVALID_SIGNATURE_COHORT/);
 assert.throws(()=>signatureCohort('upgrade','main'),/INVALID_SIGNATURE_COHORT/);
 const releases=pair=>pair.revisions.map((engineRevision,i)=>({buildId:'b',sourceHash:'s',engineRevision,contentHash:i?pair.candidateHash??pair.contentHash:pair.contentHash,protocolVersion:33}));
 for(const pair of [history,upgrade]){
  const [a,b]=releases(pair);
  verifySignaturePair(pair,a,b,pair===upgrade?upgradeContent:undefined);
  verifySignatureBuild(a,{...a},'s','test');
  assert.throws(()=>verifySignatureBuild(a,a,'stale','test'),/STALE_BUILD/);
  for(const key of Object.keys(a))assert.throws(()=>verifySignatureBuild(a,{...a,[key]:'changed'},'s','test'),/UNPAIRED_BUILD/);
  for(const key of ['protocolVersion','contentHash','engineRevision']){
   assert.throws(()=>verifySignaturePair(pair,a,{...b,[key]:'changed'}),/GAMEPLAY_FINGERPRINT_CHANGED/);
   assert.throws(()=>verifySignaturePair(pair,{...a,[key]:'changed'},b),/GAMEPLAY_FINGERPRINT_CHANGED/);
   assert.throws(()=>verifySignaturePair(pair,{...a,[key]:'changed'},{...b,[key]:'changed'}));
  }
 }
 assert.throws(()=>verifySignaturePair(history,releases(history)[0],releases(upgrade)[1]),/GAMEPLAY_FINGERPRINT_CHANGED contentHash/);
 const [a,b]=releases(upgrade);
 assert.equal(b.contentHash,'017a809b42a8365b90c6fc9c79f433c5646cf74da8c9acc3299102a6da56cde6');
 assert.throws(()=>verifySignaturePair(upgrade,a,{...b,contentHash:a.contentHash},upgradeContent),/contentHash/);
 assert.throws(()=>verifySignaturePair(upgrade,a,b),/MISSING_MANIFEST/);
 for(const mutate of [row=>row.questions.reverse(),row=>row.roster.reverse(),row=>row.maxLevel++]){
  const changed=structuredClone(manifest);mutate(changed);
  assert.throws(()=>verifySignaturePair(upgrade,a,b,[upgradeContent[0],changed]),/SIGNATURE_CONTENT/);
 }
});

test('same 5 rounds, team modes, late survival stages, quality and ordered augment builds are required',()=>{
 for(const scenario of signatureScenarios){
  const before={...scenario,rows:['solo','team-elim','team-capture','solo','team-capture'].map((mode,i)=>({
   round:i+1,mode,rule:'normal',
   stages:(i===0&&scenario.players===20?[20,6,5,3,2]:[scenario.players]).map(alive=>({alive})),
   growth:{builds:Array.from({length:scenario.players},(_,id)=>({ability:'kit-'+id,choices:5,paths:{quick:3,rapid:2}}))}
  }))};
  verifySignatureWorkload(scenario,before,structuredClone(before));
  const reject=change=>{const after=structuredClone(before);change(after);assert.throws(()=>verifySignatureWorkload(scenario,before,after),/SIGNATURE_/);};
  reject(r=>r.rows.pop());
  reject(r=>r.rows[0].stages.pop());
  reject(r=>r.rows[2].mode='solo');
  reject(r=>r.quality='different');
  reject(r=>r.rows[3].growth.builds.reverse());
  reject(r=>r.rows[3].growth.builds[0].paths.quick=2);
 }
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
