import type { Chunk, History, Workout } from './types';

/** Fetches a history part by part and puts it together. */
export async function loadHistory(load: (from: number) => Promise<Chunk>, progress: (done: number) => void = () => {}): Promise<History> {
  // By id, because a workout saved halfway through shifts everything along a place.
  const workouts = new Map<string, Workout>();
  const first = await load(1);
  for (let part = first; ; part = await load(part.next)) {
    part.workouts.forEach((w) => workouts.set(w.id, w));
    if (part.next === null) break;
    progress((part.next - 1) / part.pages);
  }
  const all = [...workouts.values()];
  const used = new Set(all.flatMap((w) => w.exercises.map((e) => e.id)));
  return { source: 'hevy', unit: first.unit ?? 'kg', workouts: all, templates: (first.templates ?? []).filter((t) => used.has(t.id)) };
}
