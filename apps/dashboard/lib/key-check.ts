import { resolveBaseUrl } from '@/lib/api';

export type KeyCheckFailure = 'rejected' | 'offline' | 'unavailable';
export type KeyCheck = { ok: true } | { ok: false; reason: KeyCheckFailure };

export const KEY_CHECK_MESSAGE: Record<KeyCheckFailure, string> = {
  rejected: 'That key was not accepted. Check it and try again.',
  offline: 'Helix did not answer. Check that it is running, then try again.',
  unavailable: 'Helix could not check the key right now. Try again in a moment.',
};

export async function checkApiKey(key: string, baseUrl: string = resolveBaseUrl(), signal?: AbortSignal): Promise<KeyCheck> {
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/usage?hours=1`, {
      headers: { Authorization: `Bearer ${key}` },
      cache: 'no-store',
      ...(signal ? { signal } : {}),
    });
  } catch {
    return { ok: false, reason: 'offline' };
  }
  if (response.ok || response.status === 429) return { ok: true };
  if (response.status === 401 || response.status === 403) return { ok: false, reason: 'rejected' };
  return { ok: false, reason: 'unavailable' };
}
