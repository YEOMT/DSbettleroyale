import test from 'node:test';
import assert from 'node:assert/strict';
import {CrateCache,CRATE_LIMITS} from '../../apps/client/src/render/crate-cache.js';

test('reuse only matching faces, keep damage, movement, visibility, generation and byte limits',t=>{
 const tiles=[],stamps=[],direct=[];
 const session={roomMeta:{graphicsPreset:'low'}},ctx={drawImage:(...args)=>stamps.push(args)};
 const paint={brCrateHalf:b=>b[5],brCombatPainter:c=>c,brPaintCrate:(p,b)=>{if(!p)direct.push(b);else p.face=b;}};
 const renderer={session,ctx,paint,cam:{x:0,y:0},canvas:{width:320,height:180},dpr:1,cameraPose:{zoom:.4,screenX:160,screenY:90}};
 globalThis.document={createElement:()=>{
  const c={scale(){}},tile={getContext:()=>c,c};
  tiles.push(tile);return tile;
 }};
 t.after(()=>delete globalThis.document);
 const cache=new CrateCache(),draw=rows=>cache.draw(renderer,null,rows);
 const xp=Object.freeze([1,0,0,100,'xp',48]),heal=[2,30,15,100,'heal',48],hurt=[1,12,24,90,'xp',48];
 draw([xp,heal]);draw([[3,13,17,100,'xp',48],hurt]);draw([]);
 draw([[1,500,0,100,'xp',48],[2,0,300,97,'heal',48]]);
 assert.equal(cache.stats.outside,2);
 assert.equal(stamps.length,3);assert.deepEqual(direct,[hurt]);
 assert.deepEqual(stamps[2],[tiles[0],13-48,17-48,96,96]);
 assert.equal(tiles[1].c.face[4],'heal');
 assert.equal(cache.stats.hits,1);assert.equal(cache.stats.bytes,2*192*192*4);
 draw([[2,0,280,99,'xp',48]]);assert.equal(direct.length,2,'HP bar remains inside the screen');
 for(let h=45;h<=64;h++)draw([[1,0,0,100,'xp',h]]);
 assert.ok(cache.entries.size<=CRATE_LIMITS.count&&cache.stats.bytes<=CRATE_LIMITS.bytes);
 assert.ok(direct.length>1);
 session.roomMeta.graphicsPreset='balanced';draw([xp]);
 assert.equal(tiles[0].width,0);assert.equal(cache.entries.size,1);
 renderer.dpr=2;renderer.cameraPose.zoom=1.5;draw([heal]);assert.equal(direct.at(-1),heal);
 assert.equal(cache.stats.bytes,0);
 cache.clear();cache.clear();assert.ok(tiles.every(tile=>!tile.width&&!tile.height));
});
