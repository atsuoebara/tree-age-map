import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { createAppJwt, getGitHubToken } from '../supabase/functions/journal-trigger/github-app.mjs';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ format: 'pem', type: 'pkcs1' }).toString();
const env = (values) => (key) => values[key];

test('signs a short-lived GitHub App JWT with a PKCS1 key', () => {
  const [header, payload, signature] = createAppJwt('123', pem, 1000).split('.');
  assert.deepEqual(JSON.parse(Buffer.from(payload, 'base64url')), { iat: 940, exp: 1540, iss: '123' });
  assert.ok(verify('RSA-SHA256', Buffer.from(header + '.' + payload), publicKey, Buffer.from(signature, 'base64url')));
});
test('requests a repository-scoped installation token', async () => {
  const token = await getGitHubToken(env({
    GITHUB_JOURNAL_APP_ID: '123', GITHUB_JOURNAL_INSTALLATION_ID: '456', GITHUB_JOURNAL_PRIVATE_KEY: pem
  }), async (url, options) => {
    assert.equal(url, 'https://api.github.com/app/installations/456/access_tokens');
    assert.deepEqual(JSON.parse(options.body), { repositories: ['tree-age-map'], permissions: { contents: 'write' } });
    assert.match(options.headers.Authorization, /^Bearer /);
    return { ok: true, json: async () => ({ token: 'test-token' }) };
  });
  assert.equal(token, 'test-token');
});
test('preserves existing token until App configured', async () => {
  assert.equal(await getGitHubToken(env({ GITHUB_JOURNAL_TOKEN: 'legacy' })), 'legacy');
});
test('fails closed on partial config or GitHub failure', async () => {
  await assert.rejects(getGitHubToken(env({ GITHUB_JOURNAL_APP_ID: '123', GITHUB_JOURNAL_TOKEN: 'legacy' })));
  await assert.rejects(getGitHubToken(env({
    GITHUB_JOURNAL_APP_ID: '123', GITHUB_JOURNAL_INSTALLATION_ID: '456', GITHUB_JOURNAL_PRIVATE_KEY: pem
  }), async () => ({ ok: false, status: 401 })), /401/);
});
