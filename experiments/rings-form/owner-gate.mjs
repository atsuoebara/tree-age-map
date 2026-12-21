// Isolated delivery candidate. Never deploy until license, cost and owner approval.
const paths = new Set(['/index.html','/style.css','/app.mjs','/metrics.mjs',
  '/pose_landmarker_lite.task','/vendor/vision_bundle.mjs',
  ...['vision_wasm_internal.js','vision_wasm_internal.wasm',
      'vision_wasm_nosimd_internal.js','vision_wasm_nosimd_internal.wasm'].map(n=>'/vendor/wasm/'+n)]);
const policy="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; connect-src 'self'; media-src blob:; img-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
function headers(extra={}) {
  return new Headers({...extra,'Content-Security-Policy':policy,'Cache-Control':'private, no-store',
    'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'});
}
function reject(status=404, extra={}) { return new Response(null,{status,headers:headers(extra)}); }
async function equal(a,b) {
  const enc=new TextEncoder();
  const [x,y]=await Promise.all([a,b].map(v=>crypto.subtle.digest('SHA-256',enc.encode(v))));
  const aa=new Uint8Array(x), bb=new Uint8Array(y);
  let diff=0;
  for(let i=0;i<aa.length;i++) diff|=aa[i]^bb[i];
  return diff===0;
}
export async function ownerGate(request,env,now=Date.now()) {
  const url=new URL(request.url);
  const rawExpiry=env.RR_FORM_EXPIRES||'';
  const expires=Date.parse(rawExpiry);
  const canonicalExpiry=typeof rawExpiry==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(rawExpiry)&&Number.isFinite(expires)&&new Date(expires).toISOString()===rawExpiry;
  // Fixed UTC expiry, at most one week from a request. Absent/malformed settings close the gate.
  if(env.RR_FORM_ENABLED!=='true'||!canonicalExpiry||expires<=now||expires-now>7*86400000||
     !/^[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(env.RR_FORM_HOST||'')||
     url.protocol!=='https:'||url.host!==env.RR_FORM_HOST||
     !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(env.RR_FORM_SECRET||'')||!env.ASSETS?.fetch) return reject();
  if(!['GET','HEAD'].includes(request.method)) return reject(405,{Allow:'GET, HEAD'});
  if(url.href.includes('?')||url.hash) return reject();
  const asset=url.pathname==='/'?'/index.html':url.pathname;
  if(!paths.has(asset)) return reject();
  const auth=request.headers.get('Authorization')||'';
  if(auth.length>256||!await equal(auth,'Basic '+btoa('atsuo:'+env.RR_FORM_SECRET)))
    return reject(401,{'WWW-Authenticate':'Basic realm="Rings Form private trial", charset="UTF-8"'});
  try {
    // Do not pass credentials, cookies, referrer, query or client-supplied headers to storage.
    const response=await env.ASSETS.fetch(new Request(url.origin+asset,{method:request.method,redirect:'manual'}));
    if(response.status!==200||response.redirected) return reject();
    const allowed=new Headers();
    for(const name of ['Content-Type','Content-Length']) {
      const value=response.headers.get(name); if(value) allowed.set(name,value);
    }
    for(const [name,value] of headers()) allowed.set(name,value);
    return new Response(request.method==='HEAD'?null:response.body,{status:200,headers:allowed});
  } catch { return reject(503); }
}
export default {fetch(request,env) { return ownerGate(request,env); }};
