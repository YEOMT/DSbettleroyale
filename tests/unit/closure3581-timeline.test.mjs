import test from 'node:test';
import assert from 'node:assert/strict';
import {Timeline} from '../../apps/client/src/presentation/timeline.js';

const actor=(id,lifeSeq)=>({id,lifeSeq,warpSeq:0,alive:true,x:40,y:80,radius:32});
function fixture(authorityLife=2){
 const timeline=new Timeline();
 for(const [snapshotSeq,serverTick,life,at]of [[1,60,1,850],[2,63,1,900],[3,66,1,950],[4,69,authorityLife,1000]])
  timeline.accept({snapshotSeq,serverTick,actors:[actor('a',life),actor('b',life)],shots:[]},at);
 return timeline;
}
const event=kind=>({type:'FX',eventId:'synthetic-'+kind,serverTick:69,data:{kind,sourceId:'a',targetId:'b',x:40,y:80,geometry:{confirmed:true,lifeSeq:2,targetLife:2}}});

test('fresh new-life attack/hit/wall FX survive an older buffered actor without displaying on that life',()=>{
 for(const kind of ['swing','hit','impact']){
  const t=fixture();t.event(event(kind),1000);
  const before=t.frame(1003);assert.equal(before.renderTick,64.68);assert.equal(before.actors[0].lifeSeq,1);
  assert.equal(before.effects.length,0,'future event is never drawn on the old life');
  assert.equal(t.effects.length,1,'buffered old life cannot retire a newer authority event');
  const after=t.frame(1100);assert.equal(after.actors[0].lifeSeq,2);assert.equal(after.effects.length,1);
  assert.equal(after.effects[0].tick,69);assert.equal(after.effects[0].x,40);assert.equal(after.effects[0].y,80);
 }
});

test('new-life FX hold does not extend contact freshness or replay an expired event',()=>{
 const t=fixture();t.event(event('hit'),1000);t.frame(1003);
 assert.equal(t.frame(2000).effects.length,0);assert.equal(t.effects.length,0,'crossing after freshness cannot create a first paint');
 assert.equal(t.frame(2100).effects.length,0);
 const delayed=fixture();delayed.event(event('hit'),1000);
 assert.equal(delayed.frame(1300).effects.length,0,'first frame after existing240ms freshness remains expired');
});

test('an actually newer authority life invalidates pending old FX before interpolation catches up',()=>{
 const t=fixture(3);t.event(event('hit'),1000);
 assert.equal(t.frame(1003).effects.length,0);assert.equal(t.effects.length,0);
 assert.equal(t.frame(1100).effects.length,0);
 const overdue=fixture();const old=event('hit');old.serverTick=63;overdue.event(old,1000);
 assert.equal(overdue.frame(1003).effects.length,0,'mismatched-life event at a displayed tick is not shown');
 assert.equal(overdue.effects.length,0);
});
