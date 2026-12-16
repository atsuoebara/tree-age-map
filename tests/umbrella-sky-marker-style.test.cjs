const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'rings-umbrella-sky.html'), 'utf8');
const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const helpers = script.slice(script.indexOf('const color='), script.indexOf('function showOut'));
const { markerPaint, translucent, cellSize, umbrellaSvg, paintSwatch, UMBRELLA_ZOOM } = new Function(helpers + ';return {markerPaint,translucent,cellSize,umbrellaSvg,paintSwatch,UMBRELLA_ZOOM}')();

test('dots retain translucent fill and distinct edges', () => {
  assert.deepEqual(markerPaint(['#ff4f8b']), {
    '--marker-edge':'#ff4f8b', '--marker-fill':'rgba(255,79,139,0.6)'
  });
  assert.equal(translucent('invalid'), 'rgba(119,136,153,0.6)');
  assert.equal(markerPaint(['#ff4f8b','#0088ff'])['--marker-fill'],
    'conic-gradient(rgba(255,79,139,0.6) 0% 50%,rgba(0,136,255,0.6) 50% 100%)');
});
test('zoom switches from small dots to a tappable umbrella', () => {
  assert.equal(UMBRELLA_ZOOM, 12);
  assert.equal(cellSize(5), 7);
  assert.equal(cellSize(12), 26);
  assert.equal(cellSize(19), 26);
  assert.ok([5,6,8,10,11,12].map(cellSize).every((v,i,a)=>!i||v>=a[i-1]));
  assert.match(script, /classList\.toggle\('sky-umbrella-mode',mode\)/);
  assert.match(script, /map\.on\('zoom',syncSize\)/);
  assert.match(html, /\.sky-umbrella-mode \.sky-cell-icon \.cellMarker\{display:none\}/);
});
test('umbrella has a handle and separate translucent panels with validated colors', () => {
  const svg = umbrellaSvg(['#ff4f8b','#0088ff']);
  assert.match(svg, /M12 2 V19 Q12 22 9 22/);
  assert.equal((svg.match(/fill-opacity="\.6"/g)||[]).length, 2);
  assert.match(svg, /fill="#ff4f8b"/);
  assert.match(svg, /fill="#0088ff"/);
  assert.ok(!umbrellaSvg(['"><script>']).includes('<script>'));
  assert.match(umbrellaSvg([]), /#778899/);
});
test('legend and popup use the same umbrella, with lazy map icons', () => {
  const el = {};
  paintSwatch(el, ['#0088ff']);
  assert.equal(el.innerHTML, umbrellaSvg(['#0088ff']));
  assert.equal((script.match(/paintSwatch\(dot,\[p\.color\]\)/g)||[]).length, 2);
  assert.match(script, /m\.ensureUmbrella/);
  assert.match(html, /lang="en" class="note">Each runner/);
});

test('credits Kanra Town and links to its official newsletter in both languages', () => {
  const url = 'https://www.town.kanra.lg.jp/soumu/gyousei/sozai/koho_0805-all.pdf#page=17';
  assert.ok(html.includes('かんらDEアンブレラスカイ'));
  assert.ok(html.includes('Inspired by “Kanra DE Umbrella Sky”'));
  assert.equal(html.split('href="' + url + '"').length - 1, 2);
  assert.match(html, /rel="noopener noreferrer"/);
});
