import type { Chunk, Template, Workout } from './types';

const BASE = 'https://api.hevyapp.com';
const PARALLEL = 4;

export class HevyError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

const MESSAGES: Record<number, string> = {
  401: 'The connection to Hevy has expired. Connect again to keep digging.',
  403: 'Hevy refused access to this account.',
  429: 'Hevy is rate limiting us. Wait five minutes and try again.',
};

async function get<T>(path: string, token: string, fetcher: typeof fetch): Promise<T> {
  const res = await fetcher(`${BASE}${path}`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new HevyError(res.status, MESSAGES[res.status] ?? `Hevy answered with an error (${res.status}).`);
  return res.json() as Promise<T>;
}

/** Reads up to `most` pages, a few at a time, starting at page `from`. */
async function pages<T>(path: string, key: string, pageSize: number, token: string, fetcher: typeof fetch, from = 1, most = Infinity) {
  type Page = { page_count: number } & Record<string, T[]>;
  const load = (page: number) => get<Page>(`${path}?page=${page}&pageSize=${pageSize}`, token, fetcher);
  const first = await load(from);
  const last = Math.min(first.page_count, from + most - 1);
  const found: T[][] = [first[key] ?? []];
  let next = from + 1;
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    while (next <= last) {
      const page = next++;
      found[page - from] = (await load(page))[key] ?? [];
    }
  }));
  return { items: found.flat(), total: first.page_count, next: last < first.page_count ? last + 1 : null };
}

interface RawSet { type: string; weight_kg: number | null; reps: number | null; distance_meters: number | null; duration_seconds: number | null }
interface RawWorkout {
  id: string; title: string; start_time: string; end_time: string;
  exercises: { title: string; exercise_template_id: string; sets: RawSet[] }[];
}
interface RawTemplate { id: string; title: string; primary_muscle_group: string; equipment?: string }

/** A Cloudflare Worker may only make 50 outgoing requests per visit on the free plan, so long histories come in parts. */
export const PAGES_PER_CHUNK = 30;

/**
 * One part of a history, starting at workout page `from`. The first part also has exercises and units.
 * Notes, descriptions, photos and routine IDs are dropped here and go no further.
 */
export async function fetchChunk(token: string, from = 1, fetcher: typeof fetch = fetch): Promise<Chunk> {
  const first = from === 1;
  const [workouts, templates, user] = await Promise.all([
    pages<RawWorkout>('/v1/workouts', 'workouts', 10, token, fetcher, from, PAGES_PER_CHUNK),
    first ? pages<RawTemplate>('/v1/exercise_templates', 'exercise_templates', 100, token, fetcher, 1, 15) : null,
    first ? get<{ data: { weight_unit: 'kg' | 'lbs' } }>('/v1/user/info', token, fetcher).catch(() => null) : null,
  ]);
  return {
    next: workouts.next,
    pages: workouts.total,
    workouts: workouts.items.map((w): Workout => ({
      id: w.id, title: w.title, start: w.start_time, end: w.end_time,
      exercises: w.exercises.map((e) => ({
        id: e.exercise_template_id, title: e.title,
        sets: e.sets.map((s) => ({ type: s.type, kg: s.weight_kg, reps: s.reps, meters: s.distance_meters, seconds: s.duration_seconds })),
      })),
    })),
    ...(first && {
      unit: user?.data?.weight_unit === 'lbs' ? 'lbs' as const : 'kg' as const,
      templates: templates!.items.map((t): Template => ({
        id: t.id, title: t.title, muscle: t.primary_muscle_group ?? 'other', equipment: t.equipment ?? 'other',
      })),
    }),
  };
}
