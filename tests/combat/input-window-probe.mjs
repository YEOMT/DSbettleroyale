// Private fixture observation only; never imported by production. Keep the
// original cumulative metric intact and add independently reset live windows.
import {Samples} from '../../apps/server/src/diagnostics/metrics.js';
export function inputWindowProbe(app,now=()=>performance.now()){
 let samples=new Samples(),stalls=[],suspendedAt=null,lastPause=null;
 for(const key of ['suspend','resume']){
  const original=app.simulation[key];app.simulation[key]=function(...args){
   const at=now();if(key==='suspend')suspendedAt=at;
   else if(suspendedAt!=null){lastPause={start:suspendedAt,end:at};suspendedAt=null;}
   return original.apply(this,args);
  };
 }
 const metric=app.metrics.inputApply,add=metric.add.bind(metric);
 metric.add=value=>{
  add(value);samples.add(value);
  if(value<100)return;
  const appliedAt=now(),receivedAt=appliedAt-value;
  stalls.push({ms:value,receivedAt,appliedAt,fixturePause:lastPause&&receivedAt<lastPause.end&&appliedAt>=lastPause.start?lastPause:null});
  if(stalls.length>64)stalls.shift();
 };
 return ()=>{const result={...samples.report(),stalls,scope:'since previous private window sample; cumulative production metric unchanged'};samples=new Samples();stalls=[];return result;};
}
