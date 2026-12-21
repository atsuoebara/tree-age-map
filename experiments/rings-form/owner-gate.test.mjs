import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ownerGate} from './owner-gate.mjs';
import {createDummyBundle,dummyAssetPaths} from './dummy-delivery-fixture.mjs';
import {prepareDummyDeployment} from './dummy-deployment-preflight.mjs';
import {readFileSync,readdirSync,rmSync} from 'node:fs';
import {join,relative} from 'node:path';
import {createHash} from 'node:crypto';
const now=Date.parse('2026-12-20T00:00:00Z');
const host='form-private.example.workers.dev';
const origin='https://'+host;
const secret='A'.repeat(43); // synthetic only, never use in a real deployment
const auth='Basic '+btoa('atsuo:'+secret);
function fixture(extra={}) {
  const calls=[];
  const env={RR_FORM_ENABLED:'true',RR_FORM_EXPIRES:new Date(now+86400000).toISOString(),RR_FORM_HOST:host,
    RR_FORM_SECRET:secret,ASSETS:{fetch:async request=>{calls.push(request);return new Response(request.method==='HEAD'?null:'fixture',{headers:{'Content-Type':'text/plain','Set-Cookie':'bad=1','Location':'https://example.org'}});}},...extra};
  const req=(path='/',options={})=>new Request(origin+path,{...options,headers:{Authorization:auth,Cookie:'not-forwarded',...options.headers}});
  return {calls,env,req,run:(request=req())=>ownerGate(request,env,now)};
}
for(const [name,extra] of Object.entries({
  disabled:{RR_FORM_ENABLED:'false'},missing:{RR_FORM_ENABLED:undefined},expired:{RR_FORM_EXPIRES:new Date(now).toISOString()},
  malformed:{RR_FORM_EXPIRES:'bad'},dateOnly:{RR_FORM_EXPIRES:'2026-12-21'},
  offset:{RR_FORM_EXPIRES:'2026-12-21T09:00:00.000+09:00'},missingMillis:{RR_FORM_EXPIRES:'2026-12-21T00:00:00Z'},
  impossibleDate:{RR_FORM_EXPIRES:'2026-12-32T00:00:00.000Z'},farFuture:{RR_FORM_EXPIRES:new Date(now+8*86400000).toISOString()},
  weak:{RR_FORM_SECRET:'123'},noncanonicalSecret:{RR_FORM_SECRET:'A'.repeat(42)+'B'},paddedSecret:{RR_FORM_SECRET:'A'.repeat(43)+'='},missingHost:{RR_FORM_HOST:undefined},missingAssets:{ASSETS:undefined}
})) test('closed: '+name,async()=>{const f=fixture(extra);assert.equal((await f.run()).status,404);assert.equal(f.calls.length,0);});
for(const [name,make,status] of [
  ['wrong host',f=>new Request('https://other.example.workers.dev/'),404],
  ['HTTP',f=>new Request('http://'+host+'/'),404],
  ['anonymous',f=>f.req('/',{headers:{Authorization:''}}),401],
  ['wrong password',f=>f.req('/',{headers:{Authorization:'Basic '+btoa('atsuo:wrong')}}),401],
  ['direct anonymous model',f=>f.req('/pose_landmarker_lite.task',{headers:{Authorization:''}}),401],
  ['direct anonymous WASM',f=>f.req('/vendor/wasm/vision_wasm_internal.wasm',{headers:{Authorization:''}}),401],
  ['POST',f=>f.req('/',{method:'POST',body:'video'}),405],
  ['query',f=>f.req('/?data=video'),404],
  ['unknown',f=>f.req('/README.md'),404],
  ['encoded path',f=>f.req('/%69ndex.html'),404]
]) test(name,async()=>{const f=fixture();const r=await f.run(make(f));assert.equal(r.status,status);assert.equal(f.calls.length,0);assert.match(r.headers.get('cache-control'),/no-store/);if(status===401)assert.match(r.headers.get('www-authenticate'),/^Basic /);});
test('owner can GET each exact asset; secrets and cookies never forwarded',async()=>{
  const f=fixture();
  for(const p of ['/','/index.html','/style.css','/app.mjs','/metrics.mjs','/pose_landmarker_lite.task','/vendor/vision_bundle.mjs','/vendor/wasm/vision_wasm_internal.js','/vendor/wasm/vision_wasm_internal.wasm','/vendor/wasm/vision_wasm_nosimd_internal.js','/vendor/wasm/vision_wasm_nosimd_internal.wasm']){
    const r=await f.run(f.req(p));assert.equal(r.status,200);assert.equal(await r.text(),'fixture');
    assert.equal(r.headers.get('set-cookie'),null);assert.equal(r.headers.get('location'),null);
    assert.match(r.headers.get('cache-control'),/no-store/);assert.match(r.headers.get('content-security-policy'),/connect-src 'self'/);
    const forwarded=f.calls.at(-1);assert.equal(forwarded.url,origin+(p==='/'?'/index.html':p));assert.equal([...forwarded.headers].length,0);assert.equal(forwarded.redirect,'manual');
  }
});
test('HEAD and failure are closed',async()=>{const f=fixture();const r=await f.run(f.req('/',{method:'HEAD'}));assert.equal(r.status,200);assert.equal(await r.text(),'');assert.equal(f.calls[0].method,'HEAD');
  for(const fetch of [async()=>new Response(null,{status:302,headers:{Location:'https://example.org'}}),async()=>{throw Error('test');}]){
    assert.ok([404,503].includes((await fixture({ASSETS:{fetch}}).run()).status));
  }
});

