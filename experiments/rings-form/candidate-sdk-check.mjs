// Isolated candidate check: no deployment, no real user assets, no repo writes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'rr-form-candidate-'));
const version='1.5.0';
const integrity='sha512-xO/MMBsBGxJAdFMWOh4B95tPC4sP1p7qIYL3M3Is69r/h7/Vc0dfYAj4+MQRXQDG8TwwPzflgldiH/2FGrX6EQ==';
const used=['vision_bundle.mjs','wasm/vision_wasm_internal.js','wasm/vision_wasm_internal.wasm','wasm/vision_wasm_module_internal.js','wasm/vision_wasm_module_internal.wasm'];
const read=p=>fs.readFileSync(p);
const hash=p=>createHash('sha256').update(read(p)).digest('hex');
function run(cmd,args,options={}) {
  const r=spawnSync(cmd,args,{cwd:temp,encoding:'utf8',stdio:['ignore','pipe','inherit'],maxBuffer:16*1024*1024,...options});
  if(r.error)throw r.error;
  assert.equal(r.status,0,cmd+' '+args.join(' '));
  return r.stdout;
}
try {
  const [pkg]=JSON.parse(run('npm',['pack','@mediapipe/tasks-vision@'+version,'--ignore-scripts','--json','--fetch-retries=0','--fetch-timeout=30000','--registry=https://registry.npmjs.org']));
  assert.equal(pkg.name,'@mediapipe/tasks-vision');assert.equal(pkg.version,version);
  assert.equal(pkg.integrity,integrity);
  const archive=path.join(temp,path.basename(pkg.filename));
  assert.equal('sha512-'+createHash('sha512').update(read(archive)).digest('base64'),integrity);
  const selected=['package.json','LICENSE','NOTICE',...used];
  const vendor=path.join(temp,'node_modules','@mediapipe','tasks-vision');
  fs.mkdirSync(vendor,{recursive:true});
  // Extract only known files from the integrity-pinned archive; no scripts.
  run('tar',['-xzf',archive,'-C',vendor,'--strip-components=1',...selected.map(p=>'package/'+p)]);
  for(const p of selected)assert.ok(fs.lstatSync(path.join(vendor,p)).isFile(),p);
  const meta=JSON.parse(read(path.join(vendor,'package.json')).toString());
  assert.equal(meta.name,pkg.name);assert.equal(meta.version,version);assert.equal(meta.license,'Apache-2.0');
  const license=read(path.join(vendor,'LICENSE')).toString('utf8');
  const notice=read(path.join(vendor,'NOTICE')).toString('utf8');
  assert.match(license,/Apache License/i);assert.match(license,/Version 2\.0/);
  assert.ok(notice.length>1000);
  const noticeLines=notice.split(/\r?\n/);
  const reviewLeads=noticeLines.flatMap((line,i)=>/GNU GENERAL PUBLIC LICENSE|Mozilla Public License|corresponding source|offer to provide source|source code must be made available/i.test(line)?[{line:i+1,context:noticeLines.slice(Math.max(0,i-3),i+4)}]:[]).slice(0,20);
  const categories=[['Apache',/Apache License/gi],['MIT',/MIT License|Permission is hereby granted, free of charge/gi],['BSD',/BSD [23]-Clause|Redistribution and use in source and binary forms/gi],['GPL',/GNU GENERAL PUBLIC LICENSE/gi],['LGPL',/GNU LESSER GENERAL PUBLIC LICENSE/gi],['MPL',/Mozilla Public License/gi],['source obligation',/corresponding source|offer to provide source|source code must be made available/gi],['copyright',/copyright/gi]];
  console.log('CANDIDATE_NOTICE_EVIDENCE '+JSON.stringify({version,integrity,inventory:selected.map(p=>({path:p,bytes:fs.statSync(path.join(vendor,p)).size,sha256:hash(path.join(vendor,p))})),terms:categories.map(([term,regex])=>({term,occurrences:[...notice.matchAll(regex)].length})),noticeOpening:noticeLines.slice(0,30),reviewLeads,assetSizeWithin25MiB:used.every(p=>fs.statSync(path.join(vendor,p)).size<=25*1024*1024)}));
  // Keyword counts are review leads, not a legal determination or a component-to-binary map.
  for(const p of ['app.mjs','metrics.mjs','index.html','style.css','pose_landmarker_lite.task','server.mjs','browser.test.mjs']){
    fs.copyFileSync(path.join(root,p),path.join(temp,p));
  }
  fs.symlinkSync(path.join(root,'node_modules','playwright'),path.join(temp,'node_modules','playwright'),'dir');
  // Adapt only the disposable copy to the candidate's exact published vision WASM paths.
  const serverFile=path.join(temp,'server.mjs');
  const original=read(serverFile).toString();
  const updated=original.replace("'vision_wasm_nosimd_internal.js','vision_wasm_nosimd_internal.wasm'","'vision_wasm_module_internal.js','vision_wasm_module_internal.wasm'");
  assert.notEqual(updated,original);fs.writeFileSync(serverFile,updated);
  // Guard before any outbound request, not just after inference.
  const browserFile=path.join(temp,'browser.test.mjs');
  const source=read(browserFile).toString();
  const patched=source
    .replace("viewport:{width:390,height:844}","viewport:{width:390,height:844},serviceWorkers:'block'")
    .replace("await page.goto(root);",`await page.addInitScript(()=>{globalThis.rrFormCspViolations=[];document.addEventListener('securitypolicyviolation',e=>{globalThis.rrFormCspViolations.push([e.effectiveDirective,e.blockedURI]);});});
  await page.route(/^https?:\\/\\//,route=>{const r=route.request();return r.method()==='GET'&&r.url().startsWith(root)?route.continue():route.abort();});
  await page.goto(root);`)
    .replace("console.log('PASS: '+engine+",`console.log('CANDIDATE_FUNCTIONAL_PASS '+engine);
  // CSP-blocked requests may not fire Playwright's request event.
  const violations=await page.evaluate(()=>globalThis.rrFormCspViolations);
  console.log('CANDIDATE_CSP_VIOLATIONS '+engine+' '+JSON.stringify(violations));
  assert.deepEqual(violations,[],'CSP violations: candidate not approved for isolated distribution');
  console.log('PASS: '+engine+`);
  assert.notEqual(patched,source);fs.writeFileSync(browserFile,patched);
  const results=[];
  for(const engine of ['chromium','webkit']){
    console.log('CANDIDATE_BROWSER '+engine);
    const result=spawnSync(process.execPath,['browser.test.mjs'],{cwd:temp,stdio:'inherit',timeout:125000,killSignal:'SIGKILL',env:{...process.env,RR_FORM_ENGINE:engine,LIBGL_ALWAYS_SOFTWARE:'1'}});
    results.push({engine,exit:result.status});if(result.error)console.log(result.error.message);
  }
  console.log('CANDIDATE_RESULTS '+JSON.stringify(results));
  assert.ok(results.every(r=>r.exit===0),'candidate failed; old version remains unchanged');
  console.log('CANDIDATE_COMPATIBILITY_PASS; no release approval');
} finally {fs.rmSync(temp,{recursive:true,force:true});}
