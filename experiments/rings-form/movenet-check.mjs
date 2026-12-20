// Only public fixtures. First retrieval is an evidence-gathering candidate, not a release pin.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url)),temp=fs.mkdtempSync(path.join(os.tmpdir(),'rr-movenet-'));
const run=(cmd,args,opts={})=>{const r=spawnSync(cmd,args,{cwd:temp,encoding:'utf8',stdio:['ignore','pipe','inherit'],timeout:65000,maxBuffer:16*1024*1024,...opts});if(r.error)throw r.error;assert.equal(r.status,0,cmd+' '+args.join(' '));return r.stdout;};
const digest=(p,alg='sha256',enc='hex')=>createHash(alg).update(fs.readFileSync(p)).digest(enc);
try{
 const [pkg]=JSON.parse(run('npm',['pack','@tensorflow/tfjs@4.22.0','--ignore-scripts','--json','--fetch-retries=0','--fetch-timeout=30000','--registry=https://registry.npmjs.org']));
 assert.equal(pkg.name,'@tensorflow/tfjs');assert.equal(pkg.version,'4.22.0');
 const packageArchive=path.join(temp,path.basename(pkg.filename));
 const pinnedIntegrity='sha512-0TrIrXs6/b7FLhLVNmfh8Sah6JgjBPH4mZ8JGb7NU6WW+cx00qK5BcAZxw7NCzxj6N8MRAIfHq+oNbPUNG5VAg==';
 assert.equal(pkg.integrity,pinnedIntegrity);
 assert.equal('sha512-'+digest(packageArchive,'sha512','base64'),pinnedIntegrity);
 const vendor=path.join(temp,'vendor');fs.mkdirSync(vendor);
 const names=pkg.files.map(f=>f.path);
 // Upstream recommends its ES2017 build to avoid the legacy polyfill's Function constructor.
 const bundlePath=['dist/tf.es2017.min.js','dist/tf.es2017.js'].find(p=>names.includes(p));
 assert.ok(bundlePath,'official ES2017 bundle missing; do not downgrade CSP');
 const noticeCandidates=names.filter(n=>/licen[cs]e|notice|copyright|third[-_ ]?party|sbom/i.test(n));
 const rootLicense=names.find(n=>/^LICENSE(?:\\.txt|\\.md)?$/i.test(n));
 console.log('MOVENET_PACKAGE_NOTICE '+JSON.stringify({rootLicense:rootLicense||null,noticeCandidates}));
 run('tar',['-xzf',packageArchive,'-C',vendor,'--strip-components=1','package/'+bundlePath,'package/package.json',...(rootLicense?['package/'+rootLicense]:[])]);
 // Only a local compatibility experiment. Source license is not a bundled-notice approval.
 if(!rootLicense)run('curl',['--fail','--location','--proto','=https','--proto-redir','=https','--max-time','30','https://raw.githubusercontent.com/tensorflow/tfjs/tfjs-v4.22.0/LICENSE','-o',path.join(vendor,'SOURCE-LICENSE')]);
 const actualLicense=path.join(vendor,rootLicense||'SOURCE-LICENSE');
 assert.match(fs.readFileSync(actualLicense,'utf8'),/Apache License/i);
 const meta=JSON.parse(fs.readFileSync(path.join(vendor,'package.json'),'utf8'));
 assert.equal(meta.license,'Apache-2.0');
 assert.equal(digest(path.join(vendor,bundlePath)),'a1f9e32fd9b373cf394905050cf0c8c66238b34925846c065db00d2a34d1c040');
 console.log('MOVENET_SDK '+JSON.stringify({version:pkg.version,integrity:pkg.integrity,bundlePath,jsSha256:digest(path.join(vendor,bundlePath)),licenseSha256:digest(actualLicense),licenseOrigin:rootLicense?'npm-root-file':'upstream-source-tag-only',noticeCandidates}));
 const url='https://www.kaggle.com/api/v1/models/google/movenet/tfJs/singlepose-lightning/4/download';
 run('curl',['--fail','--location','--proto','=https','--proto-redir','=https','--max-time','60','--max-filesize','35000000',url,'-o','model.tar.gz']);
 const archiveSha=digest(path.join(temp,'model.tar.gz'));
 console.log('MOVENET_ARCHIVE '+JSON.stringify({url,sha256:archiveSha,bytes:fs.statSync(path.join(temp,'model.tar.gz')).size}));
 // The graph and shards are the actual execution inputs; check all three individually (tar metadata may vary).
 // Only graph JSON and named tensor shards, reject symlinks/unknown members and path traversal.
 const modelDir=path.join(vendor,'movenet');fs.mkdirSync(modelDir);
 run('python3',['-c',`import tarfile,pathlib,re,sys
dest=pathlib.Path(sys.argv[1])
with tarfile.open("model.tar.gz","r:*") as t:
 seen=set()
 for m in t.getmembers():
  if m.isdir(): continue
  name=pathlib.PurePosixPath(m.name)
  if not m.isfile() or name.is_absolute() or ".." in name.parts or len(name.parts)!=1 or not re.fullmatch(r"model\\.json|group[0-9]+-shard[0-9]+of[0-9]+\\.bin",name.name) or name.name in seen or m.size>25*1024*1024: raise ValueError("unexpected model archive member: "+m.name)
  seen.add(name.name)
  (dest/name.name).write_bytes(t.extractfile(m).read())
 if "model.json" not in seen: raise ValueError("missing model.json")`,modelDir]);
 const graph=JSON.parse(fs.readFileSync(path.join(modelDir,'model.json'),'utf8'));
 assert.equal(graph.format,'graph-model');
 const shards=graph.weightsManifest.flatMap(g=>g.paths);
 assert.ok(shards.length>0&&shards.every(p=>/^group[0-9]+-shard[0-9]+of[0-9]+\.bin$/.test(p)&&fs.statSync(path.join(modelDir,p)).isFile()));
 const expectedGraph={'model.json':'c65a3447162efa0c42af29498a4b151f4415b36ff3ae6fae2b28a32e840dcbfb','group1-shard1of2.bin':'b42c3232bf13b0efc691d3f0693dd3fc74404f709b1deee0a271828af6dbbea2','group1-shard2of2.bin':'8253ab965aa3122c08f331777ca395ce9ca19bb9e7cb278b99de1c46dbdeb6dc'};
 const graphFiles=['model.json',...new Set(shards)];assert.deepEqual([...graphFiles].sort(),Object.keys(expectedGraph).sort());
 for(const p of graphFiles)assert.equal(digest(path.join(modelDir,p)),expectedGraph[p],p);
 console.log('MOVENET_GRAPH '+JSON.stringify(graphFiles.map(p=>({path:p,bytes:fs.statSync(path.join(modelDir,p)).size,sha256:digest(path.join(modelDir,p))}))));
 for(const p of ['app.mjs','metrics.mjs','index.html','style.css','server.mjs','browser.test.mjs','movenet-engine.mjs','movenet-adapter.mjs'])fs.copyFileSync(path.join(root,p),path.join(temp,p));
 // Public upstream TF.js fixture, only used in this isolated candidate.
 const fixtureUrl='https://raw.githubusercontent.com/tensorflow/tfjs-models/c731b9ebbd6f4c9e8bf99b0df76bbdbf9c25b07f/pose-detection/test_data/pose.jpg';
 const fixturePath=path.join(temp,'tfjs-pose.jpg');
 run('curl',['--fail','--location','--proto','=https','--proto-redir','=https','--max-time','30','--max-filesize','5000000',fixtureUrl,'-o',fixturePath]);
 console.log('MOVENET_FIXTURE '+JSON.stringify({url:fixtureUrl,sha256:digest(fixturePath)}));
 const engineFile=path.join(temp,'movenet-engine.mjs');
 const engineCode=fs.readFileSync(engineFile,'utf8');
 const diagnostic=engineCode.replace('const model=await tf.loadGraphModel','let firstFrame=true;\n  const model=await tf.loadGraphModel').replace('return {landmarks:[moveNetLandmarks(await single.data(),box)]};',`const raw=await single.data(); const points=moveNetLandmarks(raw,box);\n        if(firstFrame){firstFrame=false;console.warn('MOVENET_SCORE_DIAGNOSTIC '+JSON.stringify({dimensions:[video.videoWidth,video.videoHeight],box,score:Array.from(raw).filter((_,i)=>i%3===2).map(x=>Number(x.toFixed(3))),mapped:points.map((p,i)=>[i,Number(p.visibility.toFixed(3))]).filter(Boolean)}));}\n        return {landmarks:[points]};`);
 assert.notEqual(diagnostic,engineCode);fs.writeFileSync(engineFile,diagnostic);
 fs.mkdirSync(path.join(temp,'node_modules'));fs.symlinkSync(path.join(root,'node_modules','playwright'),path.join(temp,'node_modules','playwright'),'dir');
 const appFile=path.join(temp,'app.mjs'),app=fs.readFileSync(appFile,'utf8');
 const start=app.indexOf("   const {FilesetResolver,PoseLandmarker}"),end=app.indexOf("   if(control.signal.aborted",start);
 assert.ok(start>=0&&end>start);
 fs.writeFileSync(appFile,app.slice(0,start)+"   const {createMoveNet}=await import('/movenet-engine.mjs');\n   model=await createMoveNet();\n"+app.slice(end).replace('const detected=model.detectForVideo','const detected=await model.detectForVideo'));
 const serverFile=path.join(temp,'server.mjs'),server=fs.readFileSync(serverFile,'utf8');
 const a=server.indexOf('const files=new Map('),b=server.indexOf('const types=',a);assert.ok(a>=0&&b>a);
 const files=[['/','index.html'],['/index.html','index.html'],...['style.css','app.mjs','metrics.mjs','movenet-engine.mjs','movenet-adapter.mjs'].map(p=>['/'+p,p]),['/vendor/tf.es2017.js','vendor/'+bundlePath],...['model.json',...new Set(shards)].map(p=>['/vendor/movenet/'+p,'vendor/movenet/'+p])];
 fs.writeFileSync(serverFile,server.slice(0,a)+'const files=new Map('+JSON.stringify(files)+');\n'+server.slice(b).replace("const types={","const types={'.json':'application/json','.bin':'application/octet-stream',"));
 const browserFile=path.join(temp,'browser.test.mjs'),browser=fs.readFileSync(browserFile,'utf8');
 const patched=browser.replace("assert.ok(positive.some(v=>v!=='—'),'expected at least one valid sample metric');","const hasPositive=positive.some(v=>v!=='—');console.log('MOVENET_POSITIVE '+engine+' '+hasPositive);").replace("viewport:{width:390,height:844}","viewport:{width:390,height:844},serviceWorkers:'block'").replace("await page.goto(root);",`await page.addInitScript(()=>{globalThis.rrFormCspViolations=[];document.addEventListener('securitypolicyviolation',e=>globalThis.rrFormCspViolations.push([e.effectiveDirective,e.blockedURI]));});
  await page.route(/^https?:\\/\\//,route=>{const r=route.request();return r.method()==='GET'&&r.url().startsWith(root)?route.continue():route.abort();});
  await page.goto(root);`).replace("console.log('PASS: '+engine+",`assert.deepEqual(await page.evaluate(()=>globalThis.rrFormCspViolations),[],'external attempts not permitted');\n  assert.ok(hasPositive,'expected at least one valid sample metric');
  console.log('MOVENET_FUNCTIONAL_PASS '+engine);
  console.log('PASS: '+engine+`);
 assert.notEqual(patched,browser);fs.writeFileSync(browserFile,patched);
 const results=[];
 for(const engine of ['chromium','webkit']){
   const r=spawnSync(process.execPath,['browser.test.mjs'],{cwd:temp,stdio:'inherit',timeout:125000,killSignal:'SIGKILL',env:{...process.env,RR_FORM_ENGINE:engine,RR_FORM_SAMPLE:fixturePath,LIBGL_ALWAYS_SOFTWARE:'1'}});results.push({engine,exit:r.status});if(r.error)console.log(r.error.message);
 }
 console.log('MOVENET_RESULTS '+JSON.stringify(results));
 assert.ok(results.every(r=>r.exit===0),'MoveNet candidate incomplete or failed');
}finally{fs.rmSync(temp,{recursive:true,force:true});}
