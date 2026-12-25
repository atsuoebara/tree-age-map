// Creates only a disabled, inert dummy rollout directory. Never deploys/authenticates.
import {copyFileSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {createDummyBundle} from './dummy-delivery-fixture.mjs';
const sha256=b=>createHash('sha256').update(b).digest('hex');
export function prepareDummyDeployment(){
  const bundle=createDummyBundle();
  try{
    const name='rr-form-dummy-'+randomBytes(8).toString('hex');
    const config={
      name,main:'owner-gate.mjs',compatibility_date:'2026-12-22',
      workers_dev:true,preview_urls:false,routes:[],
      assets:{directory:'./assets',binding:'ASSETS',run_worker_first:true,html_handling:'none',not_found_handling:'none'},
      observability:{enabled:false,logs:{enabled:false,invocation_logs:false,persist:false},traces:{enabled:false,persist:false},issues:{enabled:false}},
      vars:{RR_FORM_ENABLED:'false'}
    };
    const gate=join(bundle.dir,'owner-gate.mjs');
    copyFileSync(fileURLToPath(new URL('./owner-gate.mjs',import.meta.url)),gate);
    const cfg=join(bundle.dir,'wrangler.json');
    writeFileSync(cfg,JSON.stringify(config,null,2)+'\n',{flag:'wx'});
    // Evidence never goes into assets, no actual account, host, expiry, secret, token or deploy instruction.
    const evidence={kind:'dummy-disabled-only',name,gateSha256:sha256(readFileSync(gate)),configSha256:sha256(readFileSync(cfg)),assets:bundle.manifest};
    writeFileSync(join(bundle.dir,'DUMMY-PREFLIGHT.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
    return {...bundle,config,evidence};
  }catch(e){rmSync(bundle.dir,{recursive:true,force:true});throw e;}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  const b=prepareDummyDeployment();
  console.log(JSON.stringify({dir:b.dir,evidence:b.evidence},null,2));
}
