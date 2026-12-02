// Trial candidate only. No deployment or activation authorized by this file.
const blank='<!doctype html><meta charset="utf-8"><title></title>';
const tag=`<!-- admax -->
<div class="admax-switch" data-admax-id="23c2aba925e8a3fe755be202461e9b2a" style="display:inline-block;"></div>
<script type="text/javascript">
(admaxads = window.admaxads || []).push({admax_id: "23c2aba925e8a3fe755be202461e9b2a",type: "switch"});</script>
<script type="text/javascript" charset="utf-8" src="https://adm.shinobi.jp/st/t.js" async></script>
<!-- admax -->`;
const common={
 'content-type':'text/html; charset=utf-8',
 'cache-control':'private, no-store, max-age=0',
 'referrer-policy':'no-referrer',
 'x-content-type-options':'nosniff'
};
const closed="default-src 'none'; frame-ancestors https://runnersrings.com; base-uri 'none'; form-action 'none'";
// Ad auction vendors may vary. HTTPS-only resource policy is a compatibility
// candidate within this opaque-origin frame, NOT a vetted vendor allowlist.
const trial="default-src 'none'; script-src https: 'unsafe-inline'; style-src https: 'unsafe-inline'; img-src https: data:; frame-src https:; connect-src https:; font-src https: data:; media-src https:; frame-ancestors https://runnersrings.com; base-uri 'none'; form-action 'none'; sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox";
export function handle(request,env={},now=Date.now()){
 const u=new URL(request.url);
 const start=Date.parse(env.ADMAX_START_UTC||'');
 const end=Date.parse(env.ADMAX_END_UTC||'');
 const active=env.ADMAX_ENABLED==='true' && Number.isFinite(start) && Number.isFinite(end) &&
   end>start && end-start<=14*86400000 && now>=start && now<end;
 const allowed=active && u.protocol==='https:' && u.host==='ads.runnersrings.com' &&
   u.pathname==='/frame/auto01' && !u.search && request.method==='GET' &&
   request.cf?.country==='JP' && request.headers.get('sec-fetch-dest')==='iframe' &&
   request.headers.get('sec-fetch-site')==='same-site';
 const body=allowed?'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden}</style>'+tag:blank;
 return new Response(body,{headers:{...common,'referrer-policy':allowed?'origin':'no-referrer','content-security-policy':allowed?trial:closed}});
}

// Review-only permit endpoint. No production activation authorized.
// A permit is NOT isolation for scripts executing on the main origin.
const expOrigin='https://runnersrings.com';
const expPath='/experiment/sp02/permit';
const expHeaders={
 'content-type':'application/json; charset=utf-8',
 'cache-control':'private, no-store, max-age=0',
 'referrer-policy':'no-referrer',
 'x-content-type-options':'nosniff',
 'vary':'Origin',
 'content-security-policy':"default-src 'none'; frame-ancestors 'none'"
};
function expReply(status,body,originOK=false,extra={}){
 return new Response(JSON.stringify(body),{status,headers:{...expHeaders,
   ...(originOK?{'access-control-allow-origin':expOrigin}:{}),...extra}});
}
export async function handleExperiment(request,env={},now=Date.now()){
 const u=new URL(request.url);
 const originOK=request.headers.get('origin')===expOrigin;
 const deny=()=>expReply(403,{allowed:false},originOK);
 if(u.protocol!=='https:'||u.host!=='ads.runnersrings.com'||u.pathname!==expPath||
    u.search||!originOK||request.cf?.country!=='JP') return deny();
 const start=Date.parse(env.ADMAX_EXP1_START_UTC||'');
 const end=Date.parse(env.ADMAX_EXP1_END_UTC||'');
 const secret=env.ADMAX_EXP1_SECRET;
 // Explicit iframe OFF required, not merely an expired window.
 if(env.ADMAX_EXP1_ENABLED!=='true'||env.ADMAX_ENABLED!=='false'||
    !Number.isFinite(start)||!Number.isFinite(end)||end<=start||
    end-start>7200000||now<start||now>=end||
    typeof secret!=='string'||!/^[a-f0-9]{64}$/.test(secret)) return deny();
 if(request.method==='OPTIONS'){
   if(request.headers.get('access-control-request-method')!=='POST'||
      (request.headers.get('access-control-request-headers')||'').trim().toLowerCase()!=='content-type') return deny();
   return new Response(null,{status:204,headers:{...expHeaders,
     'access-control-allow-origin':expOrigin,'access-control-allow-methods':'POST',
     'access-control-allow-headers':'Content-Type','access-control-max-age':'0'}});
 }
 if(request.method!=='POST'||request.headers.get('content-type')!=='application/json'||
    request.headers.get('sec-fetch-site')!=='same-site'||
    request.headers.get('sec-fetch-mode')!=='cors') return deny();
 // Bound streamed body even when Content-Length is absent.
 const reader=request.body?.getReader();
 if(!reader) return deny();
 let total=0; const chunks=[];
 try{
   while(true){
     const {done,value}=await reader.read();
     if(done)break;
     total+=value.byteLength;
     if(total>128){await reader.cancel();return deny();}
     chunks.push(value);
   }
 }catch{return deny();}
 const bytes=new Uint8Array(total);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 let data;
 try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{return deny();}
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length!==1||
    typeof data.token!=='string'||!/^[a-f0-9]{64}$/.test(data.token))return deny();
 let diff=0;for(let i=0;i<64;i++)diff|=secret.charCodeAt(i)^data.token.charCodeAt(i);
 if(diff!==0)return deny();
 // Stateless candidate: token is reusable within the window. No claim of one-time use.
 // Return only a minimal permit, never secrets or executable code.
 return expReply(200,{allowed:true},true);
}

export default {fetch(request,env){
 if(new URL(request.url).pathname===expPath)return handleExperiment(request,env);
 return handle(request,env);
}};
