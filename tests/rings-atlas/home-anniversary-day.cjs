#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../../rr-engagement.js'),'utf8');
const DAY='2025-12-27';
const run=(id,owner='A',extra={})=>({id,user_id:owner,activity_date:DAY,deleted_at:null,name:'Run '+id,distance_km:21.4,route:[[36,139],[36.1,139.1]],...extra});
const tick=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
function harness(rows){
 const ids=new Map(),calls=[],maps=[],listeners={},scheduled=[];
 let owner='A',authCallback,routeDeferred=null,dayDeferred=null;
 const document={activeElement:null,hidden:false,documentElement:{lang:'ja'},addEventListener(){},querySelectorAll(){return[]}};
 class Element{
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.style={};this.dataset={};this.attrs={};this.events={};this.hidden=false;this.textContent='';this.classList={add(){}};}
  set id(v){this._id=v;ids.set(v,this)} get id(){return this._id}
  set innerHTML(html){this._html=html;for(const m of html.matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"/g)){const e=new Element(m[1]);e.id=m[2];this.append(e);}}
  querySelector(sel){if(sel.startsWith('#'))return ids.get(sel.slice(1).split(' ')[0])||null;return new Element();}
  append(...children){for(const e of children){e.parent=this;this.children.push(e)}}
  appendChild(e){this.append(e);return e}
  insertAdjacentElement(_,e){this.parent?.append(e);return e}
  replaceChildren(...e){this.children=[];this.append(...e)}
  contains(e){return this===e||this.children.some(c=>c.contains(e))}
  setAttribute(k,v){this.attrs[k]=String(v)}
  addEventListener(k,f){(this.events[k]??=[]).push(f)}
  dispatchEvent(e){for(const f of this.events[e.type]||[])f(e)}
  click(){this.dispatchEvent({type:'click',target:this,stopPropagation(){},preventDefault(){}})}
  closest(s){return s==='a,button'&&['A','BUTTON'].includes(this.tagName)?this:null}
  scrollIntoView(){this.scrolled=true}
  focus(){document.activeElement=this}
 }
 document.createElement=t=>new Element(t);document.head=new Element('head');
 document.getElementById=id=>ids.get(id)||null;document.querySelector=()=>new Element();
 const root=new Element();for(const id of ['myTodayShareLink','rrMapRecordSummary','timelapsePanel','timelapseReviewMonth','timelapseMode']){const el=new Element();el.id=id;root.append(el);}
 const supabaseClient={
  auth:{getUser:async()=>({data:{user:owner?{id:owner}:null}}),onAuthStateChange:f=>{authCallback=f}},
  rpc:async()=>({data:[],error:null}),
  from(table){assert.equal(table,'runs');let fields='',filters={},limit,one=false;
   const q={select(v){fields=v;return q},eq(k,v){filters[k]=v;return q},is(k,v){filters[k]=v;return q},gte(){return q},lte(){return q},order(){return q},limit(v){limit=v;return q},maybeSingle(){one=true;return q},then(resolve,reject){
    calls.push({fields,filters:{...filters},limit,one});
    let result=rows.filter(r=>Object.entries(filters).every(([k,v])=>r[k]===v));
    if(fields.includes('route')&&routeDeferred){const p=routeDeferred;routeDeferred=null;return p.then(resolve,reject);}
    if(fields.includes('started_at')&&dayDeferred){const p=dayDeferred;dayDeferred=null;return p.then(resolve,reject);}
    return Promise.resolve({data:one?(result[0]||null):result,error:null}).then(resolve,reject);
   }};return q;
  }
 };
 const L={map(el){const m={el,removed:false,fitBounds(){},invalidateSize(){},remove(){this.removed=true}};maps.push(m);return m;},tileLayer(){return{addTo(){}}},polyline(points){return{addTo(m){m.points=JSON.parse(JSON.stringify(points));return this},getBounds(){return {}}}}};
 class FixedDate extends Date{constructor(...a){super(...(a.length?a:['2026-12-27T12:00:00Z']))}}
 const context={document,window:{addEventListener:(k,f)=>{(listeners[k]??=[]).push(f)},dispatchEvent(){}},supabaseClient,L,Date:FixedDate,MutationObserver:class{observe(){}},setInterval(){},setTimeout(f){scheduled.push(f)},requestAnimationFrame:f=>f(),localStorage:{getItem(){return null},setItem(){}},console,Event:class{constructor(type){this.type=type}},URL,location:{href:'https://example.invalid/'}};
 vm.runInNewContext(source,context,{filename:'rr-engagement.js'});
 return {ids,calls,maps,document,listeners,rows,click:id=>ids.get(id).click(),auth(v){owner=v;authCallback('SIGNED_IN',v?{user:{id:v}}:null)},async drain(){while(scheduled.length){scheduled.shift()();await tick()}await tick()},delayRoute(){let resolve;routeDeferred=new Promise(r=>{resolve=r});return resolve},delayDay(){let resolve;dayDeferred=new Promise(r=>{resolve=r});return resolve}};
}
(async()=>{
 {const h=harness([run(1)]);await h.drain();
  assert.equal(h.ids.get('rrYearAgoDay').hidden,false);
  assert.match(h.ids.get('rrYearAgoBody').textContent,/2025-12-27.*21\.4 km/);
  assert.equal(h.calls.some(c=>c.fields.includes('route')),false,'no GPS until explicit tap');
  h.click('rrYearAgoToday');await tick();
  assert.equal(h.maps.length,1);assert.deepEqual(h.maps[0].points,[[36,139],[36.1,139.1]]);
  assert.equal(h.ids.get('rrAnniversaryDetail').hidden,false);
  const q=h.calls.find(c=>c.fields.includes('route'));assert.deepEqual(q.filters,{user_id:'A',deleted_at:null,activity_date:DAY,id:1});
  h.click('rrYearAgoReview');await tick();assert.equal(h.maps[0].removed,true);assert.equal(h.ids.get('rrAnniversaryDetail').hidden,true);
  assert.equal(h.ids.get('timelapseReviewMonth').value,'2025-12');assert.equal(h.ids.get('timelapseMode').value,'route');
 }
 {const h=harness([run(1),run(2,'A',{route:[],distance_km:3}),run(3,'B'),run(4,'A',{activity_date:'2025-12-28'}),run(5,'A',{deleted_at:'x'})]);await h.drain();
  h.click('rrYearAgoDay');await tick();
  const list=h.ids.get('rrAnniversaryRuns');assert.equal(list.children.length,2);assert.equal(h.maps.length,0);assert.match(list.children[1].textContent,/3\.00 km/);
  list.children[0].click();await tick();assert.equal(h.maps.length,1);
  list.children[1].click();await tick();assert.equal(h.maps[0].removed,true);assert.equal(h.maps.length,1);assert.match(h.ids.get('rrAnniversaryStatus').textContent,/GPS/);
  h.document.documentElement.lang='en';h.listeners['rr-language-changed'].forEach(f=>f());assert.match(h.ids.get('rrAnniversaryStatus').textContent,/No GPS/);assert.match(h.ids.get('rrYearAgoDay').textContent,/View this day/);
  h.click('rrAnniversaryClose');assert.equal(h.ids.get('rrAnniversaryDetail').hidden,true);
 }
 {const h=harness([run(1),run(2,'B')]);await h.drain();const resolve=h.delayRoute();h.click('rrYearAgoDay');await tick();
  h.auth('B');assert.equal(h.ids.get('rrAnniversaryDetail').hidden,true);
  resolve({data:run(1),error:null});await h.drain();
  assert.equal(h.maps.length,0,'old route response must not display after account switch');
  h.click('rrYearAgoDay');await tick();assert.equal(h.maps.length,1);
  h.auth(null);assert.equal(h.maps[0].removed,true);assert.equal(h.ids.get('rrYearAgoToday').hidden,true);
 }
 {const h=harness([run(1)]);await h.drain();const resolve=h.delayDay();h.click('rrYearAgoDay');await tick();h.click('rrAnniversaryClose');resolve({data:[run(1)],error:null});await tick();assert.equal(h.maps.length,0);assert.equal(h.ids.get('rrAnniversaryRuns').children.length,0);}
 {const h=harness([]);await h.drain();assert.equal(h.ids.get('rrYearAgoDay').hidden,true);h.click('rrYearAgoToday');await tick();assert.equal(h.maps.length,0);assert.equal(h.ids.get('rrAnniversaryDetail').hidden,true);}
 console.log('PASS anniversary day: single, multiple, no GPS, locale, month action, owner/date/deletion, stale detail/route, logout, empty');
})().catch(e=>{console.error(e);process.exitCode=1});
