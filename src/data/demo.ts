import type { History, SetEntry, Template, Workout } from '../lib/hevy/types';
import { rng } from '../lib/geology/util';

/**
 * A fictional lifter's three years of training. Fixed dates and a fixed seed, so the demo is
 * identical for everyone. It is written to contain every feature the dig can show.
 */
type Day = 'push' | 'pull' | 'legs';
interface Plan {
  id: string; title: string; muscle: string; equipment: string; day: Day;
  /** Inclusive date ranges when it was on the program. */
  when: [string, string][];
  kg?: number; gainPerMonth?: number; reps?: number; sets?: number; minutes?: number;
  /** Chance of being done on a matching day. */
  odds?: number;
  /** Exact dates instead of a schedule. */
  only?: string[];
  failure?: boolean;
}

const NOW = '2026-12-12';
const PLANS: Plan[] = [
  // Era 1: the friendly machines. All wiped out when the first real program arrived.
  { id: 'd-chestpress', title: 'Chest Press (Machine)', muscle: 'chest', equipment: 'machine', day: 'push', when: [['2024-01-08', '2024-06-24']], kg: 30, gainPerMonth: 3, reps: 12 },
  { id: 'd-shpress-m', title: 'Shoulder Press (Machine)', muscle: 'shoulders', equipment: 'machine', day: 'push', when: [['2024-01-08', '2024-06-21']], kg: 20, gainPerMonth: 2, reps: 12 },
  { id: 'd-legpress', title: 'Leg Press (Machine)', muscle: 'quadriceps', equipment: 'machine', day: 'legs', when: [['2024-01-08', '2024-06-26'], ['2025-03-10', NOW]], kg: 80, gainPerMonth: 6, reps: 12 },
  { id: 'd-legext', title: 'Leg Extension (Machine)', muscle: 'quadriceps', equipment: 'machine', day: 'legs', when: [['2024-01-08', '2024-06-26']], kg: 30, gainPerMonth: 2, reps: 12 },
  { id: 'd-row-m', title: 'Seated Row (Machine)', muscle: 'upper_back', equipment: 'machine', day: 'pull', when: [['2024-01-08', '2024-06-28']], kg: 35, gainPerMonth: 3, reps: 12 },
  { id: 'd-curl-m', title: 'Preacher Curl (Machine)', muscle: 'biceps', equipment: 'machine', day: 'pull', when: [['2024-01-08', '2024-06-28']], kg: 15, gainPerMonth: 1, reps: 12 },
  { id: 'd-crunch', title: 'Crunch (Machine)', muscle: 'abdominals', equipment: 'machine', day: 'pull', when: [['2024-01-08', '2024-06-20']], kg: 25, gainPerMonth: 2, reps: 12 },
  { id: 'd-treadmill', title: 'Treadmill', muscle: 'cardio', equipment: 'machine', day: 'legs', when: [['2024-01-08', '2024-04-12']], minutes: 20, sets: 1 },

  // Era 2: the barbell years.
  { id: 'd-bench', title: 'Bench Press (Barbell)', muscle: 'chest', equipment: 'barbell', day: 'push', when: [['2024-07-01', '2025-09-12']], kg: 50, gainPerMonth: 2.4, reps: 8, sets: 4 },
  { id: 'd-squat', title: 'Squat (Barbell)', muscle: 'quadriceps', equipment: 'barbell', day: 'legs', when: [['2024-07-01', NOW]], kg: 60, gainPerMonth: 2.6, reps: 6, sets: 4 },
  { id: 'd-deadlift', title: 'Deadlift (Barbell)', muscle: 'glutes', equipment: 'barbell', day: 'pull', when: [['2024-07-01', '2025-02-21'], ['2025-10-01', NOW]], kg: 80, gainPerMonth: 3.2, reps: 5 },
  { id: 'd-ohp', title: 'Overhead Press (Barbell)', muscle: 'shoulders', equipment: 'barbell', day: 'push', when: [['2024-07-01', '2026-01-16']], kg: 30, gainPerMonth: 0.9, reps: 8 },
  { id: 'd-bbrow', title: 'Bent Over Row (Barbell)', muscle: 'upper_back', equipment: 'barbell', day: 'pull', when: [['2024-07-01', '2026-01-14']], kg: 45, gainPerMonth: 1.8, reps: 8 },
  { id: 'd-rdl', title: 'Romanian Deadlift (Barbell)', muscle: 'hamstrings', equipment: 'barbell', day: 'legs', when: [['2024-08-12', '2026-01-19']], kg: 50, gainPerMonth: 2.2, reps: 10 },
  { id: 'd-shrug', title: 'Shrug (Barbell)', muscle: 'traps', equipment: 'barbell', day: 'pull', when: [['2025-03-10', '2026-01-21']], kg: 60, gainPerMonth: 0.5, reps: 12 },
  { id: 'd-skull', title: 'Skullcrusher (Barbell)', muscle: 'triceps', equipment: 'barbell', day: 'push', when: [['2024-08-12', '2025-05-09']], kg: 20, gainPerMonth: 0, reps: 10 },
  { id: 'd-pullup', title: 'Pull Up', muscle: 'lats', equipment: 'none', day: 'pull', when: [['2024-09-02', NOW]], reps: 4, gainPerMonth: 0.35 },
  { id: 'd-dip', title: 'Triceps Dip', muscle: 'triceps', equipment: 'none', day: 'push', when: [['2025-05-12', '2026-01-12']], reps: 7, gainPerMonth: 0.5 },
  { id: 'd-hangleg', title: 'Hanging Leg Raise', muscle: 'abdominals', equipment: 'none', day: 'pull', when: [['2024-08-12', '2025-03-21']], reps: 8, gainPerMonth: 0.4 },
  { id: 'd-plank', title: 'Plank', muscle: 'abdominals', equipment: 'none', day: 'legs', when: [['2024-10-07', '2025-01-31']], minutes: 1 },

  // Brave experiments.
  { id: 'd-bss', title: 'Bulgarian Split Squat', muscle: 'quadriceps', equipment: 'dumbbell', day: 'legs', when: [], only: ['2025-03-03', '2025-03-17'], kg: 14, reps: 10 },
  { id: 'd-burpee', title: 'Burpee', muscle: 'full_body', equipment: 'none', day: 'legs', when: [], only: ['2024-05-15'], reps: 10 },
  { id: 'd-zercher', title: 'Zercher Squat (Barbell)', muscle: 'quadriceps', equipment: 'barbell', day: 'legs', when: [], only: ['2025-08-06'], kg: 50, reps: 6 },
  { id: 'd-stairs', title: 'Stair Machine', muscle: 'cardio', equipment: 'machine', day: 'legs', when: [], only: ['2026-02-04', '2026-02-11'], minutes: 12, sets: 1 },
  { id: 'd-farmer', title: "Farmer's Walk", muscle: 'forearms', equipment: 'dumbbell', day: 'pull', when: [['2025-11-03', '2025-12-05']], kg: 30, reps: 1, failure: true },
  { id: 'd-sandbag', title: 'Sandbag Carry', muscle: 'full_body', equipment: 'other', day: 'legs', when: [], only: ['2025-06-18'], kg: 40, reps: 2 },

  // Era 3: dumbbells and cables.
  { id: 'd-dbbench', title: 'Bench Press (Dumbbell)', muscle: 'chest', equipment: 'dumbbell', day: 'push', when: [['2025-09-15', NOW]], kg: 26, gainPerMonth: 0.8, reps: 9, sets: 4 },
  { id: 'd-lateral', title: 'Lateral Raise (Dumbbell)', muscle: 'shoulders', equipment: 'dumbbell', day: 'push', when: [['2024-08-12', NOW]], kg: 6, gainPerMonth: 0.3, reps: 12 },
  { id: 'd-pushdown', title: 'Triceps Pushdown', muscle: 'triceps', equipment: 'machine', day: 'push', when: [['2026-01-20', NOW]], kg: 22, gainPerMonth: 1, reps: 12 },
  { id: 'd-cablerow', title: 'Seated Cable Row', muscle: 'upper_back', equipment: 'machine', day: 'pull', when: [['2026-01-21', NOW]], kg: 50, gainPerMonth: 1.6, reps: 10 },
  { id: 'd-dbpress', title: 'Shoulder Press (Dumbbell)', muscle: 'shoulders', equipment: 'dumbbell', day: 'push', when: [['2026-01-20', NOW]], kg: 18, gainPerMonth: 0.6, reps: 10 },
  { id: 'd-hammer', title: 'Hammer Curl (Dumbbell)', muscle: 'biceps', equipment: 'dumbbell', day: 'pull', when: [['2024-08-12', '2026-05-22']], kg: 10, gainPerMonth: 0.4, reps: 10 },
  { id: 'd-facepull', title: 'Face Pull', muscle: 'shoulders', equipment: 'machine', day: 'pull', when: [['2026-01-21', '2026-07-03']], kg: 15, gainPerMonth: 0.6, reps: 12 },
  { id: 'd-legcurl', title: 'Seated Leg Curl (Machine)', muscle: 'hamstrings', equipment: 'machine', day: 'legs', when: [['2026-01-22', NOW]], kg: 35, gainPerMonth: 1.2, reps: 11 },
  { id: 'd-calf', title: 'Standing Calf Raise (Machine)', muscle: 'calves', equipment: 'machine', day: 'legs', when: [['2025-03-10', '2025-07-04']], kg: 50, gainPerMonth: 0, reps: 12 },
];

