// Private, fixed observation scenes. No runtime abilities or combat values.
export const signatureScenes=Object.freeze([
 {id:'emoji-006',name:'검성',ticks:42,distance:100},
 {id:'emoji-004',name:'공허 암살자',ticks:18,distance:680},
 {id:'emoji-133',name:'영혼 검사',ticks:48,distance:220},
 {id:'emoji-025',name:'핵주먹',ticks:36,distance:100},
 {id:'emoji-140',name:'짐승형 거인',ticks:42,distance:220},
 {id:'emoji-033',name:'불도저',ticks:54,distance:180},
 {id:'emoji-023',name:'헤드슈터',ticks:42,distance:400},
 {id:'emoji-087',name:'사냥꾼',ticks:30,distance:300},
 {id:'emoji-034',name:'볼링 챔피언',ticks:48,distance:220},
 {id:'emoji-003',name:'대마법사',ticks:84,distance:300},
 {id:'emoji-000',name:'용의 분노',ticks:54,distance:240},
 {id:'emoji-026',name:'아이스킹',ticks:36,distance:120},
 {id:'emoji-022',name:'요요 마스터',ticks:108,distance:180},
 {id:'emoji-056',name:'비눗방울 놀이',ticks:48,distance:160},
 {id:'emoji-152',name:'마이클 잭슨',ticks:48,distance:120,nonDamaging:true},
]);
export function selectedSignatureScenes(group='all'){
 if(group==='all')return signatureScenes;
 if(!['first','second','third'].includes(group))throw Error('INVALID_SIGNATURE_GROUP');
 const start=['first','second','third'].indexOf(group)*5;return signatureScenes.slice(start,start+5);
}
export const signatureIdentityMatrix=Object.freeze(['canvas','pixi'].flatMap(renderer=>['low','balanced','high'].flatMap(quality=>['first','second','third'].map(group=>({renderer,quality,group,compare:renderer==='canvas'&&quality==='low'||renderer==='pixi'&&quality==='balanced'})))));
export function signatureLaunchEvidence(row,{id,life,kind,seq,tick}){
 const event=row.events.find(e=>e.serverTick>=tick&&((e.type==='SHOT_SPAWN'&&e.data?.owner===id&&e.data.life===life&&e.data.actionKind===kind&&e.data.actionSeq===seq)||(e.type==='FX'&&e.data?.sourceId===id&&e.data.geometry?.lifeSeq===life&&e.data.geometry?.kind===kind&&e.data.geometry?.seq===seq)));
 if(event)return {provenance:'event',tick:event.serverTick,type:event.type};
 for(const frame of row.frames){const shot=frame.shots.find(s=>s.owner===id&&s.life===life&&s.actionKind===kind&&s.actionSeq===seq&&s.start>=tick&&frame.sourceTick>=s.start);if(shot)return {provenance:'snapshot',tick:shot.start,sourceTick:frame.sourceTick,type:shot.kind};}
 return null;
}
export async function finalizeSignatureMedia(contexts,videos,closeHarness){
 const errors=[];
 try{await Promise.all(contexts.map(c=>c.close()));await Promise.all(videos.map(v=>v.video.saveAs(v.path)));}
 catch(error){errors.push({stage:'media-flush',message:String(error.message||error)});}
 finally{try{await closeHarness();}catch(error){errors.push({stage:'harness-close',message:String(error.message||error)});}}
 return errors;
}
