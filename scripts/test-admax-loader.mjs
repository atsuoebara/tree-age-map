import assert from 'node:assert/strict';
import vm from 'node:vm';

export function testLoader(loader) {
  const flag=/\bconst enabled = (true|false);/g;
  assert.equal([...loader.matchAll(flag)].length,1,'one activation flag');
  const configured=loader.includes('const enabled = true;');
  const source=enabled=>loader.replace(flag,'const enabled = '+enabled+';');
  vm.runInNewContext(source(false),{});
  console.log('PASS disabled loader (no globals)');
  function fixture(width=320,embedded=false,ua='iPhone') {
    const frames=[], slots=[], urls=[];
    const body={appendChild(node){slots.push(node);}};
    const document={
      body,
      querySelector(selector){assert.equal(selector,'.rr-admax-slot');return slots[0]||null;},
      createElement(type){
        const node={style:{},attrs:{},children:[],setAttribute(k,v){this.attrs[k]=v;},
          appendChild(child){this.children.push(child);},
          getBoundingClientRect(){return {width};},
          remove(){slots.splice(slots.indexOf(this),1);}};
        if(type==='iframe'){
          frames.push(node);
          Object.defineProperty(node,'src',{set(value){urls.push(value);},get(){return urls.at(-1);}});
        }else assert.equal(type,'div');
        return node;
      }
    };
    const window={self:{},navigator:{userAgent:ua}};window.top=embedded?{}:window.self;
    return {document,window,frames,slots,urls};
  }
  const run=(f,code=source(true))=>vm.runInNewContext(code,{document:f.document,window:f.window});
  const f=fixture();
  run(f);
  assert.equal(f.slots.length,1);
  assert.equal(f.frames.length,1);
  assert.equal(f.slots[0].children[0],f.frames[0]);
  assert.deepEqual(f.urls,['https://ads.runnersrings.com/frame/auto01']);
  const frame=f.frames[0];
  assert.equal(frame.attrs.sandbox,'allow-scripts allow-popups allow-popups-to-escape-sandbox');
  assert.equal(frame.referrerPolicy,'origin');
  assert.equal(frame.loading,'lazy');
  assert.equal(frame.width,'320');assert.equal(frame.height,'50');
  run(f);assert.equal(f.slots.length,1);assert.equal(f.urls.length,1);
  console.log('PASS enabled loader placement, isolation and duplicate guard');
  const desktop=fixture(728,false,'Windows NT 10.0');
  run(desktop);
  assert.equal(desktop.frames[0].width,'728');
  assert.equal(desktop.frames[0].height,'90');
  assert.deepEqual(desktop.urls,['https://ads.runnersrings.com/frame/auto01']);
  const narrowPC=fixture(727,false,'Windows NT 10.0');run(narrowPC);
  assert.equal(narrowPC.urls.length,0);
  const android=fixture(360,false,'Android 14 Mobile');run(android);
  assert.equal(android.frames[0].width,'320');
  console.log('PASS desktop and mobile sizing, narrow desktop guard');
  const narrow=fixture(319);run(narrow);assert.equal(narrow.slots.length,0);assert.equal(narrow.urls.length,0);
  const embedded=fixture(320,true);run(embedded);assert.equal(embedded.frames.length,0);assert.equal(embedded.urls.length,0);
  const missing=fixture();missing.document.body=null;run(missing);assert.equal(missing.urls.length,0);
  console.log('PASS narrow, embedded and missing-body guards');
  const actual=fixture();run(actual,loader);
  assert.equal(actual.urls.length,configured?1:0);
  assert.equal(actual.slots.length,configured?1:0);
  console.log('PASS actual configured loader ('+(configured?'ON':'OFF')+')');
}
