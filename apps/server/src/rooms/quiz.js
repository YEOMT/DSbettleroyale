import {randomUUID} from 'node:crypto';
// Only the server holds the deck. A cycle is created once, on demand, even
// when a faster learner is already on the next lap as another joins.
function order(room,cycle){
 const r=room.rules;
 if(room.deck?.matchId!==room.matchId){
  room.deck={matchId:room.matchId,bank:room.quizBank.map(r.brPrepareQuizQuestion).filter(Boolean),orders:[]};
 }
 const {bank,orders}=room.deck;
 if(orders[cycle])return orders[cycle];
 if(bank.length===1){room.previousQuizFirst=bank[0].prompt;return bank;}
 const rnd=r.brHashRandom(room.matchId+'|questions|'+cycle);
 const list=r.brShuffle(bank,rnd);
 const prior=cycle?orders[cycle-1][0].prompt:room.previousQuizFirst;
 if(prior&&r.brNormalizeQuizText(list[0].prompt)===r.brNormalizeQuizText(prior)){
  const i=list.findIndex(q=>r.brNormalizeQuizText(q.prompt)!==r.brNormalizeQuizText(prior));
  if(i>0)[list[0],list[i]]=[list[i],list[0]];
 }
 if(!cycle)room.previousQuizFirst=list[0].prompt;
 orders.push(list);
 return list;
}
export function initializeQuiz(room,member){
 member.quiz={score:0,index:0,cycle:0,attempt:0,lockUntil:0};
 nextQuestion(room,member);
}
export function nextQuestion(room,member){
 const q=member.quiz;
 if(q.index&&q.index===room.deck.bank.length){q.cycle++;q.index=0;}
 const source=order(room,q.cycle)[q.index++];
 const rnd=room.rules.brHashRandom([room.matchId,'options',member.id,q.attempt].join('|'));
 q.current={id:randomUUID(),attemptId:randomUUID(),prompt:source.prompt,answers:room.rules.brShuffle(source.answers,rnd).map(a=>({id:randomUUID(),text:a.text,correct:a.isCorrect}))};
 q.attempt++;
}
export function publicQuiz(member,now){const q=member.quiz;if(!q)return null;return {score:q.score,attempt:q.attempt,lockRemainingMs:Math.max(0,q.lockUntil-now),question:q.current?{id:q.current.id,attemptId:q.current.attemptId,prompt:q.current.prompt,answers:q.current.answers.map(({id,text})=>({id,text}))}:null};}
export function answer(room,member,p,now){
 const q=member.quiz;if(!q||now>=room.quizEndsAt)throw Error('QUIZ_CLOSED');
 if(now<q.lockUntil)throw Error('QUIZ_LOCKED');
 if(q.current.id!==p.questionId||q.current.attemptId!==p.attemptId)throw Error('STALE_QUESTION');
 const choice=q.current.answers.find(a=>a.id===p.answerId);if(!choice)throw Error('INVALID_ANSWER');
 if(choice.correct){q.score++;q.lockUntil=now+320;nextQuestion(room,member);}else q.lockUntil=now+1500;
 return {accepted:true,correct:choice.correct,score:q.score,lockMs:choice.correct?320:1500};
}
