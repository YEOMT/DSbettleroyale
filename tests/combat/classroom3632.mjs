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
 return [k,k==='question-bank'?(el.value?el.value.split('\n').length:0):el.value||el.textContent];
})));
async function restored(p){
 await p.reload();await p.waitForFunction(async()=>{window.auditApp=await import('/src/main.js');return auditApp.ui.room&& !auditApp.net.restoring;});
}
const log={};
try{
 const peer=await (await h.browser.newContext()).newPage();
 peer.on('pageerror',err=>h.errors.push(err.message));await peer.route(/dropbox/,r=>r.abort());
 await peer.goto(h.url);await peer.fill('#br-join-code',room.code);await peer.fill('#br-player-name','Learner 2');await peer.click('#br-join-btn');await peer.locator('#br-student-wait').waitFor();
 log.initial=await read();
 await host.selectOption('#br-mode','team-capture');
 await host.selectOption('#br-match-seconds','300');
 for(const [key,value] of Object.entries({mode:'team-elim','team-count':'3',map:'4','quiz-seconds':'90','graphics-preset':'low'})){
  await host.selectOption('#br-'+key,value);
 }
 await host.locator('#br-draw-rule').selectOption({index:1});
 const sendFile=text=>host.locator('#br-quiz-file').setInputFiles({name:'words.txt',mimeType:'text/plain',buffer:Buffer.from(text)});
 await host.evaluate(()=>{
  const read=File.prototype.text;
  File.prototype.text=function(){File.prototype.text=read;return new Promise(res=>window.finishRead=()=>res(read.call(this)));};
 });
 await sendFile(file);
 assert.ok(await host.isDisabled('#br-start-quiz'));
 await host.evaluate(()=>{for(let i=0;i<3;i++)document.querySelector('#br-start-quiz').click();finishRead();});
 assert.ok(!room.countdown);
 await host.waitForFunction(()=>document.getElementById('br-quiz-file-status').textContent.includes('words.txt'));
 await host.waitForFunction(()=>auditApp.ui.room.config.mapIndex===4);
 log.before=await read();log.config=structuredClone(room.config);
 await host.screenshot({path:dir+'/before.png',fullPage:true});
 await sendFile('x'.repeat(1001)+'|가|나|다|라');
 await host.waitForFunction(()=>document.querySelector('#br-quiz-file-status').textContent.includes('저장 확인 실패'));
 log.rejected=await host.textContent('#br-quiz-file-status');
 assert.doesNotMatch(log.rejected,/저장 완료/);
 assert.equal(room.quizBank[0][0],'ocean');assert.ok(!room.countdown);
 await sendFile('bad row');
 await host.waitForFunction(()=>document.querySelector('#br-quiz-file-status').textContent.includes('저장하지'));
 assert.equal(room.quizBank[0][0],'ocean');
 await restored(host);
 log.after=await read();log.serverBank=room.quizBank[0][0];
 await host.screenshot({path:dir+'/restored.png',fullPage:true});
 assert.equal(log.after['question-bank'],0);
 for(const k of ['mode','team-count','map','quiz-seconds','draw-rule','graphics-preset','match-seconds'])
  assert.equal(log.after[k],log.before[k],k);
 await host.locator('#br-quiz-file-status').scrollIntoViewIfNeeded();
 await host.screenshot({path:dir+'/bank.png'});
 await host.evaluate(()=>{let n=auditApp.net,c=n.command.bind(n);window.sent=[];n.command=(t,p)=>{sent.push([t,Object.keys(p||{})]);return c(t,p);};});
 await host.click('#br-start-quiz');await host.waitForFunction(()=>!!auditApp.ui.room.countdown);
 const {endsAt,startsAt}=room.countdown;assert.equal(endsAt-startsAt,5000);
 await Promise.all([student,peer].map(p=>p.locator('#br-quiz').waitFor()));
 log.sent=await host.evaluate(()=>sent);log.started=structuredClone(room.config);
 log.students=room.students().map(m=>m.quiz.current.prompt);
 assert.equal(log.initial['question-bank'],50);assert.equal(log.before['start-quiz'],'90초 퀴즈 시작');
 assert.equal(log.serverBank,'ocean');assert.deepEqual(log.students,['ocean','ocean']);
 assert.deepEqual(log.config,log.started);assert.ok(!log.sent.some(([,keys])=>keys.includes('quizText')));
 assert.equal(room.quizEndsAt-endsAt,90000);
 const students=[student,peer],pages=[host,...students],all=fn=>Promise.all(pages.map(fn));
 async function solve(page,score,word){
  await page.locator('#br-quiz-choices button:enabled').first().waitFor();
  const q=await page.textContent('#br-quiz-word');
  const correct=word||manifest.questions.find(row=>row[0]===q)?.[1];
  assert.ok(correct,q);
  await page.locator('#br-quiz-choices').getByText(correct,{exact:true}).click();
  await page.waitForFunction(n=>document.getElementById('br-quiz-score').textContent===String(n),score);
 }
 async function draft(){
  await host.click('#br-skip-to-draft');
  await Promise.all(students.map(p=>p.locator('#br-draft').waitFor()));
 }
 async function fight(){
  await host.click('#br-start-battle');
  await all(p=>p.waitForFunction(async()=>{window.auditApp=await import('/src/main.js');return auditApp.renderer.enabled&&auditApp.timeline.samples.length>0;}));
 }
 async function rematch(){
  await h.command('END');await all(p=>p.locator('#br-results').waitFor());
  for(const p of pages)assert.deepEqual(await p.evaluate(()=>auditApp.ui.room.result.players),room.result.players);
  await host.screenshot({path:dir+'/results-'+room.round+'.png'});
  await host.click('#br-rematch-room');
  await all(p=>p.waitForFunction(()=>auditApp.ui.room.phase==='LOBBY'&&!auditApp.renderer.enabled));
  assert.equal(room.students().length,2);assert.ok(room.students().every(m=>m.connected&&!m.quiz&&!m.draft));
  assert.equal(room.world,null);
 }
 for(const [i,p] of students.entries()){
  assert.equal(await p.textContent('#br-quiz-word'),'ocean');await p.screenshot({path:dir+'/ocean-'+i+'.png'});
  await solve(p,1,'바다');
 }
 await draft();await fight();await rematch();
 assert.equal(room.quizBank[0][0],'ocean');
 await host.click('#br-quiz-default');await host.waitForFunction(()=>document.querySelector('#br-quiz-file-status').textContent.includes('저장 완료'));
 await restored(host);assert.deepEqual(room.quizBank,manifest.questions);
 assert.deepEqual(room.config,log.config);
 await host.selectOption('#br-mode','team-capture');
 await host.selectOption('#br-team-count','2');
 assert.equal(await host.textContent('#br-start-quiz'),'60초 퀴즈 시작');
 assert.ok(await host.isDisabled('#br-quiz-seconds'));
 await host.click('#br-start-quiz');await Promise.all(students.map(p=>p.locator('#br-quiz').waitFor()));
 assert.deepEqual(room.quizBank,manifest.questions);assert.equal(room.config.quizSeconds,60);
 log.defaultPrompts=room.students().map(m=>m.quiz.current.prompt);
 for(const word of log.defaultPrompts)assert.ok(manifest.questions.some(row=>row[0]===word));
 await solve(peer,1);
 for(let i=1;i<=9;i++){
  await solve(student,i);
  assert.equal(await student.textContent('#br-quiz-rerolls'),Math.min(2,Math.floor(i/3))+'/2');
 }
 await student.screenshot({path:dir+'/nine.png'});await draft();
 assert.equal(await student.textContent('#br-reroll-count'),'2/2');
 await student.screenshot({path:dir+'/draft.png'});await student.click('#br-reroll-btn');
 await student.waitForFunction(()=>document.getElementById('br-reroll-count').textContent==='1/2');
 await restored(student);
 await student.locator('#br-draft').waitFor();assert.equal(await student.textContent('#br-reroll-count'),'1/2');
 const first=room.students()[0];log.draft=[first.draft.spent,first.draft.rerolls];assert.deepEqual(log.draft,[1,1]);
 await fight();
 const w=room.world,[a,b]=room.students().map(m=>w.byId.get(m.id));
 a.spawnProtectionUntilFrame=0;a.hp=1;a.takeDamage(5000,b,false,null,{actionKind:'attack'});
 await student.locator('#br-tk-quiz').waitFor();log.respawn=[];
 for(let i=1;i<=3;i++){
  await student.locator('#br-tk-options button:enabled').first().waitFor();
  const question=await student.textContent('#br-tk-word'),row=manifest.questions.find(r=>r[0]===question);
  assert.ok(row,question);log.respawn.push(question);
  await student.locator('#br-tk-options').getByText(row[1],{exact:true}).click();
  await student.waitForFunction(n=>document.getElementById('br-tk-progress').textContent.startsWith(n+' /'),i);
 }
 await student.click('#br-tk-keep');await student.locator('#br-tk-quiz').waitFor({state:'hidden'});assert.ok(a.alive);
 await rematch();await host.screenshot({path:dir+'/rematch.png'});
 await host.selectOption('#br-mode','solo');
 await host.selectOption('#br-quiz-seconds','45');
 assert.equal(await host.textContent('#br-start-quiz'),'45초 퀴즈 시작');
 const editor=host.locator('#br-question-bank');
 await host.locator('details:has(#br-question-bank) summary').click();await editor.fill('형식 오류');
 await host.click('#br-start-quiz');assert.ok(!room.countdown);
 assert.match(await host.innerText('#br-quiz-preview'),/1번째 줄/);
 await editor.fill('둘 더하기 둘|넷|다섯|여섯|셋');
 const epoch=await host.evaluate(()=>{auditApp.net.ws.close();return auditApp.net.scope.connectionEpoch;});
 await host.waitForFunction(e=>auditApp.net.scope.connectionEpoch>e&&!auditApp.net.restoring,epoch);
 assert.match(await editor.inputValue(),/^둘 더하기/);
 await host.click('#br-start-quiz');await student.locator('#br-quiz').waitFor();
 assert.equal(await student.textContent('#br-quiz-word'),'둘 더하기 둘');
 for(let i=1;i<=9;i++){
  await solve(student,i,'넷');
  assert.equal(await student.textContent('#br-quiz-rerolls'),String(Math.floor(i/3)));
 }
 await draft();
 assert.equal(await student.textContent('#br-reroll-count'),'3');
 await student.screenshot({path:dir+'/solo-draft.png'});
 await student.click('#br-reroll-btn');
 await student.waitForFunction(()=>document.getElementById('br-reroll-count').textContent==='2');
 await restored(student);await student.locator('#br-draft').waitFor();
 assert.equal(await student.textContent('#br-reroll-count'),'2');
 log.solo=[first.draft.spent,first.draft.rerolls];assert.deepEqual(log.solo,[1,2]);
 assert.deepEqual(h.errors,[]);log.status='PASS';
}finally{console.log(JSON.stringify(log));fs.writeFileSync(dir+'/class.json',JSON.stringify(log,null,2));await h.close();}
