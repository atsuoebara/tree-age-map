import test from 'node:test';
import assert from 'node:assert/strict';
import { validSlug, safeImage, loadPublished } from '../scripts/journal-reader.mjs';

test('rejects paths and query injection', () => {
  assert.ok(validSlug('journal-20261227-194553-e60301ba'));
  for (const slug of ['../x', 'a?status=eq.draft', '', null]) assert.equal(validSlug(slug), false);
});
test('allows only public Journal images on the configured origin', () => {
  const origin = 'https://example.supabase.co';
  assert.equal(safeImage(origin + '/storage/v1/object/public/journal-images/a.png', origin),
    origin + '/storage/v1/object/public/journal-images/a.png');
  assert.equal(safeImage('https://evil.example/a.png', origin), null);
});
test('queries and displays only the matching published article', async () => {
  const row = {slug:'journal-abc', status:'published', body_ja:'本文'};
  const result = await loadPublished(row.slug, 'https://example.supabase.co', 'public', async (url) => {
    const q = new URL(url).searchParams;
    assert.equal(q.get('status'), 'eq.published');
    assert.equal(q.get('slug'), 'eq.journal-abc');
    return {ok:true, json:async()=>[row]};
  });
  assert.deepEqual(result,row);
  assert.equal(await loadPublished(row.slug, 'https://example.supabase.co', 'public',
    async()=>({ok:true,json:async()=>[{...row,status:'draft'}]})), null);
});
test('reports network failures', async () => {
  await assert.rejects(loadPublished('journal-abc','https://example.supabase.co','public',
    async()=>({ok:false})));
});
