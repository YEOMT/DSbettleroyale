// Optional result extension. A bad medal must never block the records or rematch.
export const CEREMONY_VERSION=1;
export const awardUnits=Object.freeze({
 kills:'kills',damage:'damage',comeback:'rank',burst:'kills',first:'tick',quiz:'correct',
 ace:'rank',capture:'%p',combat:'actions',support:'hp',mvp:'contribution',clutch:'streak',survival:'seconds'
});
export function validAward(a,players){
 return !!a&&Object.hasOwn(awardUnits,a.key)&&a.unit===awardUnits[a.key]&&Number.isFinite(a.value)&&
  (a.key==='first'?Number.isSafeInteger(a.value)&&a.value>=0:a.value>0)&&
  Array.isArray(a.ids)&&a.ids.length>0&&a.ids.length<=players.size&&new Set(a.ids).size===a.ids.length&&
  a.ids.every(id=>typeof id==='string'&&!!id&&players.has(id));
}
export function readCeremony(result,players){
 if(!['solo-last','solo-no-survivor','team-win','team-draw'].includes(result.endKind)||
    result.ceremony?.version!==CEREMONY_VERSION||!Array.isArray(result.ceremony.awards))return null;
 const seen=new Set();
 return result.ceremony.awards.filter(a=>validAward(a,players)&&!seen.has(a.key)&&seen.add(a.key));
}
