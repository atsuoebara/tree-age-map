import test from 'node:test';
import assert from 'node:assert/strict';
import {ROUTE,CYCLE_M,itinerary,progress,fetchDistance,distanceM,milestoneProgress} from '../thank-you-journey-core.mjs';
for(const start of ROUTE){
 test('complete itinerary '+start.code,()=>{
  const r=itinerary(start.code); assert.equal(r.length,13);assert.equal(r[0],start);assert.equal(r[12],start);
  assert.equal(new Set(r.slice(0,-1)).size,12);
  let total=0;assert.equal(progress(start.code,0).reached,0);
  for(let i=1;i<r.length;i++){
   total+=distanceM(r[i-1],r[i]);
   assert.equal(progress(start.code,(total-1)/1000).reached,i-1);
   assert.equal(progress(start.code,total/1000).reached,i);
   assert.equal(progress(start.code,total/1000).done,i===12);
  }
  assert.equal(total,CYCLE_M);assert.equal(progress(start.code,(total+1000)/1000).metres,CYCLE_M);
 });
}
test('distance and invalid parameters',()=>{assert.equal(Math.round(CYCLE_M/1000),43961);assert.throws(()=>itinerary('XX'));assert.throws(()=>progress('JP',NaN));assert.throws(()=>progress('JP',-1))});
const row=(id,values={})=>({id,user_id:'owner',activity_date:'2027-01-01',distance_km:12.5,deleted_at:null,...values});
function mock(pages){let calls=[];return {calls,from(table){let call=[['table',table]];calls.push(call);let q={};for(const f of ['select','eq','is','gte','lte','gt','order'])q[f]=(...a)=>{call.push([f,...a]);return q};q.limit=(n)=>{call.push(['limit',n]);return Promise.resolve(pages.shift())};return q}}}
test('no data before start; exact date and owner filters; paging/missing',async()=>{
 const s=mock([{data:[row(1),row(2,{distance_km:null})]},{data:[row(3,{distance_km:7.5})]},{data:[]}]);
 assert.deepEqual(await fetchDistance(s,'owner','2026-12-31'),{km:0,missing:0});assert.equal(s.calls.length,0);
 assert.deepEqual(await fetchDistance(s,'owner','2028-02-01'),{km:20,missing:1});
 for(const c of s.calls){assert.deepEqual(c.slice(0,7),[['table','runs'],['select','id,user_id,activity_date,distance_km,deleted_at'],['eq','user_id','owner'],['is','deleted_at',null],['gte','activity_date','2027-01-01'],['lte','activity_date','2028-02-01'],['gt','id',c[6][2]]]);}
 assert.deepEqual(s.calls.map(c=>c[6][2]),[0,2,3]);
});
for(const bad of [{user_id:'other'},{deleted_at:'2027-01-02'},{activity_date:'2026-12-31'},{activity_date:'2027-01-03'}])test('reject unexpected row '+JSON.stringify(bad),()=>assert.rejects(fetchDistance(mock([{data:[row(1,bad)]}]),'owner','2027-01-02')));
test('stale result not returned',async()=>{let n=0;await assert.rejects(fetchDistance(mock([{data:[row(1)]}]),'owner','2027-01-02',()=>++n===1))});
test('query error is not rendered as zero',()=>assert.rejects(fetchDistance(mock([{error:{},data:null}]),'owner','2027-01-02')));

test('checkpoints at 0, just before and exactly at 100 km',()=>{
 assert.deepEqual(milestoneProgress(0),{done:false,last:0,next:100000,remaining:100000,fraction:0,count100:0,count500:0,count1000:0});
 const before=milestoneProgress(99999);assert.equal(before.last,0);assert.equal(before.remaining,1);assert.equal(before.count100,0);
 const exact=milestoneProgress(100000);assert.equal(exact.last,100000);assert.equal(exact.next,200000);assert.equal(exact.remaining,100000);assert.equal(exact.fraction,0);
});
test('500 and 1000 km thresholds and multiple milestones in one run',()=>{
 for(const [m,counts] of [[499999,[4,0,0]],[500000,[5,1,0]],[999999,[9,1,0]],[1000000,[10,2,1]],[1200000,[12,2,1]],[2625000,[26,5,2]]]){
  const p=milestoneProgress(m);assert.deepEqual([p.count100,p.count500,p.count1000],counts);
 }
 assert.equal(milestoneProgress(2625000).fraction,.25);
});
test('all starts share identical checkpoints; final gap ends at home, no second lap',()=>{
 for(const start of ROUTE)assert.deepEqual(milestoneProgress(progress(start.code,1200).metres),milestoneProgress(1200000));
 const p=milestoneProgress(CYCLE_M-1);assert.equal(p.next,CYCLE_M);assert.equal(p.remaining,1);assert.equal(p.done,false);
 const end=milestoneProgress(CYCLE_M);assert.equal(end.done,true);assert.equal(end.next,null);assert.equal(end.remaining,0);assert.equal(end.fraction,1);
 assert.deepEqual(milestoneProgress(CYCLE_M+1000000),end);
 for(const invalid of [-1,NaN,Infinity,.5])assert.throws(()=>milestoneProgress(invalid));
});
