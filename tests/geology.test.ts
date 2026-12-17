import { allEpitaphs, epitaphWriter } from '../src/lib/geology/epitaphs';
import type { Family } from '../src/lib/geology/types';
import { describe, expect, it } from 'vitest';
import { demoHistory } from '../src/data/demo';
import { excavate } from '../src/lib/geology/layers';
import type { History, SetEntry, Workout } from '../src/lib/hevy/types';

const DAY = 86_400_000;
const T0 = Date.parse('2025-01-01T17:00:00Z');
const set = (kg: number | null, reps: number | null, type = 'normal'): SetEntry => ({ type, kg, reps, meters: null, seconds: null });

/** exercises: id -> list of day offsets, or [offset, kg] pairs */
function history(plan: Record<string, (number | [number, number])[]>, muscles: Record<string, string> = {}): History {
  const byDay = new Map<number, Workout>();
  for (const [id, days] of Object.entries(plan)) {
    for (const d of days) {
      const [off, kg] = Array.isArray(d) ? d : [d, 50];
      const at = new Date(T0 + off * DAY).toISOString();
      if (!byDay.has(off)) byDay.set(off, { id: `w${off}`, title: 'Workout', start: at, end: at, exercises: [] });
      byDay.get(off)!.exercises.push({ id, title: id, sets: [set(kg, 5)] });
    }
  }
  return {
    source: 'hevy', unit: 'kg', workouts: [...byDay.values()],
    templates: Object.keys(plan).map((id) => ({ id, title: id, muscle: muscles[id] ?? 'chest', equipment: 'barbell' })),
  };
}
const every = (step: number, from: number, to: number) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
const anchor = every(5, 0, 400);

describe('edge cases', () => {
  it('handles an empty history', () => {
    const site = excavate({ source: 'hevy', unit: 'kg', workouts: [], templates: [] });
    expect(site.layers).toEqual([]);
    expect(site.first).toBeNull();
  });
  it('handles a single workout, with nothing dead yet', () => {
    const site = excavate(history({ bench: [0] }));
    expect(site.layers).toHaveLength(1);
    expect(site.fossils).toHaveLength(0);
    expect(site.living.map((l) => l.title)).toEqual(['bench']);
  });
  it('copes with exercises missing from the template list', () => {
    const h = history({ mystery: [0] });
    h.templates = [];
    expect(excavate(h).living[0].family).toBe('other');
  });
});

describe('death', () => {
  it('needs more than 90 days of absence', () => {
    expect(excavate(history({ anchor, row: every(5, 0, 310) })).fossils).toHaveLength(0);
    expect(excavate(history({ anchor, row: every(5, 0, 305) })).fossils.map((f) => f.id)).toEqual(['row']);
  });
  it('gives rare exercises longer, based on their own rhythm', () => {
    // Every 40 days: 4 x 40 = 160 days of grace.
    expect(excavate(history({ anchor, rare: every(40, 0, 240) })).fossils).toHaveLength(0);
    expect(excavate(history({ anchor, rare: every(40, 0, 200) })).fossils).toHaveLength(1);
  });
  it('marks one or two sessions as barely lived', () => {
    const [f] = excavate(history({ anchor, burpee: [50, 57] })).fossils;
    expect(f.cause).toBe('barely');
  });
  it('is measured from the latest workout, not from today', () => {
    expect(excavate(history({ bench: [0, 5, 10] })).fossils).toHaveLength(0);
  });
});

describe('afterlife', () => {
  it('spots a Lazarus species that is alive again', () => {
    const site = excavate(history({ anchor, dead: [...every(5, 0, 100), ...every(5, 300, 400)] }));
    expect(site.fossils).toHaveLength(0);
    expect(site.living.find((l) => l.id === 'dead')!.lazarusGap).toBe(200);
  });
  it('names the replacement, preferring similar names on the same muscle', () => {
    const site = excavate(history({
      anchor,
      'bench press barbell': every(5, 0, 200),
      'bench press dumbbell': every(5, 215, 400),
      'cable fly': every(5, 205, 400),
      squat: every(5, 201, 400),
    }, { anchor: 'lats', squat: 'quadriceps' }));
    expect(site.fossils[0].replacedBy).toBe('bench press dumbbell');
    expect(site.fossils[0].cause).toBe('replaced');
  });
});

