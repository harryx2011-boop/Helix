import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkApiKey, KEY_CHECK_MESSAGE } from './key-check';

const BASE = 'http://helix.test/v1';

function answer(status: number) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status })));
}

afterEach(() => vi.unstubAllGlobals());

describe('checkApiKey', () => {
  it('S1: asks the instance for the key’s own usage, with the key as a bearer token', async () => {
    answer(200);
    await checkApiKey('helix-abc', BASE);
    const [url, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/usage?hours=1`);
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer helix-abc');
  });

  it('S2: a 200 means the key works', async () => {
    answer(200);
    expect(await checkApiKey('helix-abc', BASE)).toEqual({ ok: true });
  });

  it('S3: a 401 means the key was not accepted', async () => {
    answer(401);
    expect(await checkApiKey('helix-nope', BASE)).toEqual({ ok: false, reason: 'rejected' });
  });

  it('S4: a 429 still proves the key is real, because the limit applies after the key is verified', async () => {
    answer(429);
    expect(await checkApiKey('helix-abc', BASE)).toEqual({ ok: true });
  });

  it('S5: no answer at all is offline, not a bad key', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    expect(await checkApiKey('helix-abc', BASE)).toEqual({ ok: false, reason: 'offline' });
  });

  it('S6: a server error is unavailable, not a bad key', async () => {
    answer(503);
    expect(await checkApiKey('helix-abc', BASE)).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('S7: every failure has a plain-words message', () => {
    expect(KEY_CHECK_MESSAGE.rejected).toBe('That key was not accepted. Check it and try again.');
    expect(KEY_CHECK_MESSAGE.offline).toMatch(/running/);
    expect(KEY_CHECK_MESSAGE.unavailable).toMatch(/try again/i);
  });
});
