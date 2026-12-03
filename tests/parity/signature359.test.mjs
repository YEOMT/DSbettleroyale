import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {parseManifest} from '../../tools/ci/roster-scope.mjs';
const released='85f10af366a547b0c4b4eb1f7c65ade66471a81a';
const base='b2cc565cb747036c4aae2acd04eeef410cb67642',protectedPaths=['packages','apps/server'];
const git=args=>execFileSync('git',['-c','safe.directory='+process.cwd(),...args],{encoding:'utf8',windowsHide:true,maxBuffer:8e6});
const blob=buffer=>createHash('sha1').update(Buffer.from('blob '+buffer.length+'\0')).update(buffer).digest('hex');

test('released v35.9 visual-only baseline preserves all86 content and every authority/protocol byte from exact v35.8.1',()=>{
 const source=git(['show',released+':packages/content/src/manifest.js']),manifest=parseManifest(source),contentHash=source.match(/contentHash="([^"]+)/)[1];
 const entries=git(['ls-tree','-r','-z',base,'--',...protectedPaths]).split('\0').filter(Boolean).map(line=>{
  const [metadata,file]=line.split('\t'),[mode,type,hash]=metadata.split(' ');assert.equal(type,'blob');return{file,hash,mode};
 });
 assert.ok(entries.length>60,'the pinned source is available and covers the complete authority tree');
 const files=git(['ls-tree','-r','--name-only','-z',released,'--',...protectedPaths]).split('\0').filter(Boolean).sort();
 assert.deepEqual(files,entries.map(entry=>entry.file).sort(),'no authority/content/protocol files added or removed');
 for(const entry of entries){
  assert.ok(fs.existsSync(entry.file),'missing '+entry.file);
  const raw=Buffer.from(git(['show',released+':'+entry.file])),hash=blob(raw);
  // The repository explicitly normalizes these text extensions to LF. This
  // permits a Windows checkout, not any actual source/content difference.
  const normalized=/\.(?:js|mjs|json|md|yml|sh)$/.test(entry.file)?blob(Buffer.from(raw.toString('utf8').replaceAll('\r\n','\n'))):hash;
  assert.ok(hash===entry.hash||normalized===entry.hash,'changed protected source '+entry.file);
 }
 assert.equal(manifest.roster.length,86);
 assert.equal(contentHash,'50bf66b2cf37e2bf137e107715510d4393aa5110f3787a5c0b5162ca09788598');
});
