#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const html = fs.readFileSync('index.html', 'utf8');
const nav = fs.readFileSync('rr-site-nav.js', 'utf8');
const origin = 'http://rr-top.test';

// Use the real HTML, inline CSS and common navigation script, but no app
// scripts, external assets, network, credentials or authenticated records.
// Model only the display toggles made by the app's auth success/logout paths.
(async () => {
  const browser = await chromium.launch({args:['--no-sandbox']});
  try {
    for (const width of [390, 1024]) {
      const context = await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin === origin && url.pathname === '/index.html') {
          return route.fulfill({contentType:'text/html; charset=utf-8',body:html,
            headers:{'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"}});
        }
        if (url.origin === origin && url.pathname === '/rr-site-nav.js') {
          return route.fulfill({contentType:'application/javascript; charset=utf-8',body:nav});
        }
        return route.abort();
      });
      const page = await context.newPage();
      await page.goto(origin+'/index.html', {waitUntil:'domcontentloaded'});
      await page.locator('#rrGlobalFooter').waitFor({state:'visible'});
      const storefront = page.locator('.rr-amazon-storefront');
      const link = storefront.locator('a');
      assert.equal(await storefront.count(),1);
      assert.equal(await page.locator('#siteFooter').isVisible(),false);
      assert.equal(await storefront.evaluate(el=>el.parentElement===document.body),true);
      assert.equal(await link.getAttribute('href'),'https://amzn.to/4yaVMbM');
      assert.equal(await link.getAttribute('rel'),'sponsored noopener noreferrer');
      assert.equal(await link.getAttribute('referrerpolicy'),'no-referrer');
      for (const signedIn of [false,true,false]) {
        await page.evaluate(signedIn=>{
          document.body.classList.remove('splashActive');
          document.getElementById('launchSplash').style.display='none';
          document.getElementById('authArea').style.display=signedIn?'none':'flex';
          document.getElementById('appRoot').style.display=signedIn?'block':'none';
        },signedIn);
        for (const language of ['ja','en']) {
          await page.evaluate(language=>{document.documentElement.lang=language;},language);
          await link.scrollIntoViewIfNeeded();
          assert.equal(await link.isVisible(),true);
          assert.equal(await link.locator('[data-art-lang="'+language+'"]').isVisible(),true);
          assert.equal(await storefront.locator('p [data-art-lang="'+language+'"]').isVisible(),true);
          const other=language==='ja'?'en':'ja';
          assert.equal(await link.locator('[data-art-lang="'+other+'"]').isVisible(),false);
          assert.equal(await storefront.locator('p [data-art-lang="'+other+'"]').isVisible(),false);
          const rect=await link.boundingBox();
          assert(rect && rect.width>0 && rect.height>0 && rect.x>=0 && rect.x+rect.width<=width+1);
        }
      }
      // Embedded Atlas has its own footer and must not gain the top ad.
      await page.evaluate(()=>document.documentElement.classList.add('rrAtlasEmbedded'));
      assert.equal(await storefront.isVisible(),false);
      await page.evaluate(()=>document.documentElement.classList.remove('rrAtlasEmbedded'));
      assert.equal(await link.isVisible(),true);
      await context.close();
    }
    console.log('PASS: actual common nav hides legacy footer; top storefront visible at 390/1024px, signed-out/in/out simulated, JA/EN, hidden in Atlas; no external access');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
