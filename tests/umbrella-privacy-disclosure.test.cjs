const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('English privacy disclosures name Intervals.icu', () => {
  const privacy = read('privacy.html');
  for (const phrase of [
    'data obtained through Strava, COROS, or Intervals.icu',
    'through Strava, COROS, or Intervals.icu and from',
    'required to connect Strava, COROS, or Intervals.icu',
    'Disconnecting Strava, COROS, or Intervals.icu does not'
  ]) assert.ok(privacy.includes(phrase), phrase);
});

test('Umbrella Sky explains imported records before consent', () => {
  const html = read('rings-umbrella-sky.html');
  const explanation = html.indexOf('外部サービスとの連携やファイルから取り込んだ記録も含め');
  const consent = html.indexOf('id="consent"');
  assert.ok(explanation >= 0 && consent > explanation);
});
