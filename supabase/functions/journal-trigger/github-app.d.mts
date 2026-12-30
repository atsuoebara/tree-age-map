export function createAppJwt(appId: string, pem: string, now?: number): string;
export function getGitHubToken(env: (name: string) => string | undefined, fetcher?: typeof fetch): Promise<string>;
