const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'rings-umbrella-sky.html'), 'utf8');
const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const helpers = script.slice(script.indexOf('const color='), script.indexOf('function showOut'));
const { markerPaint, translucent, cellSize, applyPaint } = new Function(helpers + ';return {markerPaint,translucent,cellSize,applyPaint}')();

test('single color has an opaque edge and 60% fill', () => {
  assert.deepEqual(markerPaint(['#ff4f8b']), {
    '--marker-edge': '#ff4f8b', '--marker-fill': 'rgba(255,79,139,0.6)'
  });
  assert.equal(translucent('invalid'), 'rgba(119,136,153,0.6)');
});
test('shared cells use distinct equal sectors for both edge and fill', () => {
  const paint = markerPaint(['#ff4f8b', '#0088ff']);
  assert.equal(paint['--marker-edge'], 'conic-gradient(#ff4f8b 0% 50%,#0088ff 50% 100%)');
  assert.equal(paint['--marker-fill'], 'conic-gradient(rgba(255,79,139,0.6) 0% 50%,rgba(0,136,255,0.6) 50% 100%)');
  assert.match(markerPaint(['#ff0000','#00ff00','#0000ff'])['--marker-fill'], /100%\)/);
});
test('zoom sizes stay bounded and increase with zoom', () => {
  const sizes = [0,5,6,8,10,12,19].map(cellSize);
  assert.equal(sizes[0], 7);
  assert.equal(sizes.at(-1), 23);
  assert.ok(sizes.every((n,i) => i === 0 || n >= sizes[i-1]));
  assert.match(html, /map\.on\('zoom',syncSize\)/);
});
test('markers and both swatches use the shared paint; ring is separate from fill', () => {
  const props = {};
  applyPaint({style:{setProperty:(key,value)=>{props[key]=value;}}}, ['#0088ff']);
  assert.equal(props['--marker-edge'], '#0088ff');
  assert.equal((script.match(/applyPaint\(dot,\[p\.color\]\)/g)||[]).length, 2);
  assert.match(script, /applyPaint\(e,g\.people\.map/);
  assert.match(html, /\.cellMarker::before\{[^}]*mask:radial-gradient/);
  assert.match(html, /\.cellMarker::after\{[^}]*background:var\(--marker-fill/);
  assert.match(html, /lang="en" class="note">Each runner/);
});
