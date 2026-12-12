// A five-minute clock like the existing four-team load fixture, with natural
// match ends. A new round only starts if the authority finishes the match.
import {runLoad} from '../../tools/load/run.mjs';
import {summarizeLong} from './smoothness-long.mjs';
import fs from 'node:fs';
const dir='artifacts/v36-2/stability';
fs.mkdirSync(dir,{recursive:true});
const load=await runLoad({players:30,seconds:315,naturalRematch:true,out:'artifacts/v36-2/long-local.json'});
const result=summarizeLong(load);
fs.writeFileSync(dir+'/capture-long.json',JSON.stringify(result,null,2));
if(!result.pass)process.exitCode=1;
