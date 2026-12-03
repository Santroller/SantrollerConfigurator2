import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  checkGithubAccess,
  encodeBase64Url,
  exchangeGithubCode,
  parseDesktopCallbackUrl,
  sha256Base64Url,
} from './githubAuth';

const invokeMock = vi.fn();

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

describe('parseDesktopCallbackUrl', () => {
  it('builds a loopback callback URL for desktop OAuth state', () => {
    const params = new URLSearchParams({
      code: 'gh_code_123',
      state: 'desktop:54321:abc_DEF-09',
    });
    expect(parseDesktopCallbackUrl(params)).toBe(
      'http://127.0.0.1:54321/callback?state=desktop%3A54321%3Aabc_DEF-09&code=gh_code_123'
    );
  });

  it('forwards OAuth cancellation errors to the desktop loopback server', () => {
    const params = new URLSearchParams({
      error: 'access_denied',
      error_description: 'The user denied access',
      state: 'desktop:54321:nonce',
    });
    expect(parseDesktopCallbackUrl(params)).toBe(
      'http://127.0.0.1:54321/callback?state=desktop%3A54321%3Anonce&error=access_denied&error_description=The+user+denied+access'
    );
  });

  it('ignores non-desktop states, invalid ports, and missing code/error', () => {
    expect(
      parseDesktopCallbackUrl(new URLSearchParams({ code: '123', state: 'web_state' }))
    ).toBeNull();
    expect(
      parseDesktopCallbackUrl(new URLSearchParams({ code: '123', state: 'desktop:80:nonce' }))
    ).toBeNull();
    expect(
      parseDesktopCallbackUrl(new URLSearchParams({ code: '123', state: 'desktop:70000:nonce' }))
    ).toBeNull();
    expect(
      parseDesktopCallbackUrl(new URLSearchParams({ state: 'desktop:54321:nonce' }))
    ).toBeNull();
  });
});

describe('PKCE helpers', () => {
  it('encodes base64url without padding and computes SHA-256 challenges', async () => {
    expect(encodeBase64Url(new Uint8Array([0xfb, 0xff, 0xfe]))).toBe('-__-');
    // RFC 7636 Appendix B test vector
    expect(await sha256Base64Url('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'
    );
  });
});

describe('desktop githubAuthRequest routing', () => {
  afterEach(() => {
    invokeMock.mockReset();
    vi.unstubAllGlobals();
  });

  it('proxies auth requests through Tauri when running in the desktop app', async () => {
    vi.stubGlobal('window', { isTauri: true });
    invokeMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      body: JSON.stringify({ access_token: 'tok', refresh_token: 'ref', expires_in: '28800' }),
    });
    const tokens = await exchangeGithubCode('code1', 'verifier1');
    expect(tokens.access_token).toBe('tok');
    expect(tokens.refresh_token).toBe('ref');
    expect(tokens.expires_at).toBeGreaterThan(Date.now());
    expect(invokeMock).toHaveBeenCalledWith('github_auth_request', {
      endpoint: 'github-auth-exchange-endpoint',
      params: [
        ['code', 'code1'],
        ['code_verifier', 'verifier1'],
      ],
    });

    invokeMock.mockResolvedValueOnce({ ok: true, status: 200, body: 'true' });
    expect(await checkGithubAccess('tok')).toBe(true);
    expect(invokeMock).toHaveBeenLastCalledWith('github_auth_request', {
      endpoint: 'github-auth-check-access-endpoint',
      params: [['access_token', 'tok']],
    });
  });

  it('rejects GitHub 200 responses that contain an OAuth error', async () => {
    vi.stubGlobal('window', { isTauri: true });
    invokeMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      body: JSON.stringify({ error: 'bad_verification_code', error_description: 'Code expired' }),
    });
    await expect(exchangeGithubCode('bad', 'verifier')).rejects.toThrow('Code expired');
  });
});