describe('events', () => {
  it('finds a mass extinction at four deaths within four weeks, not at three', () => {
    const doomed = { a: every(5, 0, 100), b: every(5, 0, 105), c: every(5, 0, 110) };
    expect(excavate(history({ anchor, ...doomed })).extinctions).toHaveLength(0);
    const site = excavate(history({ anchor, ...doomed, d: every(5, 0, 115) }));
    expect(site.extinctions).toHaveLength(1);
    expect(site.extinctions[0].victims.sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(site.layers.filter((l) => l.kind === 'training' && l.extinction)).toHaveLength(1);
  });
  it('turns 21 days without a workout into a break, but not 20', () => {
    const breaks = (gap: number) => excavate(history({ x: [0, 5, 5 + gap] })).layers.filter((l) => l.kind === 'break');
    expect(breaks(20)).toHaveLength(0);
    expect(breaks(21)).toHaveLength(1);
  });
  it('ignores early records, then counts new bests', () => {
    const site = excavate(history({ x: [[0, 50], [3, 60], [6, 70], [9, 80], [12, 75]] }));
    expect(site.gems).toHaveLength(1);
    expect(site.gems[0].value).toBeGreaterThan(site.gems[0].previous);
  });
});

describe('epitaphs', () => {
  const s = (id: string, title = 'Mystery Move', family: Family = 'other') => ({ id, title, family });
  it('never repeats one while unused ones are left', () => {
    const write = epitaphWriter();
    const quotes = Array.from({ length: 24 }, (_, i) => write(s(`x${i}`), 'barely'));
    expect(new Set(quotes).size).toBe(24);
    for (let i = 0; i < 200; i++) expect(write(s(`y${i}`), 'barely')).toBeTruthy();
  });
  it('gives the demo site a different one on every grave, the same on every visit', () => {
    const quotes = () => excavate(demoHistory()).fossils.map((f) => f.obituary.epitaph);
    expect(new Set(quotes()).size).toBe(quotes().length);
    expect(quotes()).toEqual(quotes());
  });
  it('makes jokes that fit the exercise', () => {
    const says = (title: string) => new Set(Array.from({ length: 60 }, (_, i) => epitaphWriter()(s(`z${i}`, title), 'neglect')));
    expect(says('Deadlift (Barbell)')).toContain('It was in the name the whole time.');
    expect(says('Seated Leg Curl (Machine)')).not.toContain('Curled up and died.');
    expect(says('Triceps Rope Pushdown')).toContain('It was let down gently.');
    expect(says('Bench Dip')).toContain('It took a dip. It did not resurface.');
  });
  it('keeps them short, with no doubles in a list', () => {
    for (const list of allEpitaphs()) {
      expect(new Set(list).size).toBe(list.length);
      for (const q of list) expect(q.length).toBeLessThanOrEqual(60);
    }
  });
});

describe('rare finds', () => {
  const site = excavate(demoHistory());
  it('buries each one exactly once, in the layer where it happened', () => {
    const placed = site.layers.flatMap((l) => (l.kind === 'training' ? l.relics.map((r) => r.id) : []));
    expect(placed.sort()).toEqual(site.relics.map((r) => r.id).sort());
    expect(new Set(placed).size).toBe(placed.length);
  });
  it('gives clues that do not give away the date', () => {
    for (const r of site.relics) expect(r.clue).not.toMatch(/\d|January|February|March|April|June|July|August|September|October|November|December/);
  });
  it('finds the true extremes', () => {
    const site = excavate(history({ anchor, dead: [...every(5, 0, 100), ...every(5, 300, 400)], heavy: [[200, 180]] }));
    const get = (id: string) => site.relics.find((r) => r.id === id);
    expect(get('bonebell')!.story).toContain('180 kg');
    expect(get('phoenix')!.story).toContain('200 days');
    expect(get('coelacanth')!.story).toContain('anchor');
    expect(get('ammonite')!.story).toContain('50');
    expect(get('meteorite')).toBeUndefined();
  });
  it('ignores a timer left running', () => {
    const h = history({ anchor });
    h.workouts[3].end = new Date(Date.parse(h.workouts[3].start) + 14 * 3_600_000).toISOString();
    h.workouts[5].end = new Date(Date.parse(h.workouts[5].start) + 95 * 60_000).toISOString();
    expect(excavate(h).relics.find((r) => r.id === 'amber')!.story).toContain('1 h 35 min');
  });
  it('hides nothing in a very short history', () => {
    const site = excavate(history({ x: [0, 3, 6] }));
    expect(site.relics).toEqual([]);
    expect(site.finale).toBeNull();
  });
});

describe('layers', () => {
  it('runs newest first and places every fossil exactly once', () => {
    const site = excavate(demoHistory());
    const starts = site.layers.map((l) => l.startDay);
    expect(starts).toEqual([...starts].sort((a, b) => b - a));
    const placed = site.layers.flatMap((l) => (l.kind === 'training' ? l.fossils.map((f) => f.id) : []));
    expect(placed.sort()).toEqual(site.fossils.map((f) => f.id).sort());
  });
  it('switches to quarters for long histories', () => {
    const site = excavate(history({ x: every(7, 0, 1600) }));
    expect(site.layers[0].label).toMatch(/^Q\d \d{4}$/);
  });
});

describe('demo', () => {
  it('shows off every feature, and is the same every time', () => {
    const site = excavate(demoHistory());
    expect(excavate(demoHistory())).toEqual(site);
    expect(new Set(site.fossils.map((f) => f.cause)).size).toBeGreaterThanOrEqual(6);
    expect(site.extinctions.length).toBeGreaterThanOrEqual(2);
    expect(site.layers.some((l) => l.kind === 'break')).toBe(true);
    expect(site.living.some((l) => l.lazarusGap)).toBe(true);
    expect(site.gems.length).toBeGreaterThan(10);
    expect(site.relics).toHaveLength(9);
    expect(site.finale).not.toBeNull();
    expect(new Set(site.fossils.map((f) => f.species.family)).size).toBe(8);
  });
});
