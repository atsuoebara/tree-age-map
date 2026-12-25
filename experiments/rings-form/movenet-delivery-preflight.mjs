// Preparation only: local manifest and in-memory gate exercise. No deploy, credentials,
// host creation, artifact upload, cloud API, or persistent asset staging.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const sha=b=>createHash('sha256').update(b).digest('hex');
const expected={
 '/index.html':null,'/style.css':null,'/app.mjs':null,'/metrics.mjs':null,
 '/movenet-engine.mjs':null,'/movenet-adapter.mjs':null,
 '/vendor/tf.es2017.js':'a1f9e32fd9b373cf394905050cf0c8c66238b34925846c065db00d2a34d1c040',
 '/vendor/movenet/model.json':'c65a3447162efa0c42af29498a4b151f4415b36ff3ae6fae2b28a32e840dcbfb',
 '/vendor/movenet/group1-shard1of2.bin':'b42c3232bf13b0efc691d3f0693dd3fc74404f709b1deee0a271828af6dbbea2',
 '/vendor/movenet/group1-shard2of2.bin':'8253ab965aa3122c08f331777ca395ce9ca19bb9e7cb278b99de1c46dbdeb6dc'
};
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.bin':'application/octet-stream'};
export function buildMoveNetGate(base){
 const a=base.indexOf('const paths = new Set('),b=base.indexOf('const policy=',a);
 assert.ok(a>=0&&b>a);assert.equal(base.slice(a,b).match(/const paths = new Set/g)?.length,1);
 assert.ok(base.includes('expires-now>7*86400000'));
 return base.slice(0,a)+'const paths = new Set('+JSON.stringify(Object.keys(expected))+');\n'+
 base.slice(b).replace('expires-now>7*86400000','expires-now>2*86400000').replace('at most one week','at most two days');
}
export async function auditMoveNetPreparation(temp,files){
 const mapping=new Map(files.filter(([url])=>url!=='/'));
 assert.deepEqual([...mapping.keys()].sort(),Object.keys(expected).sort());
 assert.equal(files.length,11);
 const bytes=new Map(),manifest=[];
 for(const [url,relative] of mapping){
   const source=path.resolve(temp,relative);
   assert.ok(source.startsWith(path.resolve(temp)+path.sep));
   assert.ok(fs.lstatSync(source).isFile()&&!fs.lstatSync(source).isSymbolicLink());
   const b=fs.readFileSync(source),hash=sha(b);
   assert.ok(b.length>0&&b.length<=25*1024*1024);
   if(expected[url])assert.equal(hash,expected[url],url);
   bytes.set(url,b);manifest.push({path:url,bytes:b.length,sha256:hash});
 }
 const html=bytes.get('/index.html').toString('utf8');
 assert.match(html,/Distribution blocked/);assert.equal((html.match(/data-notice="/g)||[]).length,6);
 const app=bytes.get('/app.mjs').toString('utf8');assert.match(app,/createMoveNet/);assert.doesNotMatch(app,/FilesetResolver,PoseLandmarker/);
 assert.doesNotMatch(bytes.get('/movenet-engine.mjs').toString('utf8'),/MOVENET_SCORE_DIAGNOSTIC/);
 const base=fs.readFileSync(fileURLToPath(new URL('./owner-gate.mjs',import.meta.url)),'utf8'),gate=buildMoveNetGate(base);
 const {ownerGate}=await import('data:text/javascript;base64,'+Buffer.from(gate).toString('base64'));
 // Entirely synthetic host, timestamp and credential; no secret is created or stored.
 const host='rr-form-mock.example.workers.dev',secret='A'.repeat(43),now=Date.UTC(2026,11,22),
 auth='Basic '+btoa('atsuo:'+secret),origin='https://'+host;
 let calls=0;
 const env={RR_FORM_ENABLED:'true',RR_FORM_HOST:host,RR_FORM_EXPIRES:new Date(now+86400000).toISOString(),RR_FORM_SECRET:secret,
 ASSETS:{async fetch(request){
   calls++;assert.equal(request.headers.get('authorization'),null);assert.equal(request.headers.get('cookie'),null);
   assert.equal(request.headers.get('referer'),null);assert.equal(request.redirect,'manual');
   const url=new URL(request.url);assert.equal(url.origin,origin);assert.equal(url.search,'');
   const body=bytes.get(url.pathname);assert.ok(body);
   return new Response(request.method==='HEAD'?null:body,{status:200,headers:{'Content-Type':mime[path.extname(url.pathname)],'Content-Length':String(body.length)}});
 }}};
 const request=(url,method='GET',token=auth)=>new Request(url,{method,headers:token?{Authorization:token,Cookie:'synthetic=1',Referer:origin+'/synthetic'}:{}});
 const verify=async(url,status,method='GET',token=auth,overrides={})=>{
   const before=calls,resp=await ownerGate(request(url,method,token),{...env,...overrides},now);
   assert.equal(resp.status,status,url);assert.equal(resp.headers.get('Cache-Control'),'private, no-store');
   assert.match(resp.headers.get('Content-Security-Policy'),/connect-src 'self'/);
   assert.equal(resp.headers.get('X-Robots-Tag'),'noindex, nofollow');
   if(status!==200){assert.equal(calls,before);assert.equal((await resp.arrayBuffer()).byteLength,0);}
   return resp;
 };
 for(const p of ['/',...mapping.keys()]){
   const b=bytes.get(p==='/'?'/index.html':p);
   const got=await verify(origin+p,200);assert.equal(sha(Buffer.from(await got.arrayBuffer())),sha(b));
   const head=await verify(origin+p,200,'HEAD');assert.equal(head.headers.get('Content-Length'),String(b.length));assert.equal((await head.arrayBuffer()).byteLength,0);
   await verify(origin+p,401,'GET','');await verify(origin+p,401,'GET','Basic invalid');
   await verify(origin+p,404,'GET',auth,{RR_FORM_ENABLED:'false'});
   await verify(origin+p,404,'GET',auth,{RR_FORM_EXPIRES:new Date(now).toISOString()});
   await verify(origin+p,404,'GET',auth,{RR_FORM_EXPIRES:new Date(now+2*86400000+1).toISOString()});
   await verify('https://other.example.workers.dev'+p,404);
 }
 for(const p of ['/DUMMY-MANIFEST.json','/manifest.json','/wrangler.json','/owner-gate.mjs','/vendor/tf.es2017.js.map','/pose_landmarker_lite.task','/vendor/vision_bundle.mjs','/unknown','/index.html?test=1'])await verify(origin+p,404);
 await verify(origin+'/index.html',405,'POST');
 const config={main:'owner-gate.mjs',workers_dev:true,preview_urls:false,routes:[],
 assets:{directory:'./assets',binding:'ASSETS',run_worker_first:true,html_handling:'none',not_found_handling:'none'},
 observability:{enabled:false,logs:{enabled:false,invocation_logs:false,persist:false},traces:{enabled:false,persist:false},issues:{enabled:false}},vars:{RR_FORM_ENABLED:'false'}};
 // This is evidence only, not a Wrangler file. No real host/name/expiry/account/token.
 console.log('MOVENET_PRIVATE_PREFLIGHT '+JSON.stringify({status:'LOCAL_PREPARATION_ONLY_NO_DEPLOY',manifest,totalBytes:manifest.reduce((n,x)=>n+x.bytes,0),baseGateSha256:sha(base),candidateGateSha256:sha(gate),config,checks:'GET/HEAD, no/wrong auth, stopped, expired, >48h, wrong host, unknown paths, query, POST; synthetic binding only'}));
 return manifest;
}
