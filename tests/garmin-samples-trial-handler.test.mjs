import {test} from 'node:test';
import assert from 'node:assert/strict';

const vars=new Map([
  ['SUPABASE_URL','https://supabase.fixture.invalid'],
  ['SUPABASE_SERVICE_ROLE_KEY','fixture-service-role-value'],
  ['GARMIN_PUSH_SECRET','fixture-secret-value-long-enough-for-handler'],
  ['GARMIN_CLIENT_ID','fixture-client'],
]);
let handler;
let tasks=[];
globalThis.Deno={
  serve:fn=>{handler=fn;},
  env:{get:name=>vars.get(name)||''},
};
globalThis.EdgeRuntime={waitUntil:task=>{tasks.push(task);}};
await import('../supabase/functions/garmin-activity-push/index.ts?isolated-handler-test');

const notice={
  activityDetails:[{
    userId:'garmin-user-fixture',
    summaryId:'summary-fixture',
    activityId:404,
    summary:{
      activityId:404,activityType:'RUNNING',activityName:'private fixture title',
      startTimeInSeconds:1_800_000_000,startTimeOffsetInSeconds:0,
      distanceInMeters:1200,manual:false,isParent:false,
    },
    samples:[{
      startTimeInSeconds:1_800_000_000,latitudeInDegree:35.6,longitudeInDegree:139.1,
      heartRate:130,totalDistanceInMeters:0,clockDurationInSeconds:0,timerDurationInSeconds:0,
    }],
  }],
};
const request=()=>new Request('https://hook.fixture.invalid/'+vars.get('GARMIN_PUSH_SECRET'),{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(notice),
});

test('real handler keeps ordinary receipt and response contract with trial OFF',async()=>{
  const originalFetch=globalThis.fetch;
  tasks=[];
  let receipts=0,trialCalls=0,storedPayload;
  globalThis.fetch=async(url,init)=>{
    const path=new URL(url).pathname;
    if(path.endsWith('/rpc/garmin_receive_details')){
      receipts++;storedPayload=JSON.parse(init.body).p_details[0];
      return new Response('1',{status:200});
    }
    if(path.endsWith('/rpc/garmin_worker_lease'))return new Response('false',{status:200});
    if(path.endsWith('/rpc/garmin_samples_trial_enabled')||path.endsWith('/rpc/garmin_store_samples_trial'))trialCalls++;
    throw new Error('unexpected fixture request');
  };
  try{
    const first=await handler(request());
    const second=await handler(request());
    assert.equal(first.status,200);
    assert.equal(second.status,200);
    assert.equal(await first.text(),'OK');
    assert.equal(await second.text(),'OK');
    assert.equal(receipts,2);
    assert.equal(trialCalls,0);
    assert.deepEqual(storedPayload.samples,[{latitudeInDegree:35.6,longitudeInDegree:139.1}]);
    assert.equal(JSON.stringify(storedPayload).includes('heartRate'),false);
    await Promise.all(tasks);
  }finally{globalThis.fetch=originalFetch;}
});

test('trial database failure stays detached and cannot change the real handler 200',async()=>{
  const originalFetch=globalThis.fetch;
  vars.set('RR_GARMIN_SAMPLES_TRIAL_HANDLER_ENABLED','true');
  vars.set('RR_GARMIN_SAMPLES_TRIAL_OWNER_ID','11111111-1111-4111-8111-111111111111');
  tasks=[];
  let trialStoreCalls=0;
  globalThis.fetch=async(url)=>{
    const path=new URL(url).pathname;
    if(path.endsWith('/rpc/garmin_receive_details'))return new Response('1',{status:200});
    if(path.endsWith('/rpc/garmin_samples_trial_enabled'))return new Response('true',{status:200});
    if(path.endsWith('/rpc/garmin_store_samples_trial')){trialStoreCalls++;return new Response('unavailable',{status:503});}
    if(path.endsWith('/rpc/garmin_worker_lease'))return new Response('false',{status:200});
    throw new Error('unexpected fixture request');
  };
  try{
    const response=await handler(request());
    assert.equal(response.status,200);
    assert.equal(await response.text(),'OK');
    await Promise.all(tasks);
    assert.equal(trialStoreCalls,1);
  }finally{
    globalThis.fetch=originalFetch;
    vars.delete('RR_GARMIN_SAMPLES_TRIAL_HANDLER_ENABLED');
    vars.delete('RR_GARMIN_SAMPLES_TRIAL_OWNER_ID');
  }
});

test('durable receipt failure still returns 503 and schedules no background work',async()=>{
  const originalFetch=globalThis.fetch;
  vars.set('RR_GARMIN_SAMPLES_TRIAL_HANDLER_ENABLED','true');
  vars.set('RR_GARMIN_SAMPLES_TRIAL_OWNER_ID','11111111-1111-4111-8111-111111111111');
  tasks=[];
  let trialCalls=0;
  globalThis.fetch=async(url)=>{
    const path=new URL(url).pathname;
    if(path.endsWith('/rpc/garmin_receive_details'))return new Response('unavailable',{status:503});
    if(path.includes('samples_trial'))trialCalls++;
    throw new Error('unexpected fixture request');
  };
  try{
    const response=await handler(request());
    assert.equal(response.status,503);
    assert.equal(await response.text(),'Retry later');
    assert.equal(tasks.length,0);
    assert.equal(trialCalls,0);
  }finally{
    globalThis.fetch=originalFetch;
    vars.delete('RR_GARMIN_SAMPLES_TRIAL_HANDLER_ENABLED');
    vars.delete('RR_GARMIN_SAMPLES_TRIAL_OWNER_ID');
  }
});

