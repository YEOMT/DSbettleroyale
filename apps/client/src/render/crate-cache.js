// Fully opaque, intact crate faces only. Damage, HP and world position always
// come from this recipient's current rows. No reference to any row survives.
export const CRATE_LIMITS={count:6,bytes:1024*1024};
export class CrateCache {
 entries=new Map();
 stats={hits:0,misses:0,builds:0,bytes:0,direct:0,outside:0};
 clear(){
  for(const entry of this.entries.values())entry.width=entry.height=0;
  this.entries.clear();
  this.stats={hits:0,misses:0,builds:0,bytes:0,direct:0,outside:0};
 }
 draw(renderer,p,rows){
  const {ctx,paint,dpr,session,cameraPose}=renderer;
  const quality=session.roomMeta?.graphicsPreset;
  if(quality!==this.quality||dpr!==this.dpr){
   this.clear();this.quality=quality;this.dpr=dpr;
  }
  const scale=dpr*cameraPose.zoom;
  const stats=this.stats;
  // Exact world-to-buffer transform including camera shake, one pixel of
  // antialias clearance, and the damage bar extending above each crate.
  const {screenX,screenY,zoom}=cameraPose;
  const left=renderer.cam.x-screenX/zoom,top=renderer.cam.y-screenY/zoom;
  const right=left+renderer.canvas.width/scale,bottom=top+renderer.canvas.height/scale,pad=1/scale;
  for(const b of rows){
   const h=paint.brCrateHalf(b),size=2*h;
   if(b[1]+h+pad<left||b[1]-h-pad>right||b[2]+h+pad<top||b[2]-h-12-pad>bottom){
    stats.outside++;continue;
   }
   let source;
   // Keep two source pixels per world unit. Use the original painter at
   // higher magnifications, for damaged boxes and any new crate variants.
   if(b[3]===100&&(b[4]==='xp'||b[4]==='heal')&&h>0&&h<=64&&scale<=2){
    const key=b[4]==='xp'?h:-h;
    source=this.entries.get(key);
    if(source)stats.hits++;
    else{
     stats.misses++;
     const edge=Math.ceil(size*2),bytes=edge*edge*4;
     if(this.entries.size<CRATE_LIMITS.count&&stats.bytes+bytes<=CRATE_LIMITS.bytes){
      const tile=document.createElement('canvas');
      tile.width=tile.height=edge;
      const c=tile.getContext('2d');
      if(c){
       c.scale(edge/size,edge/size);
       paint.brPaintCrate(paint.brCombatPainter(c,false),[0,h,h,100,b[4],h]);
       this.entries.set(key,source=tile);
       stats.builds++;stats.bytes+=bytes;
      }
     }
    }
   }
   if(source)ctx.drawImage(source,b[1]-h,b[2]-h,size,size);
   else{stats.direct++;paint.brPaintCrate(p,b);}
  }
 }
}
