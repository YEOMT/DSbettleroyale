import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,destroyWorld,getStaticState,getTeacherState,stepWorld} from '../../packages/engine/src/index.js';
import {fieldArt,fieldColors,themeOf} from '../../apps/client/src/render/field-art.js';
import {FIELD_LIMITS} from '../../apps/client/src/render/field-layers.js';
import {StaticFloor} from '../../apps/client/src/render/static-floor.js';

function world(t,mapIndex,teamCount=0){
 const players=Array.from({length:teamCount||2},(_,i)=>({id:'p'+i,name:'Player'+i,abilityId:'emoji-114',team:teamCount?i+1:0}));
 const w=createWorld(undefined,{mode:teamCount?'team-capture':'solo',teamCount,mapIndex},'arena-2',players);
 t.after(()=>destroyWorld(w));
 return w;
}

// Record drawing operations and ownership, without requiring a native canvas
// library. Pixel checks and real GPU timing belong to the browser suite.
const noop=()=>{};
function context(log){
 return new Proxy({},{
  get:(_,k)=>log?(...args)=>log.push([k,...args]):noop,
  set:(_,k,v)=>{log?.push([k,v]);return true;}
 });
}
function surface(t,pixi){
 const handles=new Set(),canvases=[];
 const doc=globalThis.document,path=globalThis.Path2D;
 globalThis.document={createElement(tag){
  assert.equal(tag,'canvas');
  const canvas={getContext:()=>context()};
  canvases.push(canvas);return canvas;
 }};
 globalThis.Path2D=class{moveTo(){}lineTo(){}closePath(){}};
 t.after(()=>{
  if(doc)globalThis.document=doc;else delete globalThis.document;
  if(path)globalThis.Path2D=path;else delete globalThis.Path2D;
 });
 class Sprite{
  constructor(){handles.add(this);this.anchor=this.position={set:noop};}
  destroy(){assert.ok(handles.delete(this));}
 }
 const Texture={from(canvas,skipCache){
  assert.equal(skipCache,true);handles.add(canvas);
  return {destroy(source){assert.equal(source,true);assert.ok(handles.delete(canvas));}};
 }};
 const floor=new StaticFloor(),field=floor.field,graphics={clear:noop};
 const r={staticFloor:floor,pixi,ctx:context(),grid:graphics,base:graphics,smoke:graphics,
  session:{roomMeta:{graphicsPreset:'high'}},cam:{x:0,y:0},
  paint:{brCombatPainter:()=>context()},world:{addChildAt:noop,getChildIndex:()=>0}};
 function frame(map,zoom=.1,moving=[]){
  const themed=field.begin(r,map,{zoom,screenX:480,screenY:360},960,720,Sprite,Texture);
  floor.floor(r,map,false);
  if(themed)field.walls(r,moving);
  assert.ok(field.stats.bytes<=FIELD_LIMITS.bytes);
  assert.ok(field.stats.tiles<=FIELD_LIMITS.tiles&&field.stats.stamps<=FIELD_LIMITS.stamps);
  assert.equal(handles.size,pixi?2*(field.tiles.size+field.stamps.size):0);
  return themed;
 }
 function clear(){
  floor.reset();assert.equal(handles.size,0);
  assert.equal(field.stats.bytes,0);assert.equal(field.map,null);assert.equal(floor.terrainPath,null);
  assert.ok(canvases.every(c=>c.width===0&&c.height===0));
 }
 return {frame,clear,r,field};
}

test('v36.2 seeded solo themes, random selection, legacy fallback and independent simulation',t=>{
 const {frame,clear,field}=surface(t,false);
 for(const index of [0,1,2,3,4,-1]){
  const a=world(t,index),b=world(t,index),map=getStaticState(a);
  const id=index===-1?a.game.mapIndex:index;
  assert.equal(themeOf(map),id);
  assert.equal(fieldColors(map)[0],['#242032','#182431','#122d34','#31272a','#14253c'][id]);
  assert.ok(frame(map));assert.equal(field.theme,id);
  assert.equal(field.stamps.size,map.smokes.length+map.walls.length);
  assert.deepEqual(map,getStaticState(b));
  field.enabled=false;assert.equal(frame(getStaticState(b)),false);
  field.enabled=true;assert.equal(field.stats.bytes,0);
  for(let i=0;i<6;i++){stepWorld(a);stepWorld(b);}
  assert.deepEqual(getTeacherState(a),getTeacherState(b));
 }
 const unknown={mapName:'future',worldRadius:2000};
 assert.equal(fieldArt(context(),unknown),null);assert.equal(frame(unknown),false);clear();
});

