import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const sourceDir = path.dirname(fileURLToPath(import.meta.url));
const cases = [
  { file: 'sync-rings-today.mjs', label: 'Rings Today', writes: ['DELETE rings_today_run_region_distance', 'POST rings_today_run_region_distance', 'POST rings_today_sync_state'] },
  { file: 'sync-rings-territory.mjs', label: 'Rings Territory', writes: ['DELETE territory_run_municipality_distance', 'POST territory_run_municipality_distance'] },
  { file: 'sync-rings-territory-world.mjs', label: 'Rings Territory World', writes: ['DELETE territory_run_region_distance', 'POST territory_run_region_distance'] },
  { file: 'sync-ranking-explore.mjs', label: 'EXPLORE', writes: ['POST ranking_explore_verified'] }
];
const canary = 'SYNTHETIC_PRIVATE_PAYLOAD_DO_NOT_LOG';
const runId = 987654321;
const userId = 'synthetic-user-not-a-real-account';
const fixture = {
  type: 'FeatureCollection',
  features: [{type:'Feature', properties:{N03_007:'fixture-region',N03_001:'Fixture prefecture',N03_003:'Fixture city',shapeID:'fixture-region',shapeName:'Fixture region'},geometry:{type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,1],[0,0]]]}}]
};
const preload = `
import fs from 'node:fs';
const scenario=process.env.TEST_SCENARIO;
const canary=${JSON.stringify(canary)};
const userId=${JSON.stringify(userId)};
const runId=${runId};
globalThis.fetch=async(input,init={})=>{
  const url=new URL(String(input));
  if(url.origin!=='https://sync-test.invalid')throw Error('Unexpected fixture URL');
  const table=url.pathname.split('/').at(-1);
  const method=init.method||'GET';
  const body=init.body?JSON.parse(init.body):null;
  fs.appendFileSync(process.env.TEST_TRACE,JSON.stringify({method,table,query:url.search,headers:init.headers,body})+'\\n');
  if(scenario==='http-error')return new Response(canary,{status:400});
  if(scenario==='json-error')return new Response(canary,{status:200});
  if(scenario==='network-error')throw Error(canary);
  if(method!=='GET')return new Response(null,{status:204});
  if(table==='rings_today_sync_state')return Response.json([{last_run_id:42}]);
  if(table==='ranking_settings')return Response.json(scenario==='empty'?[]:[{user_id:userId}]);
  if(table==='runs')return Response.json(scenario==='empty'?[]:[{id:runId,user_id:userId,activity_date:'2026-01-01',route:[[0.25,0.25],[0.75,0.75]],distance_km:4}]);
  throw Error('Unexpected fixture table');
};
`;
function run(c, scenario) {
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rr-sync-privacy-'));
  try {
    fs.mkdirSync(path.join(tmp,'scripts'));
    const content=fs.readFileSync(path.join(sourceDir,c.file),'utf8');
    fs.writeFileSync(path.join(tmp,'scripts',c.file),content);
    for(const name of new Set(content.match(/runners-rings-[a-z0-9-]+\.geojson/g)||[])) {
      fs.writeFileSync(path.join(tmp,name),JSON.stringify(fixture));
    }
    const hook=path.join(tmp,'mock-fetch.mjs');
    const trace=path.join(tmp,'trace.jsonl');
    fs.writeFileSync(hook,preload);
    const result=spawnSync(process.execPath,['--import',hook,path.join(tmp,'scripts',c.file)],{
      encoding:'utf8',timeout:20000,
      env:{SUPABASE_URL:'https://sync-test.invalid',SUPABASE_SERVICE_ROLE_KEY:'synthetic-only',RINGS_TODAY_YEAR:'2026',TERRITORY_YEAR:'2026',TERRITORY_COUNTRY:'KOR',EXPLORE_YEAR:'2026',TEST_SCENARIO:scenario,TEST_TRACE:trace}
    });
    assert.ifError(result.error);
    const requests=fs.existsSync(trace)?fs.readFileSync(trace,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[];
    return {status:result.status,stdout:result.stdout,stderr:result.stderr,requests};
  } finally {
    fs.rmSync(tmp,{recursive:true,force:true});
  }
}
function noPrivateLog(result) {
  const log=result.stdout+result.stderr;
  assert.doesNotMatch(log,/processed\s+\d|upserted\s+\d|through id|caught up|runs had in-country distance/i);
  for(const value of [canary,String(runId),userId,'fixture-region','sync-test.invalid']) {
    assert.ok(!log.includes(value),'Log emitted a private fixture value');
  }
}
for(const c of cases) {
  test(c.label+' success: fixed log and expected synchronization writes',()=>{
    const r=run(c,'success');
    assert.equal(r.status,0);
    assert.equal(r.stderr,'');
    assert.ok(r.stdout.trim().endsWith(c.label+' sync completed.'));
    noPrivateLog(r);
    const writes=r.requests.filter(x=>x.method!=='GET');
    assert.deepEqual(writes.map(x=>x.method+' '+x.table),c.writes);
    assert.ok(r.requests.some(x=>x.method==='GET'&&x.table==='runs'));
    for(const req of writes.filter(x=>x.method==='POST')){
      assert.ok(Array.isArray(req.body)&&req.body.length>0);
      for(const row of req.body){
        if(req.table==='rings_today_sync_state')assert.equal(row.last_run_id,runId);
        else {assert.equal(row.run_id,runId);assert.equal(row.user_id,userId);}
      }
    }
  });
  test(c.label+' empty batch: no writes and fixed success message',()=>{
    const r=run(c,'empty');
    const nonempty=run(c,'success');
    assert.equal(r.status,0);
    assert.equal(r.stdout,nonempty.stdout);
    assert.equal(r.stderr,'');
    assert.ok(r.requests.length>0);
    assert.ok(r.requests.every(x=>x.method==='GET'));
    noPrivateLog(r);
  });
  for(const scenario of ['http-error','json-error','network-error']) {
    test(c.label+' '+scenario+': nonzero exit without the response or underlying error',()=>{
      const r=run(c,scenario);
      assert.notEqual(r.status,0);
      assert.equal(r.requests.length,1);
      assert.ok(r.stderr.includes(c.label+' sync request failed.'));
      assert.ok(!r.stdout.includes('sync completed.'));
      noPrivateLog(r);
    });
  }
}
