const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = p => fs.readFileSync(p, 'utf8');
const link = 'https://amzn.to/4yaVMbM';
const marker = /<aside class="rr-amazon-storefront"[\s\S]*?<\/aside>/g;
const publicPaths = [
  "en/index.html",
  "en/start.html",
  "index.html",
  "about-runners-rings.html",
  "team.html",
  "how-to.html",
  "ring-tools.html",
  "timelapse.html",
  "faq.html",
  "developer-message.html",
  "journal.html",
  "rings-people.html",
  "journal-001.html",
  "journal-002.html",
  "journal-003.html",
  "journal-004.html",
  "journal-005.html",
  "journal-006.html",
  "journal-007.html",
  "journal-008.html",
  "journal-009.html",
  "journal-010.html",
  "journal-011.html",
  "journal-012.html",
  "ranking.html",
  "territory.html",
  "gps-art.html",
  "sample.html",
  "partners.html",
  "today.html"
];
test('public storefront appears once per page or Journal language, with disclosure and safe link', () => {
  const articlePaths = [...read('sitemap.xml').matchAll(/<loc>https:\/\/runnersrings\.com\/(journal\/articles\/[^<]+\/)\<\/loc>/g)].map(m=>m[1]+'index.html');
  assert.ok(articlePaths.length > 0);
  for (const p of [...publicPaths,...articlePaths]) {
    const html=read(p);
    const blocks=[...html.matchAll(marker)].map(m=>m[0]);
    assert.equal(blocks.length, p.startsWith('journal/articles/')?2:1,p);
    for (const block of blocks) {
      assert.ok(block.includes('href="'+link+'"'),p);
      assert.ok(block.includes('rel="sponsored noopener noreferrer"'),p);
      assert.ok(block.includes('referrerpolicy="no-referrer"'),p);
      assert.ok(block.includes('適格販売') || block.includes('qualifying purchases'),p);
      assert.ok(!/<script|<iframe|<img/i.test(block),p);
    }
  }
});
test('top storefront is shared by signed-in and signed-out views and excluded pages stay untouched', () => {
  const html=read('index.html');
  const auth=html.indexOf('<section id="authArea">');
  const app=html.indexOf('<main id="appRoot">');
  const appEnd=html.indexOf('</main>',app);
  const footer=html.indexOf('<footer id="siteFooter">');
  const linkIndex=html.indexOf('class="rr-amazon-storefront"');
  assert.ok(auth>=0 && auth<app && app<appEnd && appEnd<linkIndex && linkIndex<footer,
    'top storefront must be outside both authentication regions and the hidden legacy footer');
  assert.match(html,/html\.rrAtlasEmbedded \.rr-amazon-storefront,/,'do not introduce advertising inside Atlas embedded map');
  assert.match(read('rr-site-nav.js'),/body > footer:not\(#rrGlobalFooter\),main > footer:not\(#rrGlobalFooter\)\{display:none!important\}/);
  const block=[...html.matchAll(marker)][0][0];
  for (const lang of ['ja','en']) assert.equal((block.match(new RegExp('data-art-lang="'+lang+'"','g'))||[]).length,2);
  assert.ok(block.includes('適格販売') && block.includes('qualifying purchases'));
  const build=html.match(/const APP_BUILD = '([^']+)'/)[1];
  assert.ok(build>='2026.12.18.01');
  assert.equal(build,read('sw.js').match(/const RR_BUILD = '([^']+)'/)[1]);
  assert.equal((html.match(marker)||[]).length,1);
  for (const p of ['privacy.html','terms.html','contact.html']) assert.ok(!read(p).includes('class="rr-amazon-storefront"'),p);
  const generator=read('scripts/generate-journal.mjs');
  assert.ok(generator.includes('function amazonStorefront(language)'));
  assert.ok(generator.includes('${amazonStorefront(language)}'));
});
