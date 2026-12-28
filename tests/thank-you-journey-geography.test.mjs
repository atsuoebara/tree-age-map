import test from 'node:test';
import assert from 'node:assert/strict';
import {ROUTE,CYCLE_M,distanceM,progress,itinerary} from '../thank-you-journey-core.mjs';
import {GEO_CHECKPOINTS,geographyProgress} from '../thank-you-journey-geography.mjs';
test('all 94 points have valid coordinates and labels and belong to the fixed great-circle legs',()=>{
 assert.equal(GEO_CHECKPOINTS.length,94);
 const counts={city:0,region:0,sea:0};
 const keys=new Set();
 for(const c of GEO_CHECKPOINTS){
  assert.ok(!keys.has(c.from+':'+c.atM));keys.add(c.from+':'+c.atM);
  assert.ok(Number.isFinite(c.lat)&&Math.abs(c.lat)<=90&&Number.isFinite(c.lon)&&Math.abs(c.lon)<=180);
  assert.ok(c.ja&&c.en);assert.ok(c.kind in counts);counts[c.kind]++;
  const i=ROUTE.findIndex(p=>p.code===c.from),a=ROUTE[i],b=ROUTE[(i+1)%ROUTE.length];assert.equal(b.code,c.to);
  const leg=distanceM(a,b);assert.ok(c.atM>0&&c.atM<leg);
  assert.ok(Math.abs(distanceM(a,c)-c.atM)<=2);assert.ok(Math.abs(distanceM(c,b)-(leg-c.atM))<=2);
  if(c.nearKm!==null){assert.ok(c.nearKm>=0&&c.nearKm<=100&&c.nearJa&&c.nearEn&&c.nearRef);}
 }
 assert.deepEqual(counts,{city:33,region:6,sea:55});
});
test('all 12 rotations preserve geography, thresholds and maximum 500 km gap',()=>{
 for(const start of ROUTE){
  let sum=0,seen=0;const route=itinerary(start.code);
  for(let i=0;i<route.length-1;i++){
   const len=distanceM(route[i],route[i+1]),points=GEO_CHECKPOINTS.filter(c=>c.from===route[i].code);let prior=0;
   for(const c of points){
    assert.ok(c.atM>prior&&c.atM-prior<=500000);
    const threshold=sum+c.atM;const before=geographyProgress(progress(start.code,(threshold-1)/1000));
    assert.equal(before.next.atM,c.atM);assert.equal(before.remaining,1);
    const at=geographyProgress(progress(start.code,threshold/1000));
    assert.equal(at.last.atM,c.atM);assert.equal(at.last.threshold,threshold);
    assert.ok(at.checkpoints.find(x=>x.atM===c.atM).reached);prior=c.atM;seen++;
   }
   assert.ok(len-prior<=500000);
   const end=geographyProgress(progress(start.code,(sum+len-1)/1000));assert.equal(end.next,null);assert.equal(end.remaining,1);
   sum+=len;
  }
  assert.equal(seen,94);assert.equal(sum,CYCLE_M);
  const done=geographyProgress(progress(start.code,CYCLE_M/1000));assert.equal(done.done,true);assert.equal(done.checkpoints.length,0);assert.equal(done.remaining,0);
 }
});
test('JP starts near Kanazawa then a sea point; Pacific has truthful proximity markers',()=>{
 const jp=geographyProgress(progress('JP',0));assert.equal(jp.next.ja,'金沢');assert.equal(jp.remaining,250000);assert.equal(jp.next.nearKm,49);
 assert.equal(geographyProgress(progress('JP',250)).next.kind,'sea');
 const ky=GEO_CHECKPOINTS.filter(c=>c.from==='KY');assert.ok(ky.some(c=>c.extraJa==='赤道付近'&&Math.abs(c.lat)<.5));assert.ok(ky.some(c=>c.extraJa==='経度180°付近'&&Math.abs(Math.abs(c.lon)-180)<.5));
});
