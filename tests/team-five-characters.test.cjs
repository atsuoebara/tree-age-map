const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('team has five bilingual character cards and approved portraits', () => {
  const html = read('team.html');
  assert.equal((html.match(/<article class="person /g) || []).length, 5);
  for (const name of ['atsuo-cute.webp','chappy-cute.webp','muse-cute.webp','jijii.webp','dotty.webp']) {
    assert.ok(html.includes('./' + name), name);
    assert.ok(fs.statSync(path.join(root, name)).size > 0);
  }
  assert.ok(html.includes('5人の約束'));
  assert.ok(html.includes('ねえ、ここ見て！'));
  assert.ok(html.includes('ランリング巡回員・点検担当'));
  assert.match(html, /data-lang="en"/);
});

test('team is discoverable and reference sheet is retained', () => {
  assert.equal((read('sitemap.xml').match(/https:\/\/runnersrings\.com\/team\.html<\/loc>/g) || []).length, 1);
  assert.ok(read('about-runners-rings.html').includes('./team.html'));
  const ref = read('docs/CHARACTER_REFERENCE.md');
  assert.ok(ref.includes('./assets/characters/runner-rings-cute-five.jpeg'));
  assert.ok(fs.statSync(path.join(root, 'docs/assets/characters/runner-rings-cute-five.jpeg')).size > 0);
});
