import test from 'node:test';import assert from 'node:assert/strict';
import {observeCaptureLayout} from '../../apps/client/src/ui/capture-layout.js';
test('capture layout commits its one-way position before paint; coalesces notifications and cancels on exit',()=>{
 const saved={ResizeObserver:globalThis.ResizeObserver,document:globalThis.document,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame};let callback,hidden=false,bottom=132.2,next=0,dispatches=0,writes=0;const pending=new Map(),style=new Map();
 globalThis.ResizeObserver=class{constructor(cb){callback=cb;}observe(){}};
 globalThis.requestAnimationFrame=cb=>{pending.set(++next,cb);return next;};globalThis.cancelAnimationFrame=id=>pending.delete(id);
 globalThis.document={body:{style:{getPropertyValue:k=>style.get(k),setProperty:(k,v)=>{writes++;style.set(k,v);}}},dispatchEvent(){dispatches++;}};
 const flush=()=>{const frames=[...pending.values()];pending.clear();for(const f of frames)f();};
 try{const element={classList:{contains:()=>hidden},getBoundingClientRect:()=>({bottom})},watch=observeCaptureLayout(element);
 watch.measure();assert.equal(style.get('--br-cap-bottom'),'133px','first screen transition has no stale position');
 callback();callback();assert.equal(writes,1);assert.equal(pending.size,1);assert.equal(dispatches,0,'dependent observers stay out of RO delivery');
 bottom=156.39;callback();assert.equal(style.get('--br-cap-bottom'),'157px','content/viewport height is applied in this paint');assert.equal(pending.size,1);flush();assert.equal(dispatches,1);
 callback();assert.equal(writes,2,'unchanged geometry does not feed another layout loop');assert.equal(pending.size,0);
 bottom=160;callback();watch.cancel();hidden=true;flush();assert.equal(pending.size,0);assert.equal(writes,3);assert.equal(dispatches,1);callback();assert.equal(pending.size,0);
 hidden=false;bottom=159.78;watch.measure();flush();assert.equal(writes,3,'same rounded geometry remains cached');assert.equal(dispatches,1);
 }finally{Object.assign(globalThis,saved);}
});
