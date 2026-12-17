import { describe, expect, it } from 'vitest';
import { fetchChunk, HevyError, PAGES_PER_CHUNK } from '../src/lib/hevy/client';
import { loadHistory } from '../src/lib/hevy/load';
import { authorizeUrl, exchange, randomState, seal, unseal } from '../src/lib/hevy/oauth';

const workout = (n: number) => ({
  id: `w${n}`, title: 'Push', description: 'private thoughts', start_time: '2025-01-01T10:00:00Z', end_time: '2025-01-01T11:00:00Z',
  media: [{ url: 'https://example.com/me.jpg' }],
  exercises: [{ title: 'Bench Press (Barbell)', exercise_template_id: 'A', notes: 'private note', sets: [{ type: 'normal', weight_kg: 60, reps: 8, distance_meters: null, duration_seconds: null, rpe: 9 }] }],
});
const ok = (body: unknown) => new Response(JSON.stringify(body));

function fake(pages: number) {
  const calls: string[] = [];
  const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push(url.pathname + url.search);
    expect((init!.headers as Record<string, string>).authorization).toBe('Bearer t');
    const page = Number(url.searchParams.get('page'));
    if (url.pathname === '/v1/workouts') return ok({ page, page_count: pages, workouts: [workout(page)] });
    if (url.pathname === '/v1/exercise_templates') {
      return ok({ page, page_count: 1, exercise_templates: [
        { id: 'A', title: 'Bench Press (Barbell)', primary_muscle_group: 'chest', equipment: 'barbell' },
        { id: 'UNUSED', title: 'Never Done', primary_muscle_group: 'lats', equipment: 'machine' },
      ] });
    }
    return ok({ data: { weight_unit: 'lbs' } });
  }) as typeof fetch;
  return { fetcher, calls };
}

describe('reading a history', () => {
  for (const pages of [1, 9, PAGES_PER_CHUNK, PAGES_PER_CHUNK + 1, 100]) {
    it(`reads each of ${pages} pages once, in order, with few enough requests at a time`, async () => {
      const { fetcher, calls } = fake(pages);
      const perVisit: number[] = [];
      const h = await loadHistory(async (from) => {
        const before = calls.length;
        const chunk = await fetchChunk('t', from, fetcher);
        perVisit.push(calls.length - before);
        return chunk;
      });
      expect(h.workouts.map((w) => w.id)).toEqual(Array.from({ length: pages }, (_, i) => `w${i + 1}`));
      expect(calls.filter((c) => c.startsWith('/v1/workouts'))).toHaveLength(pages);
      expect(Math.max(...perVisit)).toBeLessThanOrEqual(50);
      expect(h.unit).toBe('lbs');
    });
  }
  it('drops notes, photos, descriptions and unused exercises', async () => {
    const chunk = await fetchChunk('t', 1, fake(1).fetcher);
    expect(JSON.stringify(chunk)).not.toMatch(/private|example\.com/);
    expect((await loadHistory(async () => chunk)).templates.map((t) => t.id)).toEqual(['A']);
  });
  it('explains errors in plain words', async () => {
    const denied = (async () => new Response('', { status: 429 })) as unknown as typeof fetch;
    await expect(fetchChunk('t', 1, denied)).rejects.toThrow(HevyError);
    await expect(fetchChunk('t', 1, denied)).rejects.toThrow(/five minutes/);
  });
});

describe('connecting to Hevy', () => {
  it('asks for approval with an exact redirect address and the state', () => {
    const url = new URL(authorizeUrl('id', 'http://localhost:4322', 's'));
    expect(url.origin + url.pathname).toBe('https://hevy.com/oauth/authorize');
    expect(Object.fromEntries(url.searchParams)).toEqual({ client_id: 'id', redirect_uri: 'http://localhost:4322/oauth/callback', state: 's' });
    expect(randomState()).not.toBe(randomState());
  });
  it('keeps only the short-lived token', async () => {
    const hevy = (async () => ok({ access_token: 'a', refresh_token: 'r', expires_in: 3600, username: 'jane' })) as unknown as typeof fetch;
    expect(await exchange('code', 'id', 'secret', hevy)).toEqual({ token: 'a', seconds: 3600 });
    const refused = (async () => new Response('{}', { status: 400 })) as unknown as typeof fetch;
    expect(await exchange('code', 'id', 'secret', refused)).toBeNull();
  });
  it('seals the token so only the same secret opens it', async () => {
    const sealed = await seal('token', 'secret');
    expect(sealed).not.toContain('token');
    expect(await unseal(sealed, 'secret')).toBe('token');
    expect(await unseal(sealed, 'other')).toBeNull();
    expect(await unseal(`${sealed.slice(0, -2)}xx`, 'secret')).toBeNull();
    expect(await unseal('nonsense', 'secret')).toBeNull();
  });
});
