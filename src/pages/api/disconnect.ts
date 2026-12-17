import type { APIRoute } from 'astro';
import { SESSION_COOKIE } from '../../lib/hevy/oauth';

export const prerender = false;

/** Forgets the connection. There is nothing else on the server to delete. */
export const POST: APIRoute = ({ cookies }) => {
  cookies.delete(SESSION_COOKIE, { path: '/api' });
  return new Response(null, { status: 204 });
};
