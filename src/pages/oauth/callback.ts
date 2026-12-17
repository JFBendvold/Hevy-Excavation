import type { APIRoute } from 'astro';
import { HEVY_CLIENT_ID, HEVY_CLIENT_SECRET } from 'astro:env/server';
import { exchange, seal, SESSION_COOKIE, STATE_COOKIE } from '../../lib/hevy/oauth';

export const prerender = false;

/** Where Hevy sends people back to. */
export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  const expected = cookies.get(STATE_COOKIE)?.value;
  cookies.delete(STATE_COOKIE, { path: '/oauth' });
  if (!HEVY_CLIENT_ID || !HEVY_CLIENT_SECRET) return redirect('/?dig=setup');
  // Only finish a login that was started in this browser.
  if (!expected || url.searchParams.get('state') !== expected) return redirect('/?dig=failed');
  if (url.searchParams.get('error') === 'access_denied') return redirect('/?dig=declined');
  const code = url.searchParams.get('code');
  if (!code) return redirect('/?dig=failed');

  const session = await exchange(code, HEVY_CLIENT_ID, HEVY_CLIENT_SECRET).catch(() => null);
  if (!session) return redirect('/?dig=failed');
  cookies.set(SESSION_COOKIE, await seal(session.token, HEVY_CLIENT_SECRET), {
    path: '/api', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: session.seconds,
  });
  return redirect('/?dig=mine');
};
