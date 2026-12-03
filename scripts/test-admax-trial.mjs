import assert from 'node:assert/strict';
import {handle} from './admax-worker-trial.mjs';
import {readFile} from 'node:fs/promises';
import {testLoader} from './test-admax-loader.mjs';
const start='2026-12-01T00:00:00Z',end='2026-12-15T00:00:00Z',now=Date.parse(start);
const env={ADMAX_ENABLED:'true',ADMAX_START_UTC:start,ADMAX_END_UTC:end};
const req={url:'https://ads.runnersrings.com/frame/auto01',method:'GET',cf:{country:'JP'},headers:new Headers({'sec-fetch-dest':'iframe','sec-fetch-site':'same-site'})};
for(const [name,r,e,t,ok] of [
 ['JP',req,env,now,true],
 ['off',req,{},now,false],
 ['old route',{...req,url:req.url.replace('auto01','sp01')},env,now,false],
 ['early',req,env,now-1,false],
 ['expired',req,env,Date.parse(end),false],
 ['too long',req,{...env,ADMAX_END_UTC:'2026-12-16T00:00:00Z'},now,false],
 ['invalid dates',req,{...env,ADMAX_END_UTC:'bad'},now,false],
 ...['DE','GB','US','T1','XX'].map(country=>[country,{...req,cf:{country}},env,now,false]),
 ['unknown', {...req,cf:undefined},env,now,false],
 ['query',{...req,url:req.url+'?x=1'},env,now,false],
 ['http',{...req,url:req.url.replace('https:','http:')},env,now,false],
 ['host',{...req,url:'https://other.example/frame/auto01'},env,now,false],
 ['direct',{...req,headers:new Headers()},env,now,false],
 ['post',{...req,method:'POST'},env,now,false],
 ['cross-site',{...req,headers:new Headers({'sec-fetch-dest':'iframe','sec-fetch-site':'cross-site'})},env,now,false]
]){
 const res=handle(r,e,t),body=await res.text();
 assert.equal(body.includes('https://adm.shinobi.jp/st/t.js'),ok,name);
 assert.equal(body.includes('23c2aba925e8a3fe755be202461e9b2a'),ok,name);
 assert.match(res.headers.get('cache-control'),/no-store/);
 assert.equal(res.headers.get('referrer-policy'),ok?'origin':'no-referrer',name);
 if(ok){assert.match(body,/class="admax-switch"/);assert.match(body,/type: "switch"/);assert.match(body,/width:100%;height:100%/);const csp=res.headers.get('content-security-policy');assert.match(csp,/sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox/);assert.equal(csp.includes('allow-same-origin'),false);}
 console.log('PASS',name);
}
await testLoader(await readFile(new URL('../rr-admax.js',import.meta.url),'utf8'));
