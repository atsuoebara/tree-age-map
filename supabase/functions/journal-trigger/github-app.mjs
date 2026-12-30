import { Buffer } from 'node:buffer';
import { createPrivateKey, sign } from 'node:crypto';

const encode = (value) => Buffer.from(value).toString('base64url');

export function createAppJwt(appId, pem, now = Math.floor(Date.now() / 1000)) {
  if (!/^\d+$/.test(appId)) throw new Error('Invalid GitHub App ID');
  const key = createPrivateKey(pem.replace(/\\n/g, '\n'));
  if (key.asymmetricKeyType !== 'rsa') throw new Error('Invalid GitHub App key type');
  const message = [
    encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })),
    encode(JSON.stringify({ iat: now - 60, exp: now + 540, iss: appId }))
  ].join('.');
  return message + '.' + sign('RSA-SHA256', Buffer.from(message), key).toString('base64url');
}

export async function getGitHubToken(env, fetcher = fetch) {
  const appId = env('GITHUB_JOURNAL_APP_ID');
  const installationId = env('GITHUB_JOURNAL_INSTALLATION_ID');
  const privateKey = env('GITHUB_JOURNAL_PRIVATE_KEY');
  if (!appId && !installationId && !privateKey) {
    const legacy = env('GITHUB_JOURNAL_TOKEN');
    if (!legacy) throw new Error('GitHub authentication not configured');
    return legacy;
  }
  if (!appId || !installationId || !privateKey || !/^\d+$/.test(installationId)) {
    throw new Error('Incomplete GitHub App configuration');
  }
  const jwt = createAppJwt(appId, privateKey);
  const response = await fetcher(
    'https://api.github.com/app/installations/' + installationId + '/access_tokens',
    {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + jwt,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ repositories: ['tree-age-map'], permissions: { contents: 'write' } })
    }
  );
  if (!response.ok) throw new Error('GitHub App token HTTP ' + response.status);
  const data = await response.json();
  if (typeof data.token !== 'string' || !data.token) throw new Error('Missing GitHub App token');
  return data.token;
}
