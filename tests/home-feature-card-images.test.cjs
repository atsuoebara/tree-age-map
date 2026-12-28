const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const tiles = html.split('<div class="rrFeatureTiles"')[1].split('<details id="accountPanel"')[0];
const images = ['people','journal','ranking','territory','today','umbrella-sky','atlas','gps-art','ring-tools','rings-shop'];
const links = ['rings-people','journal','ranking','territory','today','rings-umbrella-sky','rings-atlas','gps-art','ring-tools','rings-shop'];
test('all ten local images are ordered, sized, lazy, low priority, and paired with original destinations', () => {
  const tags = [...tiles.matchAll(/<a href="\.\/([^"]+)"[^>]*>\s*<img class="rrFeatureImage" src="\.\/assets\/home-feature-cards\/([^"]+)\.webp"([^>]*)>/g)];
  assert.deepEqual(tags.map(m=>m[2]), images);
  assert.deepEqual(tags.map(m=>m[1]), links.map(x=>x+'.html'));
  let bytes = 0;
  for(const [,link,name,attrs] of tags){
    for(const attr of ['width="480"','height="270"','loading="lazy"','decoding="async"','fetchpriority="low"','alt=""']) assert.ok(attrs.includes(attr), name + ' '+attr);
    assert.ok(fs.existsSync(path.join(root,link)));
    const b = fs.readFileSync(path.join(root,'assets/home-feature-cards',name+'.webp'));
    assert.equal(b.toString('ascii',0,4),'RIFF');
    assert.equal(b.toString('ascii',8,12),'WEBP');
    assert.equal(b.toString('ascii',12,16),'VP8 ');
    assert.equal(b.readUInt16LE(26)&0x3fff,480);
    assert.equal(b.readUInt16LE(28)&0x3fff,270);
    assert.ok(b.length < 50000);
    bytes += b.length;
  }
  assert.ok(bytes <= 425000, 'total image budget: '+bytes);
  assert.equal([...tiles.matchAll(/<img\b/g)].length,10);
});
test('support links, GPS notices and aspect ratio stay intact', () => {
  for (const s of ['./faq.html#faq-ranking','./faq.html#faq-territory','生成にはログインが必要です。利用上限・生成失敗があります。','Sign-in required to generate. Usage limits and generation failures may occur.']) assert.ok(tiles.includes(s));
  assert.equal((tiles.match(/href="\.\/contact\.html"/g)||[]).length,2);
  assert.match(html, /#appRoot \.rrFeatureTiles \{[^}]*align-items:stretch/);
  assert.match(html, /#appRoot \.rrFeatureTiles \.rrFeatureImage \{[^}]*aspect-ratio:16 \/ 9/);
});
test('Service Worker neither precaches nor intercepts any card image', async () => {
  const handlers = {};
  let precache;
  const self = {location:{origin:'https://example.test'},addEventListener:(n,f)=>handlers[n]=f};
  const caches = {open:async()=>({addAll:async paths=>{precache=paths;}})};
  vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8'),{self,caches,URL});
  let install;
  handlers.install({waitUntil:p=>{install=p;}});
  await install;
  assert.equal(precache.length,5);
  for(const name of images){
    const pathname='/assets/home-feature-cards/'+name+'.webp';
    assert.ok(!precache.includes(pathname));
    handlers.fetch({request:{method:'GET',mode:'no-cors',url:self.location.origin+pathname},respondWith:()=>assert.fail('intercepted '+name)});
  }
});

test('guest and signed-in cards share ten exact image tags and destinations, with registration first', () => {
  const guest = html.split('<nav id="authFeatureTiles"')[1].split('</nav>')[0];
  const tags = block => [...block.matchAll(/<img class="rrFeatureImage"[^>]+>/g)].map(m=>m[0]);
  assert.deepEqual(tags(guest),tags(tiles));
  const destinations = block => [...block.matchAll(/<a [^>]*href="([^"]+)"[^>]*>/g)].map(m=>m[1]);
  assert.deepEqual(destinations(guest), destinations(tiles));
  assert.equal(tags(html).length,20);
  assert.equal(fs.readdirSync(path.join(root,'assets/home-feature-cards')).length,10);
  for(const id of ['authHero','authQuickLogin','authCard','signupButton','loginButton','publicEmptyMapSection','authFeatureTiles','publicRunningGuide']){
    assert.ok(html.includes('id="'+id+'"'));
  }
  const pos=id=>html.indexOf('id="'+id+'"');
  assert.ok(pos('authHero')<pos('authQuickLogin')&&pos('authQuickLogin')<pos('publicEmptyMapSection')&&pos('publicEmptyMapSection')<pos('authFeatureTiles')&&pos('authFeatureTiles')<pos('publicRunningGuide'));
  for(const s of ['無料・ログイン不要','free, no login required','生成にはログインが必要です。利用上限・生成失敗があります。','Sign-in required to generate. Usage limits and generation failures may occur.','./faq.html#faq-ranking','./faq.html#faq-territory']) assert.ok(guest.includes(s));
  assert.equal((guest.match(/Sign-in required\.<\/span>/g)||[]).length,2);
  assert.equal((guest.match(/href="\.\/contact\.html"/g)||[]).length,2);
  assert.match(html,/#authArea \.authFeatureTiles,\s*#appRoot \.rrFeatureTiles \{[^}]*align-items:stretch/);
  assert.match(html,/html\.rrAtlasEmbedded #authArea \.authFeatureTiles \{ display:none !important; \}/);
  const oldNav=html.split('<nav class="authPublicLinks"')[1].split('</nav>')[0];
  assert.deepEqual(destinations(oldNav),['./about-runners-rings.html','./how-to.html','./developer-message.html']);
});

test('shop destination links are fixed, external and tracking-free; no auth or third-party scripts', () => {
 const page = fs.readFileSync(path.join(root,'rings-shop.html'),'utf8');
 for (const href of ['https://runnersrings.base.shop/','https://store.line.me/stickershop/author/6122681/ja']) assert.ok(page.includes('href="'+href+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"'));
 assert.ok(!/utm_|fbclid|supabase|fetch\(/i.test(page));
 assert.deepEqual([...page.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m=>m[1]),["/rr-site-nav.js?v=2026102807"]);
 for(const name of ['shirt-front.webp','shirt-back.webp']){assert.ok(page.includes('./assets/rings-shop/'+name));assert.ok(fs.existsSync(path.join(root,'assets/rings-shop',name)));}
 assert.match(page,/runners-rings-language/);
 assert.match(page,/#rrGlobalNavigation~header\.rrShopFallback\{display:none!important\}/);
 assert.match(page,/window\.rrApplyEnglishWithoutReload/);
 assert.match(page,/window\.rrRestoreJapaneseWithoutReload/);
 for(const lang of ['ja','en'])assert.ok(page.includes('data-lang="'+lang+'"'));
});

test('shop language hooks switch existing page without reload and fallback remains usable', () => {
 const page=fs.readFileSync(path.join(root,'rings-shop.html'),'utf8');
 const script=page.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
 const buttons=Object.fromEntries(['ja','en'].map(id=>[id,{id,attrs:{},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,fn){this.click=fn}}]));
 const values=new Map([['runners-rings-language','en']]);
 const document={documentElement:{lang:'ja'},getElementById:id=>buttons[id]};
 const window={};
 const localStorage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 vm.runInNewContext(script,{document,window,localStorage});
 assert.equal(document.documentElement.lang,'en');
 assert.equal(window.rrRestoreJapaneseWithoutReload(),true);
 assert.equal(document.documentElement.lang,'ja');
 assert.equal(buttons.ja.attrs['aria-pressed'],'true');
 assert.equal(window.rrApplyEnglishWithoutReload(),true);
 assert.equal(document.documentElement.lang,'en');
 buttons.ja.click();
 assert.equal(values.get('runners-rings-language'),'ja');
 assert.equal(document.documentElement.lang,'ja');
});
