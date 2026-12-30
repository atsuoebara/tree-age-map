import test from 'node:test';
import assert from 'node:assert/strict';
import {plan,apply,guard,WORKFLOWS,CUTOFF,REPO} from './temporary-sync-log-cleanup.mjs';
const workflow='rings-today-sync.yml';
const wid=WORKFLOWS[workflow];
const old=(id,patch={})=>({id,workflow_id:wid,repository:{id:1271976755},head_sha:'a'.repeat(40),created_at:'2026-12-30T10:00:00Z',run_attempt:1,status:'completed',...patch});
const response=(status,body={},remaining=900)=>({status,headers:{get:()=>String(remaining)},json:async()=>body});
const noPause=async()=>{};
function fake(rows,{noLogs=[],drift={},budget=900,errorDelete=false,verifyFail=false}={}){
  const calls=[], absent=new Set(noLogs);
  const api=async(method,route)=>{
    calls.push([method,route]);
    if(route.startsWith('/actions/workflows/')){
      assert.equal(method,'GET');
      const u=new URL('https://test.invalid'+route);
      const page=Number(u.searchParams.get('page'));
      assert.equal(u.searchParams.get('created'),'<'+CUTOFF);
      assert.equal(u.searchParams.get('status'),'completed');
      return response(200,{total_count:rows.length,workflow_runs:rows.slice((page-1)*100,page*100)},budget);
    }
    const m=route.match(/^\/actions\/runs\/(\d+)(\/logs)?$/);
    assert.ok(m,'unexpected endpoint');
    const id=Number(m[1]),r=rows.find(x=>x.id===id);
    assert.ok(r,'unexpected run identity');
    if(!m[2]){assert.equal(method,'GET');return response(200,{...r,...(drift[id]||{})});}
    if(method==='GET')return response(absent.has(id)?404:302);
    assert.equal(method,'DELETE');
    if(errorDelete)return response(403);
    if(!verifyFail)absent.add(id);
    return response(204);
  };
  return {api,calls,absent};
}
const deletes=f=>f.calls.filter(x=>x[0]==='DELETE');
test('read-only plan excludes new, cutoff-equal, fixed revision and running records',async()=>{
  const r=[old(10),old(11,{created_at:CUTOFF}),old(12,{created_at:'2026-12-30T13:00:00Z'}),old(13,{status:'in_progress'}),old(14,{head_sha:'da07dd9326a011031f1fa4da3304e6d3d620580f'})];
  const f=fake(r);const p=await plan(f.api,workflow,1);
  assert.deepEqual(p.selected.map(x=>x.id),[10]);assert.equal(deletes(f).length,0);
});
test('pagination batches are stable and limited to 100',async()=>{
  const f=fake(Array.from({length:205},(_,i)=>old(205-i)));
  const p=await plan(f.api,workflow,2);
  assert.equal(p.selected.length,100);assert.equal(p.selected[0].id,101);assert.equal(p.selected.at(-1).id,200);
  assert.equal(p.total,205);assert.equal(deletes(f).length,0);
});
test('unknown workflow and invalid batch rejected before API access',async()=>{
  const f=fake([old(10)]);
  await assert.rejects(plan(f.api,'other.yml',1));await assert.rejects(plan(f.api,workflow,11));
  assert.equal(f.calls.length,0);
});
test('foreign repository or workflow fails closed',async()=>{
  for(const row of [old(10,{workflow_id:999}),old(10,{repository:{id:999}})]){
    const f=fake([row]);await assert.rejects(plan(f.api,workflow,1));assert.equal(deletes(f).length,0);
  }
});
test('apply deletes logs only and verifies absence; unavailable archives skipped',async()=>{
  const f=fake([old(10),old(11)],{noLogs:[11]});
  const p=await plan(f.api,workflow,1);const r=await apply(f.api,workflow,1,p.digest,noPause);
  assert.deepEqual(r,{selected:2,deleted:1,unavailable:1});
  assert.deepEqual(deletes(f),[['DELETE','/actions/runs/10/logs']]);
  assert.ok(f.absent.has(10));
});
test('missing or changed reviewed digest prevents deletion',async()=>{
  const f=fake([old(10)]);await assert.rejects(apply(f.api,workflow,1,'',noPause));
  await assert.rejects(apply(f.api,workflow,1,'b'.repeat(64),noPause));
  assert.equal(deletes(f).length,0);
});
test('changed attempt or state fails before deletion',async()=>{
  for(const drift of [{run_attempt:2},{status:'in_progress'},{created_at:CUTOFF},{workflow_id:999}]){
    const f=fake([old(10)],{drift:{10:drift}});
    const p=await plan(f.api,workflow,1);
    await assert.rejects(apply(f.api,workflow,1,p.digest,noPause));
    assert.equal(deletes(f).length,0);
  }
});
test('insufficient API budget stops before deletion',async()=>{
  const f=fake([old(10)],{budget:1});const p=await plan(f.api,workflow,1);
  await assert.rejects(apply(f.api,workflow,1,p.digest,noPause));assert.equal(deletes(f).length,0);
});
test('delete or verification error stops before any second deletion',async()=>{
  for(const opts of [{errorDelete:true},{verifyFail:true}]){
    const f=fake([old(10),old(11)],opts);const p=await plan(f.api,workflow,1);
    await assert.rejects(apply(f.api,workflow,1,p.digest,noPause));
    assert.deepEqual(deletes(f),[['DELETE','/actions/runs/10/logs']]);
  }
});
test('owner-only main manual invocation',()=>{
  const env={GITHUB_REPOSITORY:REPO,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_ACTOR:'atsuoebara',GITHUB_TRIGGERING_ACTOR:'atsuoebara',CLEANUP_MODE:'plan'};
  assert.doesNotThrow(()=>guard(env));
  for(const patch of [{GITHUB_REPOSITORY:'other/repo'},{GITHUB_REF:'refs/heads/other'},{GITHUB_ACTOR:'other'},{GITHUB_TRIGGERING_ACTOR:'other'},{GITHUB_EVENT_NAME:'schedule'},{CLEANUP_MODE:'wrong'}])assert.throws(()=>guard({...env,...patch}));
});
