import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {isDeepStrictEqual} from 'node:util';
import {fileURLToPath} from 'node:url';
import {sourceHash} from '../build-id.mjs';

const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const sha=value=>createHash('sha256').update(value).digest('hex');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
export function revision(base){
 const tested=git('rev-parse','HEAD'),head=process.env.PR_HEAD||tested;
 if(process.env.GITHUB_SHA&&tested!==process.env.GITHUB_SHA)throw Error('CHECKOUT_MISMATCH');
 const hashTree=(...paths)=>sha(git('ls-tree','HEAD','--',...paths));
 return {base:git('rev-parse',base),head,tested,tree:git('rev-parse','HEAD^{tree}'),
  runtime:hashTree('apps','packages','package.json','package-lock.json','tools/build.mjs','tools/build-id.mjs','.nvmrc'),
  harness:hashTree('tests','tools','.github/workflows')};
}

export function buildProof(plan,root='dist'){
 const release=read(root+'/release.json');
 if(process.env.PAGES_BUILD==='1'||plan.docsOnly||plan.revision.tested!==process.env.GITHUB_SHA||
    release.buildId!==plan.revision.tested||release.sourceHash!==sourceHash()||
    !isDeepStrictEqual(read(root+'/client/version.json'),release)||
    !fs.existsSync(root+'/server/main.js')||!fs.existsSync(root+'/client/index.html'))throw Error('WRONG_BUILD_PAIR');
 return {variant:'ci-same-origin',buildId:release.buildId,revision:plan.revision,
  hash:directoryHash(root)};
}
export function directoryHash(root){
 const files=fs.readdirSync(root,{recursive:true}).filter(f=>fs.statSync(root+'/'+f).isFile())
  .map(f=>f.replaceAll('\\','/')).sort();
 return sha(JSON.stringify(files.map(f=>[f,sha(fs.readFileSync(root+'/'+f))])));
}
export function verifyBuild(plan){
 const proof=read('artifacts/build-proof.json');
 if(!isDeepStrictEqual(proof,buildProof(plan)))throw Error('BUILD_DIGEST_MISMATCH');
 return proof;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const plan=read('artifacts/check-plan.json');
 if(process.argv[2]==='issue')fs.writeFileSync('artifacts/build-proof.json',JSON.stringify(buildProof(plan),null,2));
 else if(process.argv[2]==='check')console.log(verifyBuild(plan));
 else throw Error('INVALID_PROOF_COMMAND');
}
