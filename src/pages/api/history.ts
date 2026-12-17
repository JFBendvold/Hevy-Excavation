import type { APIRoute } from 'astro';
import { HEVY_CLIENT_SECRET } from 'astro:env/server';
import { fetchChunk, HevyError } from '../../lib/hevy/client';
import { SESSION_COOKIE, unseal } from '../../lib/hevy/oauth';

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** The visitor's own history, read with the token in their own cookie. A 401 means: connect first. */
export const GET: APIRoute = async ({ url, cookies }) => {
  const sealed = cookies.get(SESSION_COOKIE)?.value;
  const token = sealed && HEVY_CLIENT_SECRET ? await unseal(sealed, HEVY_CLIENT_SECRET) : null;
  if (!token) return json({ error: 'Not connected to Hevy.' }, 401);
  const from = Number(url.searchParams.get('from') ?? 1);
  if (!Number.isInteger(from) || from < 1) return json({ error: 'That page does not exist.' }, 400);
  try {
    return json(await fetchChunk(token, from));
  } catch (e) {
    if (!(e instanceof HevyError)) return json({ error: 'Could not reach Hevy. Check your connection.' }, 502);
    if (e.status === 401) cookies.delete(SESSION_COOKIE, { path: '/api' });
    return json({ error: e.message }, e.status === 401 ? 401 : 502);
  }
};