/** No gym on these dates. */
const AWAY: [string, string][] = [['2024-07-20', '2024-08-11'], ['2025-12-07', '2026-01-08'], ['2026-08-01', '2026-08-25']];
const NAMES: Record<Day, string> = { push: 'Push Day', pull: 'Pull Day', legs: 'Leg Day' };

const inside = (date: string, ranges: [string, string][]) => ranges.some(([a, b]) => date >= a && date <= b);

export function demoHistory(): History {
  const random = rng('hevy-excavation-demo');
  const workouts: Workout[] = [];
  const order: Day[] = ['push', 'pull', 'legs'];
  const start = Date.parse('2024-01-08T00:00:00Z');

  for (let t = start; ; t += 86_400_000) {
    const date = new Date(t).toISOString().slice(0, 10);
    if (date > NOW) break;
    const weekday = new Date(t).getUTCDay();
    const forced = PLANS.filter((p) => p.only?.includes(date));
    if (inside(date, AWAY)) continue;
    // Monday, Wednesday, Friday, with the odd Saturday and the odd miss.
    const scheduled = [1, 3, 5].includes(weekday) ? random() > 0.1 : weekday === 6 && random() > 0.8;
    if (!scheduled && !forced.length) continue;

    const day: Day = forced[0]?.day ?? order[workouts.length % 3];
    const firstEra = date < '2024-07-01';
    const plans = PLANS.filter((p) =>
      p.only ? p.only.includes(date)
        // The first program was full body, so every exercise is fair game.
        : (firstEra || p.day === day) && inside(date, p.when) && random() < (p.odds ?? (firstEra ? 0.75 : 0.95)));
    if (!plans.length) continue;

    const at = (minutes: number) => new Date(t + (17 * 60 + minutes) * 60_000).toISOString();
    workouts.push({
      id: `demo-${date}`,
      title: firstEra ? 'Full Body' : NAMES[day],
      start: at(Math.floor(random() * 60)),
      end: at(70 + Math.floor(random() * 40)),
      exercises: plans.map((p) => ({ id: p.id, title: p.title, sets: makeSets(p, date, random) })),
    });
  }

  // Two days worth digging for.
  const on = (id: string, after: string) => workouts.find((w) => w.start > after && w.exercises.some((e) => e.id === id));
  on('d-calf', '2025-05-20')?.exercises.find((e) => e.id === 'd-calf')?.sets.push({ type: 'dropset', kg: 20, reps: 42, meters: null, seconds: null });
  for (const e of on('d-facepull', '2026-05-10')?.exercises ?? []) e.sets.push(...structuredClone(e.sets));

  const templates: Template[] = PLANS.map(({ id, title, muscle, equipment }) => ({ id, title, muscle, equipment }));
  return { source: 'demo', unit: 'kg', workouts, templates };
}

function makeSets(p: Plan, date: string, random: () => number): SetEntry[] {
  const born = p.only?.[0] ?? p.when[0][0];
  const months = (Date.parse(date) - Date.parse(born)) / (86_400_000 * 30.4);
  const gain = (p.gainPerMonth ?? 0) * months * (1 - Math.min(0.4, months / 70));
  return Array.from({ length: p.sets ?? 3 }, (_, i): SetEntry => {
    const last = i === (p.sets ?? 3) - 1;
    const wobble = Math.round((random() - 0.5) * 2);
    const reps = p.reps === undefined ? null
      : Math.max(1, Math.round(p.kg === undefined ? p.reps + gain + wobble - i : p.reps + wobble - (last ? 1 : 0)));
    return {
      type: p.failure && last ? 'failure' : 'normal',
      kg: p.kg === undefined ? null : Math.round((p.kg + gain) / 2.5) * 2.5 || p.kg,
      reps,
      meters: null,
      seconds: p.minutes ? Math.round(p.minutes * 60 * (0.8 + random() * 0.4)) : null,
    };
  });
}
