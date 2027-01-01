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
  return {draw(n,enabled=true){
    drawn.length=0; ringsLayersEnabled=enabled;
    const points=[[35,139],[35.00003,139.00003],[35.00006,139.00006]];
    drawRoutes(Array.from({length:n},()=>({latlngs:points})));
    return drawn.map(layer=>layer.style);
  }};
`)();
for(const count of [1,2,9]){
  const strokes=fixture.draw(count);
  assert.equal(strokes.length,1,'one red band for '+count+' distinct runs');
  assert.equal(strokes[0].color,'#f04b55');
  assert.equal(strokes[0].weight,1.8);
  assert.equal(strokes[0].opacity,0.80);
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
const ordinary=fixture.draw(1,false);
assert.equal(ordinary.length,1);
assert.equal(ordinary[0].weight,2.5);
assert.equal(ordinary[0].opacity,0.65);
assert.equal(fixture.draw(0).length,0);
console.log('PASS: Rainbow 1/2/9 runs visible, 10/20/60 run growth unchanged, ordinary route and empty selection unchanged');
