// Results contain a small public terrain cutout, never the combat snapshot.
// Capture the last real orientations, including moving walls. No hidden actors.
export function finalScene(game,winner){
 const {x,y}=winner.pos,ring=game.ringGeometry;
 const walls=[];
 for(const w of game.walls){
  const px=w.pos?.x??w.x,py=w.pos?.y??w.y,width=w.w??w.width,height=w.h??w.height;
  if(Math.hypot(px-x,py-y)>1000+Math.hypot(width,height)/2)continue;
  walls.push(Object.freeze([px,py,width,height,w.angle||0]));
  if(walls.length===64)break;
 }
 return Object.freeze({x,y,radius:winner.radius,map:game.mapIndex,world:game.worldRadius,
  ring:ring?Object.freeze([ring.cx,ring.cy,ring.radius]):null,walls:Object.freeze(walls)});
}
