import test from 'node:test';
import assert from 'node:assert/strict';
import {measure,summarize,sampleTimes,selectedTimes,referenceTimes,referenceAngles,referenceComparison} from './metrics.mjs';
function pose(points){const a=[];for(const [i,x,y,v=1] of points) a[i]={x,y,visibility:v};return a}
test('horizontal pixel geometry, sign convention and aspect ratio',()=>{
  const p=pose([[11,.6,.3],[13,.6,.4],[15,.7,.4],[23,.5,.5],[25,.5,.7],[27,.6,.7]]);
  const r=measure(p,200,100,'left','right');
  assert.ok(Math.abs(r.trunk-45)<1e-9);assert.ok(Math.abs(r.elbow-90)<1e-9);assert.ok(Math.abs(r.knee-90)<1e-9);
  assert.ok(Math.abs(measure(p,200,100,'left','left').trunk+45)<1e-9);
});
test('missing, clipped or low-confidence points suppress dependent metrics',()=>{
  const p=pose([[11,.6,.3,.2],[13,.6,.4],[15,.7,.4],[23,.5,.5],[25,.5,.7],[27,1.2,.7]]);
  const r=measure(p,200,100,'left','right');assert.equal(r.trunk,null);assert.equal(r.elbow,null);assert.equal(r.knee,null);
  assert.deepEqual(measure([],100,100,'right','right').points,[null,null,null,null,null,null]);
});
test('no arbitrary scores; suppress sparse results and preserve negative/zero angles',()=>{
  assert.equal(summarize([{trunk:0}], 'trunk').mean,null);
  const good=Array.from({length:10},()=>({trunk:-5}));const bad=Array.from({length:3},()=>({trunk:null}));
  assert.equal(summarize([...good,...bad],'trunk').mean,-5);
  assert.equal(summarize([...good,...Array(10).fill({trunk:null})],'trunk').mean,null);
});
test('strict duration bounds and monotonic limited sample count',()=>{
  for(const n of [NaN,2.99,20.01,Infinity])assert.throws(()=>sampleTimes(n));
  let a=sampleTimes(20);assert.ok(a.length<200);assert.ok(a.every((x,i)=>i===0||x>a[i-1]));assert.ok(a.at(-1)<20);
});

test('analysis range preserves original video time, reduces work, and enforces valid boundaries',()=>{
 const full=sampleTimes(14.333333);
 assert.deepEqual(selectedTimes(14.333333),full);
 const selected=selectedTimes(14.333333,12,13.2);
 assert.equal(selected.length,12);
 assert.equal(selected[0],12.1);
 assert.equal(selected.at(-1),13.2);
 assert.ok(selected.length<full.length);
 for(const [start,end] of [[0,.9],[3,2],[-1,3],[0,15],[NaN,3],[0,Infinity]])assert.throws(()=>selectedTimes(14.333333,start,end));
});

test('reference times fixed across the entire interval',()=>{
 const times=selectedTimes(10,0,10),fixed=referenceTimes(times);
 assert.equal(fixed.length,10);assert.equal(fixed[0],times[0]);assert.equal(fixed.at(-1),times.at(-1));
 assert.equal(new Set(fixed).size,10);assert.throws(()=>referenceTimes([.1,.2]));
 assert.throws(()=>referenceTimes(Array(10).fill(1)));
});
test('independent pixel reference handles right/left, missing and straight joints',()=>{
 const p=[[120,30],[120,40],[140,40],[100,50],[100,70],[120,70]];
 const r=referenceAngles(p,200,100,'right');
 for(const [key,value] of Object.entries({trunk:45,elbow:90,knee:90}))assert.ok(Math.abs(r[key]-value)<1e-9);
 assert.ok(Math.abs(referenceAngles(p,200,100,'left').trunk+45)<1e-9);
 assert.equal(referenceAngles([[100,30],[100,40],[100,60],[100,50],null,null],200,100,'right').elbow,180);
 const missing=referenceAngles([null,p[1],p[2],p[3],p[4],[300,70]],200,100,'right');
 assert.deepEqual(missing,{trunk:null,elbow:null,knee:null});
});
test('comparison fixes denominator, checks time, rejects duplicates and reports worst error',()=>{
 const ref=Array.from({length:10},(_,i)=>({t:i/10,actual:i/10,trunk:10,elbow:90,knee:100}));
 const ai=ref.map((r,i)=>({...r,trunk:i===0?30:12,elbow:95,knee:110}));
 ai[8].actual+=.1;ai[9].trunk=null;
 const result=referenceComparison(ref,ai);
 assert.equal(result.summary.trunk.count,8);assert.equal(result.summary.trunk.coverage,.8);assert.equal(result.summary.trunk.mae,4.25);
 assert.equal(result.summary.trunk.max,20);assert.equal(result.summary.trunk.pass,true);
 assert.equal(result.summary.elbow.count,9);assert.equal(result.summary.knee.pass,true);
 ai[7].trunk=null;assert.equal(referenceComparison(ref,ai).summary.trunk.pass,false);
 assert.throws(()=>referenceComparison(ref,[...ai,ai[0]]));
});
