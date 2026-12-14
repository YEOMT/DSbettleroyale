import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {parse} from 'yaml';
import {manifest} from '../../packages/content/src/manifest.js';
import {classify,changes,outputs} from '../../tools/ci/plan.mjs';
import {selectedScenes} from '../combat/overdrive357-scenes.mjs';
import {selectedSignatureScenes} from '../combat/signature359-scenes.mjs';
import {focused} from '../../tools/ci/focused.mjs';
import {gate,readReceipts} from '../../tools/ci/gate.mjs';
import {buildProof} from '../../tools/ci/proof.mjs';
import {sourceHash} from '../../tools/build-id.mjs';
import {checkStatic} from '../../tools/ci/static.mjs';

const tmp=t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dsbr-coverage-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 return dir;
};
const expected=(p,...ids)=>{
 for(const id of ids)assert.ok(p.focused[id],p.files+' must cover '+id);
};
test('scope retains real functional coverage, including mixed and unknown changes',()=>{
 const md=classify(['docs/testing/coverage-map.md']);
 assert.equal(md.docsOnly,true);assert.deepEqual(md.focused,{});checkStatic(md);
 const css=classify(['apps/client/src/styles.css'],'+button {background:url(https://host/img)}');
 assert.ok(css.layout&&css.combat);expected(css,'lobby');
 const image=classify(['apps/client/src/art/title364.webp']);assert.ok(image.layout);expected(image,'lobby');checkStatic(image);
 const quiz=classify(['apps/client/src/ui/quiz.js']);assert.ok(quiz.combat&&quiz.common);expected(quiz,'lobby');
 const shared=classify(['packages/engine/src/combat/damage.js']);
 assert.ok(shared.load&&shared.combat);expected(shared,'signature-canvas','signature-pixi','tiers-canvas','tiers-pixi','drive-pixi','recovery-pixi');
 const renderer=classify(['apps/client/src/render/renderer.js']);
 expected(renderer,'signature-canvas','signature-pixi','classroom','replay');assert.ok(renderer.layout&&renderer.combat);
 for(const file of ['apps/client/src/input/controls.js','apps/client/src/timeline.js','packages/protocol/src/index.js','apps/server/src/room.js']){
  const p=classify([file]);expected(p,'classroom','replay','recovery-live','controls');assert.ok(p.combat&&p.releaseRecommended);
 }
 const character=classify(['packages/engine/src/abilities/kit.js'],'+ emoji-141');
 assert.deepEqual(character.characters,['emoji-141']);assert.ok(character.combat&&character.roster10);assert.equal(character.rosterSize,manifest.roster.length);
 const workflow=classify(['.github/workflows/ci.yml']);assert.equal(outputs(workflow).releaseops,'true');assert.ok(workflow.common);
 for(const files of [[],['future/new.mjs'],['unknown'],['docs/a.md','unknown.ts'],['.github/workflows/ci.yml','elsewhere/data']]){
  const p=classify(files);assert.ok(p.common&&p.browser&&p.combat);expected(p,'classroom','signature-pixi');
 }
});
test('actual git diff preserves deleted and renamed owners and untracked Unicode paths',t=>{
 const cwd=tmp(t),git=(...args)=>execFileSync('git',args,{cwd,stdio:'pipe'});
 git('init','-q');git('config','user.name','fixture');git('config','user.email','fixture@example.org');
 const write=f=>{fs.mkdirSync(path.dirname(path.join(cwd,f)),{recursive:true});fs.writeFileSync(path.join(cwd,f),'fixture');};
 write('apps/client/src/render/a.js');write('apps/server/src/room.js');
 git('add','.');git('-c','commit.gpgsign=false','commit','-qm','fixture');
 git('mv','apps/client/src/render/a.js','README.md');fs.unlinkSync(path.join(cwd,'apps/server/src/room.js'));write('새 파일.js');
 const paths=changes('HEAD',cwd);assert.ok(paths.includes('새 파일.js'));assert.ok(paths.includes('README.md'));
 expected(classify(paths),'transport','polish-live','signature-pixi','classroom');
});
test('legacy matrices stay available, current suites invoke the real fixtures on the Quick pair',()=>{
 const workflow=name=>parse(fs.readFileSync('.github/workflows/'+name+'.yml','utf8'));
 for(const name of ['signature359','signature359-performance','overdrive355','polish354','recovery356']){
  assert.deepEqual(Object.keys(workflow(name).on),['workflow_dispatch']);
 }
 const ci=workflow('ci');assert.equal(ci.on.pull_request,null);
 assert.ok(ci.jobs['required-checks'].needs.includes('characters')&&ci.jobs['required-checks'].needs.includes('focused'));
 assert.ok(ci.jobs.focused.steps.some(step=>step.run?.includes('tools/ci/focused.mjs')));
 assert.ok(ci.jobs['required-checks'].steps.some(step=>step.run==='node tools/ci/gate.mjs'));
 for(const group of Object.values(focused))for(const {args} of group)assert.ok(fs.existsSync(args[0]),args[0]);
 expected(classify(['packages/engine/src/progression/growth.js']),'recovery-live','drive-live','tiers-canvas','tiers-pixi');
 assert.equal(focused['recovery-live'][0].env.OVERDRIVE357,'1');
 assert.deepEqual(focused.classroom[0].args.slice(1),['canvas','low','20','3','same']);
 assert.deepEqual(focused.replay[0].args.slice(1),['60','canvas','low']);
 for(const renderer of ['canvas','pixi']){
  const commands=focused['signature-'+renderer].map(c=>c.args.join(' '));
  assert.ok(commands.includes('tests/combat/impact364-live.mjs '+renderer+' low'));
  const selected=Object.keys(classify(['apps/client/src/render/renderer.js']).focused).flatMap(id=>focused[id])
   .filter(s=>s.args[1]===renderer);
  const identities=selected.filter(s=>s.args[0].endsWith('/signature359-identity.mjs'));
  assert.deepEqual(identities.flatMap(s=>selectedSignatureScenes(s.args[3])),selectedSignatureScenes('all'));
  const tiers=selected.filter(s=>s.args[0].endsWith('/overdrive357-identity.mjs'));
  assert.deepEqual(tiers.flatMap(s=>selectedScenes(s.env.OVERDRIVE_GROUP)),selectedScenes('all'));
 }
});
test('required-checks never accepts a missing, stale, unselected or partial receipt',()=>{
 const plan={...classify(['apps/client/src/render/renderer.js']),revision:{tested:'test'}};
 const needs={quick:{outputs:outputs(plan),result:'success'},...Object.fromEntries(
  ['targeted','combat','focused','characters','roster10','isolated-release'].map((n,i)=>[n,{result:i<3?'success':'skipped'}]))};
 const proof={revision:plan.revision,hash:'digest'};
 const receipts=Object.fromEntries(Object.keys(plan.focused).map(id=>[id,{id,status:'PASS',sha:'test',buildHash:'digest',
  steps:focused[id].map(s=>({...s,status:'PASS'}))}]));
 const check=(jobs=needs,rows=receipts)=>gate(plan,plan,jobs,rows,proof);
 assert.equal(check().status,'PASS');assert.equal(check().results.roster10.status,'NOT_APPLICABLE');
 assert.throws(()=>gate(null,plan,needs,receipts,proof));assert.throws(()=>gate(plan,{...plan,revision:{}},needs,receipts,proof));
 const invalid={...plan,focused:{other:'new'}};assert.throws(()=>gate(invalid,invalid,needs,{},proof),/UNKNOWN_SUITE/);
 for(const result of [undefined,'failure','skipped','cancelled','timed_out'])assert.equal(check({...needs,combat:{result}}).status,'FAIL');
 assert.equal(check({...needs,quick:{result:'success'}}).status,'FAIL');
 for(const patch of [{sha:'old'},{steps:[]},{status:'CANCELLED'},{buildHash:'other'}])
  assert.equal(check(needs,{...receipts,replay:{...receipts.replay,...patch}}).status,'FAIL');
 assert.equal(check(needs,{}).results.replay.status,'NOT_RUN');
 assert.equal(check(needs,{...receipts,lobby:{}}).status,'FAIL');
});
test('retry receipts keep untouched suites and always take the latest numeric attempt, including failure',t=>{
 const dir=tmp(t);
 const put=(attempt,id,status,stamp=attempt)=>{
  const path=dir+'/receipt-test-'+attempt+'-'+id;
  fs.mkdirSync(path);
  fs.writeFileSync(path+'/'+id+'.json',JSON.stringify({sha:'test',attempt:stamp,id,status}));
 };
 put(1,'replay','PASS');put(1,'tiers-pixi-second','NOT_RUN');
 put(2,'tiers-pixi-second','PASS');
 const retry=readReceipts(dir,'test',2);
 assert.equal(retry.replay.attempt,1);
 assert.equal(retry['tiers-pixi-second'].status,'PASS');
 put(10,'tiers-pixi-second','FAIL');
 assert.equal(readReceipts(dir,'test',10)['tiers-pixi-second'].status,'FAIL');
 assert.throws(()=>readReceipts(dir,'test',2),/INVALID_RECEIPT_PATH/);
 put(11,'replay','PASS',1);
 assert.throws(()=>readReceipts(dir,'test',11),/RECEIPT_MISMATCH/);
});
test('artifact digest binds bytes and rejects a cross-version client even under one build ID',t=>{
 const root=tmp(t),pair={buildId:process.env.GITHUB_SHA||'test',sourceHash:sourceHash()};
 const plan={revision:{tested:pair.buildId}},prev=process.env.GITHUB_SHA;
 process.env.GITHUB_SHA=pair.buildId;
 t.after(()=>{if(prev===undefined)delete process.env.GITHUB_SHA;else process.env.GITHUB_SHA=prev;});
 for(const f of ['client/index.html','client/version.json','server/main.js','release.json']){
  fs.mkdirSync(path.dirname(path.join(root,f)),{recursive:true});fs.writeFileSync(path.join(root,f),JSON.stringify(pair));
 }
 const a=buildProof(plan,root);fs.appendFileSync(path.join(root,'client/index.html'),'!');
 assert.notEqual(buildProof(plan,root).hash,a.hash);
 fs.writeFileSync(path.join(root,'client/version.json'),'{}');assert.throws(()=>buildProof(plan,root),/WRONG_BUILD_PAIR/);
});
