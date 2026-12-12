import {signatureForHit} from './visual-signature.js';

// Read the last authoritative snapshot at receipt. By the time the contact
// reaches the render cursor the combo/hold can already have been consumed.
export function strongImpact(d,source,target,tick){
 const g=d.geometry,level=d.impactLevel;
 if((level!==3&&level!==4)||d.kind!=='hit'||!(d.amount>0)||d.preview||
    g?.shape!=='contact'||!g.confirmed||g.periodic||!source||!target||
    source.id!==d.sourceId||target.id!==d.targetId||source.id===target.id||
    g.lifeSeq!==source.lifeSeq||g.targetLife!==target.lifeSeq)return 0;
 const id=source.abilityId,style=d.style,profile=signatureForHit(id,style,g);
 if(!profile||profile.rhythm==='continuous')return 0;
 switch(id){
  case 'emoji-042': {
   const h=source.rw?.rework360?.hammer;
   return style==='basic-hammer'&&h?.count===2&&h.target===target.id+':'+target.lifeSeq&&tick<h.end?level:0;
  }
  case 'emoji-155': {
   const h=source.rw?.hold;
   return style==='MELEE:LEGENDS_155'&&h?.kind==='charge'&&g.castId&&h.castId===g.castId&&tick>=h.end?level:0;
  }
  case 'emoji-025': return style==='MELEE:HEAVY_PUNCH'&&g.heavy==='fist'?level:0;
  case 'emoji-140': return style==='basic-punch'?level:0;
  case 'emoji-034': return style==='rw-projectile'&&g.heavy==='bowling'?level:0;
  case 'emoji-004': return style==='finisher'?level:0;
  case 'emoji-133': return style==='MELEE:SOUL_CLEAVE'?level:0;
 }
 // No guessed TYPE:SUB fallback, routine basics or rapid projectile volleys.
 return profile.kind==='skill'&&g.heavy&&profile.rhythm==='heavy'?level:0;
}

// The shorter assassin stop has no flash. Selected heavy level 3 contacts
// retain a short cut/weight cue. Charge time already spent since the real
// event, even if Timeline still owes its ordinary signature a first paint.
export function impactFrameMs(id,level){
 if(!level||id==='emoji-004')return 0;
 if(id==='emoji-133')return 30;
 if(level===4)return id==='emoji-025'?45:42;
 return id==='emoji-140'||id==='emoji-034'||id==='emoji-042'||id==='emoji-025'?32:0;
}

export function impactFrameActive(fx,now,tick){
 const elapsed=fx.impactOrigin==null?(tick-fx.tick)/.06:Math.max(now-fx.receivedAt,(tick-fx.impactOrigin)/.06);
 return elapsed>=0&&elapsed<fx.impactFrameMs&&now>=fx.firstVisibleAt&&now-fx.firstVisibleAt<fx.impactFrameMs;
}
