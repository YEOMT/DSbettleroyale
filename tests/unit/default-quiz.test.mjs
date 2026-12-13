import assert from 'node:assert/strict';
import test from 'node:test';
import {createRuleContext} from '../../packages/engine/src/index.js';
import {manifest} from '../../packages/content/src/manifest.js';
import {initializeQuiz,publicQuiz,answer} from '../../apps/server/src/rooms/quiz.js';

const bank=manifest.questions;
test('50 English prompts have distinct Korean choices and survive teacher TXT import',()=>{
 const r=createRuleContext();
 assert.deepEqual(r.BR_DEFAULT_QUESTIONS,bank);
 assert.equal(bank.length,50);
 assert.equal(new Set(bank.map(row=>row[0].toLowerCase())).size,50);
 const parsed=r.brValidateQuestionText(bank.map(row=>row.join(' | ')).join('\r\n'));
 assert.deepEqual(parsed.errors,[]);
 assert.deepEqual(parsed.questions,bank);
 for(const [prompt,...choices] of bank){
  assert.match(prompt,/^[a-z]+$/);
  assert.equal(choices.length,4);
  assert.equal(new Set(choices.map(r.brNormalizeQuizText)).size,4);
  for(const text of choices)assert.match(text,/^[가-힣]+(?: [가-힣]+)*$/);
 }
});

test('the server scores the full shuffled bank, conceals answers and starts a new cycle',()=>{
 const room={rules:createRuleContext(),matchId:'word-bank',quizBank:bank,quizEndsAt:60000};
 const member={id:'learner'},seen=new Set(),positions=new Set();
 initializeQuiz(room,member);
 for(let i=0;i<50;i++){
  const now=1000*i,{question,score}=publicQuiz(member,now);
  assert.equal(score,i);
  const {id:questionId,attemptId,prompt,answers}=question;
  assert.ok(!seen.has(prompt));
  seen.add(prompt);
  const row=bank.find(q=>q[0]===prompt);
  assert.deepEqual(answers.map(a=>a.text).sort(),row.slice(1).sort());
  for(const a of answers)assert.deepEqual(Object.keys(a).sort(),['id','text']);
  const index=answers.findIndex(a=>a.text===row[1]);
  positions.add(index);
  const command={questionId,attemptId,answerId:answers[index].id};
  assert.equal(answer(room,member,command,now).score,i+1);
  assert.throws(()=>answer(room,member,command,now+320),/STALE_QUESTION/);
 }
 assert.equal(seen.size,50);
 assert.equal(positions.size,4);
 const next=publicQuiz(member,50000);
 assert.equal(next.score,50);
 assert.ok(seen.has(next.question.prompt));
});

test('respawn questions honor both the new default and a custom teacher bank',()=>{
 for(const quizBank of [bank,[['ocean','바다','호수','숲','들판']]]){
  const r=createRuleContext();
  r.session.roomMeta={quizBank};
  const p={tkQuiz:{questionSeq:0,revision:0}},seen=new Set();
  for(let i=0;i<quizBank.length;i++){
   r.brTeamKillNextQuestion(p);
   const {prompt,answers}=p.tkQuiz.question;
   const row=quizBank.find(q=>q[0]===prompt);
   assert.deepEqual(answers.filter(a=>a.correct).map(a=>a.text),[row[1]]);
   seen.add(prompt);
  }
  assert.equal(seen.size,quizBank.length);
 }
});

import {restoreQuizLobby,quizRerolls} from '../../apps/client/src/ui/quiz-lobby.js';
import {Room} from '../../apps/server/src/rooms/room.js';

test('restoring a teacher tab keeps server options and never copies the answer key to students',()=>{
 const room=new Room({config:{maxPlayers:30},tokens:new Map(),now:()=>0},'TEST','Host');
 const student=room.addMember('Student');
 room.configure({mode:'team-elim',teamCount:3,quizSeconds:90,mapIndex:4,quizText:'ocean|바다|호수|산|숲'});
 const elements={},get=id=>elements[id]??={replaceChildren(){}};
 restoreQuizLobby(room.publicState(room.host).config,get);
 assert.equal(get('br-mode').value,'team-elim');
 assert.equal(get('br-team-count').value,'3');
 assert.equal(get('br-quiz-seconds').value,'90');
 assert.equal(get('br-map').value,'4');
 assert.equal(get('br-question-bank').value,'');
 room.configure({...room.config});
 assert.equal(room.quizBank[0][0],'ocean');
 assert.ok(!JSON.stringify(room.publicState(student)).includes('ocean'));
});

