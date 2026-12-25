// Local-only fixture builder. No real model/SDK bytes, cloud API calls or deploy config.
// The caller owns cleanup of the newly created temporary directory.
import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
export const dummyAssetPaths=Object.freeze([
  '/index.html','/style.css','/app.mjs','/metrics.mjs',
  '/pose_landmarker_lite.task','/vendor/vision_bundle.mjs',
  '/vendor/wasm/vision_wasm_internal.js','/vendor/wasm/vision_wasm_internal.wasm',
  '/vendor/wasm/vision_wasm_nosimd_internal.js','/vendor/wasm/vision_wasm_nosimd_internal.wasm'
]);
export function createDummyBundle(){
  const dir=mkdtempSync(join(tmpdir(),'rr-form-dummy-'));
  const assets=join(dir,'assets');
  mkdirSync(assets);
  const manifest=[];
  for(const path of dummyAssetPaths){
    const marker='RINGS_FORM_DUMMY_ONLY '+path;
    const content=path==='/index.html'?'<!doctype html><meta charset="utf-8"><title>Rings Form dummy</title><p>'+marker+'</p>\n':
      /\.(mjs|js|css)$/.test(path)?'/* '+marker+' */\n':marker+'\n';
    const bytes=Buffer.from(content,'utf8');
    const file=join(assets,path.slice(1));
    mkdirSync(dirname(file),{recursive:true});
    writeFileSync(file,bytes,{flag:'wx'});
    manifest.push({path,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
  }
  // Never include the manifest in assets; it is local audit evidence only.
  writeFileSync(join(dir,'DUMMY-MANIFEST.json'),JSON.stringify({kind:'synthetic-only',assets:manifest},null,2)+'\n',{flag:'wx'});
  return {dir,assets,manifest};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  const bundle=createDummyBundle();
  console.log(JSON.stringify(bundle,null,2));
}
