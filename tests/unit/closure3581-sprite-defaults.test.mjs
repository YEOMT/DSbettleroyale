import test from 'node:test';
import assert from 'node:assert/strict';
import {Container,Sprite,Texture} from 'pixi.js';
import {TransientSprites} from '../../apps/client/src/render/transient-sprites.js';

test('reused projectile restores the fresh Sprite blend policy, including inherited parent blending',()=>{
 const parent=new Container();parent.blendMode='add';
 const fresh=new Sprite(Texture.EMPTY),pool=new TransientSprites();
 const reused=pool.take(Texture.EMPTY);reused.blendMode='multiply';pool.release(reused);
 const restored=pool.take(Texture.EMPTY);parent.addChild(fresh,restored);
 assert.equal(restored,reused);
 assert.equal(restored.blendMode,fresh.blendMode);
 assert.equal(restored.blendMode,'inherit');
 const resolved=s=>s.blendMode==='inherit'?s.parent.blendMode:s.blendMode;
 assert.equal(resolved(restored),resolved(fresh));assert.equal(resolved(restored),'add');
 pool.release(restored);pool.clear();parent.destroy({children:true});
});
