import assert from 'node:assert/strict';
import {handleExperiment,handle} from './admax-worker-trial.mjs';
const now=Date.parse('2026-12-03T04:00:00Z');
const token='a'.repeat(64);
const env={ADMAX_ENABLED:'false',ADMAX_EXP1_ENABLED:'true',ADMAX_EXP1_SECRET:token,
 ADMAX_EXP1_START_UTC:'2026-12-03T03:00:00Z',ADMAX_EXP1_END_UTC:'2026-12-03T05:00:00Z'};
const url='https://ads.runnersrings.com/experiment/sp02/permit';
function req({country='JP',origin='https://runnersrings.com',method='POST',body=JSON.stringify({token}),target=url,headers={}}={}){
 const r=new Request(target,{method,headers:{origin,'content-type':'application/json',
 'sec-fetch-site':'same-site','sec-fetch-mode':'cors',...headers},...(['GET','OPTIONS','HEAD'].includes(method)?{}:{body})});
 Object.defineProperty(r,'cf',{value:{country}});return r;
}
async function check(name,request,e,status,t=now){
 const r=await handleExperiment(request,e,t);assert.equal(r.status,status,name);
 assert.match(r.headers.get('cache-control'),/no-store/);
 if(status!==204){const body=await r.json();assert.deepEqual(body,{allowed:status===200});}
 console.log('PASS',name);
}
await check('valid',req(),env,200);
await check('disabled',req(),{},403);
await check('iframe not explicitly off',req(),{...env,ADMAX_ENABLED:'true'},403);
await check('iframe missing',req(),{...env,ADMAX_ENABLED:undefined},403);
await check('foreign',req({country:'US'}),env,403);
await check('unknown',req({country:'XX'}),env,403);
await check('wrong origin',req({origin:'https://example.com'}),env,403);
await check('wrong token',req({body:JSON.stringify({token:'b'.repeat(64)})}),env,403);
await check('malformed',req({body:'{'}),env,403);
await check('large',req({body:'a'.repeat(129)}),env,403);
await check('query',req({target:url+'?x=1'}),env,403);
await check('GET',req({method:'GET'}),env,403);
await check('before',req(),env,403,now-3600001);
await check('end exclusive',req(),env,403,now+3600000);
await check('too long',req(),{...env,ADMAX_EXP1_END_UTC:'2026-12-03T05:00:01Z'},403);
await check('preflight',req({method:'OPTIONS',headers:{'access-control-request-method':'POST','access-control-request-headers':'content-type'}}),env,204);
await check('bad preflight',req({method:'OPTIONS',headers:{'access-control-request-method':'GET'}}),env,403);
await check('wrong fetch mode',req({headers:{'sec-fetch-mode':'no-cors'}}),env,403);
await check('wrong content type',req({headers:{'content-type':'text/plain'}}),env,403);
assert.equal(await handle(req({target:'https://ads.runnersrings.com/frame/sp01',method:'GET'}),env,now).text(),'<!doctype html><meta charset="utf-8"><title></title>');
console.log('PASS existing iframe off');
