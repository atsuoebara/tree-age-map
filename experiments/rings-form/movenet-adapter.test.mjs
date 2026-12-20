import test from 'node:test';
import assert from 'node:assert/strict';
import {letterbox,moveNetLandmarks} from './movenet-adapter.mjs';
import {measure} from './metrics.mjs';
test('letterbox preserves original aspect ratio and left-side angles',()=>{
 const b=letterbox(200,100);assert.deepEqual(b,{size:192,w:192,h:96,left:0,top:48});
 const a=new Float32Array(51);
 for(const [i,x,y] of [[5,.6,.3],[7,.6,.4],[9,.7,.4],[11,.5,.5],[13,.5,.7],[15,.6,.7]]){a[i*3]=(b.top+y*b.h)/b.size;a[i*3+1]=(b.left+x*b.w)/b.size;a[i*3+2]=.95}
 const r=measure(moveNetLandmarks(a,b),200,100,'left','right');
 assert.ok(Math.abs(r.trunk-45)<.001);assert.ok(Math.abs(r.elbow-90)<.001);assert.ok(Math.abs(r.knee-90)<.001);
});
test('portrait and right side mapping, reject padded points and uncertain keypoints',()=>{
 const b=letterbox(100,200);assert.deepEqual(b,{size:192,w:96,h:192,left:48,top:0});
 const a=new Float32Array(51);
 for(const [i,x,y,score] of [[6,.6,.3,.95],[8,.6,.4,.95],[10,.7,.4,.2],[12,.5,.5,.95],[14,.5,.7,.95],[16,1.4,.7,.95]]){a[i*3]=(b.top+y*b.h)/b.size;a[i*3+1]=(b.left+x*b.w)/b.size;a[i*3+2]=score}
 const p=moveNetLandmarks(a,b),r=measure(p,100,200,'right','left');
 assert.ok(r.trunk<0);assert.equal(r.elbow,null);assert.equal(r.knee,null);assert.equal(p[28],undefined);
});
test('empty or malformed outputs cannot create measurements',()=>{
 assert.throws(()=>moveNetLandmarks([],letterbox(100,100)));
 assert.throws(()=>letterbox(0,100));
 const a=new Float32Array(51);a[5*3]=NaN;a[5*3+2]=1;
 assert.deepEqual(measure(moveNetLandmarks(a,letterbox(100,100)),100,100,'left','right').points,[null,null,null,null,null,null]);
});
