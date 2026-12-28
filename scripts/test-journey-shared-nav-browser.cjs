#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,webkit}=require('playwright');
const origin='http://rr-journey.test';
const paths=['thank-you-journey.html','thank-you-journey-page.mjs','thank-you-journey-core.mjs','thank-you-journey-map.mjs','thank-you-journey-geography.mjs','thank-you-journey-cards.mjs','rr-site-nav.js','assets/rings-journey.webp'];
const files=new Map(paths.map(p=>['/'+p,fs.readFileSync(p)]));
const sdk=`window.syntheticReads=0;window.syntheticAuth=0;
window.supabase={createClient:()=>({
 auth:{getUser:async()=>{window.syntheticAuth++;return {data:{user:{id:'synthetic'}}}},onAuthStateChange:()=>{}},
 from(){const f={},q={};for(const k of ['select','eq','is','gte','lte','gt','order'])q[k]=(...a)=>{f[k]=a;return q};
 q.limit=async()=>{window.syntheticReads++;return {data:f.gt[1]===0?[{id:1,user_id:'synthetic',activity_date:'2027-01-01',distance_km:1200,deleted_at:null}]:[]}};return q}
})};`;
(async()=>{
 for(const [engine,type] of [['Chromium',chromium],['WebKit',webkit]]){
  const browser=await type.launch(engine==='Chromium'?{args:['--no-sandbox']}:{});
  try{
   for(const width of [320,390,1024]){
    const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
    try{
     await context.addInitScript(()=>{const D=Date;window.Date=class extends D{constructor(...a){super(...(a.length?a:['2027-01-02T12:00:00']))}};localStorage.setItem('rr-thank-you-journey-v1:synthetic','JP');localStorage.setItem('runners-rings-language','ja')});
     await context.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin==='https://cdn.jsdelivr.net'&&u.pathname.startsWith('/npm/@supabase/supabase-js@'))return route.fulfill({contentType:'application/javascript',body:sdk});
      if(u.origin!==origin||!files.has(u.pathname))return route.abort();
      const type=u.pathname.endsWith('.html')?'text/html; charset=utf-8':u.pathname.endsWith('.webp')?'image/webp':'text/javascript; charset=utf-8';
      return route.fulfill({contentType:type,body:files.get(u.pathname)});
     });
     const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
     await page.goto(origin+'/thank-you-journey.html');
     await page.locator('#journey').waitFor({state:'visible'});
     const nav=page.locator('#rrGlobalNavigation'),footer=page.locator('#rrGlobalFooter');
     await nav.waitFor({state:'visible'});assert.equal(await footer.count(),1);
     assert.equal(await page.locator('header.rrJourneyFallback').isVisible(),false);
     assert.equal(await nav.locator('#rrNavLanguage button').count(),2);
     assert.equal(await footer.locator('a[href="./privacy.html"]').count(),1);
     assert.equal(await footer.locator('a[href="./terms.html"]').count(),1);
     const geometry=await page.evaluate(()=>({nav:document.querySelector('#rrGlobalNavigation').getBoundingClientRect().bottom,main:document.querySelector('main').getBoundingClientRect().top,sw:document.documentElement.scrollWidth,w:innerWidth}));
     assert.ok(geometry.main>=geometry.nav-1,JSON.stringify(geometry));assert.ok(geometry.sw<=geometry.w+1,JSON.stringify(geometry));
     if(width<960){
      const menu=nav.locator('.rrNavMobile summary');await menu.click();
      assert.equal(await nav.locator('.rrNavDropdown a[href="./index.html"]').isVisible(),true);await menu.click();
     }
     await page.locator('#cardSelect').selectOption('arrival-KR');
     const counts=await page.evaluate(()=>[syntheticAuth,syntheticReads]);
     await nav.locator('button[data-rr-lang="en"]').click();
     assert.equal(await page.locator('#journeySubtitle').textContent(),'Thank You Journey');
     assert.match(await page.locator('#cardSummary').textContent(),/South Korea/);
     assert.equal(await footer.locator('a[href="./privacy.html"]').textContent(),'Privacy');
     assert.equal(await nav.locator('button[data-rr-lang="en"]').getAttribute('aria-pressed'),'true');
     await nav.locator('button[data-rr-lang="ja"]').click();
     assert.equal(await page.locator('#journeySubtitle').textContent(),'お礼の旅巡り');
     assert.match(await page.locator('#cardSummary').textContent(),/韓国/);
     assert.equal(await footer.locator('a[href="./privacy.html"]').textContent(),'プライバシー');
     assert.equal(await page.locator('#cardSelect').inputValue(),'arrival-KR');
     assert.deepEqual(await page.evaluate(()=>[syntheticAuth,syntheticReads]),counts);
     assert.deepEqual(errors,[]);
     console.log(engine,width,'shared header/footer and live language passed');
    }finally{await context.close()}
   }
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
