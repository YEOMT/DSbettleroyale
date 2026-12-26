import {validScene} from '../../../../packages/protocol/src/participation.js';

// One paint from the immutable final state, including on a fresh results restore.
export function victoryField(p){
 const s=p.scene;
 if(!validScene(s))return null;
 const canvas=document.createElement('canvas');
 canvas.width=960;canvas.height=540;canvas.className='br-final-field';
 canvas.dataset.tick=p.finalizedTick;
 canvas.setAttribute('aria-label','최종 전장 · '+p.winnerName);
 const c=canvas.getContext('2d');
 if(!c)return null;
 c.fillStyle='#10162b';c.fillRect(0,0,960,540);
 c.save();c.translate(480,287);c.scale(.68,.68);c.translate(-s.x,-s.y);
 c.beginPath();c.arc(0,0,s.world,0,Math.PI*2);c.clip();
 c.fillStyle=['#10344a','#193850','#193548','#173e44','#263151','#233854'][s.map]||'#113446';
 c.fillRect(s.x-800,s.y-500,1600,1000);
 c.strokeStyle='#b2ecff1c';c.lineWidth=2;c.beginPath();
 for(let i=-5;i<=5;i++){
  const x=(Math.floor(s.x/160)+i)*160,y=(Math.floor(s.y/160)+i)*160;
  c.moveTo(x,s.y-500);c.lineTo(x,s.y+500);c.moveTo(s.x-800,y);c.lineTo(s.x+800,y);
 }
 c.stroke();
 for(const [x,y,w,h,a] of s.walls){
  c.save();c.translate(x,y);c.rotate(a);c.fillStyle='#294460';c.strokeStyle='#75a4bd';
  c.fillRect(-w/2,-h/2,w,h);c.strokeRect(-w/2,-h/2,w,h);c.restore();
 }
 if(s.ring){
  c.beginPath();c.arc(...s.ring,0,Math.PI*2);c.lineWidth=6;c.strokeStyle='#66eeff';c.stroke();
  c.rect(s.x-800,s.y-500,1600,1000);c.fillStyle='#6e52c95c';c.fill('evenodd');
 }
 c.restore();
 const r=Math.min(150,s.radius*.68);
 canvas.style.setProperty('--hero-offset',(r/540*100)+'%');
 c.textAlign='center';c.textBaseline='middle';
 c.beginPath();c.arc(480,287,r+5,0,Math.PI*2);c.strokeStyle='#ffd75f';c.lineWidth=4;c.stroke();
 c.font=2*r+'px sans-serif';c.fillText(p.emoji,480,287);
 return canvas;
}
