export const AUTH_WORKER_BASE = 'https://worker.tangentmc.net';

export type AuthEndpoint =
  | 'github-auth-exchange-endpoint'
  | 'github-auth-refresh-token-endpoint'
  | 'github-auth-check-access-endpoint';

export interface StoredAuth {
  access_token: string;
  refresh_token?: string;
  expires_in?: number | string;
  expires_at: number;
}

export interface AuthHttpResponse {
  ok: boolean;
  status: number;
  body: string;
}

export function isDesktopApp() {
  return typeof window !== 'undefined' && 'isTauri' in window;
}

export function encodeBase64Url(message: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < message.length; i++) {
    binary += String.fromCharCode(message[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

export async function sha256Base64Url(message: string): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(message));
  return encodeBase64Url(new Uint8Array(hashBuffer));
}

const DESKTOP_STATE_RE = /^desktop:(\d{4,5}):[A-Za-z0-9_-]+$/;

// If the OAuth state came from the desktop app (`desktop:<port>:<nonce>`), build the loopback
// callback URL so santroller.com/github-oauth-callback can hand the code back to the app.
export function parseDesktopCallbackUrl(searchParams: URLSearchParams): string | null {
  const state = searchParams.get('state');
  if (!state) {
    return null;
  }
  const match = DESKTOP_STATE_RE.exec(state);
  if (!match) {
    return null;
  }
  const port = Number(match[1]);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    return null;
  }
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  if (!code && !error) {
    return null;
  }
  const target = new URL(`http://127.0.0.1:${port}/callback`);
  target.searchParams.set('state', state);
  if (code) {
    target.searchParams.set('code', code);
  }
  if (error) {
    target.searchParams.set('error', error);
    const errorDescription = searchParams.get('error_description');
    if (errorDescription) {
      target.searchParams.set('error_description', errorDescription);
    }
  }
  return target.href;
}

export async function githubAuthRequest(
  endpoint: AuthEndpoint,
  params: Record<string, string>
): Promise<AuthHttpResponse> {
  if (isDesktopApp()) {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<AuthHttpResponse>('github_auth_request', {
      endpoint,
      params: Object.entries(params),
    });
  }
  const url = new URL(`${AUTH_WORKER_BASE}/${endpoint}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  const response = await fetch(url.href);
  return {
    ok: response.ok,
    status: response.status,
    body: await response.text(),
  };
}

function parseTokenResponse(response: AuthHttpResponse): StoredAuth {
  if (!response.ok) {
    throw new Error(response.body || `Auth request failed (${response.status})`);
  }
  const json = JSON.parse(response.body) as Partial<StoredAuth> & {
    error?: string;
    error_description?: string;
  };
  if (json.error || !json.access_token) {
    throw new Error(
      json.error_description || json.error || 'GitHub did not return an access token'
    );
  }
  const expiresIn = Number(json.expires_in);
  return {
    ...json,
    access_token: json.access_token,
    expires_at:
      Number.isFinite(expiresIn) && expiresIn > 0
        ? Date.now() + expiresIn * 1000
        : Date.now() + 8 * 60 * 60 * 1000,
  };
}

export async function exchangeGithubCode(code: string, codeVerifier: string): Promise<StoredAuth> {
  const response = await githubAuthRequest('github-auth-exchange-endpoint', {
    code,
    code_verifier: codeVerifier,
  });
  return parseTokenResponse(response);
}

export async function refreshGithubToken(refreshToken: string): Promise<StoredAuth> {
  const response = await githubAuthRequest('github-auth-refresh-token-endpoint', {
    refresh_token: refreshToken,
  });
  return parseTokenResponse(response);
}

export async function checkGithubAccess(accessToken: string): Promise<boolean> {
  const response = await githubAuthRequest('github-auth-check-access-endpoint', {
    access_token: accessToken,
  });
  return response.ok;
}

export async function loginWithGithubDesktop(): Promise<StoredAuth> {
  const nonce = encodeBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const codeVerifier = encodeBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const { invoke } = await import('@tauri-apps/api/core');
  const callback = await invoke<{ code: string; state: string }>('github_login', {
    nonce,
    codeChallenge,
  });
  return exchangeGithubCode(callback.code, codeVerifier);
}

export async function cancelDesktopGithubLogin(): Promise<void> {
  if (!isDesktopApp()) {
    return;
  }
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('github_login_cancel');
}
