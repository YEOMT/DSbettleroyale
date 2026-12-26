import path from 'node:path';
import {parse} from 'acorn';
import {simple} from 'acorn-walk';

const allowed=/^packages\/(engine|content|protocol)\/src\//;
const blocked=new Set(['window','document','WebSocket','XMLHttpRequest','fetch','indexedDB','localStorage','sessionStorage','importScripts','EventSource','navigator','firebase','PIXI','Worker','SharedWorker','require','eval','Function']);
const entry='apps/practice/worker.js';
export function checkSource(file,ast){
 const worker=file.startsWith('apps/practice/');
 const shared=allowed.test(file);
 if(!worker&&!shared&&!file.startsWith('apps/client/src/'))return;
 function dependency(node){
  if(!node.source)return;
  const ref=node.source.value;
  if(typeof ref!=='string')throw Error('Unresolved import '+file);
  const target=path.posix.normalize(path.posix.join(path.posix.dirname(file),ref));
  if(shared||worker){
   if(!ref.startsWith('.')||!allowed.test(target))throw Error('Forbidden practice dependency '+file+' -> '+ref);
  }else if(!['pixi.js','qrcode'].includes(ref)&&(!ref.startsWith('.')||
   !/^(apps\/client\/|packages\/(content|protocol)\/|packages\/engine\/src\/movement\/)/.test(target)))
   throw Error('Full engine or external import in client '+file+' -> '+ref);
 }
 simple(ast,{ImportDeclaration:dependency,ExportNamedDeclaration:dependency,ExportAllDeclaration:dependency,ImportExpression:dependency,
  Identifier(n){if((worker||shared)&&blocked.has(n.name))throw Error('Forbidden practice capability '+file+' '+n.name);},
  MemberExpression(n){if((worker||shared)&&n.computed&&blocked.has(n.property.value))throw Error('Forbidden computed capability '+file);}
 });
}
export function sourceFixture(file,code){
 checkSource(file,parse(code,{ecmaVersion:'latest',sourceType:'module'}));
}
export function graphGuard(worker=false){
 return {name:worker?'verify-local-engine':'verify-live-client',apply:'build',
  generateBundle(_options,bundle){
   let factory=false,adapter=false;
   for(const chunk of Object.values(bundle)){
    if(chunk.type!=='chunk')continue;
    for(const raw of Object.keys(chunk.modules)){
     if(raw.startsWith('\0'))continue;
     const name=path.relative(process.cwd(),raw.split('?')[0]).replaceAll('\\','/');
     if(worker){
      if(name!==entry&&!allowed.test(name))throw Error('Foreign Worker module '+name);
      factory ||= name==='packages/engine/src/practice/index.js';
      adapter ||= name===entry;
     }else if(name.startsWith('apps/practice/')||name.startsWith('packages/engine/')&&!name.startsWith('packages/engine/src/movement/')){
      throw Error('Engine leaked into live graph '+name);
     }
    }
   }
   if(worker&&(!factory||!adapter))throw Error('Practice entry graph missing');
   if(!worker){
    const chunks=Object.values(bundle),workerAsset=chunks.find(e=>e.type==='asset'&&/\/worker-[\w-]+\.js$/.test(e.fileName));
    const html=chunks.find(e=>e.fileName==='index.html');
    if(!workerAsset||html?.source.includes(workerAsset.fileName))throw Error('Worker absent or preloaded');
    const entryChunk=chunks.find(c=>c.type==='chunk'&&c.isEntry);
    if(!entryChunk||entryChunk.code.includes(workerAsset.fileName)||!chunks.some(c=>c.type==='chunk'&&c.isDynamicEntry&&c.code.includes(workerAsset.fileName)))
     throw Error('Practice must be loaded on demand');
   }
  }
 };
}
