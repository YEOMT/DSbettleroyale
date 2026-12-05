import test from 'node:test';import assert from 'node:assert/strict';
import {actionHud,clearDetonationHud} from '../../apps/client/src/ui/battle.js';
import {actionState} from '../../apps/client/src/input/action-state.js';
function fixture(t,id){
 const old=globalThis.document,elements=new Map();
 const get=id=>{if(!elements.has(id)){const attrs=new Map(),styles=new Map(),classes=new Set();elements.set(id,{textContent:'',style:{getPropertyValue:k=>styles.get(k),setProperty:(k,v)=>styles.set(k,v)},getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),classList:{toggle(k,v){v?classes.add(k):classes.delete(k);},contains:k=>classes.has(k)}});}return elements.get(id);};
 globalThis.document={getElementById:get};t.after(()=>old?globalThis.document=old:delete globalThis.document);
 const s={id:'owner',lifeSeq:0,abilityId:id,alive:true,hp:300,maxHp:300,cooldown:0,skillCooldownMax:900,skillUsesLeft:-1,rw:{sourceTick:20,locks:{},recast:{id:'cast',left:1,total:1,end:84}},visualProfiles:{skillLabel:'기본 기술'}};
 return {s,get,draw:()=>actionHud(s),state:()=>actionState(s,'skill')};
}
for(const id of ['emoji-039','emoji-072'])test(id+' detonate button follows authoritative recast, locks and life cleanup',t=>{
 const f=fixture(t,id),{s,get,draw}=f;draw();assert.equal(get('br-skill-cd').textContent,'기폭!');assert.equal(get('br-skill-label').textContent,'기폭 가능');assert.equal(get('br-skill').getAttribute('aria-disabled'),'false');
 s.stunned=5;draw();assert.equal(get('br-skill').getAttribute('data-detonation'),'');assert.equal(get('br-skill-label').textContent,'기절');assert.equal(get('br-skill').getAttribute('aria-disabled'),'true');
 s.stunned=0;s.rw.frozen=true;draw();assert.equal(get('br-skill-cd').textContent,'⏳');assert.equal(f.state().canFire,false);
 s.rw.frozen=false;s.rw.recast=null;s.cooldown=900;draw();assert.equal(get('br-skill-cd').textContent,'15.0');assert.equal(get('br-skill-label').textContent,'기본 기술');assert.equal(get('br-skill').getAttribute('data-detonation'),'');
 s.alive=false;draw();assert.equal(get('br-skill-cd').textContent,'🔒');s.lifeSeq++;s.alive=true;s.cooldown=0;draw();assert.equal(get('br-skill-cd').textContent,'✓');assert.equal(get('br-skill').getAttribute('data-detonation'),'');
});
test('Kira distinguishes indefinite mark from countdown and clears on leaving the battle',t=>{
 const {s,get,draw}=fixture(t,'emoji-156');Object.assign(s.rw.recast,{end:null,indefinite:true});draw();assert.equal(get('br-skill-count').textContent,'표식 유지');assert.equal(get('br-skill-label').textContent,'기폭 가능');
 s.rw.recast.left=0;draw();assert.equal(get('br-skill-cd').textContent,'기폭 중');assert.equal(get('br-skill').getAttribute('aria-disabled'),'true');assert.equal(get('br-skill').getAttribute('data-detonation'),'countdown');
 clearDetonationHud();assert.equal(get('br-skill').getAttribute('data-detonation'),'');assert.equal(get('br-skill-label').textContent,'스킬');assert.equal(get('br-skill-count').textContent,'');assert.equal(get('br-skill-cd').textContent,'');
});
