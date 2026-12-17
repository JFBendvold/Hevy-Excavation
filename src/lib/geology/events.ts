import type { Gem, Species } from './types';

export const BREAK_DAYS = 21;
export const GEMS_PER_LAYER = 3;

export interface Break { startDay: number; endDay: number; days: number }

/** `days` must be sorted, oldest first. startDay and endDay are the workouts on either side. */
export function findBreaks(days: number[]): Break[] {
  const out: Break[] = [];
  for (let i = 1; i < days.length; i++) {
    const gap = days[i] - days[i - 1];
    if (gap >= BREAK_DAYS) out.push({ startDay: days[i - 1], endDay: days[i], days: gap });
  }
  return out;
}

/** New personal bests, after a three-session grace period where everything is a record. */
export function findGems(species: Species[]): Gem[] {
  const gems: Gem[] = [];
  for (const s of species) {
    if (!s.scoreKind) continue;
    let best = 0;
    s.scores.forEach((score, i) => {
      if (score === null) return;
      if (score > best + 1e-6) {
        if (i >= 3 && best > 0) {
          gems.push({
            id: `${s.id}:${s.days[i]}`, title: s.title, family: s.family, day: s.days[i],
            kind: s.scoreKind!, value: score, previous: best,
          });
        }
        best = score;
      }
    });
  }
  return gems.sort((a, b) => b.day - a.day);
}

export const topGems = (gems: Gem[]) =>
  [...gems].sort((a, b) => b.value / b.previous - a.value / a.previous).slice(0, GEMS_PER_LAYER);
