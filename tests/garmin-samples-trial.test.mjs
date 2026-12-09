import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  extractGarminTrialCandidates,
  scheduleGarminTrial,
  TRIAL_LIMITS,
} from '../supabase/functions/garmin-activity-push/trial-extract.mjs';

const source = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const detail = (overrides={}) => ({
  userId:'garmin-user-fixture', summaryId:'summary-fixture', activityId:42,
  summary:{activityType:'RUNNING',startTimeInSeconds:1_800_000_000,deviceName:'Forerunner fixture'},
  samples:[{
    startTimeInSeconds:1_800_000_000,clockDurationInSeconds:0,timerDurationInSeconds:0,
    totalDistanceInMeters:0,heartRate:0,stepsPerMinute:0,speedMetersPerSecond:0,elevationInMeters:100,
    latitudeInDegree:35.6,longitudeInDegree:139.1,deviceSerialNumber:'discard-me',cadencePerMinute:175,
  }], ...overrides,
});

test('extractor keeps only the numeric allowlist and preserves zero and units',()=>{
  const [candidate]=extractGarminTrialCandidates([detail()]);
  assert.equal(candidate.activityStartTimeInSeconds,1_800_000_000);
  assert.equal(candidate.deviceName,'Forerunner fixture');
  assert.ok(candidate.numericSampleKeyNames.includes('totalDistanceInMeters'));
  assert.ok(candidate.numericSampleKeyNames.includes('stepsPerMinute'));
  assert.ok(candidate.numericSampleKeyNames.includes('latitudeInDegree'));
  assert.ok(candidate.numericSampleKeyNames.includes('cadencePerMinute'));
  assert.equal(candidate.samples[0].cadencePerMinute,undefined);
  assert.equal(JSON.stringify(candidate).includes('"cadencePerMinute":175'),false);
  assert.deepEqual(candidate.samples[0],{
    startTimeInSeconds:1_800_000_000,clockDurationInSeconds:0,timerDurationInSeconds:0,
    totalDistanceInMeters:0,heartRate:0,stepsPerMinute:0,speedMetersPerSecond:0,elevationInMeters:100,
  });
  assert.equal(Object.hasOwn(candidate.samples[0],'latitudeInDegree'),false);
  assert.equal(Object.hasOwn(candidate.samples[0],'longitudeInDegree'),false);
  assert.equal(JSON.stringify(candidate).includes('Serial'),false);
  assert.equal(TRIAL_LIMITS.samplesPerActivity,20_000);
  assert.equal(TRIAL_LIMITS.numericSampleKeyNames,128);
});

test('too many or unsafe numeric field names reject the candidate',()=>{
  const tooMany=detail({samples:[Object.fromEntries([
    ['startTimeInSeconds',1_800_000_000],...Array.from({length:128},(_,i)=>[`field${i}`,i]),
  ])]});
  assert.deepEqual(extractGarminTrialCandidates([tooMany]),[]);
  const unsafe=detail({samples:[{'bad-key':1,startTimeInSeconds:1_800_000_000}]});
  assert.deepEqual(extractGarminTrialCandidates([unsafe]),[]);
});

test('missing sample timestamps are counted and dropped; no synthetic values are created',()=>{
  const item=detail({samples:[
    {heartRate:120,totalDistanceInMeters:12},
    {startTimeInSeconds:1_800_000_001,heartRate:0,totalDistanceInMeters:0},
  ]});
  const [candidate]=extractGarminTrialCandidates([item]);
  assert.equal(candidate.inputSampleCount,2);
  assert.equal(candidate.missingTimestampSampleCount,1);
  assert.deepEqual(candidate.samples,[{startTimeInSeconds:1_800_000_001,totalDistanceInMeters:0,heartRate:0}]);
});

test('rejects indoor, unsupported, manual, malformed, oversized, and excessive-batch details',()=>{
  const base=detail();
  const choices=[
    detail({summary:{...base.summary,activityType:'INDOOR_RUNNING'}}),
    detail({summary:{...base.summary,activityType:'VIRTUAL_RUN'}}),
    detail({summary:{...base.summary,manual:true}}),
    detail({samples:new Array(20_001).fill({startTimeInSeconds:1})}),
    detail({samples:[{heartRate:100}]}),
  ];
  assert.deepEqual(extractGarminTrialCandidates(choices),[]);
  assert.deepEqual(extractGarminTrialCandidates(new Array(101).fill(detail())),[]);
});

