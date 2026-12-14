import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {classroomReport,readClassroom} from '../../tools/performance/classroom-report.mjs';

function fixture(build,n=1){
 const frame={n:200,p50:16.7,p95:20,p99:30,max:40,perMinute:[0,0,0],msPerMinute:0};
 const screen=()=>({frame:{...frame},durationMs:120000,segments:{dense:{frame:{...frame,n:3}}}});
 return {
  build,harnessSha:'same-probe',seed:'fixed',variant:'CLASSROOM_BUNDLE',backend:'canvas',quality:'low',
  rounds:n,players:20,group:'same',browser:'test',status:'PASS',cleanup:'PASS',naturalRounds:n===10?2:0,
  release:{buildId:build,sourceHash:'hash-'+build,contentHash:'shared',engineRevision:'engine',protocolVersion:33},
  environment:{browsers:3,os:'test',cpu:'test',softwareGL:false,cores:2,bundle:true,authority:true},
  contract:{damage:140,victoryMs:3000,field:true},
  rows:Array.from({length:n},(_,index)=>({
   status:'PASS',round:index+1,natural:n===10&&[1,9].includes(index),battleSeconds:120,plan:{seconds:120},
   live:[0,1,2].map(()=>({backend:'canvas',quality:'low',dpr:1,viewport:[1024,768],pixels:[1024,768]})),
   screens:[screen(),screen(),screen()]
  }))
 };
}

test('classroom report keeps attempts separate and never prints raw actions or error reasons',t=>{
 const file='canvas-low-20-same.json';
 const paths=['one/control','one/candidate','two/candidate','bad/candidate'];
 t.mock.method(fs,'readdirSync',()=>paths.map(p=>({name:file,parentPath:'root/'+p+'/artifacts/classroom',isFile:()=>true})));
 t.mock.method(fs,'readFileSync',file=>{
  if(file.includes('bad'))return '{';
  const report=fixture(file.includes('control')?'baseline':'candidate');
  if(file.includes('two'))Object.assign(report,{status:'TIMEOUT',failure:{stage:'battle',reason:'private string',actions:[{name:'private string'}]}});
  return JSON.stringify(report);
 });
 const pairs=readClassroom('root');assert.equal(pairs.length,3);
 const md=classroomReport(pairs);
 assert.match(md,/후보판 TIMEOUT/);assert.match(md,/후보판 INFRA_FAILURE/);
 assert.match(md,/기준판 NOT_RUN/);assert.doesNotMatch(md,/private string/);
});

test('A/B preserves worst student, missing percentiles, tolerance boundary and condition mismatches',()=>{
 const pair={control:fixture('base'),candidate:fixture('candidate')};
 const [host,a,b]=pair.candidate.rows[0].screens;
 host.frame.p99=200;a.frame.p99=33;b.frame.p99=34;
 const md=classroomReport([pair]);
 assert.match(md,/학생 A 전체 p99 .*NO_REGRESSION/);
 assert.match(md,/학생 B 전체 p99 .*REGRESSION/);
 assert.match(md,/학생 A 밀집 p99 .*INCOMPARABLE/);
 assert.match(md,/p99 34 \(1 학생 B\)/);
 pair.candidate.browser='changed';
 assert.match(classroomReport([pair]),/실시간 A\/B INCOMPARABLE/);
});

test('same tab 2→10 warns for steadily increasing sampled rounds even below the ms gate',()=>{
 const candidate=fixture('candidate',10);
 candidate.rows[4].screens[1].frame.p99=31;
 candidate.rows[9].screens[1].frame.p99=32;
 const md=classroomReport([{candidate}]);
 assert.match(md,/학생 A 전체 p99 .*REGRESSION ↑/);
 assert.match(md,/학생 B 전체 p99 .*NO_REGRESSION/);
 candidate.rows[9].status='TIMEOUT';
 assert.match(classroomReport([{candidate}]),/학생 B 전체 p99 .*INCOMPARABLE/);
});
