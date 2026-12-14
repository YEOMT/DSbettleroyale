import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeQuiz,publicQuiz,answer} from '../../apps/server/src/rooms/quiz.js';
import {createRuleContext} from '../../packages/engine/src/index.js';
import {manifest} from '../../packages/content/src/manifest.js';

function submit(room,p,now,correct){
 const q=p.quiz.current;
 const data={questionId:q.id,attemptId:q.attemptId,answerId:q.answers.find(a=>a.correct===correct).id};
 assert.equal(answer(room,p,data,now).correct,correct);
 return data;
}
for(const size of [1,2,50])test('shared classroom rounds and late arrivals with '+size+' questions',()=>{
 const room={rules:createRuleContext(),quizEndsAt:90000,quizBank:manifest.questions.slice(0,size)};
 const a={id:'first'},b={id:'late'},positions=new Set();
 let stale,prior;
 for(let round=0;round<5;round++){
  room.matchId='quiz-'+round;initializeQuiz(room,a);
  if(stale)assert.throws(()=>answer(room,a,stale,0),/STALE/);
  const initial=publicQuiz(a,0).question;
  if(size>1)assert.notEqual(initial.prompt,prior);
  prior=initial.prompt;
  submit(room,a,0,false);
  assert.deepEqual(publicQuiz(a,400).question,initial);
  assert.equal(publicQuiz(a,400).lockRemainingMs,1100);
  const order=[];
  for(let i=0;i<size*2;i++){
   const q=a.quiz.current;
   order.push([q.prompt,q.answers.findIndex(x=>x.correct)]);
   stale=submit(room,a,1500+i*350,true);
  }
  assert.equal(new Set(order.slice(0,size).map(q=>q[0])).size,size);
  if(size>1)assert.notEqual(order[0][0],order[size][0]);
  initializeQuiz(room,b);
  for(const [i,[prompt,index]] of order.entries()){
   const q=b.quiz.current;assert.equal(q.prompt,prompt);
   positions.add(index+':'+q.answers.findIndex(x=>x.correct));
   submit(room,b,1500+i*350,true);
  }
  assert.equal(a.quiz.score,b.quiz.score);
 }
 if(size===50)assert.equal(positions.size,16);
});
