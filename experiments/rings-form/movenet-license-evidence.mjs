// Read-only inventory of exact published archives; no packages installed or executed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {readNoticeDocuments,createMoveNetNotices} from './movenet-notice.mjs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rr-tf-notices-'));
const hash=(bytes,alg='sha256',enc='hex')=>createHash(alg).update(bytes).digest(enc);
const run=(cmd,args,input)=>{const r=spawnSync(cmd,args,{cwd:dir,input,encoding:'utf8',timeout:65000,maxBuffer:64*1024*1024,stdio:['pipe','pipe','inherit']});if(r.error)throw r.error;if(r.status!==0)throw Error(cmd+' failed: '+r.status);return r.stdout;};
function pack(name,version){
 const [p]=JSON.parse(run('npm',['pack',name+'@'+version,'--ignore-scripts','--json','--fetch-retries=0','--fetch-timeout=30000','--registry=https://registry.npmjs.org']));
 assert.equal(p.name,name);assert.equal(p.version,version);
 const file=path.join(dir,path.basename(p.filename));
 assert.equal('sha512-'+hash(fs.readFileSync(file),'sha512','base64'),p.integrity);
 return {p,file};
}
// Read named regular files only, never unpack executable files or follow links.
const inspect=String.raw`import tarfile,json,sys,hashlib,re
requested=json.load(sys.stdin)
def digest(b): return hashlib.sha256(b).hexdigest()
with tarfile.open(sys.argv[1],"r:gz") as t:
 members={}
 for m in t.getmembers():
  if m.name.startswith("package/") and m.isfile():
   key=m.name[len("package/"):]
   if key in members: raise ValueError("duplicate member")
   members[key]=m
 def read(key):
  m=members[key]
  if m.size>48*1024*1024: raise ValueError("oversize")
  return t.extractfile(m).read()
 meta=json.loads(read("package.json"))
 found={}
 for key in requested:
  if key not in members: continue
  b=read(key)
  found[key]={"raw":digest(b),"lf":digest(b.replace(b"\r\n",b"\n"))}
 notices=[]
 for key,m in members.items():
  if re.search(r"(^|/)(licen[cs]e|notice|copying|copyright|third[-_ ]?party)([._-]|$)",key,re.I):
   notices.append({"path":key,"size":m.size,"sha256":digest(read(key))})
 print(json.dumps({"name":meta.get("name"),"version":meta.get("version"),"license":meta.get("license"),"dependencies":meta.get("dependencies",{}),"notices":notices,"found":found}))
`;
function inspectArchive(archive,keys){return JSON.parse(run('python3',['-c',inspect,archive],JSON.stringify(keys)));}
const base='@tensorflow/tfjs';
const components=new Map([[base,'4.22.0'],...['core','backend-cpu','backend-webgl','converter','data','layers'].map(x=>['@tensorflow/tfjs-'+x,'4.22.0']),['long','4.0.0'],['seedrandom','3.0.5']]);
const archivePins={
  "@tensorflow/tfjs": "sha512-0TrIrXs6/b7FLhLVNmfh8Sah6JgjBPH4mZ8JGb7NU6WW+cx00qK5BcAZxw7NCzxj6N8MRAIfHq+oNbPUNG5VAg==",
  "@tensorflow/tfjs-core": "sha512-LEkOyzbknKFoWUwfkr59vSB68DMJ4cjwwHgicXN0DUi3a0Vh1Er3JQqCI1Hl86GGZQvY8ezVrtDIvqR1ZFW55A==",
  "@tensorflow/tfjs-backend-cpu": "sha512-1u0FmuLGuRAi8D2c3cocHTASGXOmHc/4OvoVDENJayjYkS119fcTcQf4iHrtLthWyDIPy3JiPhRrZQC9EwnhLw==",
  "@tensorflow/tfjs-backend-webgl": "sha512-H535XtZWnWgNwSzv538czjVlbJebDl5QTMOth4RXr2p/kJ1qSIXE0vZvEtO+5EC9b00SvhplECny2yDewQb/Yg==",
  "@tensorflow/tfjs-converter": "sha512-PT43MGlnzIo+YfbsjM79Lxk9lOq6uUwZuCc8rrp0hfpLjF6Jv8jS84u2jFb+WpUeuF4K33ZDNx8CjiYrGQ2trQ==",
  "@tensorflow/tfjs-data": "sha512-dYmF3LihQIGvtgJrt382hSRH4S0QuAp2w1hXJI2+kOaEqo5HnUPG0k5KA6va+S1yUhx7UBToUKCBHeLHFQRV4w==",
  "@tensorflow/tfjs-layers": "sha512-lybPj4ZNj9iIAPUj7a8ZW1hg8KQGfqWLlCZDi9eM/oNKCCAgchiyzx8OrYoWmRrB+AM6VNEeIT+2gZKg5ReihA==",
  "long": "sha512-XsP+KhQif4bjX1kbuSiySJFNAehNxgLb6hPRGJ9QsUr8ajHkuXGdrHmFUTUUXhDwVX2R5bY4JNZEwbUiMhV+MA==",
  "seedrandom": "sha512-8OwmbklUNzwezjGInmZ+2clQmExQPvomqjL7LFqOYqtmuxRgQYqOD3mHaU+MvZn5FLUeVxVfQjwLZW/n/JFuqg=="
};
try{
 const {p,file}=pack(base,'4.22.0');
 assert.equal(p.integrity,'sha512-0TrIrXs6/b7FLhLVNmfh8Sah6JgjBPH4mZ8JGb7NU6WW+cx00qK5BcAZxw7NCzxj6N8MRAIfHq+oNbPUNG5VAg==');
 const js=run('tar',['-xOzf',file,'package/dist/tf.es2017.min.js']);
 const raw=run('tar',['-xOzf',file,'package/dist/tf.es2017.min.js.map']);
 assert.equal(hash(js),'a1f9e32fd9b373cf394905050cf0c8c66238b34925846c065db00d2a34d1c040');
 assert.equal(hash(raw),'5a888b79f5d1652309b4c5ed860e07d8d85880102ab40e78f698b1b27c7b59f6');
 const map=JSON.parse(raw);assert.equal(map.file,'tf.es2017.min.js');assert.equal(map.sources.length,1235);assert.equal(map.sourcesContent.length,1235);
 console.log('TF_MAP_REFERENCE '+JSON.stringify({mapFile:map.file,sourceMappingURL:js.match(/[#@]\s*sourceMappingURL=([^\s*]+)/g)?.at(-1)?.split('=')[1]||null}));
 const buckets=new Map(),unknown=[];
 for(const [i,source] of map.sources.entries()){
   const match=source.match(/^\.\.\/node_modules\/((?:@[^/]+\/)?[^/]+)\/(.+)$/);
   const root=source.match(/^\.\.\/(src\/[^/]+)$/);
   const pair=match?[match[1],match[2]]:root?[base,root[1]]:null;
   if(!pair||!components.has(pair[0])||pair[1].split('/').some(x=>x==='..'||x==='')||typeof map.sourcesContent[i]!=='string'){unknown.push(source);continue;}
   if(!buckets.has(pair[0]))buckets.set(pair[0],[]);
   buckets.get(pair[0]).push({key:pair[1],raw:hash(map.sourcesContent[i]),lf:hash(map.sourcesContent[i].replace(/\r\n/g,'\n'))});
 }
 const summary=[];const docs=readNoticeDocuments();const noticeChecks=[];
 for(const [name,version] of components){
   const requested=buckets.get(name)||[];
   try{
     const pkg=name===base?{p,file}:pack(name,version);
     assert.equal(pkg.p.integrity,archivePins[name],name+' archive integrity changed');
     if(name==='long'||name==='seedrandom'){
       const doc=docs.find(x=>x.file.startsWith(name+'-'));
       const member=name==='long'?'LICENSE':'README.md';
       const official=run('tar',['-xOzf',pkg.file,'package/'+member]);
       const normalized=official.replace(/\r\n?/g,'\n');
       const check={name,member,sha256:hash(official),sourceTextMatches:normalized===doc.raw};
       noticeChecks.push(check);console.log('TF_NOTICE_DOCUMENT '+JSON.stringify(check));
     }
     const data=inspectArchive(pkg.file,[...new Set(requested.map(x=>x.key))]);
     assert.equal(data.name,name);assert.equal(data.version,version);
     const exact=[],normalized=[],different=[],missing=[];
     for(const item of requested){const f=data.found[item.key];if(!f)missing.push(item.key);else if(f.raw===item.raw)exact.push(item.key);else if(f.lf===item.lf)normalized.push(item.key);else different.push(item.key);}
     const row={name,version,integrity:pkg.p.integrity,license:data.license,noticeCount:data.notices.length,sourceCount:requested.length,exact:exact.length,normalized:normalized.length,different:different.length,missing:missing.length};
     summary.push(row);
     console.log('TF_COMPONENT '+JSON.stringify({...row,notices:data.notices,dependencies:data.dependencies,differentExamples:different.slice(0,20),missingExamples:missing.slice(0,20)}));
     if(name==='long'||name==='seedrandom')for(const item of requested)console.log('TF_THIRD_PARTY_FILE '+JSON.stringify({name,version,path:item.key,mapSha256:item.raw,publishedSha256:data.found[item.key]?.raw||null,exact:exact.includes(item.key),normalized:normalized.includes(item.key)}));
   }catch(e){summary.push({name,version,status:'UNRESOLVED',sourceCount:requested.length,error:String(e.message).slice(0,300)});}
 }
 // Investigate potential non-leading notices, without treating regex matches as
 // parsed comments or proof of absence. Keep source locations for manual audit.
 const candidates=new Map();
 const mark=/copyright|@license|licen[cs]ed under|permission is hereby granted|SPDX-License-Identifier|attribution|all rights reserved/i;
 function collect(source,body,leadingEnd){
   const comments=/\/\*[\s\S]*?\*\/|^[ \t]*\/\/[^\n]*(?:\n[ \t]*\/\/[^\n]*)*/gm;
   for(const m of body.matchAll(comments)){
     if(m.index<leadingEnd||!mark.test(m[0]))continue;
     const key=hash(m[0]),group=candidates.get(key)||{sha256:key,preview:m[0].slice(0,220),locations:[]};
     group.locations.push({source,line:body.slice(0,m.index).split('\n').length});candidates.set(key,group);
   }
 }
 for(const [i,source] of map.sources.entries()){
   const body=map.sourcesContent[i].replace(/\r\n?/g,'\n');
   let end=0;
   while(end<body.length){
     end+=body.slice(end).match(/^\s*/)[0].length;
     const part=body.slice(end),m=part.match(/^\/\*[\s\S]*?\*\//)||part.match(/^\/\/[^\n]*(?:\n[ \t]*\/\/[^\n]*)*/);
     if(!m)break;
     end+=m[0].length;
   }
   collect(source,body,end);
 }
 collect('dist/tf.es2017.min.js',js,0);
 console.log('TF_ADDITIONAL_NOTICE_CANDIDATES '+JSON.stringify({status:'HEURISTIC_MANUAL_REVIEW_REQUIRED',groups:candidates.size,occurrences:[...candidates.values()].reduce((n,x)=>n+x.locations.length,0)}));
 for(const group of candidates.values())console.log('TF_ADDITIONAL_NOTICE_GROUP '+JSON.stringify(group));
 // Exact TF.js model variant is different from SavedModel. Metadata is
 // evidence only: never infer license from a successful download or generic card.
 const metadataUrl='https://www.kaggle.com/api/v1/models/google/movenet/tfJs/singlepose-lightning/get';
 try{
   const response=run('curl',['--fail','--silent','--show-error','--proto','=https','--max-time','20','--max-filesize','1048576','--header','Accept: application/json',metadataUrl]);
   const data=JSON.parse(response);
   const selected=[];
   function visit(obj,trail,depth){
     if(depth>8||obj===null||typeof obj!=='object')return;
     for(const [k,v] of Object.entries(obj)){
       const next=trail.concat(k);
       if(typeof v==='string'||typeof v==='number'){
         if(/^(license|licenseName|licenseSlug|licenseId|versionNumber|version|framework|slug|modelSlug|ownerSlug|modelInstanceSlug|instanceSlug|variationSlug)$/i.test(k))selected.push({path:next.join('.'),value:String(v).slice(0,160)});
       }else visit(v,next,depth+1);
     }
   }
   visit(data,[],0);
   console.log('TF_MODEL_METADATA '+JSON.stringify({url:metadataUrl,sha256:hash(response),fields:selected.slice(0,100),status:'MANUAL_VARIANT_AND_LICENSE_REVIEW_REQUIRED'}));
 }catch(e){console.log('TF_MODEL_METADATA '+JSON.stringify({url:metadataUrl,status:'UNRESOLVED',reason:String(e.message).slice(0,200)}));}
 const rendered=createMoveNetNotices(Buffer.from(raw),Buffer.from(js));
 assert.equal(rendered.texts.length,6);assert.equal(rendered.headerGroups,100);assert.equal(rendered.headerSources,1192);
 console.log('TF_NOTICE_RENDER '+JSON.stringify({documents:rendered.texts.length,headerGroups:rendered.headerGroups,headerSources:rendered.headerSources,noticeChecks}));
 assert.equal(noticeChecks.length,2);assert.ok(noticeChecks.every(x=>x.sourceTextMatches),'published notice differs from pinned source');
 console.log('TF_LICENSE_EVIDENCE '+JSON.stringify({status:'EVIDENCE_ONLY_NOT_APPROVED',unknown,summary}));
 assert.equal(unknown.length,0);assert.equal(summary.length,9);
 assert.ok(summary.every(x=>x.integrity===archivePins[x.name]&&x.exact===x.sourceCount&&x.normalized===0&&x.different===0&&x.missing===0),'component archive or exact source match unresolved');
 assert.equal(summary.reduce((n,x)=>n+x.exact,0),1235);
}finally{fs.rmSync(dir,{recursive:true,force:true});}
