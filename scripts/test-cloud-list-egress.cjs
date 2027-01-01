#!/usr/bin/env node
'use strict';
// Execute the real renderCloudRuns function in an isolated VM with mocked I/O.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('index.html', 'utf8');
const start = html.indexOf('// Reopening the cloud list shortly after a successful read');
const end = html.indexOf('/* =====================================\n   過去ラン', start);
assert(start >= 0 && end > start, 'Unable to locate current cloud-list implementation');
const helperStart=html.indexOf('function beginCloudRefresh()');
const helperEnd=html.indexOf('async function refreshCloudRowsInBackground(',helperStart);
assert(helperStart>=0 && helperEnd>helperStart,'Unable to locate shared refresh guards');
const source = html.slice(helperStart,helperEnd)+'\n'+html.slice(start, end);
let now = 100000, requests = 0, renders = 0, saves = 0;
let rows = [{id: 1, user_id:'owner-a', activity_date:'2026-11-10', route:[[36,139],[36.1,139.1]]}];
const list = {innerHTML:''};
const context = {
  Date: {now:()=>now},
  currentUser: {id:'owner-a'},
  cloudRows: [],
  cloudMapOwner:null, cloudMapRowIds:new Set(),
  cloudRefreshEpoch:0, cloudRefreshIssued:0, cloudRefreshAccepted:0,
  cloudRunCount:0,
  rrCalOwner:null,
  document:{getElementById(id){assert.equal(id,'cloudRunsList'); return list;}},
  renderCloudRowsList(){renders++;},
  async fetchCloudRuns(options){assert.equal(options.stableOrder,true); requests++; return await rows;},
  async saveCloudRowsCache(){saves++;},
  async updateStorageInfo(){},
  rrCalRender(){},
  setStatus(){},
  console
};
vm.createContext(context);
vm.runInContext(source+'\nglobalThis.testRenderCloudRuns = renderCloudRuns;',context);
const run=context.testRenderCloudRuns;
(async()=>{
  await run({skipRecent:true});
  assert.equal(requests,1,'first list open must fetch');
  await run({skipRecent:true});
  assert.equal(requests,1,'reopen within 30 s must reuse rows');
  assert(renders>=2,'cached rows must still render');
  now+=30000;
  await run({skipRecent:true});
  assert.equal(requests,2,'after 30 s must fetch');
  await run();
  assert.equal(requests,3,'explicit refresh must fetch');
  context.currentUser={id:'owner-b'};
  context.cloudRows=[];
  rows=[{id:2,user_id:'owner-b',activity_date:'2026-11-11',route:[]}];
  await run({skipRecent:true});
  assert.equal(requests,4,'different account must fetch');
  rows=[];
  context.cloudRows=[]; // Empty state as after an explicit local deletion/reset.
  await run({skipRecent:true});
  assert.equal(requests,5,'transition to empty result must fetch once');
  await run({skipRecent:true});
  assert.equal(requests,6,'empty list must never be throttled');
  const before=saves;
  rows=[{id:3,user_id:'owner-a',activity_date:'2026-11-12',route:[]}];
  await run();
  assert.equal(saves,before,'foreign-owner response must never be cached');
  assert.equal(context.cloudRows.length,0,'foreign-owner response must never populate list');
  let resolveFetch;
  rows=new Promise(resolve=>{resolveFetch=resolve;});
  const pending=run();
  context.currentUser={id:'owner-c'};
  resolveFetch([{id:4,user_id:'owner-b',activity_date:'2026-11-13',route:[]}]);
  await pending;
  assert.equal(saves,before,'response after account switch must never be cached');
  assert.equal(context.cloudRows.length,0,'stale response must never populate list');
  console.log('Cloud-list egress regression: original 7 scenarios plus foreign-owner and account-switch guards passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
