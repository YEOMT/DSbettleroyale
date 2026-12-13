import {parentPort,workerData} from 'node:worker_threads';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const {root,port,code,players}=workerData;
const {connect}=await import(pathToFileURL(path.join(root,'tests/integration/client.mjs')));
const clients=[];
for(let i=1;i<players;i++){
 const c=await (await connect({address:{port}})).join(code,'Audit '+i);
 // TestClient parses every frame and retains its current snapshot. Consume
 // the assertion inbox so old battles cannot accumulate on the load driver.
 c.onMessage=()=>{c.messages.length=0;};
 clients.push(c);
}
parentPort.postMessage(clients.length);
parentPort.on('message',async msg=>{
 if(msg==='report')parentPort.postMessage(clients.map(c=>({participant:c.session.role,tick:c.snapshot?.serverTick,
  frames:c.parsedFrames,bytes:c.receivedBytes,parseMs:c.parseMs,open:c.ws.readyState===1})));
 if(msg==='close'){await Promise.all(clients.map(c=>c.close()));parentPort.close();}
});
