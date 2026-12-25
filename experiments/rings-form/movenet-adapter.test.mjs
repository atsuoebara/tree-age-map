import test from 'node:test';
import assert from 'node:assert/strict';
import {letterbox,moveNetLandmarks,focusCrop} from './movenet-adapter.mjs';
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

test('focus crop preserves source geometry and includes all reliable landmarks',()=>{
 const p=[];for(const [i,x,y] of [[11,.48,.35],[12,.53,.35],[13,.45,.4],[14,.55,.4],[15,.43,.43],[16,.57,.43],[23,.48,.5],[24,.53,.5],[25,.47,.61],[26,.55,.61],[27,.46,.7],[28,.56,.7]])p[i]={x,y,visibility:.8};
 const crop=focusCrop(p,800,400);assert.ok(crop);
 const [y0,x0,y1,x1]=crop.coords;for(const q of p.filter(Boolean)){assert.ok(q.x>x0&&q.x<x1&&q.y>y0&&q.y<y1);}
 const a=new Float32Array(51);for(const [i,j] of [[5,11],[7,13],[9,15],[11,23],[13,25],[15,27]]){const q=p[j];a[i*3]=(crop.box.top+q.y*crop.box.h)/192;a[i*3+1]=(crop.box.left+q.x*crop.box.w)/192;a[i*3+2]=.9;}
 const restored=moveNetLandmarks(a,crop.box);for(const i of [11,13,15,23,25,27]){assert.ok(Math.abs(restored[i].x-p[i].x)<1e-6);assert.ok(Math.abs(restored[i].y-p[i].y)<1e-6);}
});
test('crop never tracks blank footage, missing torso, or a tiny detection',()=>{
 assert.equal(focusCrop([],640,480),null);
 const p=[];for(const i of [11,12,13,14,15,16,23,24,25,26,27,28])p[i]={x:.5,y:.5,visibility:.8};assert.equal(focusCrop(p,640,480),null);
 for(const i of [11,12,23,24,27,28])p[i].visibility=.1;assert.equal(focusCrop(p,640,480),null);
});
