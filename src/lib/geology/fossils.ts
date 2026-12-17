import type { History } from '../hevy/types';
import type { Cause, Extinction, Species } from './types';
import { familyOf, median, toDay } from './util';

export const MIN_DEAD_DAYS = 90;
export const GAP_FACTOR = 4;
export const REPLACE_WINDOW = 28;
export const EXTINCTION_WINDOW = 28;
export const EXTINCTION_MIN = 4;

/** Groups the whole history by exercise. */
export function collectSpecies(history: History): Species[] {
  const templates = new Map(history.templates.map((t) => [t.id, t]));
  const species = new Map<string, Species>();
  const workouts = [...history.workouts].sort((a, b) => a.start.localeCompare(b.start));

  for (const w of workouts) {
    const day = toDay(w.start);
    for (const ex of w.exercises) {
      const work = ex.sets.filter((s) => s.type !== 'warmup');
      if (!work.length) continue;
      const t = templates.get(ex.id);
      const muscle = t?.muscle ?? 'other';
      let s = species.get(ex.id);
      if (!s) {
        s = {
          id: ex.id, title: t?.title ?? ex.title, muscle, equipment: t?.equipment ?? 'other',
          family: familyOf(muscle), days: [], sets: 0, reps: 0, volumeKg: 0,
          bestKg: null, bestReps: null, scores: [], scoreKind: null, lastSessionHadFailure: false,
        };
        species.set(ex.id, s);
      }

      let e1rm: number | null = null;
      let reps: number | null = null;
      for (const set of work) {
        s.sets++;
        s.reps += set.reps ?? 0;
        if (set.kg && set.reps) {
          s.volumeKg += set.kg * set.reps;
          s.bestKg = Math.max(s.bestKg ?? 0, set.kg);
          // Epley is only reasonable for moderate reps.
          if (set.reps <= 12) e1rm = Math.max(e1rm ?? 0, set.kg * (1 + (set.reps - 1) / 30));
        }
        if (set.reps) {
          s.bestReps = Math.max(s.bestReps ?? 0, set.reps);
          reps = Math.max(reps ?? 0, set.reps);
        }
      }
      // An exercise keeps one kind of score for life, so numbers stay comparable.
      if (!s.scoreKind) s.scoreKind = e1rm !== null ? 'e1rm' : reps !== null ? 'reps' : null;
      const score = s.scoreKind === 'e1rm' ? e1rm : s.scoreKind === 'reps' ? reps : null;
      const failed = work.some((x) => x.type === 'failure');

      if (s.days.at(-1) === day) {
        const i = s.scores.length - 1;
        if (score !== null) s.scores[i] = Math.max(s.scores[i] ?? 0, score);
        s.lastSessionHadFailure ||= failed;
      } else {
        s.days.push(day);
        s.scores.push(score);
        s.lastSessionHadFailure = failed;
      }
    }
  }
  return [...species.values()];
}

const gapsOf = (days: number[]) => days.slice(1).map((d, i) => d - days[i]);

/** How long this exercise can be absent before we call the coroner. */
export function deathThreshold(days: number[]): number {
  return Math.max(MIN_DEAD_DAYS, GAP_FACTOR * (median(gapsOf(days)) ?? 0));
}

/** Measured from the latest workout, so a holiday does not kill everything at once. */
export const isDead = (s: Species, lastDay: number) => lastDay - s.days.at(-1)! > deathThreshold(s.days);

/** The longest gap it came back from, if that gap would have counted as dead. */
export function lazarusGap(days: number[]): number | null {
  const longest = Math.max(0, ...gapsOf(days));
  return longest > deathThreshold(days) ? longest : null;
}

export function findExtinctions(dead: Species[]): Extinction[] {
  // One-off experiments die all the time. Only established exercises count.
  const deaths = dead.filter((s) => s.days.length >= 3)
    .map((s) => ({ id: s.id, day: s.days.at(-1)! }))
    .sort((a, b) => a.day - b.day);
  const found: Extinction[] = [];
  let i = 0;
  while (i < deaths.length) {
    let j = i;
    while (j + 1 < deaths.length && deaths[j + 1].day - deaths[i].day <= EXTINCTION_WINDOW) j++;
    if (j - i + 1 >= EXTINCTION_MIN) {
      found.push({ startDay: deaths[i].day, endDay: deaths[j].day, victims: deaths.slice(i, j + 1).map((d) => d.id) });
      i = j + 1;
    } else i++;
  }
  return found;
}

const FILLER = new Set(['the', 'with', 'and', 'machine', 'barbell', 'dumbbell', 'cable', 'smith']);
const words = (title: string) =>
  new Set(title.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !FILLER.has(w)));

export function findReplacement(victim: Species, all: Species[]): Species | null {
  const died = victim.days.at(-1)!;
  const mine = words(victim.title);
  let best: Species | null = null;
  let bestScore = -Infinity;
  for (const s of all) {
    if (s.id === victim.id || s.muscle !== victim.muscle || s.days.length < 3) continue;
    const distance = Math.abs(s.days[0] - died);
    if (distance > REPLACE_WINDOW || s.days.at(-1)! <= died) continue;
    const shared = [...words(s.title)].filter((w) => mine.has(w)).length;
    const score = shared * 100 - distance;
    if (score > bestScore) { best = s; bestScore = score; }
  }
  return best;
}

export function causeOfDeath(
  s: Species,
  ctx: { extinct: boolean; replaced: boolean; breakStarts: number[] },
): Cause {
  if (s.days.length <= 2) return 'barely';
  const scores = s.scores.filter((x): x is number => x !== null);
  if (scores.length >= 5) {
    const peak = Math.max(...scores);
    if (scores.at(-1) === peak && scores.indexOf(peak) === scores.length - 1) return 'glory';
  }
  if (ctx.extinct) return 'extinction';
  if (ctx.replaced) return 'replaced';
  if (scores.length >= 10 && Math.max(...scores.slice(-6)) <= Math.max(...scores.slice(0, -6))) return 'plateau';
  if (s.lastSessionHadFailure) return 'failure';
  const died = s.days.at(-1)!;
  if (ctx.breakStarts.some((b) => b >= died && b - died <= 3)) return 'quiet';
  return 'neglect';
}
