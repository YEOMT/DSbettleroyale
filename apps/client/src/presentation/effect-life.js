// v32.1 brFxLife, with an authoritative explicit display duration when provided.
export function effectLife(f){return f.geometry?.displayMs||({elimination:750,hit:720,impact:360,teleport:500,explosion:700,dash:440,swing:250,laser:280,shot:220,muzzle:210}[f.kind]||320);}

// Existing wall freshness is independent of the authority's 45-tick ceiling.
// A single simulation step covers a paint straddling that cutoff. Only a
// previously queued, visible pair of the exact same lives can use this slot.
export function firstContactFrame(f,age,actors,newest){
 const {lifeSeq,targetLife}=f.geometry;
 if(age>240+1000/60||lifeSeq==null||targetLife==null)return false;
 const valid=(id,life)=>actors.get(id)?.lifeSeq===life&&newest.get(id)?.lifeSeq===life;
 return valid(f.sourceId,lifeSeq)&&valid(f.targetId,targetLife);
}
