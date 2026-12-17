import type { APIRoute } from 'astro';
import { HEVY_CLIENT_ID, HEVY_CLIENT_SECRET } from 'astro:env/server';
import { authorizeUrl, randomState, STATE_COOKIE } from '../../lib/hevy/oauth';

export const prerender = false;

/** Sends the visitor to Hevy to approve the connection. */
export const GET: APIRoute = ({ url, cookies, redirect }) => {
  if (!HEVY_CLIENT_ID || !HEVY_CLIENT_SECRET) return redirect('/?dig=setup');
  const state = randomState();
  cookies.set(STATE_COOKIE, state, { path: '/oauth', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 600 });
  return redirect(authorizeUrl(HEVY_CLIENT_ID, url.origin, state));
};
