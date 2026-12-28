import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
test('change and cancel start without resetting distance or crossing accounts (synthetic DOM)',async()=>{
 class Element{
  constructor(){this.hidden=false;this.value='';this.textContent='';this.children=[];this.disabled=false}
  replaceChildren(...x){this.children=x;this.value=x[0]?.value??''}
  append(...x){this.children.push(...x)}
  focus(){}
 }
 const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id)};
 const downloads=[],bitmap={clears:0},drawing=new Proxy({measureText:s=>({width:s.length*16})},{get:(o,k)=>o[k]??(()=>{})});
 let canvasWidth=960;Object.defineProperty(get('cardCanvas'),'width',{get:()=>canvasWidth,set:v=>{canvasWidth=v;bitmap.clears++}});
 get('cardCanvas').height=1060;get('cardCanvas').getContext=()=>drawing;get('cardCanvas').toDataURL=()=> 'data:image/png;base64,synthetic';
 const memory=new Map();let failWrite=false,user='mock-a',authCallback,reads=0,km=1200;
 globalThis.document={getElementById:get,documentElement:{},body:{append(){}},createElement:tag=>{
  const el=new Element();if(tag==='a'){el.click=()=>downloads.push({href:el.href,name:el.download});el.remove=()=>{}}return el;
 }};
 globalThis.Option=class{constructor(text,value){this.textContent=text;this.value=value}};
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>memory.get(k)??null,setItem(k,v){if(failWrite)throw Error('blocked');memory.set(k,v)}}});
 globalThis.window={addEventListener(){},supabase:{createClient(){return{
  auth:{getUser:async()=>({data:{user:user?{id:user}:null}}),onAuthStateChange:cb=>authCallback=cb},
  from(){let filters={},q={};for(const k of ['select','eq','is','gte','lte','gt','order'])q[k]=(...a)=>{filters[k]=a;return q};q.limit=async()=>{reads++;return {data:filters.gt[1]===0?[{id:1,user_id:filters.eq[1],activity_date:'2027-01-01',distance_km:km,deleted_at:null}]:[]}};return q}
 }}}};
 const RealDate=Date;
 globalThis.Date=class extends RealDate{constructor(...a){super(...(a.length?a:['2027-01-02T12:00:00']))}};
 const wait=async(predicate)=>{for(let i=0;i<100;i++){if(predicate())return;await delay(1)}throw Error('timed out')};
 try{
  await import('../thank-you-journey-page.mjs');
  await wait(()=>!get('choose').hidden&&get('start').children.length===13);
  assert.equal(get('heading').textContent,'Rings Journey');assert.equal(get('journeySubtitle').textContent,'お礼の旅巡り');
  get('language').onclick();assert.equal(get('heading').textContent,'Rings Journey');assert.equal(get('journeySubtitle').textContent,'Thank You Journey');
  get('language').onclick();assert.equal(get('journeySubtitle').textContent,'お礼の旅巡り');
  assert.equal(window.rrApplyEnglishWithoutReload(),true);assert.equal(get('journeySubtitle').textContent,'Thank You Journey');
  assert.equal(window.rrRestoreJapaneseWithoutReload(),true);assert.equal(get('journeySubtitle').textContent,'お礼の旅巡り');
  get('start').value='JP';get('start').onchange();get('confirm').onclick();
  await wait(()=>!get('journey').hidden);
  assert.match(get('distance').textContent,/1,200.0 km/);
  assert.match(get('thanksTitle').textContent,/韓国/);
  assert.equal(get('journeyMapPanel').hidden,false);
  assert.match(get('journeyMapLocation').textContent,/仮想現在地：北緯.*東経/);
  assert.match(get('journeyMapFallback').textContent,/地図を表示できません/);
  const jpMap=get('journeyMapLocation').textContent;
  assert.equal(get('cardPanel').hidden,false);assert.equal(get('cardCount').textContent,'13枚獲得しました');
  assert.equal(get('cardSelect').children.length,13);assert.equal(get('cardSelect').value,'distance-1200000');
  get('cardSelect').value='arrival-KR';get('cardSelect').onchange();assert.match(get('cardSummary').textContent,/韓国/);
  assert.equal(get('cardSave').disabled,false);
  get('cardSave').onclick();assert.deepEqual(downloads,[{href:'data:image/png;base64,synthetic',name:'rings-journey-arrival-KR.png'}]);
  assert.equal(get('milestonePanel').hidden,false);
  assert.match(get('milestoneNext').textContent,/1,300.0 km/);
  assert.match(get('milestoneLast').textContent,/1,200.0 km/);
  assert.equal(get('geoPanel').hidden,false);assert.match(get('geoNext').textContent,/黄海/);
  assert.match(get('geoRemaining').textContent,/199.4 km/);assert.equal(get('geoList').children.length,10);
  assert.match(get('milestoneCounts').textContent,/100kmごと：12回.*500kmごと：2回.*1,000kmごと：1回/);
  const languageReads=reads;memory.set('runners-rings-language','en');
  assert.equal(window.rrApplyEnglishWithoutReload(),true);
  assert.match(get('milestoneNext').textContent,/Next checkpoint: 1,300.0 km/);
  assert.match(get('journeyMapLocation').textContent,/Virtual location:/);
  assert.match(get('cardSummary').textContent,/South Korea/);assert.equal(get('cardSelect').value,'arrival-KR');
  assert.match(get('milestoneCounts').textContent,/Every 1,000 km: 1/);assert.match(get('geoNext').textContent,/Yellow Sea/);memory.set('runners-rings-language','ja');
  assert.equal(window.rrRestoreJapaneseWithoutReload(),true);assert.equal(reads,languageReads);
  assert.equal(get('cardSelect').value,'arrival-KR');assert.match(get('cardSummary').textContent,/韓国/);
  assert.equal(memory.get('rr-thank-you-journey-v1:mock-a'),'JP');
  const firstReads=reads;
  get('changeStart').onclick();assert.equal(get('start').value,'JP');
  get('start').value='DE';get('cancel').onclick();assert.equal(memory.get('rr-thank-you-journey-v1:mock-a'),'JP');
  get('changeStart').onclick();assert.equal(get('start').value,'JP');
  get('start').value='DE';get('start').onchange();failWrite=true;get('confirm').onclick();
  assert.equal(memory.get('rr-thank-you-journey-v1:mock-a'),'JP');assert.match(get('status').textContent,/保存できません/);
  failWrite=false;get('confirm').onclick();
  assert.equal(memory.get('rr-thank-you-journey-v1:mock-a'),'DE');
  assert.equal(get('choose').hidden,true);assert.match(get('distance').textContent,/1,200.0 km/);
  assert.notEqual(get('journeyMapLocation').textContent,jpMap);
  assert.equal(get('cardSelect').value,'distance-1200000');
  assert.ok(!get('cardSelect').children.some(c=>c.value==='arrival-KR'));
  assert.match(get('thanksTitle').textContent,/フランス/);assert.equal(reads,firstReads);
  assert.match(get('milestoneNext').textContent,/1,300.0 km/);
  assert.match(get('geoLast').textContent,/イギリス海峡/);assert.match(get('geoNext').textContent,/ロンドン/);
  km=499.999;get('refresh').onclick();await wait(()=>!get('journey').hidden);
  assert.equal(get('cardSelect').children.length,4);
  assert.equal(get('cardSelect').value,'distance-400000');
  assert.match(get('milestoneNext').textContent,/500.0 km/);
  assert.match(get('milestoneRemaining').textContent,/0.1 km/);
  assert.match(get('milestoneCounts').textContent,/500kmごと：0回/);
  assert.match(get('geoNext').textContent,/ボン/);assert.match(get('geoRemaining').textContent,/0.1 km/);
  const previousClears=bitmap.clears;
  get('changeStart').onclick();user='mock-b';authCallback('SIGNED_IN',{user:{id:'mock-b'}});
  await wait(()=>!get('choose').hidden&&get('start').children.length===13);
  assert.equal(get('journey').hidden,true);assert.equal(get('distance').textContent,'');
  assert.ok(bitmap.clears>previousClears);get('cardSave').onclick();assert.equal(downloads.length,1);
  assert.equal(get('cardPanel').hidden,true);assert.equal(get('cardSelect').children.length,0);assert.equal(get('cardSummary').textContent,'');assert.equal(get('cardSave').disabled,true);
  assert.equal(get('journeyMapPanel').hidden,true);assert.equal(get('journeyMapLocation').textContent,'');
  assert.equal(get('geoPanel').hidden,true);assert.equal(get('geoList').children.length,0);assert.equal(get('geoNext').textContent,'');assert.equal(get('geoDetail').textContent,'');
  assert.equal(get('milestonePanel').hidden,true);assert.equal(get('milestoneCounts').textContent,'');assert.equal(get('milestoneNext').textContent,'');assert.equal(get('milestoneProgress').value,0);
  assert.equal(memory.get('rr-thank-you-journey-v1:mock-b'),undefined);
  user=null;authCallback('SIGNED_OUT',null);await wait(()=>get('status').textContent.includes('ログイン'));
  assert.equal(get('choose').hidden,true);assert.equal(get('journey').hidden,true);
 }finally{globalThis.Date=RealDate}
});
