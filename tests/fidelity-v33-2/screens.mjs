import fs from 'node:fs';import assert from 'node:assert/strict';import {auditHarness,delay} from './harness.mjs';import {openBaseline} from '../../tools/baseline/browser.mjs';
fs.mkdirSync('artifacts/fidelity-v33-2',{recursive:true});const reports=[];
for(const mode of ['solo','team-elim','team-capture']){const h=await auditHarness({mode}),ref=await openBaseline();try{
 await h.battle();h.room.world.game.participants[0].kills=3;await h.command('END');await h.student.locator('#br-results').waitFor();const result=h.room.result;
 await ref.page.evaluate(result=>{__baseline.BRMP.role='student';__baseline.brRenderResults(result);},result);
 const html=()=>Object.fromEntries(['br-result-winner','br-awards','br-ranking','br-ranking-title','br-tk-result-teams','br-tk-fun-awards'].map(id=>[id,document.getElementById(id).innerHTML]));const original=await ref.page.evaluate(html),current=await h.student.evaluate(html);
 // v36.5: a real teacher END must go directly to records. Check the legacy
 // renderer against the historical shape separately below, after live captures.
 assert.equal(result.endKind,'manual');assert.deepEqual(result.ceremony.awards,[]);
 assert.equal(current['br-result-winner'],'');assert.equal(current['br-awards'],'');
 assert.equal(current['br-tk-fun-awards'],'');
 assert.ok(await h.student.locator('#br-records').isVisible());
 assert.equal(await h.student.locator('#br-ceremony').isVisible(),false);
 assert.match(await h.student.locator('#br-personal-result').textContent(),/선생님이 경기를 종료/);
 assert.equal(await h.student.locator('#br-tk-result-teams').isVisible(),mode==='team-capture');
 assert.equal(await h.student.locator('#br-tk-result-teams .br-tk-team-result').count(),result.teams?.length||0);
 const {['br-ranking']:oldRanking,...originalAwards}=original,newRanking=current['br-ranking'];
 const rows=await h.student.locator('#br-ranking tbody tr').allTextContents();assert.equal(rows.length,result.players.length);
 for(const [i,player]of result.players.entries())assert.ok(rows[i].includes(player.name)&&rows[i].includes(String(player.kills)),mode+' final server record '+i);
 assert.ok(newRanking.includes('<table>'));assert.ok(oldRanking.length>0);
 for(const viewport of [{width:1920,height:1080},{width:1366,height:768},{width:390,height:844},{width:844,height:390}]){await h.student.setViewportSize(viewport);await ref.page.setViewportSize(viewport);await h.student.screenshot({path:`artifacts/fidelity-v33-2/results-${mode}-${viewport.width}-ws.png`,fullPage:true});await ref.page.screenshot({path:`artifacts/fidelity-v33-2/results-${mode}-${viewport.width}-original.png`,fullPage:true});}
 await h.student.evaluate(({endKind,ceremony,...legacy})=>auditApp.ui.original.results(legacy),result);
 const {['br-ranking']:legacyRanking,...currentAwards}=await h.student.evaluate(html);
 assert.deepEqual(currentAwards,originalAwards,mode+' original winner/awards/team DOM');
 assert.equal(legacyRanking,oldRanking);
 const rounds=[];for(let i=0;i<5;i++){h.room.fixtureFrozen=false;await h.command('REMATCH');await h.student.locator('#br-student-wait').waitFor();const state=await h.host.evaluate(async()=>{const a=await import('/src/main.js');return {phase:a.ui.room.phase,focus:a.renderer.focus,zoom:a.renderer.camera.zoom,shots:a.renderer.sprites.size,input:a.controls.seq,offers:a.ui.augments.offerId,stuns:a.renderer.session.hitStates.size,music:a.audio.state.stage,pending:a.net.pending.size};});assert.equal(state.focus,false);assert.equal(state.zoom,.5);assert.equal(state.shots,0);assert.equal(state.pending,0);assert.equal(state.music,'ready');rounds.push(state);await h.battle();await h.host.evaluate(async()=>{const a=await import('/src/main.js');a.renderer.focus=true;});await h.command('END');}
 reports.push({mode,resultDOM:'v36.5 manual END and authoritative records, plus historical result compatibility',viewports:4,rematches:rounds,status:'PASS',errors:h.errors});assert.deepEqual(h.errors,[]);assert.deepEqual(ref.errors,[]);console.log('screens/results',mode,'PASS');
}catch(error){console.error(error,h.errors);throw error;}finally{fs.writeFileSync('artifacts/fidelity-v33-2/screens.json',JSON.stringify(reports,null,2));await h.close();await ref.browser.close();}}
