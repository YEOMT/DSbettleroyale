import fs from 'node:fs';
import assert from 'node:assert/strict';
import {auditHarness} from '../fidelity-v33-2/harness.mjs';
import {captureDeathSummary} from '../../packages/engine/src/world/participation.js';
const dir='artifacts/v365-awards';
fs.mkdirSync(dir,{recursive:true});
const h=await auditHarness({players:20,quality:'low',viewport:{width:1024,height:768},onStage:console.log,onFatal:console.error,
 studentContext:{viewport:{width:390,height:844},hasTouch:true,isMobile:true}});
const {room,host,student}=h,pages=[host,student];
const all=fn=>Promise.all(pages.map(fn));
async function fit(p){
 const data=await p.evaluate(()=>{
  const root=document.querySelector('#br-app');
  const rects=[...document.querySelectorAll('.br-results-bar button,.podium-card')]
   .filter(e=>e.offsetWidth).map(e=>e.getBoundingClientRect());
  return {overflow:root.scrollWidth>root.clientWidth,clipped:rects.some(r=>r.x<0||r.right>innerWidth),
   below:rects.some(r=>r.bottom>innerHeight)};
 });
 assert.equal(data.overflow,false);assert.equal(data.clipped,false);
 if(p===host)assert.equal(data.below,false);
}
async function rematch(){
 const round=room.round;
 room.fixtureFrozen=false;
 // A student can receive LOBBY before the host. Inspect both DOMs on
 // each client's own first room_state task, never after a cleanup delay.
 await all(p=>p.evaluate(()=>{
  window.lobbyReceipt=null;
  const observe=event=>{
   if(event.detail.phase!=='LOBBY')return;
   auditApp.net.removeEventListener('room_state',observe);
   window.lobbyReceipt={round:event.detail.round,cards:document.querySelectorAll('.podium-card').length};
  };
  auditApp.net.addEventListener('room_state',observe);
 }));
 await host.locator('#br-rematch-room').click();
 await Promise.all([student.locator('#br-student-wait').waitFor(),host.locator('#br-host-room').waitFor()]);
 assert.equal(room.round,round+1);
 assert.deepEqual(await all(p=>p.evaluate(()=>lobbyReceipt)),[{round:round+1,cards:0},{round:round+1,cards:0}]);
 assert.deepEqual(await all(p=>p.locator('.podium-card').count()),[0,0]);
}
try{
 console.log('R01 battle');await h.battle();
 await all(p=>p.evaluate(()=>{
  const {audio}=auditApp;
  window.rSounds={medal:0,victory:0};
  for(const kind of ['reward','victory']){
   const play=audio[kind].bind(audio);
   audio[kind]=(...args)=>{
    if(kind==='victory')rSounds.victory++;
    if(args[0]==='medal')rSounds.medal++;
    return play(...args);
   };
  }
 }));
 const g=room.world.game,actors=g.participants;
 const names=['새벽','돌콩','별똥','스핀','노을','가람'];
 g.frame=3000;g.isGameOver=true;
 for(const [i,p] of actors.entries()){
  p.name=names[i]||'연습 '+i;p.alive=i===1;p.eliminationSeq=i;
  p.kills=i===2?6:i===4?3:0;p.damageDealt=i===3?1284:420;p.bestBurst=i===4?3:0;
 }
 room.members.get(actors[0].remoteId).quiz.score=24;
 g.firstBlood={id:actors[2].remoteId,tick:600};
 for(const p of actors)if(!p.alive)captureDeathSummary(room.world,p);
 const visible=all(p=>p.locator('#br-victory .victory-crown').waitFor());
 room.finish({natural:true});h.app.manager.changed(room);console.log('R01',room.result.endKind);
 await visible;
 assert.equal(room.result.endKind,'solo-last');
 await host.evaluate(()=>auditApp.ui.resultFlow.accept(auditApp.ui.room));
 assert.equal(await host.locator('.victory-crown').count(),1);
 await host.waitForFunction(()=>auditApp.ui.resultFlow.clock.remaining()<900);
 await host.screenshot({path:dir+'/winner.png'});
 await all(p=>p.locator('#br-ceremony').waitFor());
 assert.deepEqual(await all(p=>p.locator('.podium-card').count()),[4,4]);
 assert.deepEqual(await all(p=>p.evaluate(()=>rSounds)),[{victory:1,medal:1},{victory:0,medal:0}]);
 assert.match(await student.locator('#br-personal-result').textContent(),/단어 달인/);
 assert.ok(!await student.locator('#br-rematch-room').isVisible());
 assert.equal(await student.locator('.podium-card.is-mine').count(),1);
 await all(fit);
 await host.locator('#br-see-records').click();
 await host.evaluate(()=>auditApp.ui.resultFlow.accept(auditApp.ui.room));
 assert.ok(await host.locator('#br-records').isVisible());
 assert.equal(await host.locator('#br-ranking tbody tr').count(),20);
 await host.locator('#br-see-ceremony').click();
 assert.deepEqual(await host.evaluate(()=>rSounds),{medal:1,victory:1});
 await host.screenshot({path:dir+'/host.png'});
 await student.screenshot({path:dir+'/student.png'});
 await host.setViewportSize({width:1366,height:768});
 await student.setViewportSize({width:844,height:390});
 await all(fit);
 await student.reload();await student.locator('#br-ceremony').waitFor();
 assert.equal(await student.locator('.podium-enter,.victory-crown').count(),0);
 // Synthetic legacy names and a 20-way tie on a copy of the live result.
 // The actual student's ID is deliberately last in the compressed list.
 await student.evaluate(async()=>{
  // A full navigation discards the harness handle as well as page state.
  window.auditApp=await import('/src/main.js');
  const {ui}=auditApp,result=structuredClone(ui.room.result);
  const ids=result.players.map(p=>p.id).filter(id=>id!==ui.room.self.id);
  ids.push(ui.room.self.id);
  for(const p of result.players)p.name='<img src=x>가족👨‍👩‍👦';
  result.ceremony.awards=[{key:'kills',ids,value:2,unit:'kills'}];
  ui.resultFlow.decorate(result);
 });
 assert.equal(await student.locator('#br-results img').count(),0);
 assert.match(await student.locator('.podium-card.is-mine').textContent(),/외 19명/);
 await student.locator('.podium-more').click();
 assert.equal(await student.locator('#br-medal-kills p span').count(),20);
 assert.match(await student.locator('#br-medal-kills .podium-own').textContent(),/가족/);
 await fit(student);
 await rematch();
 // A real team ceremony can be interrupted immediately. No new action lock.
 console.log('R07 team rematch');await h.command('CONFIGURE',{mode:'team-elim'});await h.battle();
 for(const p of room.world.game.participants){p.alive=p.team===1;if(!p.alive)captureDeathSummary(room.world,p);}
 room.world.game.isGameOver=true;room.finish({natural:true});h.app.manager.changed(room);
 await host.locator('#br-ceremony').waitFor();
 assert.equal(room.result.endKind,'team-win');
 assert.match(await host.locator('#br-result-winner').textContent(),/BLUE 승리/);
 await rematch();
 console.log('R07 manual stop');await h.battle();await h.command('END');
 await all(p=>p.locator('#br-records').waitFor());
 assert.deepEqual(await all(p=>p.locator('#br-ceremony').isVisible()),[false,false]);
 assert.equal(await host.locator('#br-tk-fun-awards').textContent(),'');
 // CLOSE_ROOM calls location.reload(). Static home markup can be visible
 // before the new module entry has run. Wait for that actual navigation
 // before checking the new session or closing either browser's socket.
 await Promise.all([host.waitForEvent('load'),host.locator('#br-finish-room').click()]);
 await host.locator('#br-create-btn').waitFor();
 assert.deepEqual(await host.evaluate(async()=>{
  window.auditApp=await import('/src/main.js');
  return [!!auditApp.net.token,!!auditApp.ui.room,document.querySelectorAll('.podium-card').length];
 }),[false,false,0]);
 assert.equal(h.app.manager.rooms.has(room.code),false);
 assert.deepEqual(h.errors,[]);
 console.log('PASS R01-R04, R07: real solo/team/END, role controls, tabs, replay, reload, 20-way tie, host close');
}catch(error){console.error(error,h.errors);throw error;}
finally{await h.close();}
