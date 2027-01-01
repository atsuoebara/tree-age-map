// Temporary, narrowly scoped cleanup: remove only obsolete synchronization log archives.
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

export const REPO='atsuoebara/tree-age-map';
const REPO_ID=1271976755;
export const CUTOFF='2026-12-30T12:29:36Z'; // PR #457 merged; equality is excluded.
const FIX_SHA='da07dd9326a011031f1fa4da3304e6d3d620580f';
export const WORKFLOWS=Object.freeze({
  'rings-today-sync.yml':386842761,
  'rings-territory-sync.yml':372219748,
  'rings-territory-world-sync.yml':372845060,
  'ranking-explore-sync.yml':367740022
});
export const BATCH_SIZE=100;
function requireCheck(ok,message){if(!ok)throw Error(message);}
function validateMetadata(r,workflowId){
  requireCheck(r?.repository?.id===REPO_ID&&r.workflow_id===workflowId,'Unexpected repository or workflow in response');
  requireCheck(Number.isSafeInteger(r.id)&&r.id>0&&Number.isSafeInteger(r.run_attempt)&&r.run_attempt>0,'Invalid workflow run identity');
  requireCheck(typeof r.head_sha==='string'&&/^[0-9a-f]{40}$/.test(r.head_sha)&&Number.isFinite(Date.parse(r.created_at)),'Invalid workflow run revision or date');
}
function eligible(r){return r.status==='completed'&&Date.parse(r.created_at)<Date.parse(CUTOFF)&&r.head_sha!==FIX_SHA;}
function identity(r){return [r.id,r.workflow_id,r.head_sha,r.created_at,r.run_attempt];}
function digest(workflow,batch,runs){return createHash('sha256').update(JSON.stringify([REPO,CUTOFF,workflow,batch,runs.map(identity)])).digest('hex');}
function scope(workflow,batch){
  requireCheck(Object.hasOwn(WORKFLOWS,workflow),'Workflow is not allowlisted');
  requireCheck(Number.isInteger(batch)&&batch>=1&&batch<=10,'Invalid batch number');
  return WORKFLOWS[workflow];
}
export async function plan(api,workflow,batch){
  const id=scope(workflow,batch), rows=[], seen=new Set();
  let expected=null, remaining=NaN;
  for(let page=1;page<=10;page++){
    const query=new URLSearchParams({created:'<'+CUTOFF,status:'completed',per_page:'100',page:String(page)});
    const res=await api('GET','/actions/workflows/'+id+'/runs?'+query);
    requireCheck(res.status===200,'Unable to enumerate workflow records');
    remaining=Number(res.headers.get('x-ratelimit-remaining')??NaN);
    const payload=await res.json();
    requireCheck(Number.isInteger(payload.total_count)&&payload.total_count>=0&&payload.total_count<=1000&&Array.isArray(payload.workflow_runs)&&payload.workflow_runs.length<=100,'Invalid or oversized inventory');
    if(expected===null)expected=payload.total_count;
    requireCheck(payload.total_count===expected,'Inventory changed during pagination');
    for(const r of payload.workflow_runs){
      validateMetadata(r,id);
      requireCheck(!seen.has(r.id),'Duplicate workflow record');
      seen.add(r.id);
      if(eligible(r))rows.push(r);
    }
    if(seen.size===expected)break;
    requireCheck(payload.workflow_runs.length===100,'Incomplete inventory');
  }
  requireCheck(seen.size===expected,'Incomplete inventory');
  rows.sort((a,b)=>a.id-b.id);
  const selected=rows.slice((batch-1)*BATCH_SIZE,batch*BATCH_SIZE);
  return {workflow,batch,total:rows.length,selected,digest:digest(workflow,batch,selected),remaining};
}
export async function apply(api,workflow,batch,expectedDigest,pause=sleep){
  requireCheck(typeof expectedDigest==='string'&&/^[0-9a-f]{64}$/.test(expectedDigest),'A reviewed plan digest is required');
  const p=await plan(api,workflow,batch);
  requireCheck(p.digest===expectedDigest,'Plan digest changed; run read-only plan again');
  requireCheck(p.selected.length>0,'Empty batch; nothing to delete');
  requireCheck(Number.isFinite(p.remaining)&&p.remaining>=6*p.selected.length+50,'API budget too low; retry later');
  const result={selected:p.selected.length,deleted:0,unavailable:0};
  for(const r of p.selected){
    // Revalidate immediately before each action, including the attempt and revision.
    const detail=await api('GET','/actions/runs/'+r.id);
    requireCheck(detail.status===200,'Unable to revalidate workflow record');
    const now=await detail.json();
    validateMetadata(now,WORKFLOWS[workflow]);
    requireCheck(eligible(now)&&JSON.stringify(identity(now))===JSON.stringify(identity(r)),'Workflow record changed; stopped');
    const logsPath='/actions/runs/'+r.id+'/logs';
    const before=await api('GET',logsPath); // Do not follow/download redirected log archives.
    if(before.status===404||before.status===410){result.unavailable++;continue;}
    requireCheck(before.status===302,'Unexpected log-access response; stopped');
    const deleted=await api('DELETE',logsPath);
    requireCheck(deleted.status===204,'Log deletion did not return success; stopped');
    result.deleted++;
    let verified=false;
    for(let i=0;i<3;i++){
      const after=await api('GET',logsPath);
      if(after.status===404||after.status===410){verified=true;break;}
      requireCheck(after.status===302,'Unexpected verification response; stopped');
      await pause(1000);
    }
    requireCheck(verified,'Log removal not yet verified; stopped');
    await pause(1000); // Respect secondary rate limits; no parallel deletions.
  }
  return result;
}
function guard(env){
  requireCheck(env.GITHUB_REPOSITORY===REPO&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='workflow_dispatch','Wrong execution environment');
  requireCheck(env.GITHUB_ACTOR==='atsuoebara'&&env.GITHUB_TRIGGERING_ACTOR==='atsuoebara','Owner-only manual execution');
  requireCheck(env.CLEANUP_MODE==='plan'||env.CLEANUP_MODE==='apply','Invalid cleanup mode');
}
export {guard};
async function main(){
  guard(process.env);
  const token=process.env.GH_TOKEN;
  requireCheck(typeof token==='string'&&token.length>0,'Missing scoped token');
  const api=(method,route)=>{
    // Fixed origin, repository and endpoint families. Never follow log redirects.
    const isList=method==='GET'&&/^\/actions\/workflows\/\d+\/runs\?/.test(route);
    const isDetail=method==='GET'&&/^\/actions\/runs\/\d+$/.test(route);
    const isLogs=(method==='GET'||method==='DELETE')&&/^\/actions\/runs\/\d+\/logs$/.test(route);
    requireCheck(isList||isDetail||isLogs,'Endpoint not allowed');
    return fetch('https://api.github.com/repos/'+REPO+route,{
      method,redirect:'manual',headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(20000)
    });
  };
  const workflow=process.env.CLEANUP_WORKFLOW,batch=Number(process.env.CLEANUP_BATCH);
  if(process.env.CLEANUP_MODE==='plan'){
    const p=await plan(api,workflow,batch);
    console.log(JSON.stringify({workflow:p.workflow,batch:p.batch,total:p.total,selected:p.selected.length,plan_sha256:p.digest}));
  }else{
    const result=await apply(api,workflow,batch,process.env.CLEANUP_DIGEST);
    console.log(JSON.stringify(result));
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  main().catch(()=>{console.error('Cleanup stopped; review the run status before continuing.');process.exitCode=1;});
}
