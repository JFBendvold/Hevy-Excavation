const AUTHORIZE = 'https://hevy.com/oauth/authorize';
const TOKEN = 'https://hevy.com/api/token';

export const CALLBACK = '/oauth/callback';
export const STATE_COOKIE = 'dig-state';
export const SESSION_COOKIE = 'dig-session';

export function authorizeUrl(clientId: string, origin: string, state: string): string {
  const url = new URL(AUTHORIZE);
  url.search = new URLSearchParams({ client_id: clientId, redirect_uri: origin + CALLBACK, state }).toString();
  return url.href;
}

/**
 * Swaps the one-time code for an access token. The refresh token and profile in the response are
 * left behind on purpose: an hour is plenty for a dig, so there is nothing long-lived to look after.
 */
export async function exchange(code: string, clientId: string, clientSecret: string, fetcher: typeof fetch = fetch): Promise<{ token: string; seconds: number } | null> {
  const res = await fetcher(TOKEN, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: clientId, client_secret: clientSecret }),
  });
  if (!res.ok) return null;
  const body = await res.json().catch(() => null) as { access_token?: unknown; expires_in?: unknown } | null;
  if (typeof body?.access_token !== 'string' || !body.access_token) return null;
  return { token: body.access_token, seconds: typeof body.expires_in === 'number' ? body.expires_in : 3600 };
}

export const randomState = () => encode(crypto.getRandomValues(new Uint8Array(24)));

// The session cookie holds the access token, encrypted, so there is no database to store it in.

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decode = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function sealingKey(secret: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`hevy-excavation session ${secret}`));
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function seal(text: string, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await sealingKey(secret), new TextEncoder().encode(text));
  return `${encode(iv)}.${encode(new Uint8Array(data))}`;
}

/** Null for anything that was tampered with or sealed with another secret. */
export async function unseal(sealed: string, secret: string): Promise<string | null> {
  try {
    const [iv, data] = sealed.split('.').map(decode);
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await sealingKey(secret), data));
  } catch { return null; }
}
