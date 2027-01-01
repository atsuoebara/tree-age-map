'use strict';
// Exercise actual Rainbow route renderer with synthetic coordinates only.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');
function extract(name){
  const start=html.indexOf('function '+name+'(');
  const end=html.indexOf('\n}',start);
  assert.ok(start>=0&&end>start,name);
  return html.slice(start,end+2);
}
const fixture=new Function(`
  const drawn=[];
  const routeGroup={addLayer:layer=>drawn.push(layer)};
  const L={polyline:(points,style)=>({points,style})};
  const map={
    getZoom:()=>13,
    project:p=>({x:p[1]*10000,y:p[0]*10000}),
    unproject:p=>[p[1]/10000,p[0]/10000]
  };
  let ringsLayersEnabled=true,lastRingsLayersActivities=[],rainbowLastDrawZoom=null;
  const ROUTE_COLOR='#synthetic';
  ${extract('drawRingsLayerStrata')}
  ${extract('drawRoutes')}
  return {draw(n,enabled=true,mixed=false,invalid=false){
    drawn.length=0; ringsLayersEnabled=enabled;
    const points=invalid?[[NaN,NaN],[NaN,NaN]]:[[35,139],[35.00003,139.00003],[35.00006,139.00006]];
    const runs=Array.from({length:n},()=>({latlngs:points}));
    if(mixed)runs.push({latlngs:[[35.01,139.01],[35.01003,139.01003],[35.01006,139.01006]]});
    drawRoutes(runs);
    return drawn.map(layer=>({...layer.style,points:layer.points}));
  }};
`)();
for(const count of [1,2,9]){
  const strokes=fixture.draw(count);
  assert.equal(strokes.length,2,'one casing and one red band for '+count+' distinct runs');
  const [casing,red]=strokes;
  assert.equal(casing.color,'#ffffff');
  assert.equal(casing.weight,3.4);
  assert.equal(casing.opacity,0.95);
  assert.equal(casing.interactive,false);
  assert.equal(red.color,'#f04b55');
  assert.equal(red.weight,1.8);
  assert.equal(red.opacity,0.80);
  assert.strictEqual(casing.points,red.points,'casing uses exactly the same geometry');
  assert.equal(casing.smoothFactor,red.smoothFactor);
}
for(const [count,bands] of [[10,2],[20,3],[60,7]]){
  const strokes=fixture.draw(count);
  assert.equal(strokes.length,bands,'earned Rainbow bands for '+count+' distinct runs');
  assert.equal(strokes[0].color,'#f04b55');
  for(const stroke of strokes){
    assert.equal(stroke.weight,1.1,'higher tiers retain original width');
    assert.equal(stroke.opacity,0.94,'higher tiers retain original opacity');
  }
}
const mixed=fixture.draw(10,true,true);
assert.equal(mixed.length,4,'low-frequency casing/core plus two earned bands');
assert.equal(mixed[0].color,'#ffffff');
assert.equal(mixed[1].color,'#f04b55');
assert.strictEqual(mixed[0].points,mixed[1].points);
assert.equal(mixed[2].color,'#f04b55');
assert.equal(mixed[3].color,'#ff9946');
assert.equal(mixed[2].weight,1.1);
assert.equal(mixed[3].weight,1.1);
for(const count of [1,10,60]){
  const ordinary=fixture.draw(count,false);
  assert.equal(ordinary.length,2,'ordinary mode has only two aggregated layers');
  const [casing,red]=ordinary;
  assert.equal(casing.color,'#ffffff');
  assert.equal(casing.weight,4.6);
  assert.equal(casing.opacity,0.95);
  assert.equal(casing.interactive,false);
  assert.equal(red.color,'#synthetic');
  assert.equal(red.weight,3.0);
  assert.equal(red.opacity,0.85);
  assert.equal(red.interactive,false);
  assert.strictEqual(casing.points,red.points,'identical combined GPS routes');
  assert.equal(red.points.length,count);
}
const fallback=fixture.draw(1,true,false,true);
assert.equal(fallback.length,1,'Rainbow fallback is unchanged');
assert.equal(fallback[0].weight,2.5);
assert.equal(fallback[0].opacity,0.65);
assert.equal(fixture.draw(0,false).length,0);
assert.equal(fixture.draw(0).length,0);
console.log('PASS: ordinary route casing follows identical combined GPS paths; Rainbow low-frequency, growth, fallback and empty selections verified');
