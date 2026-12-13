import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

// Only the explicitly authorized manual-detonation windows differ from v36.0.
// Assert their final values before removing them for immutable older goldens.
export const bombWindows361={
 'emoji-039':{landedFrames:42,autoExplodeFrames:84},
 'emoji-072':{rangeHoldFrames:30}
};
export function previousManifest361(value,{required=false}={}){
 const v=structuredClone(value);
 // Verify the approved English bank exactly before comparing older global snapshots.
 const original=JSON.parse(readFileSync(new URL('../baseline/content.json',import.meta.url),'utf8')).questions;
 assert.equal(createHash('sha256').update(JSON.stringify(v.questions)).digest('hex'),
  '23565f6e78970741ac5c0e0c7a98019cb874533b9b8de7564532086a6741bce7','approved 50-word English bank');
 v.questions=original;
 for(const [id,fields]of Object.entries(bombWindows361)){
  const row=v.roster.find(r=>r.id===id),def=v.reworkDefinitions[id];
  for(const [name,expected]of Object.entries(fields))for(const skill of [row?.skill,def?.skill]){
   if(required||Object.hasOwn(skill||{},name))assert.equal(skill?.[name],expected,`${id}.${name}: approved v36.0.1 value`);
   if(skill)delete skill[name];
  }
 }
 return v;
}
export function normalize361Legacy(r){
 for(const [id,fields]of Object.entries(bombWindows361))for(const [name,expected]of Object.entries(fields))
  assert.equal(r.BRRework.defs[id].skill[name],expected,`${id}.${name}: live authority window before legacy normalization`);
 Object.assign(r.BRRework.defs['emoji-039'].skill,{landedFrames:0,autoExplodeFrames:42});
 r.BRRework.defs['emoji-072'].skill.rangeHoldFrames=0;
}
