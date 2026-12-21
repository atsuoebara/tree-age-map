import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ownerGate} from './owner-gate.mjs';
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