test('sample payload cap and non-number values fail closed without coercion',()=>{
  const huge=detail({samples:Array.from({length:20_000},(_,i)=>({
    startTimeInSeconds:1_800_000_000.123456789+i,clockDurationInSeconds:1_800_000_000.123456789+i,
    timerDurationInSeconds:1_800_000_000.123456789+i,totalDistanceInMeters:1_800_000_000.123456789+i,
    heartRate:1_800_000_000.123456789+i,stepsPerMinute:1_800_000_000.123456789+i,
    speedMetersPerSecond:1_800_000_000.123456789+i,elevationInMeters:1_800_000_000.123456789+i,
  }))});
  assert.deepEqual(extractGarminTrialCandidates([huge]),[]);
  const malformed=detail({samples:[{startTimeInSeconds:'1800000000',heartRate:'150'}]});
  assert.deepEqual(extractGarminTrialCandidates([malformed]),[]);
});

test('OFF skips scheduling; enabled work is detached and storage failure is swallowed',async()=>{
  let scheduled=0,stored=0;
  const waitUntil=p=>{scheduled++;void p;};
  assert.equal(scheduleGarminTrial([detail()],{enabled:false,waitUntil,preflight:async()=>true,store:async()=>{stored++;}}),false);
  assert.equal(scheduled,0);
  assert.equal(scheduleGarminTrial([detail()],{enabled:true,waitUntil,preflight:async()=>true,store:async()=>{stored++;throw Error('fixture failure');}}),true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(scheduled,1);
  assert.equal(stored,1);
  assert.equal(scheduleGarminTrial([detail()],{enabled:true,waitUntil,preflight:async()=>false,store:async()=>{stored++;}}),true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(stored,1);
});

test('handler integration schedules only after durable receipt and cannot await trial storage',()=>{
  const handler=source('supabase/functions/garmin-activity-push/index.ts');
  assert.ok(handler.indexOf("await rpc('garmin_receive_details'") < handler.indexOf('scheduleGarminTrial('));
  assert.match(handler,/RR_GARMIN_SAMPLES_TRIAL_HANDLER_ENABLED/);
  assert.match(handler,/RR_GARMIN_SAMPLES_TRIAL_OWNER_ID/);
  assert.match(handler,/EdgeRuntime\.waitUntil/);
  assert.match(handler,/garmin_store_samples_trial/);
  assert.ok(handler.indexOf("await enqueue(body)") < handler.indexOf("return response(200,'OK')"));
  assert.match(handler,/catch\{return response\(503,'Retry later'\);\}/);
  const sanitized=handler.match(/function sanitized\(d\) \{[\s\S]*?\n\}/)?.[0];
  assert.ok(sanitized);
  assert.match(sanitized,/latitudeInDegree/);
  assert.doesNotMatch(sanitized,/heartRate|stepsPerMinute|clockDurationInSeconds|deviceSerial/);
  const extractor=source('supabase/functions/garmin-activity-push/trial-extract.mjs');
  assert.match(extractor,/\.catch\(\(\) => undefined\)/);
  assert.match(extractor,/samplesPerBatch: 80_000/);
});

test('candidate SQL is OFF by default, private, bounded, service-only, and rechecks generation',()=>{
  const sql=source('supabase/garmin-samples-trial.sql');
  assert.match(sql,/enabled boolean not null default false/);
  assert.match(sql,/revoke all on garmin_private\.rings_now_samples_trial from public, anon, authenticated/i);
  assert.match(sql,/expires_at <= starts_at \+ interval '7 days'/);
  assert.match(sql,/expires_at <= created_at \+ interval '8 days'/);
  assert.match(sql,/conn\.connection_version is distinct from c\.connection_version/);
  assert.match(sql,/inbox\.connection_version is distinct from conn\.connection_version/);
  assert.match(sql,/on conflict \(user_id,activity_id\) do nothing/);
  assert.match(sql,/delete from garmin_private\.rings_now_samples_trial where expires_at <= clock_timestamp\(\)/i);
  assert.match(sql,/numeric_sample_key_names jsonb not null/i);
  assert.match(sql,/numericSampleKeyNames/);
  assert.match(sql,/pg_column_size\(d\)/i);
  assert.match(sql,/grant execute on function public\.garmin_store_samples_trial\(uuid,jsonb\) to service_role/i);
  assert.match(sql,/grant execute on function public\.garmin_samples_trial_enabled\(uuid\) to service_role/i);
  const isolated=source('tests/garmin-samples-trial-isolated.sql');
  assert.match(isolated,/receiver behavior changed after trial schema/);
  assert.match(isolated,/baseline receiver behavior mismatch/);
});

