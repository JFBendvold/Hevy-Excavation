import type { History } from '../hevy/types';
import { deathThreshold } from './fossils';
import type { Extinction, Relic, Species } from './types';
import { formatDay, formatWeight, plural, spokenName, toDay } from './util';

/** Timers left running overnight are not heroic workouts. */
const MAX_MINUTES = 4 * 60;
const MILESTONES = [50, 100, 250, 500, 1000, 1500, 2000, 3000];

/**
 * Hidden finds. Each marks a real extreme in the history and is buried on the day it happened, so
 * the clue is a question about your own training. One that does not apply is simply left out.
 */
export function findRelics(history: History, species: Species[], alive: Species[], extinctions: Extinction[]): Relic[] {
  const workouts = [...history.workouts].sort((a, b) => a.start.localeCompare(b.start));
  if (workouts.length < 10) return [];
  const relics: Relic[] = [];
  const add = (r: Relic | null) => { if (r) relics.push(r); };
  const days = workouts.map((w) => toDay(w.start));

  // --- sets and workouts
  let heavy: { kg: number; reps: number; title: string; day: number } | null = null;
  let long: { reps: number; title: string; day: number } | null = null;
  let rich = { sets: 0, day: 0 };
  let slow = { minutes: 0, day: 0 };
  workouts.forEach((w, i) => {
    const day = days[i];
    let sets = 0;
    for (const ex of w.exercises) {
      for (const s of ex.sets) {
        sets++;
        if (s.type === 'warmup' || !s.reps) continue;
        if (s.kg && s.kg > (heavy?.kg ?? 0)) heavy = { kg: s.kg, reps: s.reps, title: ex.title, day };
        if (s.reps > (long?.reps ?? 0)) long = { reps: s.reps, title: ex.title, day };
      }
    }
    if (sets > rich.sets) rich = { sets, day };
    const minutes = Math.round((Date.parse(w.end) - Date.parse(w.start)) / 60_000);
    if (minutes <= MAX_MINUTES && minutes > slow.minutes) slow = { minutes, day };
  });
  // TypeScript cannot see assignments made inside the callback.
  const h = heavy as { kg: number; reps: number; title: string; day: number } | null;
  const l = long as { reps: number; title: string; day: number } | null;

  add(h && {
    id: 'bonebell', title: 'The Bonebell', day: h.day,
    clue: 'The ground sank a little here, under the heaviest thing you ever moved.',
    story: `${spokenName(h.title)}: ${formatWeight(h.kg, history.unit)} for ${plural(h.reps, 'rep')}, the heaviest set in the entire record. The rock underneath has not recovered.`,
  });
  add(l && l.reps >= 13 ? {
    id: 'millipede', title: 'The Great Millipede', day: l.day,
    clue: 'Count the legs. One set here simply refused to end.',
    story: `${spokenName(l.title)}, ${l.reps} reps in a single set. That is one leg per rep. We counted twice.`,
  } : null);
  add(rich.sets >= 8 ? {
    id: 'motherlode', title: 'The Motherlode', day: rich.day,
    clue: 'The richest day in the whole dig. Everything happened at once.',
    story: `${rich.sets} sets in one workout. Geologists call this a geode. The people waiting for the bench called it something else.`,
  } : null);
  add(slow.minutes >= 45 ? {
    id: 'amber', title: 'Trapped in Amber', day: slow.day,
    clue: 'Time got sticky here. Someone walked into the gym and very nearly stayed.',
    story: `The longest workout on record: ${slow.minutes >= 60 ? `${Math.floor(slow.minutes / 60)} h ` : ''}${slow.minutes % 60} min. The insect inside was waiting for the squat rack.`,
  } : null);

  // --- streak of weeks (Monday to Sunday) with at least one workout
  const weeks = [...new Set(days.map((d) => Math.floor((d + 3) / 7)))];
  let run = 1, best = { length: 1, end: weeks[0] };
  for (let i = 1; i < weeks.length; i++) {
    run = weeks[i] === weeks[i - 1] + 1 ? run + 1 : 1;
    if (run > best.length) best = { length: run, end: weeks[i] };
  }
  if (best.length >= 4) {
    const last = days.filter((d) => Math.floor((d + 3) / 7) === best.end).at(-1)!;
    add({
      id: 'trackway', title: 'The Trackway', day: last,
      clue: 'Something walked here week after week, without missing a single one. This is where the tracks end.',
      story: `${best.length} weeks in a row with at least one workout. ${best.end === weeks.at(-1) ? 'The tracks are fresh. It is still walking.' : 'These are the last footprints before it finally sat down.'}`,
    });
  }

  // --- milestones
  const milestone = MILESTONES.filter((m) => m <= workouts.length).at(-1);
  add(milestone ? {
    id: 'ammonite', title: 'The Golden Ammonite', day: days[milestone - 1],
    clue: 'A round number, turned to gold. Nobody noticed at the time.',
    story: `Workout number ${milestone.toLocaleString('en-US')}. Nobody clapped when it happened, so please consider this the applause.`,
  } : null);

  // --- exercises
  const elder = [...alive].filter((s) => s.days.length >= 10 && s.days.at(-1)! - s.days[0] >= 180).sort((a, b) => a.days[0] - b.days[0])[0];
  add(elder ? {
    id: 'coelacanth', title: 'The Living Fossil', day: elder.days[0],
    clue: 'It first swam by here a very long time ago. Everyone assumed it was history. It is still swimming.',
    story: `${spokenName(elder.title)} first appeared here, and you still do it: ${plural(elder.days.length, 'session')} and counting. Nothing else alive on this site is older.`,
  } : null);

  let back: { gap: number; day: number; title: string } | null = null;
  for (const s of species) {
    const threshold = deathThreshold(s.days);
    for (let i = 1; i < s.days.length; i++) {
      const gap = s.days[i] - s.days[i - 1];
      if (gap > threshold && gap > (back?.gap ?? 0)) back = { gap, day: s.days[i], title: s.title };
    }
  }
  add(back && {
    id: 'phoenix', title: 'The Phoenix', day: back.day,
    clue: 'It had been declared dead. Then one day it simply walked back in.',
    story: `${spokenName(back.title)} returned here after ${plural(back.gap, 'day')} away. The coroner has asked for the paperwork back.`,
  });

  const impact = [...extinctions].sort((a, b) => b.victims.length - a.victims.length)[0];
  add(impact ? {
    id: 'meteorite', title: 'The Meteorite', day: impact.endDay,
    clue: 'Something fell from the sky, and a whole era of exercises went quiet.',
    story: `This is what hit the old program. ${impact.victims.length} exercises were lost within four weeks. It still smells faintly of a new spreadsheet.`,
  } : null);

  return relics;
}

/** Sleeps in the bedrock until every other rare find is out of the ground. */
export function findFinale(history: History, relics: Relic[], firstDay: number, lastDay: number): Relic | null {
  if (relics.length < 3) return null;
  return {
    id: 'missing-link', title: 'The Missing Link', day: firstDay,
    clue: 'The ground shook. Something is awake, down where it all began.',
    story: `Found beneath the very first workout: the creature that connects ${formatDay(firstDay)} to ${formatDay(lastDay)}, ${plural(history.workouts.length, 'workout')} apart. It seems happy to be out. Check the surface.`,
  };
}
