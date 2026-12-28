import test from 'node:test';
import assert from 'node:assert/strict';
import {ROUTE,CYCLE_M,progress} from '../thank-you-journey-core.mjs';
import {mapJourney,interpolate,splitDateline,drawJourneyMap,clearJourneyMap} from '../thank-you-journey-map.mjs';
const coord=p=>({lat:p.lat,lon:p.lon});
test('every starting country has identical distance and returns to its own exact start',()=>{
 for(const start of ROUTE){
  const initial=mapJourney(progress(start.code,0));
  assert.deepEqual(initial.current,coord(start));assert.equal(initial.travelled.length,0);assert.equal(initial.stops.length,12);
  const p=progress(start.code,CYCLE_M/1000),done=mapJourney(p);
  assert.equal(p.metres,CYCLE_M);assert.deepEqual(done.current,coord(start));assert.deepEqual(done.travelled,done.full);
  assert.deepEqual(mapJourney(progress(start.code,CYCLE_M/1000+100)).current,coord(start));
  for(const stop of p.stops)assert.deepEqual(mapJourney(progress(start.code,stop.threshold/1000)).current,coord(stop.p));
 }
});
test('intermediate positions follow great-circle arcs and keep date-line segments local',()=>{
 const a={lat:0,lon:170},b={lat:0,lon:-170};
 const mid=interpolate(a,b,.5);assert.ok(Math.abs(Math.abs(mid.lon)-180)<1e-8);assert.ok(Math.abs(mid.lat)<1e-8);
 const split=splitDateline([a,b]);assert.equal(split.length,2);assert.equal(split[0].at(-1).lon,180);assert.equal(split[1][0].lon,-180);
 const p=progress('KY',5000),m=mapJourney(p);assert.notDeepEqual(m.current,coord(p.stops[0].p));
 assert.deepEqual(m.travelled.at(-1).at(-1),m.current);
 for(const s of [...m.full,...m.travelled])for(let i=1;i<s.length;i++)assert.ok(Math.abs(s[i].lon-s[i-1].lon)<=180);
 for(const s of [...m.full,...m.travelled])for(const c of s)assert.ok(Number.isFinite(c.lat)&&Math.abs(c.lat)<=90&&Math.abs(c.lon)<=180);
});
test('positions change with distance and starting country',()=>{
 const p=progress('JP',250),m=mapJourney(p);
 assert.deepEqual(m.current,interpolate(p.stops[0].p,p.stops[1].p,p.legMetres/p.legTotal));
 assert.notDeepEqual(m.current,mapJourney(progress('JP',251)).current);
 assert.notDeepEqual(m.current,mapJourney(progress('US',250)).current);
});
test('canvas draw, unsupported canvas fallback and bitmap clearing',()=>{
 const calls=[];const ctx=new Proxy({}, {get:(o,k)=>o[k]??((...args)=>calls.push([k,...args]))});
 let width=900,resets=0;const canvas={get width(){return width},set width(w){width=w;resets++},height:450,getContext:()=>ctx};
 assert.equal(drawJourneyMap(canvas,mapJourney(progress('JP',1200))),true);
 assert.ok(calls.some(c=>c[0]==='fill'));assert.ok(calls.some(c=>c[0]==='stroke'));assert.ok(calls.some(c=>c[0]==='arc'));
 clearJourneyMap(canvas);assert.equal(resets,1);assert.equal(drawJourneyMap({},mapJourney(progress('JP',1200))),false);
 assert.equal(drawJourneyMap({width:900,height:450,getContext:()=>null},mapJourney(progress('JP',0))),false);
});