test('expiry boundary and explicit disable close every recognized route',async()=>{
  const full=['/','/index.html','/style.css','/app.mjs','/metrics.mjs','/pose_landmarker_lite.task','/vendor/vision_bundle.mjs','/vendor/wasm/vision_wasm_internal.js','/vendor/wasm/vision_wasm_internal.wasm','/vendor/wasm/vision_wasm_nosimd_internal.js','/vendor/wasm/vision_wasm_nosimd_internal.wasm'];
  const f=fixture({RR_FORM_EXPIRES:new Date(now+1).toISOString()});
  assert.equal((await f.run()).status,200);
  f.calls.length=0;
  for(const p of full)for(const method of ['GET','HEAD']){
    assert.equal((await ownerGate(f.req(p,{method}),f.env,now+1)).status,404);
    assert.equal((await ownerGate(f.req(p,{method}),{...f.env,RR_FORM_ENABLED:'false'},now)).status,404);
  }
  assert.equal(f.calls.length,0);
});

test('synthetic delivery bundle only contains inert unique assets and gate verifies exact bytes',async()=>{
  const b=createDummyBundle();
  try{
    const actual=readdirSync(b.assets,{recursive:true,withFileTypes:true})
      .filter(e=>e.isFile()).map(e=>'/'+relative(b.assets,join(e.parentPath,e.name)).replaceAll('\\','/')).sort();
    assert.deepEqual(actual,[...dummyAssetPaths].sort());
    assert.equal(new Set(b.manifest.map(m=>m.sha256)).size,dummyAssetPaths.length);
    const manifest=new Map(b.manifest.map(m=>[m.path,m]));
    const calls=[];
    const f=fixture({ASSETS:{fetch:async request=>{
      calls.push(request);const p=new URL(request.url).pathname;
      if(!manifest.has(p))return new Response(null,{status:404});
      const bytes=readFileSync(join(b.assets,p.slice(1)));
      return new Response(request.method==='HEAD'?null:bytes,{headers:{'Content-Type':'text/plain','Content-Length':String(bytes.length)}});
    }}});
    for(const p of ['/',...dummyAssetPaths]){
      const m=manifest.get(p==='/'?'/index.html':p);
      for(const method of ['GET','HEAD']){
        const r=await f.run(f.req(p,{method}));assert.equal(r.status,200);assert.equal(r.headers.get('content-length'),String(m.bytes));
        const body=Buffer.from(await r.arrayBuffer());
        if(method==='HEAD')assert.equal(body.length,0);
        else{assert.match(body.toString(),/RINGS_FORM_DUMMY_ONLY/);assert.ok(body.length<250);assert.equal(createHash('sha256').update(body).digest('hex'),m.sha256);}
        assert.equal((await f.run(f.req(p,{method,headers:{Authorization:''}}))).status,401);
      }
    }
    assert.equal(calls.length,(dummyAssetPaths.length+1)*2);
    for(const p of ['/DUMMY-MANIFEST.json','/owner-gate.mjs','/wrangler.jsonc'])assert.equal((await f.run(f.req(p))).status,404);
  }finally{rmSync(b.dir,{recursive:true,force:true});}
});

test('dummy preflight config is disabled, has worker-first on every route, no secret or paid bindings',async()=>{
  const b=prepareDummyDeployment();
  try{
    const cfg=JSON.parse(readFileSync(join(b.dir,'wrangler.json'),'utf8'));
    assert.deepEqual(cfg,b.config);
    assert.match(cfg.name,/^rr-form-dummy-[0-9a-f]{16}$/);
    assert.equal(cfg.workers_dev,true);assert.equal(cfg.preview_urls,false);assert.deepEqual(cfg.routes,[]);
    assert.deepEqual(cfg.vars,{RR_FORM_ENABLED:'false'});
    assert.deepEqual(cfg.assets,{directory:'./assets',binding:'ASSETS',run_worker_first:true,html_handling:'none',not_found_handling:'none'});
    assert.deepEqual(cfg.observability,{enabled:false,logs:{enabled:false,invocation_logs:false,persist:false},traces:{enabled:false,persist:false},issues:{enabled:false}});
    assert.deepEqual(Object.keys(cfg).sort(),['name','main','compatibility_date','workers_dev','preview_urls','routes','assets','observability','vars'].sort());
    const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
    assert.equal(b.evidence.gateSha256,hash(join(b.dir,'owner-gate.mjs')));
    assert.equal(b.evidence.configSha256,hash(join(b.dir,'wrangler.json')));
    assert.deepEqual(readdirSync(b.dir).sort(),['DUMMY-MANIFEST.json','DUMMY-PREFLIGHT.json','assets','owner-gate.mjs','wrangler.json'].sort());
    assert.equal(b.manifest.length,10);
    // An authenticated request still cannot pass when initial config is disabled.
    const f=fixture(cfg.vars);
    assert.equal((await f.run()).status,404);assert.equal(f.calls.length,0);
  }finally{rmSync(b.dir,{recursive:true,force:true});}
});
