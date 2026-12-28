import test from 'node:test';
import assert from 'node:assert/strict';
import {ROUTE,CYCLE_M,progress} from '../thank-you-journey-core.mjs';
import {journeyCards,cardText,drawCard,clearCard} from '../thank-you-journey-cards.mjs';
const cards=(s,km)=>journeyCards(progress(s,km));
test('first milestone and tier boundaries; one card per distance',()=>{
 assert.deepEqual(cards('JP',0),[]);assert.deepEqual(cards('JP',99.999),[]);
 assert.equal(cards('JP',100)[0].kind,'bronze');
 assert.equal(cards('JP',499.999).length,4);assert.equal(cards('JP',500)[0].kind,'silver');
 assert.equal(cards('JP',1000)[0].kind,'gold');assert.equal(cards('JP',1000).length,10);
});
test('all starts unlock exactly their own arrivals, one return card, and no second lap',()=>{
 for(const s of ROUTE){
  const p=progress(s.code,CYCLE_M/1000);
  for(let i=1;i<p.stops.length;i++){
   const {p:stop,threshold}=p.stops[i],id=(i===12?'home-':'arrival-')+stop.code;
   assert.ok(!cards(s.code,(threshold-1)/1000).some(c=>c.id===id));
   assert.ok(cards(s.code,threshold/1000).some(c=>c.id===id));
  }
  const all=cards(s.code,CYCLE_M/1000);
  assert.equal(all.length,451);assert.equal(all[0].id,'home-'+s.code);
  assert.equal(new Set(all.map(c=>c.id)).size,all.length);
  assert.deepEqual(cards(s.code,CYCLE_M/1000+1000),all);
  assert.equal(all.filter(c=>c.kind==='arrival').length,11);
 }
});
test('recalculation after start change or distance deletion does not persist earned cards',()=>{
 assert.ok(cards('JP',1200).some(c=>c.id==='arrival-KR'));
 assert.ok(!cards('DE',1200).some(c=>c.id==='arrival-KR'));
 assert.ok(!cards('JP',1000).some(c=>c.id==='arrival-KR'));
});
test('card text is localized, virtual, and thanks runners in the selected destination',()=>{
 const c=cards('JP',1200).find(c=>c.id==='arrival-KR');
 assert.ok(cardText(c,false).message.includes('韓国で走ってくれた'));
 assert.ok(cardText(c,true).message.includes('South Korea'));
 assert.match(cardText(c,true).notice,/Virtual journey/);
 assert.match(cardText(cards('JP',1000)[0],false).tier,/1,000km/);
});
test('card draws local art or fallback and clears canvas without a network dependency',()=>{
 let calls=[],width=960,resets=0;
 const ctx=new Proxy({measureText:s=>({width:s.length*16})},{get:(o,k)=>o[k]??((...args)=>calls.push([k,...args]))});
 const canvas={get width(){return width},set width(w){width=w;resets++},height:1060,getContext:()=>ctx};
 const c=cards('JP',100)[0];
 assert.equal(drawCard(canvas,c,false,{complete:true,naturalWidth:480,naturalHeight:270}),true);
 assert.ok(calls.some(c=>c[0]==='drawImage'));
 calls=[];assert.equal(drawCard(canvas,c,true,null),true);assert.ok(calls.some(c=>c[0]==='arc'));
 clearCard(canvas);assert.equal(resets,1);assert.equal(drawCard({},c,true),false);
 assert.equal(drawCard({width:960,height:1060,getContext:()=>null},c,true),false);
});