test('v36.2 capture takes priority, four solid blocks are vector only, no arena-size bitmaps',t=>{
 const {frame,clear,r,field}=surface(t,true);
 for(const n of [2,3,4]){
  const map=getStaticState(world(t,0,n));
  assert.equal(themeOf({...map,mapName:'십자로'}),5);
  assert.deepEqual(map.captureMap.points.map(p=>[p.x,p.y,p.radius]),[[-550,0,400],[550,0,400]]);
  assert.ok(frame(map));assert.equal(field.tiles.size,1);
  assert.equal(r.staticFloor.terrainPolygons.length,4);
  assert.equal(field.stamps.size,map.walls.length-4+map.smokes.length);
  for(const {canvas} of [...field.tiles.values(),...field.stamps.values()]){
   assert.ok(Math.max(canvas.width,canvas.height)<=1024);
  }
 }
 frame(getStaticState(world(t,1)));assert.equal(r.staticFloor.terrainMap,null);clear();
});

for(const pixi of [false,true])test('v36.2 '+(pixi?'Pixi':'Canvas')+' cache, rotation, culling and rematch release',t=>{
 const {frame,clear,r,field}=surface(t,pixi);
 const map=getStaticState(world(t,0)),raw=structuredClone(map);
 assert.ok(frame(map,1));
 const builds=field.stats.builds;
 assert.ok(builds>0&&field.stamps.size<map.walls.length);
 for(let i=0;i<100;i++){r.cam.x=i*.001;frame(map,1,[[0,i*.01]]);}
 assert.equal(field.stats.builds,builds);
 if(pixi)assert.equal(field.stamps.get(0).sprite.rotation,.99);
 const first=field.stamps.get(0).canvas;
 r.cam.x=3000;frame(map,1);assert.equal(first.width,0);
 r.cam.x=0;frame(map,.1);assert.equal(field.tiles.size,1);
 const overview=field.tiles.get(0).canvas;
 r.session.roomMeta.graphicsPreset='low';frame(map,.1);assert.equal(overview.width,0);
 for(const z of [.3,.5,.6,.75,1,1.2,.8,.1])frame(map,z);
 assert.deepEqual(map,raw);clear();
});

for(const pixi of [false,true])test('v36.2 '+(pixi?'Pixi':'Canvas')+' camera reversal across the tile margin does not re-upload identical tiles',t=>{
 const {frame,r,field,clear}=surface(t,pixi),map=getStaticState(world(t,0));
 for(const x of [80,112]){
  r.cam.x=x+2;frame(map,1);
  const before=field.stats.builds;
  for(let j=0;j<40;j++){r.cam.x=x+(j%2?2:-2);frame(map,1);}
  assert.equal(field.stats.builds-before,0,'reversals near '+x);
 }
 r.cam.x=-1500;frame(map,1);
 assert.ok(field.stats.builds>0);
 clear();
});

test('v36.2 world-anchored negative tiles and clipped smoke keep three wisps on low',()=>{
 const log=[],c=context(log),map={mapName:'연막 폐허'},art=fieldArt(c,map);
 art.floorTile(-2,1);const initial=log.splice(0);
 art.floorTile(3,-1);log.length=0;art.floorTile(-2,1);assert.deepEqual(log,initial);
 function smoke(simple){
  log.length=0;fieldArt(c,map,simple).smoke({x:42,y:7,radius:150});
  assert.ok(log.some(([k,x,y,r])=>k==='arc'&&x===0&&y===0&&r===150));
  assert.ok(log.findIndex(([k])=>k==='clip')>0);
  assert.equal(log.filter(([k])=>k==='bezierCurveTo').length,3);return log.length;
 }
 assert.ok(smoke(false)>smoke(true));
});

test('v36.2 concealment respects shared fields, proximity, attack, damage, life and skill stealth',t=>{
 const w=world(t,2),[target,viewer]=w.game.participants,clouds=[{x:0,y:0,radius:150}];
 Object.assign(target.pos,{x:140,y:0});Object.assign(viewer.pos,{x:-140,y:0});
 const hidden=frame=>w.brSmokeConcealed(clouds,target,viewer,frame);
 assert.equal(hidden(0),false);
 target.invisible=true;viewer.pos.x=-30;assert.equal(hidden(0),false);
 viewer.pos.x=-31;assert.equal(hidden(0),true);
 target.invisible=false;viewer.pos.x=265;assert.equal(hidden(0),false);
 viewer.pos.x=266;assert.equal(hidden(0),true);
 w.brSmokeAttack({owner:target,ownerLifeSeq:target.lifeSeq,g:w.game});
 assert.equal(hidden(59),false);assert.equal(hidden(60),true);
 w.game.frame=61;target.takeDamage(10,viewer);
 assert.equal(hidden(96),false);assert.equal(hidden(97),true);
 target.lifeSeq++;assert.equal(hidden(96),true);
});
