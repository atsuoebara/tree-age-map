// Trial candidate only. No deployment or activation authorized by this file.
const blank='<!doctype html><meta charset="utf-8"><title></title>';
const tag=`<!-- admax -->
<div class="admax-ads" data-admax-id="668fd351e5a0071e2ce3c1fe6b83bf23" style="display:inline-block;"></div>
<script type="text/javascript">(admaxads = window.admaxads || []).push({admax_id: "668fd351e5a0071e2ce3c1fe6b83bf23",type: "banner"});</script>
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
   u.pathname==='/frame/sp01' && !u.search && request.method==='GET' &&
   request.cf?.country==='JP' && request.headers.get('sec-fetch-dest')==='iframe' &&
   request.headers.get('sec-fetch-site')==='same-site';
 const body=allowed?'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:0;width:320px;height:50px;overflow:hidden}</style>'+tag:blank;
 return new Response(body,{headers:{...common,'content-security-policy':allowed?trial:closed}});
}
export default {fetch(request,env){return handle(request,env);}};
