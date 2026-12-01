import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {spawnSync} from 'node:child_process';import {parse} from 'yaml';
import {ciFixtureContext,inspectCiFixture} from '../../tools/deploy/ci-fixture.mjs';
import {hash,inspectBundle,validateReceipt} from '../../tools/deploy/validation.mjs';
const sha='a'.repeat(40),repo='owner/repo',runId='123';
const env={GITHUB_ACTIONS:'true',GITHUB_RUN_ID:runId,GITHUB_REPOSITORY:repo,FIXTURE_SHA:sha,GITHUB_WORKFLOW_REF:repo+'/.github/workflows/ci.yml@refs/pull/1/merge',GITHUB_EVENT_NAME:'pull_request'};
const event={pull_request:{base:{sha,ref:'main',repo:{full_name:repo}}}};
test('fixture context binds exact base SHA and real CI workflow/event rather than a candidate substitute',()=>{
 assert.deepEqual(ciFixtureContext(env,event),{sha,repo,runId});
 for(const change of [{FIXTURE_SHA:'b'.repeat(40)},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_ACTIONS:'false'},{GITHUB_WORKFLOW_REF:repo+'/.github/workflows/promote.yml@refs/heads/main'},{GITHUB_RUN_ID:'abc'}])assert.throws(()=>ciFixtureContext({...env,...change},event));
 assert.throws(()=>ciFixtureContext(env,{pull_request:{base:{sha,repo:{full_name:'other/repo'}}}}));
 assert.throws(()=>ciFixtureContext(env,{pull_request:{base:{sha,ref:'feature',repo:{full_name:repo}}}}));
 assert.equal(ciFixtureContext({...env,GITHUB_EVENT_NAME:'push'},{before:sha,ref:'refs/heads/main',repository:{full_name:repo}}).sha,sha);
});
test('CI fixture keeps real checksum/variant checks but cannot pass deployment inspection, receipt or sealing',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dsbr-ci-only-')),file=path.join(dir,'manifest.json');
 const m={releaseId:sha,sourceSha:sha,sourceTree:'c'.repeat(40),sourceDirty:false,fingerprint:{buildId:sha},images:{production:'sha256:'+'d'.repeat(64)},
  status:'CI_FIXTURE_NOT_DEPLOYABLE',ciFixture:{repository:repo,runId,workflow:'.github/workflows/ci.yml'},checks:{status:'NOT_RUN'},
  fixtureChecks:{status:'PASS',variantSmoke:['production','staging','pages'].map(name=>({name,status:'PASS',buildId:sha}))},checksums:{'payload.txt':hash('exact')}};
 try{
  fs.writeFileSync(dir+'/payload.txt','exact');const write=x=>fs.writeFileSync(file,JSON.stringify(x));write(m);
  assert.equal(inspectCiFixture(dir,{sha,repo,runId}).manifest.releaseId,sha);
  assert.throws(()=>inspectBundle(dir),/CI_FIXTURE_NOT_DEPLOYABLE/);
  assert.throws(()=>validateReceipt({}, {manifest:m}),/CI_FIXTURE_NOT_DEPLOYABLE/);
  const stripped={...m};delete stripped.ciFixture;delete stripped.status;write(stripped);
  assert.throws(()=>inspectBundle(dir),/CI_FIXTURE_NOT_DEPLOYABLE/,'fixtureChecks cannot be relabelled as release checks');
  delete stripped.fixtureChecks;write(stripped);
  assert.throws(()=>inspectBundle(dir),/INVALID_CANDIDATE/,'removing marker cannot manufacture a passed base CI');
  write({...stripped,checks:{status:'PASS'}});assert.throws(()=>inspectBundle(dir),/MISSING_VARIANT_CHECK/);
  for(const patch of [{checks:{status:'PASS'}},{sourceSha:'b'.repeat(40)},{ciFixture:{...m.ciFixture,runId:'9'}},{fixtureChecks:{status:'PASS',variantSmoke:[]}}]){write({...m,...patch});assert.throws(()=>inspectCiFixture(dir,{sha,repo,runId}));}
  write(m);fs.writeFileSync(dir+'/payload.txt','tampered');assert.throws(()=>inspectCiFixture(dir,{sha,repo,runId}),/ARTIFACT_CHECKSUM/);
  const nested=path.join(dir,'artifacts/candidate');fs.mkdirSync(nested,{recursive:true});fs.writeFileSync(nested+'/manifest.json',JSON.stringify(m));
  const sealed=spawnSync(process.execPath,[path.resolve('tools/deploy/seal-artifact.mjs')],{cwd:dir,encoding:'utf8',windowsHide:true});
  assert.notEqual(sealed.status,0);assert.match(sealed.stderr,/CI_FIXTURE_NOT_DEPLOYABLE/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('CI fallback retains Docker isolation, all variant/lifecycle checks and failure injection without secrets or longer deadline',()=>{
 const job=parse(fs.readFileSync('.github/workflows/ci.yml','utf8')).jobs['isolated-release'];
 assert.equal(job['timeout-minutes'],10);assert.deepEqual(job.permissions,{contents:'read',actions:'read'});assert.doesNotMatch(JSON.stringify(job),/secrets\./);
 for(const script of ['build-ci-fixture.mjs prepare','variants.mjs','build-ci-fixture.mjs seal','isolated.mjs','resume-warning-browser.mjs'])assert.ok(job.steps.some(s=>s.run?.endsWith(script)));
 assert.ok(job.steps.find(s=>s.uses==='actions/download-artifact@v4').if.includes("'candidate'"));
 assert.ok(job.steps.filter(s=>s.run?.endsWith('isolated.mjs')||s.run?.endsWith('resume-warning-browser.mjs')).every(s=>s.env.CI_VALIDATION_FIXTURE&&s.env.FIXTURE_SHA));
 assert.ok(job.steps.every(s=>s.env?.LOCAL_ISOLATED_FIXTURE===undefined));
});
