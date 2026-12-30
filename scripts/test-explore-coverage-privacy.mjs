import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('./detect-explore-coverage.mjs',import.meta.url));
function run(env){
  return spawnSync(process.execPath,[script],{encoding:'utf8',env:{...process.env,GITHUB_ACTIONS:'',EXPLORE_PRIVATE_LOCAL_RUN:'',COVERAGE_REPORT_PATH:'',...env}});
}
test('Actions refuses live discovery before reading data even with explicit local opt-in',()=>{
  const r=run({GITHUB_ACTIONS:'true',EXPLORE_PRIVATE_LOCAL_RUN:'1',SUPABASE_URL:'https://invalid.example',SUPABASE_SERVICE_ROLE_KEY:'synthetic'});
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/Live coverage discovery is disabled in GitHub Actions/);
  assert.equal(r.stdout,'');
});
test('Local live discovery requires explicit opt-in',()=>{
  const r=run({});
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/Explicit private local execution is required/);
});
test('Local live discovery requires explicit absolute destination',()=>{
  const r=run({EXPLORE_PRIVATE_LOCAL_RUN:'1',COVERAGE_REPORT_PATH:'report.json'});
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/An absolute private report path is required/);
});
test('Local live discovery refuses destinations inside repository',()=>{
  const r=run({EXPLORE_PRIVATE_LOCAL_RUN:'1',COVERAGE_REPORT_PATH:fileURLToPath(new URL('../report.json',import.meta.url))});
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/Report must be stored outside the repository/);
});
