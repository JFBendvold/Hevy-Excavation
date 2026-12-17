import type { History } from '../hevy/types';
import { findBreaks, findGems, topGems } from './events';
import { causeOfDeath, collectSpecies, findExtinctions, findReplacement, isDead, lazarusGap } from './fossils';
import { epitaphWriter } from './epitaphs';
import { writeObituary } from './obituary';
import { findFinale, findRelics } from './relics';
import type { Family, Fossil, Layer, Living, Site, TrainingLayer } from './types';
import { dayToDate, familyOf, formatMonth, toDay } from './util';

const QUARTERLY_AFTER_DAYS = 4 * 365.25;

/** The whole pipeline: a Hevy history in, a dig site out. */
export function excavate(history: History): Site {
  const workouts = [...history.workouts].sort((a, b) => a.start.localeCompare(b.start));
  const site: Site = {
    source: history.source, unit: history.unit, layers: [], fossils: [], gems: [], relics: [], finale: null, living: [],
    extinctions: [], workouts: workouts.length, first: null, last: null,
  };
  if (!workouts.length) return site;

  const days = workouts.map((w) => toDay(w.start));
  const firstDay = days[0];
  const lastDay = days.at(-1)!;
  const species = collectSpecies(history);
  const breaks = findBreaks(days);
  // Oldest death first, so old obituaries keep their text when new ones are added.
  const dead = species.filter((s) => isDead(s, lastDay)).sort((a, b) => a.days.at(-1)! - b.days.at(-1)! || a.id.localeCompare(b.id));
  const turns = new Map<string, number>();
  const alive = species.filter((s) => !isDead(s, lastDay));
  site.extinctions = findExtinctions(dead);

  const epitaph = epitaphWriter();
  for (const s of dead) {
    const extinction = site.extinctions.find((e) => e.victims.includes(s.id));
    const heir = findReplacement(s, species);
    const cause = causeOfDeath(s, {
      extinct: !!extinction, replaced: !!heir, breakStarts: breaks.map((b) => b.startDay),
    });
    const died = s.days.at(-1)!;
    const mourners = species
      .filter((o) => o.id !== s.id && o.family === s.family && o.days[0] <= died && o.days.at(-1)! > died && o.days.length > 2)
      .sort((a, b) => b.days.length - a.days.length)
      .map((o) => o.title);
    const gap = lazarusGap(s.days);
    const turn = turns.get(cause) ?? 0;
    turns.set(cause, turn + 1);
    site.fossils.push({
      id: s.id, species: s, bornDay: s.days[0], diedDay: died, cause,
      replacedBy: heir?.title ?? null, lazarusGap: gap,
      obituary: writeObituary(s, cause, {
        turn, unit: history.unit, heir: heir?.title ?? null,
        others: extinction ? extinction.victims.length - 1 : 0, lazarusGap: gap, mourners, epitaph: epitaph(s, cause),
      }),
    });
  }
  site.fossils.sort((a, b) => b.diedDay - a.diedDay || a.id.localeCompare(b.id));

  site.living = alive
    .map((s): Living => ({ id: s.id, title: s.title, family: s.family, sessions: s.days.length, lazarusGap: lazarusGap(s.days) }))
    .sort((a, b) => b.sessions - a.sessions);

  site.layers = buildLayers(history, workouts.map((w, i) => ({ w, day: days[i] })), site.fossils, breaks, lastDay - firstDay);

  const gems = findGems(species);
  site.relics = findRelics(history, species, alive, site.extinctions);
  site.finale = findFinale(history, site.relics, firstDay, lastDay);
  for (const layer of site.layers) {
    if (layer.kind !== 'training') continue;
    layer.gems = topGems(gems.filter((g) => g.day >= layer.startDay && g.day <= layer.endDay));
    site.gems.push(...layer.gems);
    layer.relics = site.relics.filter((r) => r.day >= layer.startDay && r.day <= layer.endDay);
    layer.extinction = site.extinctions.find((e) => e.endDay >= layer.startDay && e.endDay <= layer.endDay) ?? null;
  }

  site.first = { day: firstDay, title: workouts[0].title, exercises: workouts[0].exercises.map((e) => e.title) };
  site.last = { day: lastDay };
  return site;
}

function buildLayers(
  history: History,
  entries: { w: History['workouts'][number]; day: number }[],
  fossils: Fossil[],
  breaks: ReturnType<typeof findBreaks>,
  span: number,
): Layer[] {
  const quarterly = span > QUARTERLY_AFTER_DAYS;
  const muscles = new Map(history.templates.map((t) => [t.id, t.muscle]));
  const breakAt = new Map(breaks.map((b) => [b.endDay, b]));
  const bucket = (day: number) => {
    const d = dayToDate(day);
    return d.getUTCFullYear() * 12 + (quarterly ? Math.floor(d.getUTCMonth() / 3) * 3 : d.getUTCMonth());
  };
  const label = (day: number) => {
    if (!quarterly) return formatMonth(day);
    const d = dayToDate(day);
    return `Q${Math.floor(d.getUTCMonth() / 3) + 1} ${d.getUTCFullYear()}`;
  };

  // Most people train some families far more than others, so "most sets" would colour every layer the
  // same. Colour by what got more attention than usual instead.
  const overall = new Map<Family, number>();
  let total = 0;
  for (const { w } of entries) for (const ex of w.exercises) {
    const family = familyOf(muscles.get(ex.id) ?? 'other');
    overall.set(family, (overall.get(family) ?? 0) + ex.sets.length);
    total += ex.sets.length;
  }
  const standout = (sets: number): Family => [...counts]
    .filter(([, n]) => n / sets >= 0.12)
    .map(([family, n]) => [family, n / sets / (overall.get(family)! / total)] as const)
    .sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'other';

  const layers: Layer[] = [];
  let current: TrainingLayer | null = null;
  let counts = new Map<Family, number>();
  const close = () => {
    if (!current) return;
    current.family = standout(current.sets);
    current = null;
    counts = new Map();
  };

  let previousDay = -Infinity;
  for (const { w, day } of entries) {
    const gap = day !== previousDay ? breakAt.get(day) : undefined;
    if (gap) {
      close();
      layers.push({ kind: 'break', label: `${gap.days} quiet days`, startDay: gap.startDay, endDay: gap.endDay, days: gap.days });
    }
    if (current && bucket((current as TrainingLayer).startDay) !== bucket(day)) close();
    if (!current) {
      current = {
        kind: 'training', label: label(day), startDay: day, endDay: day, workouts: 0, sets: 0,
        family: 'other', fossils: [], gems: [], relics: [], extinction: null,
      };
      layers.push(current);
    }
    current.endDay = day;
    current.workouts++;
    for (const ex of w.exercises) {
      const family = familyOf(muscles.get(ex.id) ?? 'other');
      current.sets += ex.sets.length;
      counts.set(family, (counts.get(family) ?? 0) + ex.sets.length);
    }
    previousDay = day;
  }
  close();

  for (const layer of layers) {
    if (layer.kind === 'training') {
      layer.fossils = fossils.filter((f) => f.diedDay >= layer.startDay && f.diedDay <= layer.endDay);
    }
  }
  return layers.reverse();
}
