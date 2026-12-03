import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const page=await readFile(new URL('../admax-verify-auto01.html',import.meta.url),'utf8');
const worker=await readFile(new URL('./admax-worker-trial.mjs',import.meta.url),'utf8');
const tag=page.match(/<template id="admax-auto01-issued-tag">([\s\S]*?)<\/template>/)[1];
assert.ok(worker.includes(tag.trim()),'issued tag must match worker verbatim');
assert.match(page,/noindex, nofollow/);
assert.doesNotMatch(page,/rr-admax\.js/);
const gate=page.match(/<script>\n(\(async function\(\)\{[\s\S]*?)\n<\/script>/)[1];
const start=1796310000000,end=1796914800000;
const hash='a17349a497c2e4c47536b6b403d554dee05a7617206cabe7e40bec30ac110e70';
async function run({fragment='#k=test',now=start,local=0,session=0,cookie='',valid=true,broken=false,query='',historyError=false,afterDigest=false,dbs=[],dbMissing=false,dbError=false,dbMalformed=false,dbAfterDigest=false,expireDuringDb=false,storageDuringDb=false}={}) {
  const appended=[];
  const location={hash:fragment,pathname:'/admax-verify-auto01.html',search:query};
  const note={textContent:''};
  const originals=[{attributes:[],textContent:'inline'},{attributes:[{name:'src',value:'https://adm.shinobi.jp/st/t.js'}],textContent:''}];
  const localStorage={get length(){if(broken)throw Error('blocked');return local}};
  let dbCalls=0;
  const indexedDB=dbMissing?{}:{async databases(){
    dbCalls++;
    if(dbError)throw Error('blocked');
    if(expireDuringDb)now=end;
    if(storageDuringDb)local=1;
    if(dbMalformed)return null;
    return dbAfterDigest&&dbCalls>1?[{name:'cloudRunsCache'}]:dbs;
  }};
  const ctx={indexedDB,location,history:{replaceState(){if(historyError)throw Error('blocked');location.hash=''}},Date:{now:()=>now},localStorage,sessionStorage:{length:session},TextEncoder,Uint8Array,
    crypto:{subtle:{async digest(){if(afterDigest)local=1;return Uint8Array.from((valid?hash:'00'.repeat(32)).match(/../g),x=>parseInt(x,16)).buffer}}},
    document:{cookie,getElementById(id){return id==='admax-auto01-issued-tag'?{content:{querySelector:()=>({cloneNode:()=>({div:true})}),querySelectorAll:()=>originals}}:{appendChild:x=>appended.push(x)}},querySelector:()=>note,createElement:()=>({setAttribute(n,v){this[n]=v}})}};
  await vm.runInNewContext(gate,ctx);
  return {count:appended.length,hash:location.hash};
}
for(const opts of [{fragment:''},{valid:false},{local:1},{session:1},{cookie:'sb-test-auth-token=x'},{cookie:'other=x'},{broken:true},{now:start-1},{now:end},{query:'?k=test'},{historyError:true},{afterDigest:true},{fragment:'#k=%ZZ'},{dbs:[{name:'importedGPX'}]},{dbs:[{}]},{dbMissing:true},{dbError:true},{dbMalformed:true},{dbAfterDigest:true},{expireDuringDb:true},{storageDuringDb:true}]){
  assert.equal((await run(opts)).count,0,JSON.stringify(opts));
}
assert.deepEqual(await run(),{count:3,hash:''});
assert.equal((await run({now:end-1})).count,3);
console.log('PASS gated AUTO01 verification (mocked digest and DOM; no live ad requests)');
