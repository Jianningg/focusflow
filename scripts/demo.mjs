// Re-record actual interactions and produce a 30-second narrated feature edit.
// Prerequisites: running local app and scripts/prepare-demo-voice.py (see README).
import {spawnSync} from 'node:child_process';
for(const [cmd,args] of [[process.execPath,['scripts/capture-demo-v2.mjs']],['python',['scripts/narrate-demo.py']],['python',['scripts/render-demo-v2.py']]]){
 const result=spawnSync(cmd,args,{stdio:'inherit'});
 if(result.error)throw result.error;
 if(result.status!==0)process.exit(result.status||1);
}
