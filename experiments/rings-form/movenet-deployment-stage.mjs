// G4.2: materialize exact previously audited assets into an inert rollout directory.
// No deploy, no network requests, no cloud tokens: input files must already have been
// obtained and checked by movenet-check.mjs. CI destroys the temporary directory.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {buildMoveNetGate} from './movenet-delivery-preflight.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const pins={
 'index.html':[197847,'adc190a224a7c6cf66d591fe98736471d7be7d3dc07f0b57efa07b811bd04eee'],
 'style.css':[4416,'fa75e07c7928f4e07a27f3b7320fe2cd8b3ee6b00a154ff0a488db484a914779'],
 'app.mjs':[29065,'a976a0977d7b5b3afba9884c07d5a6c9ab0c96adedcc8ec00945bb8e77dcda58'],
 'metrics.mjs':[4711,'149d5cd29c49d1fa1072dfd46855ada5e05f75ee0a6cee474ca1f6dd9846394c'],
 'movenet-engine.mjs':[1872,'fd9c68a01d049eae5309a6bf8a6f83c13a70dd6403833aea80ef89dcd7e44811'],
 'movenet-adapter.mjs':[2568,'62ae8979ad4fce71f71b9e72600bbd130df00b75ada5ad5dd22f18e81bc5c042'],
 'vendor/tf.es2017.js':[1105894,'a1f9e32fd9b373cf394905050cf0c8c66238b34925846c065db00d2a34d1c040'],
 'vendor/movenet/model.json':[168013,'c65a3447162efa0c42af29498a4b151f4415b36ff3ae6fae2b28a32e840dcbfb'],
 'vendor/movenet/group1-shard1of2.bin':[4194304,'b42c3232bf13b0efc691d3f0693dd3fc74404f709b1deee0a271828af6dbbea2'],
 'vendor/movenet/group1-shard2of2.bin':[455912,'8253ab965aa3122c08f331777ca395ce9ca19bb9e7cb278b99de1c46dbdeb6dc']
};
const gatePin='e66b49c2447a8eec831f2587e4e2a94bba47a2ddf3b15b54b1e43f754b265da2';
export function materializeDisabledTrial(temp,files){
 const dir=path.join(temp,'disabled-rollout');
 fs.mkdirSync(dir,{mode:0o700});
 try{
   const assets=path.join(dir,'assets');fs.mkdirSync(assets,{mode:0o700});
   const mapping=new Map(files.filter(([url])=>url!=='/').map(([url,source])=>[url.slice(1),source]));
   assert.deepEqual([...mapping.keys()].sort(),Object.keys(pins).sort());
   for(const [name,[size,digest]] of Object.entries(pins)){
     const source=path.resolve(temp,mapping.get(name));
     assert.ok(source.startsWith(path.resolve(temp)+path.sep));
     assert.ok(fs.lstatSync(source).isFile()&&!fs.lstatSync(source).isSymbolicLink());
     const bytes=fs.readFileSync(source);assert.equal(bytes.length,size,name);assert.equal(sha(bytes),digest,name);
     const destination=path.join(assets,name);fs.mkdirSync(path.dirname(destination),{recursive:true,mode:0o700});fs.writeFileSync(destination,bytes,{flag:'wx',mode:0o600});
     assert.equal(sha(fs.readFileSync(destination)),digest);
   }
   const base=fs.readFileSync(fileURLToPath(new URL('./owner-gate.mjs',import.meta.url)),'utf8');
   const gate=buildMoveNetGate(base);assert.equal(sha(gate),gatePin);
   fs.writeFileSync(path.join(dir,'owner-gate.mjs'),gate,{flag:'wx',mode:0o600});
   // A deliberately non-deployable review template: no Worker name, account ID,
   // secret, host or expiry and no recognized wrangler.json filename.
   const config={main:'owner-gate.mjs',compatibility_date:'2026-12-22',
     workers_dev:true,preview_urls:false,routes:[],
     assets:{directory:'./assets',binding:'ASSETS',run_worker_first:true,html_handling:'none',not_found_handling:'none'},
     observability:{enabled:false,logs:{enabled:false,invocation_logs:false,persist:false},traces:{enabled:false,persist:false},issues:{enabled:false}},
     vars:{RR_FORM_ENABLED:'false'}};
   const configText=JSON.stringify(config,null,2)+'\n';
   fs.writeFileSync(path.join(dir,'WRANGLER-REVIEW.json'),configText,{flag:'wx',mode:0o600});
   const manifest=Object.entries(pins).map(([name,[bytes,sha256]])=>({path:'/'+name,bytes,sha256}));
   const evidence={status:'DISABLED_LOCAL_REVIEW_ONLY',sourceApprovalHead:'0a013f151b00d8ca53c7285ea2b9f1e52404b7fe',gateSha256:gatePin,configSha256:sha(configText),assets:manifest};
   fs.writeFileSync(path.join(dir,'REVIEW-MANIFEST.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx',mode:0o600});
   const list=(folder)=>fs.readdirSync(folder,{withFileTypes:true}).flatMap(e=>{const p=path.join(folder,e.name);assert.ok(!e.isSymbolicLink());return e.isDirectory()?list(p):[path.relative(assets,p).split(path.sep).join('/')];});
   assert.deepEqual(list(assets).sort(),Object.keys(pins).sort());
   assert.deepEqual(fs.readdirSync(dir).sort(),['REVIEW-MANIFEST.json','WRANGLER-REVIEW.json','assets','owner-gate.mjs']);
   console.log('MOVENET_DISABLED_ROLLOUT '+JSON.stringify(evidence));
   return dir;
 }catch(e){fs.rmSync(dir,{recursive:true,force:true});throw e;}
}
