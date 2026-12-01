// Explicitly non-deployable test input. Never accepted by production inspectors.
import fs from 'node:fs';
import {inspectBundle,inspectBundleContents,verifyVariants} from './validation.mjs';
export function ciFixtureContext(env,event){
 const sha=env.FIXTURE_SHA,repo=env.GITHUB_REPOSITORY;
 if(env.GITHUB_ACTIONS!=='true'||!repo||!/^\d+$/.test(env.GITHUB_RUN_ID||'')||
  !/^[a-f0-9]{40}$/.test(sha||'')||!env.GITHUB_WORKFLOW_REF?.startsWith(repo+'/.github/workflows/ci.yml@'))throw Error('CI_FIXTURE_CONTEXT_REQUIRED');
 const expected=env.GITHUB_EVENT_NAME==='pull_request'&&event.pull_request?.base?.ref==='main'&&event.pull_request?.base?.repo?.full_name===repo?event.pull_request.base.sha:
  env.GITHUB_EVENT_NAME==='push'&&event.ref==='refs/heads/main'&&event.repository?.full_name===repo?event.before:null;
 if(expected!==sha)throw Error('CI_FIXTURE_BASE_SHA_MISMATCH');
 return {sha,repo,runId:env.GITHUB_RUN_ID};
}
export function currentCiFixtureContext(){return ciFixtureContext(process.env,JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8')));}
export function inspectCiFixture(dir,context){
 const result=inspectBundleContents(dir),m=result.manifest;
 if(m.status!=='CI_FIXTURE_NOT_DEPLOYABLE'||m.checks?.status!=='NOT_RUN'||m.releaseId!==context.sha||
  m.ciFixture?.repository!==context.repo||m.ciFixture?.runId!==context.runId||m.ciFixture?.workflow!=='.github/workflows/ci.yml'||
  m.fixtureChecks?.status!=='PASS'||!/^([a-f0-9]{40})$/.test(m.sourceTree||''))throw Error('INVALID_CI_FIXTURE');
 verifyVariants(m,m.fixtureChecks.variantSmoke);return result;
}
export function inspectIsolatedInput(dir){
 if(process.env.CI_VALIDATION_FIXTURE==='1'){
  if(process.env.LOCAL_ISOLATED_FIXTURE==='1')throw Error('CI_FIXTURE_REQUIRES_DOCKER');
  return inspectCiFixture(dir,currentCiFixtureContext());
 }
 return inspectBundle(dir);
}
