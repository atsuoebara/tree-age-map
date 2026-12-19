import http from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.dirname(fileURLToPath(import.meta.url));
const vendor='node_modules/@mediapipe/tasks-vision/';
const files=new Map([['/','index.html'],['/index.html','index.html'],['/style.css','style.css'],['/app.mjs','app.mjs'],['/metrics.mjs','metrics.mjs'],['/pose_landmarker_lite.task','pose_landmarker_lite.task'],['/vendor/vision_bundle.mjs',vendor+'vision_bundle.mjs'],...['vision_wasm_internal.js','vision_wasm_internal.wasm','vision_wasm_nosimd_internal.js','vision_wasm_nosimd_internal.wasm'].map(n=>['/vendor/wasm/'+n,vendor+'wasm/'+n])]);
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.wasm':'application/wasm','.task':'application/octet-stream'};
const policy="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; connect-src 'self'; media-src blob:; img-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
http.createServer((req,res)=>{
  res.setHeader('Content-Security-Policy',policy);res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');
  if(!['GET','HEAD'].includes(req.method)||!['127.0.0.1:8765','localhost:8765'].includes(req.headers.host)){res.writeHead(405);return res.end();}
  const file=files.get(new URL(req.url,'http://127.0.0.1:8765').pathname);
  if(!file){res.writeHead(404);return res.end();}
  const full=path.join(root,file);
  try{const stat=statSync(full);res.setHeader('Content-Type',types[path.extname(full)]);res.setHeader('Content-Length',stat.size);if(req.method==='HEAD')return res.end();createReadStream(full).pipe(res);}catch{res.writeHead(404);res.end();}
}).listen(8765,'127.0.0.1',()=>console.log('Rings Form local-only: http://127.0.0.1:8765'));
