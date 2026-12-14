import fs from 'node:fs';
import path from 'node:path';

export function checkStatic(plan){
 if(plan.docsOnly){
  // Deleted pages have no outgoing links, check incoming links too in that case.
  const pages=plan.files.some(file=>!fs.existsSync(file))
   ?['README.md',...fs.readdirSync('docs',{recursive:true}).filter(f=>f.endsWith('.md')).map(f=>path.join('docs',f))]
   :plan.files;
  for(const file of pages){
   const md=fs.readFileSync(file,'utf8').replace(/^```[\s\S]*?^```/gm,'');
   for(const [,url] of md.matchAll(/\]\(<?([^)>\s]+)/g)){
    if(/^(?:[\w+.-]+:|#|\/\/)/.test(url))continue;
    const target=decodeURIComponent(url.split(/[?#]/)[0]);
    const local=path.resolve(target.startsWith('/')?'.':path.dirname(file),target.replace(/^\//,''));
    if(path.relative('.',local).startsWith('..')||!fs.existsSync(local))throw Error('MISSING_RELATIVE_LINK '+file+' '+url);
   }
  }
 }
 if(plan.areas.includes('presentation')||plan.areas.includes('ui')){
  const files=new Set(['apps/client/src/art/title364.webp','apps/client/src/art/lobby364.webp',
   ...plan.files.filter(f=>/^apps\/client\/.*\.(webp|png|jpe?g|avif)$/i.test(f)&&fs.existsSync(f))]);
  for(const file of files){
   const limit=/mobile/i.test(file)?150000:/lobby/i.test(file)?200000:300000;
   if(fs.statSync(file).size>limit)throw Error('IMAGE_BUDGET_EXCEEDED '+file+' '+limit);
  }
 }
}
