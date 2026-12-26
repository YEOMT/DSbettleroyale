// This entry point belongs to its own Rollup graph. No connection or live match data.
import {createPractice} from '../../packages/engine/src/practice/index.js';
import {fingerprint} from '../../packages/protocol/src/index.js';

const tick=1000/60;
let arena,generation,paused=true,loop,last,owed=0,inputAt=0,latest,pending=false,drawAt=0,seq=0;
const send=(type,payload={})=>postMessage({type,generation,...payload});
const idle=()=>({move:{x:0,y:0},aim:latest?.aim||{x:1,y:0},skillHeld:false});
function neutral(){
 if(latest?.skillHeld)arena.command({kind:'skill',aim:latest.aim,skillPhase:'CANCEL'});
 latest=idle();arena.input(latest);inputAt=0;
}
function frame(now){
 if(pending||now<drawAt)return;
 const state=arena.view();
 state.snapshotSeq=++seq;
 if(seq>1)delete state.static;
 pending=true;drawAt=Math.max(drawAt+1000/30,now+tick);
 send('view',{state});
}
function advance(){
 const now=performance.now();
 owed=Math.min(5*tick,owed+now-last);last=now;
 if(inputAt&&now-inputAt>=250)neutral();
 while(owed>=tick){
  arena.input(latest);arena.step();owed-=tick;
 }
 frame(now);
}
function pause(value){
 if(paused===value)return;
 paused=value;clearInterval(loop);
 if(paused)neutral();
 else{last=performance.now();owed=0;loop=setInterval(advance,8);}
}
self.onmessage=({data:m})=>{
 if(m.type==='start'&&!arena){
  generation=m.generation;
  for(const field of ['buildId','contentHash','engineRevision','protocolVersion']){
   if(m.version?.[field]!==fingerprint[field])return send('invalid');
  }
  arena=createPractice(m.id,m.mode,crypto.getRandomValues(new Uint32Array(1))[0]||1);
  latest=idle();frame(performance.now());pause(m.paused);
  return;
 }
 if(!arena||m.generation!==generation)return;
 if(m.type==='dispose'){
  clearInterval(loop);arena.dispose();arena=latest=null;
  paused=true;pending=false;drawAt=seq=inputAt=0;
  return;
 }
 if(m.type==='stop'){clearInterval(loop);arena.dispose();arena=null;self.close();return;}
 if(m.type==='pause'){pause(m.value);return;}
 if(m.type==='drawn'){pending=false;return;}
 if(m.type==='control'){
  if(!paused){
   inputAt=performance.now();latest=m.input;
   if(m.action){arena.input(latest);arena.command(m.action);}
  }
  send('consumed');
 }
};
