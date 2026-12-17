import test from 'node:test';
import assert from 'node:assert/strict';
import {measure,summarize,sampleTimes} from './metrics.mjs';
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