test('quiz rerolls match the actual draft awards in solo, elimination and respawn modes',()=>{
 for(const mode of ['solo','team-elim','team-capture','team-respawn']){
  const room=new Room({config:{maxPlayers:30},tokens:new Map(),now:()=>0},'TEST','Host');
  const student=room.addMember('Student');
  room.configure({mode});
  for(const score of [0,2,3,5,6,9,12]){
   room.phase='QUIZ';
   student.quiz={score};
   room.beginDraft();
   const shown=quizRerolls(score,room.config,manifest.respawn.tokenCap);
   assert.equal(Number(shown.split('/')[0]),student.draft.rerolls);
   if(mode==='team-capture'&&score===9)assert.equal(shown,'2/2');
  }
 }
});

import {QuizLobby,remainingRerolls} from '../../apps/client/src/ui/quiz-lobby.js';

test('default, TXT and free edits keep scoring locks, respawn source and unique attempts',()=>{
 const r=createRuleContext();
 for(const quizBank of [bank,[['ocean','바다','숲','들판','호수']],[['둘 더하기 둘','넷','다섯','여섯','셋']]]){
  const room={rules:r,matchId:'locks',quizBank,quizEndsAt:5000},a={id:'a'};
  initializeQuiz(room,a);
  const q=a.quiz.current,submit=correct=>answer(room,a,{questionId:q.id,attemptId:q.attemptId,answerId:q.answers.find(x=>x.correct===correct).id},correct?1500:0);
  assert.equal(submit(false).lockMs,1500);assert.equal(q,a.quiz.current);
  assert.throws(()=>submit(false),/QUIZ_LOCKED/);assert.equal(submit(true).lockMs,320);
  assert.equal(a.quiz.score,1);assert.throws(()=>submit(true),/QUIZ_LOCKED/);
  assert.ok(quizBank.some(row=>row[0]===q.prompt));
  r.session.roomMeta={quizBank};
  const p={tkQuiz:{questionSeq:0,revision:0}};r.brTeamKillNextQuestion(p);
  assert.ok(quizBank.some(row=>row[0]===p.tkQuiz.question.prompt));
 }
 assert.equal(quizRerolls(9,{mode:'team-capture',rerollEvery:5},2),'1/2');
 assert.equal(remainingRerolls(1,{mode:'team-respawn'},2),'1/2');
});

test('teacher bank writes are scoped to room, epoch, match and acknowledged selection',async()=>{
 const nodes={},get=id=>nodes[id]??={replaceChildren(){}},r=createRuleContext();
 const sent=[],scope={roomInstanceId:'one',matchId:'m',connectionEpoch:1};
 const ui={net:{scope,command(type,payload){const p=Promise.withResolvers();sent.push({type,payload,...p});return p.promise;}},
  run:fn=>{ui.done=fn().catch(e=>e.message);},modeControls(){},config:()=>({mode:'solo'}),audio:{prime(){},controller:{ensure(){}}},
  original:{validateQuiz:r.brValidateQuestionText,quizImport(){}},
  room:{id:'one',matchId:'m',config:{mode:'solo'},phase:'LOBBY',players:[{connected:true},{connected:true}],self:{role:'host'}}};
 const lobby=new QuizLobby(ui,get),bank=get('br-question-bank');
 lobby.sync(ui.room,false);lobby.refresh();
 const fresh=bank.value;assert.equal(fresh.split('\n').length,50);
 const custom='ocean|바다|숲|들판|호수';
 bank.value=custom;bank.oninput();lobby.sync(ui.room,true);assert.equal(bank.value,custom);
 get('br-quiz-file-status').textContent='이전 선택 · 저장 완료';
 lobby.submit('start');lobby.submit('start');assert.equal(sent.length,1);
 sent[0].reject(Error('INVALID_QUIZ'));assert.equal(await ui.done,'INVALID_QUIZ');assert.equal(bank.value,custom);
 assert.match(get('br-quiz-file-status').textContent,/저장 확인 실패/);
 assert.doesNotMatch(get('br-quiz-file-status').textContent,/저장 완료/);
 assert.equal(sent.length,1);lobby.submit('default');const old=ui.done;
 ui.net.restoring=true;lobby.disconnected();scope.connectionEpoch++;lobby.sync(ui.room,false);ui.net.restoring=false;
 assert.equal(bank.value,'');lobby.submit('start');assert.ok(!Object.hasOwn(sent[2].payload,'quizText'));
 sent[1].resolve();await old;assert.equal(bank.value,'');
 sent[2].resolve();await Promise.resolve();assert.equal(sent[3].type,'START_QUIZ');sent[3].resolve();await ui.done;
 const slow=Promise.withResolvers();lobby.submit('file',{name:'old.txt',size:20,text:()=>slow.promise});const pending=ui.done;
 ui.room.id=scope.roomInstanceId='two';scope.connectionEpoch=1;lobby.sync(ui.room,false);slow.resolve(custom);await pending;
 assert.equal(sent.length,4);assert.equal(bank.value,fresh);
});
