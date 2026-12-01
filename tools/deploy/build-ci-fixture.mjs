// Builds an exact-base local test fixture, NEVER a candidate/release receipt.
// No production secrets, upload, SSH, deployment dispatch or previous-SHA fallback.
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {currentCiFixtureContext} from './ci-fixture.mjs';
import {verifyVariants} from './validation.mjs';
const context=currentCiFixtureContext(),sha=context.sha,root=process.cwd(),dir=path.resolve('artifacts/candidate'),mode=process.argv[2];
if(process.platform!=='linux')throw Error('CI_FIXTURE_REQUIRES_DISPOSABLE_LINUX_RUNNER');
const run=(cmd,args,cwd=root,env={})=>execFileSync(cmd,args,{cwd,env:{...process.env,...env},stdio:'inherit',timeout:180000});
const git=(args,cwd=root)=>execFileSync('git',['-c','safe.directory='+root,...args],{cwd,encoding:'utf8',timeout:30000}).trim();
if(mode==='prepare'){
 const base=path.resolve('artifacts','ci-base-'+sha);
 if(fs.existsSync(base)||fs.existsSync(dir))throw Error('CI_FIXTURE_OUTPUT_ALREADY_EXISTS');
 fs.mkdirSync(path.dirname(base),{recursive:true});
 git(['worktree','add','--detach',base,sha]);
 if(git(['rev-parse','HEAD'],base)!==sha||git(['status','--porcelain'],base))throw Error('CI_FIXTURE_SOURCE_MISMATCH');
 run('npm',['ci','--no-audit','--no-fund'],base,{PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD:'1'});
 run(process.execPath,['tools/build.mjs'],base,{BUILD_ID:sha});
 const release=JSON.parse(fs.readFileSync(base+'/dist/release.json','utf8'));
 if(release.buildId!==sha)throw Error('CI_FIXTURE_BUILD_MISMATCH');
 const targets={
  production:{http:'https://production.invalid',ws:'wss://production.invalid/ws',base:'/',environment:'production'},
  staging:{http:'https://staging.invalid',ws:'wss://staging.invalid/ws',base:'/',environment:'staging'},
  pages:{http:'https://yeomt.github.io/DSbettleroyale/',ws:'wss://production.invalid/ws',base:'/DSbettleroyale/',environment:'production'},
 };
 fs.mkdirSync(dir,{recursive:true});
 for(const [name,c]of Object.entries(targets)){
  run(process.execPath,['tools/build.mjs','--client-only'],base,{BUILD_ID:sha,PAGES_BUILD:name==='pages'?'1':'0',VITE_PUBLIC_WSS_URL:c.ws,VITE_RELEASE_ENV:c.environment});
  const client=JSON.parse(fs.readFileSync(base+'/dist/client/version.json','utf8'));
  for(const key of ['buildId','sourceHash','protocolVersion','contentHash','engineRevision'])if(client[key]!==release[key])throw Error('CI_FIXTURE_PAIR_MISMATCH '+key);
  fs.cpSync(base+'/dist/client',dir+'/'+name+(name==='pages'?'':'/client'),{recursive:true});
  if(name!=='pages'){
   fs.cpSync(base+'/dist/server',dir+'/'+name+'/server',{recursive:true});
   fs.cpSync(base+'/node_modules/ws',dir+'/'+name+'/ws',{recursive:true});
   // The unchanged variant test imports the built server directly. Resolve its
   // external ws from this exact base, not from an unrelated controller install.
   fs.cpSync(base+'/node_modules/ws',dir+'/'+name+'/node_modules/ws',{recursive:true});
   fs.writeFileSync(dir+'/'+name+'/release.json',JSON.stringify(release));
  }
 }
 if(git(['status','--porcelain'],base))throw Error('CI_FIXTURE_SOURCE_CHANGED_DURING_BUILD');
 fs.cpSync(base+'/tools/deploy',dir+'/ops/tools/deploy',{recursive:true});
 for(const pkg of ['ws','playwright','playwright-core'])fs.cpSync(base+'/node_modules/'+pkg,dir+'/ops/node_modules/'+pkg,{recursive:true});
 const tag='dsbr-ci-fixture:'+sha;
 run('docker',['build','--file',base+'/deploy/Runtime.Dockerfile','--tag',tag,dir+'/production']);
 const image=execFileSync('docker',['image','inspect','--format','{{.Id}}',tag],{encoding:'utf8'}).trim();
 run('docker',['save','--output',dir+'/production-image.tar',tag]);
 const m={schema:1,releaseId:sha,sourceSha:sha,sourceDirty:false,sourceTree:git(['rev-parse','HEAD^{tree}'],base),fingerprint:release,targets,images:{production:image},
  status:'CI_FIXTURE_NOT_DEPLOYABLE',ciFixture:{repository:context.repo,runId:context.runId,workflow:'.github/workflows/ci.yml'},
  checks:{status:'NOT_RUN',reason:'Base main CI did not produce a trusted release. This local fixture does not certify that CI.'},fixtureChecks:{status:'PENDING'},checksums:{}};
 fs.writeFileSync(dir+'/manifest.json',JSON.stringify(m,null,2));
 console.log(JSON.stringify({fixtureSha:sha,image,status:m.status,sourceTree:m.sourceTree}));
}else if(mode==='seal'){
 const m=JSON.parse(fs.readFileSync(dir+'/manifest.json','utf8'));
 if(m.releaseId!==sha||m.status!=='CI_FIXTURE_NOT_DEPLOYABLE'||m.ciFixture?.runId!==context.runId||m.ciFixture?.repository!==context.repo||m.checks?.status!=='NOT_RUN')throw Error('CI_FIXTURE_IDENTITY_MISMATCH');
 const rows=JSON.parse(fs.readFileSync('artifacts/variant-smoke.json','utf8'));verifyVariants(m,rows);
 m.fixtureChecks={status:'PASS',variantSmoke:rows};
 function walk(folder){for(const item of fs.readdirSync(folder,{withFileTypes:true})){
  const file=path.join(folder,item.name);if(item.isSymbolicLink())throw Error('CI_FIXTURE_SYMLINK');
  if(item.isDirectory())walk(file);else if(file!==path.join(dir,'manifest.json'))m.checksums[path.relative(dir,file).replaceAll('\\','/')]=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
 }}walk(dir);fs.writeFileSync(dir+'/manifest.json',JSON.stringify(m,null,2));
 console.log('CI_FIXTURE_NOT_DEPLOYABLE: real variants/checksums sealed; full main CI remains NOT_RUN in this fixture.');
}else throw Error('EXPECTED_prepare_seal');
