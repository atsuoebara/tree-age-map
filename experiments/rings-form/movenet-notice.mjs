// Only for isolated MoveNet candidate. Not a release or provider clearance.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const sha=(s,alg='sha256')=>createHash(alg).update(s).digest('hex');
const normalized=s=>s.replace(/\r\n?/g,'\n');
const definitions=[
 ['tfjs-LICENSE.txt','d645695673349e3947e8e5ae42332d0ac3164cd7','TensorFlow.js 4.22.0 — root Apache 2.0','https://github.com/tensorflow/tfjs/blob/tfjs-v4.22.0/LICENSE'],
 ['tfjs-layers-LICENSE.txt','60c5c069dcb025ae12a49bfa107429d6188f5b72','TensorFlow.js Layers 4.22.0 — MIT and Apache 2.0','https://github.com/tensorflow/tfjs/blob/tfjs-v4.22.0/tfjs-layers/LICENSE'],
 ['long-LICENSE.txt','d645695673349e3947e8e5ae42332d0ac3164cd7','long 4.0.0 — Apache 2.0','https://github.com/dcodeIO/long.js/blob/4.0.0/LICENSE'],
 ['seedrandom-README.txt','95189157cd5c84c8d380fbb88a7aefc17848fea2','seedrandom 3.0.5 — MIT','https://github.com/davidbau/seedrandom/blob/3.0.5/README.md']
];
export function readNoticeDocuments(){
 return definitions.map(([file,expected,title,source])=>{
  const bytes=fs.readFileSync(path.join(root,'movenet-notices',file));
  assert.equal(sha(Buffer.concat([Buffer.from('blob '+bytes.length+'\0'),bytes]),'sha1'),expected,file);
  const raw=normalized(bytes.toString('utf8'));
  let text=raw;
  if(file==='seedrandom-README.txt'){
    const anchor='LICENSE (MIT)\n-------------\n';
    const i=raw.lastIndexOf(anchor);assert.ok(i>=0);
    text=raw.slice(i);assert.match(text,/Copyright 2019 David Bau/);assert.match(text,/INCLUDING BUT NOT LIMITED/);
  }
  return {file,title,source,text,raw};
 });
}
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
// Preserve full matching leading comment blocks, not just selected lines.
// This supplements the identified license texts; it is not a complete proof of all notices.
export function createMoveNetNotices(mapBytes,bundleBytes){
 assert.equal(sha(bundleBytes),'a1f9e32fd9b373cf394905050cf0c8c66238b34925846c065db00d2a34d1c040');
 const banner=bundleBytes.toString('utf8').match(/^\/\*[\s\S]*?\*\//)?.[0];
 assert.ok(banner,'bundle leading notice missing');
 assert.equal(sha(banner),'0507d6a72cba57d09aa78dd55ed17670bc72d6b77c0d340da362ec19d4fed849');
 assert.match(banner,/@license/);assert.match(banner,/Copyright 2024 Google LLC/);
 assert.equal(sha(mapBytes),'5a888b79f5d1652309b4c5ed860e07d8d85880102ab40e78f698b1b27c7b59f6');
 const map=JSON.parse(mapBytes.toString('utf8'));assert.equal(map.sources.length,1235);assert.equal(map.sourcesContent.length,1235);
 const docs=readNoticeDocuments(),groups=new Map();
 for(let i=0;i<map.sources.length;i++){
   const src=map.sources[i],body=normalized(map.sourcesContent[i]);
   let pos=0,leading=[];
   while(pos<body.length){
     const space=body.slice(pos).match(/^\s*/)[0];pos+=space.length;
     const part=body.slice(pos);
     const match=part.match(/^\/\*[\s\S]*?\*\//)||part.match(/^\/\/[^\n]*(?:\n[ \t]*\/\/[^\n]*)*/);
     if(!match)break;
     leading.push(match[0]);pos+=match[0].length;
   }
   const header=leading.join('\n');
   if(!header||!(/copyright|license|permission|author|port of|attribution/i.test(header)))continue;
   if(!groups.has(header))groups.set(header,[]);
   groups.get(header).push(src);
 }
 assert.ok(groups.size>0);
 const notices=[...docs.map(({title,source,text})=>({title,source,text})),{title:'TensorFlow.js 4.22.0 — original bundle notice',source:'Pinned dist/tf.es2017.min.js, leading comment, byte-verified.',text:normalized(banner)},{title:'Source-map attribution headers / ソース帰属表示（補足資料）',source:'Pinned TensorFlow.js 4.22.0 source map; matching leading comments only.',text:[...groups].map(([header,paths])=>paths.join('\n')+'\n\n'+header).join('\n\n----------------------------------------\n\n')}];
 const html='<details id="thirdPartyLicenses"><summary>使用ライブラリとライセンス / Third-party licenses</summary>'+
 '<p><strong>MoveNet — 隔離試作 / Isolated candidate</strong></p>'+
 '<p>TensorFlow.js 4.22.0: root, core, CPU, WebGL, converter, data, layers. long 4.0.0; seedrandom 3.0.5. Layers: Apache 2.0 AND MIT. MoveNet.SinglePose.Lightning TF.js variant 4 (Google): Apache 2.0 according to Google’s model card and official Kaggle variant metadata (singlepose-lightning, tfJs, version 4). The root Apache 2.0 text above is also provided for the model. Model card: storage.googleapis.com/movenet/MoveNet.SinglePose%20Model%20Card.pdf. Exact model artifacts remain pinned separately.</p>'+
 '<p><strong>配布未承認 / Distribution blocked:</strong> 表示は取得済み文書とソースマップからの補足帰属情報。完全性・適用範囲・配布条件の監査前であり、商用配布や本人限定配信は未承認。Not a complete redistribution clearance.</p>'+
 notices.map((n,i)=>'<details data-notice="'+i+'"><summary>'+esc(n.title)+'</summary><p>Source: '+esc(n.source)+'</p><pre class="license-text">\n'+esc(n.text)+'</pre></details>').join('')+'</details>';
 return {html,texts:notices.map(n=>n.text),headerGroups:groups.size,headerSources:[...groups.values()].reduce((n,a)=>n+a.length,0)};
}
export function installMoveNetNotices(html,mapBytes,bundleBytes){
 const notice=createMoveNetNotices(mapBytes,bundleBytes),start=html.indexOf('<details id="thirdPartyLicenses">'),end=html.indexOf('</details></footer>',start);
 assert.ok(start>=0&&end>start);
 return {...notice,html:html.slice(0,start)+notice.html+html.slice(end+'</details>'.length)};
}
