import test from 'node:test';
import assert from 'node:assert/strict';
import {ROUTE,CYCLE_M,itinerary,progress,fetchDistance,distanceM} from '../thank-you-journey-core.mjs';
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
