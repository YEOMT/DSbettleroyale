import {writeProperty} from './dom-write.js';

// The scoreboard does not consume --br-cap-bottom: only its independently
// positioned siblings do. Update that one-way dependency before paint. Deferring
// this write to rAF leaves one already-painted frame at the previous height.
// Other HUD listeners still run in one coalesced callback outside RO delivery.
export function observeCaptureLayout(element){
 let frame=null;
 const cancel=()=>{if(frame!==null)cancelAnimationFrame(frame);frame=null;};
 const measure=()=>{
  if(element.classList.contains('br-hidden'))return;
  const bottom=Math.ceil(element.getBoundingClientRect().bottom)+'px';
  if(document.body.style.getPropertyValue('--br-cap-bottom')===bottom)return;
  writeProperty(document.body,'--br-cap-bottom',bottom);
  if(frame===null)frame=requestAnimationFrame(()=>{
   frame=null;if(!element.classList.contains('br-hidden'))document.dispatchEvent(new Event('dsbr-hud-layout'));
  });
 };
 const observer=new ResizeObserver(measure);
 observer.observe(element);return {observer,cancel,measure};
}
