#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium, webkit } = require('playwright');
const origin = 'http://rr-cards.test';
const raw = fs.readFileSync('index.html','utf8');
// Render actual markup/styles and the existing login-panel handler only. No
// auth credentials, app data, map/API calls, third-party traffic or SW.
const quickLogin = raw.match(/<script>\s*\(function initAuthQuickLogin\(\)\{[\s\S]*?<\/script>/)[0];
const html = raw.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, tag => tag === quickLogin ? tag : '');
const names = ['people','journal','ranking','territory','today','umbrella-sky','atlas','gps-art','ring-tools','rings-shop'];
const files = new Map(names.map(name => ['/assets/home-feature-cards/'+name+'.webp',fs.readFileSync('assets/home-feature-cards/'+name+'.webp')]));
const routes = ['./rings-people.html','./journal.html','./ranking.html','./territory.html','./today.html','./rings-umbrella-sky.html','./rings-atlas.html','./gps-art.html','./ring-tools.html','./rings-shop.html'];
async function geometry(grid,width){
  const result = await grid.evaluate(g=>{
    const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};};
    const cards=[...g.children];
    return {columns:getComputedStyle(g).gridTemplateColumns.split(' ').length,
      cards:cards.map(rect),images:[...g.querySelectorAll('img')].map(rect),
      overflow:cards.some(c=>c.scrollWidth>c.clientWidth+2||c.scrollHeight>c.clientHeight+2),
      textClipped:[...g.querySelectorAll('small,.dashboardFeatureLinks a')].filter(e=>e.getBoundingClientRect().width>0).some(e=>{
        const r=e.getBoundingClientRect(),c=(e.closest('.dashboardFeatureGroup')||e.closest('a')).getBoundingClientRect();
        return r.left<c.left-1||r.right>c.right+1||r.bottom>c.bottom+1;
      })};
  });
  assert.equal(result.columns,width<=350?1:2);
  assert.equal(result.cards.length,10);
  assert.ok(!result.overflow&&!result.textClipped,'card text clipped at '+width);
  for(const r of result.cards)assert.ok(r.x>=-1&&r.x+r.w<=width+1,'card outside viewport: '+JSON.stringify(r));
  for(const r of result.images)assert.ok(r.w>0&&r.h>0&&Math.abs(r.w/r.h-16/9)<.025,'image area not reserved: '+JSON.stringify(r));
  if(result.columns===2)for(let i=0;i<10;i+=2){
    assert.ok(Math.abs(result.cards[i].y-result.cards[i+1].y)<1);
    assert.ok(Math.abs(result.cards[i].h-result.cards[i+1].h)<1,'unequal row heights');
  }
  return result;
}
(async()=>{
  for(const [engine,type] of [['Chromium',chromium],['WebKit',webkit]]){
    const browser=await type.launch(engine==='Chromium'?{args:['--no-sandbox']}:{});
    try{
      for(const width of [320,350,360,390,430,1024]){
        for(const signedIn of [false,true]){
          const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
          let release;const gate=new Promise(r=>{release=r;});
          try{
            await context.route('**/*',async route=>{
              const url=new URL(route.request().url());
              if(url.origin!==origin)return route.abort();
              if(url.pathname==='/index.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
              if(files.has(url.pathname)){await gate;return route.fulfill({contentType:'image/webp',body:files.get(url.pathname)});}
              return route.abort();
            });
            const page=await context.newPage();
            await page.goto(origin+'/index.html',{waitUntil:'domcontentloaded'});
            await page.evaluate(signedIn=>{
              document.body.classList.remove('splashActive');
              document.getElementById('launchSplash').style.display='none';
              document.getElementById('authArea').style.display=signedIn?'none':'flex';
              document.getElementById('appRoot').style.display=signedIn?'block':'none';
            },signedIn);
            const grid=page.locator(signedIn?'#appRoot .rrFeatureTiles':'#authFeatureTiles');
            const hidden=page.locator(signedIn?'#authFeatureTiles':'#appRoot .rrFeatureTiles');
            assert.equal(await grid.isVisible(),true);
            assert.equal(await hidden.isVisible(),false);
            assert.deepEqual(await grid.locator('a:has(> img)').evaluateAll(a=>a.map(x=>x.getAttribute('href'))),routes);
            assert.deepEqual(await grid.locator('img').evaluateAll(a=>a.map(x=>x.getAttribute('src'))),names.map(n=>'./assets/home-feature-cards/'+n+'.webp'));
            if(!signedIn){
              for(const mode of ['signup','login']){
                await page.locator('#authHero [data-auth-entry="'+mode+'"]').click();
                assert.equal(await page.locator('#authQuickLogin').evaluate(e=>e.open),true);
                assert.equal(await page.locator('#authCard').getAttribute('data-auth-mode'),mode);
                assert.equal(await page.locator('#passwordInput').getAttribute('autocomplete'),mode==='signup'?'new-password':'current-password');
                assert.equal(await page.locator(mode==='signup'?'#signupButton':'#loginButton').isVisible(),true);
              }
              await page.locator('#authQuickLogin').evaluate(e=>e.open=false);
            }
            await grid.locator('img').first().scrollIntoViewIfNeeded();
            const before={};
            for(const lang of ['ja','en']){
              await page.evaluate(lang=>document.documentElement.lang=lang,lang);
              before[lang]=await geometry(grid,width);
              assert.equal(await grid.locator('a[href="./gps-art.html"] small [data-art-lang="'+lang+'"]').isVisible(),true);
              assert.equal(await grid.locator('a[href="./faq.html#faq-ranking"]').isVisible(),true);
              assert.equal(await grid.locator('a[href="./faq.html#faq-territory"]').isVisible(),true);
            }
            release();
            for(const img of await grid.locator('img').all())await img.scrollIntoViewIfNeeded();
            await page.waitForFunction(sel=>[...document.querySelectorAll(sel+' img')].every(i=>i.complete&&i.naturalWidth===480&&i.naturalHeight===270),signedIn?'#appRoot .rrFeatureTiles':'#authFeatureTiles',{timeout:15000});
            for(const lang of ['ja','en']){
              await page.evaluate(lang=>document.documentElement.lang=lang,lang);
              const after=await geometry(grid,width);
              const dims=a=>a.map(r=>[r.w,r.h]);
              assert.deepEqual(dims(after.cards),dims(before[lang].cards),'card sizes shifted when images loaded');
              assert.deepEqual(dims(after.images),dims(before[lang].images),'image areas shifted when images loaded');
            }
            console.log('PASS '+engine+' '+width+'px '+(signedIn?'signed-in':'guest')+' JA/EN rows, image reservation/decoding, no clipping'+(signedIn?'':', signup/login entry'));
          }finally{release();await context.close();}
        }
      }
      // The shop uses the real shared navigation, without any account or external traffic.
      for(const width of [320,390,1024]){
        const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
        let shared=true;
        try{
          await context.route('**/*',route=>{
            const url=new URL(route.request().url());
            if(url.origin!==origin)return route.abort();
            if(url.pathname==='/rings-shop.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:fs.readFileSync('rings-shop.html','utf8')});
            if(url.pathname==='/rr-site-nav.js'&&shared)return route.fulfill({contentType:'application/javascript; charset=utf-8',body:fs.readFileSync('rr-site-nav.js','utf8')});
            if(files.has(url.pathname))return route.fulfill({contentType:'image/webp',body:files.get(url.pathname)});
            if(['/assets/rings-shop/shirt-front.webp','/assets/rings-shop/shirt-back.webp'].includes(url.pathname))return route.fulfill({contentType:'image/webp',body:fs.readFileSync('.'+url.pathname)});
            return route.abort();
          });
          const page=await context.newPage();
          await page.goto(origin+'/rings-shop.html');
          assert.ok(await page.locator('#rrGlobalNavigation').isVisible());
          assert.ok(await page.locator('#rrGlobalFooter').isVisible());
          assert.equal(await page.locator('header.rrShopFallback').isVisible(),false);
          assert.equal(await page.locator('footer.rrShopFallback').isVisible(),false);
          assert.equal(await page.locator('#rrGlobalFooter a[href="./terms.html"]').count(),1);
          for(const lang of ['en','ja']){
            await page.locator('#rrNavLanguage button[data-rr-lang="'+lang+'"]').click();
            assert.equal(await page.locator('html').getAttribute('lang'),lang);
            assert.ok(await page.locator('main .goods h2[data-lang="'+lang+'"]').isVisible());
            assert.equal(await page.locator('main .goods h2[data-lang="'+(lang==='ja'?'en':'ja')+'"]').isVisible(),false);
            assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
          }
          assert.equal(await page.locator('main a.cta').count(),2);
          shared=false;
          await page.reload();
          assert.ok(await page.locator('header.rrShopFallback').isVisible());
          assert.ok(await page.locator('footer.rrShopFallback').isVisible());
          await page.locator('header.rrShopFallback #en').click();
          assert.equal(await page.locator('html').getAttribute('lang'),'en');
          console.log('PASS '+engine+' shop '+width+'px shared nav/footer, JA/EN and fallback');
        }finally{await context.close();}
      }
    }finally{await browser.close();}
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
