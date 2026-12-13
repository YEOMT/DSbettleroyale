import assert from 'node:assert/strict';
import fs from 'node:fs';
import {auditHarness} from '../fidelity-v33-2/harness.mjs';
import {manifest} from '../../packages/content/src/manifest.js';
const dir='artifacts/classroom3632';
fs.mkdirSync(dir,{recursive:true});
const h=await auditHarness({players:1}),{host,room,student}=h;
const file='ocean|바다|숲|들판|호수';
const read=()=>host.evaluate(()=>Object.fromEntries(['mode','team-count','map','quiz-seconds','draw-rule','graphics-preset','match-seconds','question-bank','quiz-file-status','start-quiz'].map(k=>{
 const el=document.getElementById('br-'+k);
 return [k,k==='question-bank'?el.value.split('\n').length:el.value||el.textContent];
})));
async function restored(p){
 await p.reload();await p.waitForFunction(async()=>{window.auditApp=await import('/src/main.js');return auditApp.ui.room&& !auditApp.net.restoring;});
}
const log={};let peerClose=async()=>{};
try{
 const peer=await (await h.browser.newContext()).newPage();
 peerClose=()=>peer.context().close();peer.on('pageerror',err=>h.errors.push(err.message));await peer.route(/dropbox/,r=>r.abort());
 await peer.goto(h.url);await peer.fill('#br-join-code',room.code);await peer.fill('#br-player-name','Learner 2');await peer.click('#br-join-btn');await peer.locator('#br-student-wait').waitFor();
 log.initial=await read();
 await host.selectOption('#br-mode','team-capture');
 await host.selectOption('#br-match-seconds','300');
 for(const [key,value] of Object.entries({mode:'team-elim','team-count':'3',map:'4','quiz-seconds':'90','graphics-preset':'low'})){
  await host.selectOption('#br-'+key,value);
 }
 await host.locator('#br-draw-rule').selectOption({index:1});
 await host.locator('#br-quiz-file').setInputFiles({name:'words.txt',mimeType:'text/plain',buffer:Buffer.from(file)});
 await host.waitForFunction(()=>document.getElementById('br-quiz-file-status').textContent.includes('words.txt'));
 await host.waitForFunction(()=>auditApp.ui.room.config.mapIndex===4);
 log.before=await read();log.config=structuredClone(room.config);
 await host.screenshot({path:dir+'/before.png',fullPage:true});
 await restored(host);
 log.after=await read();log.serverBank=room.quizBank[0][0];
 await host.screenshot({path:dir+'/restored.png',fullPage:true});
 await host.evaluate(()=>{let n=auditApp.net,c=n.command.bind(n);window.sent=[];n.command=(t,p)=>{sent.push([t,Object.keys(p||{})]);return c(t,p);};});
 await host.click('#br-start-quiz');await Promise.all([student,peer].map(p=>p.locator('#br-quiz').waitFor()));
 log.sent=await host.evaluate(()=>sent);log.started=structuredClone(room.config);
 log.students=room.students().map(m=>m.quiz.current.prompt);
 assert.equal(log.initial['question-bank'],50);assert.equal(log.before['start-quiz'],'90초 퀴즈 시작');
 assert.equal(log.serverBank,'ocean');assert.deepEqual(log.students,['ocean','ocean']);
 assert.deepEqual(log.config,log.started);assert.ok(!log.sent.some(([,keys])=>keys.includes('quizText')));
 assert.deepEqual(h.errors,[]);
}finally{console.log(JSON.stringify(log));fs.writeFileSync(dir+'/class.json',JSON.stringify(log,null,2));await peerClose();await h.close();}
