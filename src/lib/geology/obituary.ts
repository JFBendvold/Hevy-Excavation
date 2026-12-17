import type { Cause, Obituary, Species } from './types';
import { formatDay, formatWeight, hash, plural, spokenName } from './util';

const GENUS: Record<string, string> = {
  chest: 'Pectoralodon', lats: 'Latissaurus', upper_back: 'Rhomboraptor', lower_back: 'Lumbarosaurus',
  traps: 'Trapezodactyl', quadriceps: 'Quadriceratops', hamstrings: 'Hamstringodon', calves: 'Calvisaurus',
  glutes: 'Glutosaurus', abductors: 'Abductoraptor', adductors: 'Adductoraptor', shoulders: 'Deltadactyl',
  neck: 'Brachioneckus', biceps: 'Bicepsaurus', triceps: 'Triceptops', forearms: 'Gripodon',
  abdominals: 'Trilosixpackus', cardio: 'Cardionite', full_body: 'Everythingosaurus', other: 'Mysteriosaurus',
};
const SPECIES: Record<string, string> = {
  barbell: 'ferrus', dumbbell: 'dumbbellii', kettlebell: 'kettlebelli', machine: 'machinalis', plate: 'discus',
  resistance_band: 'elasticus', suspension: 'pendulus', none: 'corporis', other: 'incertus',
};
export const latinName = (s: Pick<Species, 'muscle' | 'equipment'>) =>
  `${GENUS[s.muscle] ?? GENUS.other} ${SPECIES[s.equipment] ?? SPECIES.other}`;

interface Facts {
  name: string;
  sessions: string;
  sets: string;
  best: string | null;
  volume: string | null;
  age: string;
  heir: string | null;
  others: number;
}

type Line = (f: Facts) => string;

/** The joke is always on the exercise, never on the person who did it. */
const CAUSES: Record<Cause, Line[]> = {
  barely: [
    (f) => `${f.name} passed away after ${f.sessions}. Friends describe it as "a lot, actually".`,
    (f) => `${f.name} was with us for ${f.sessions}. It made an impression, mostly on the following two days.`,
    (f) => `After ${f.sessions}, ${f.name} was gone. Doctors say it was never really going to work out.`,
    (f) => `${f.name} lived fast and died after ${f.sessions}. Nobody asked for another.`,
  ],
  extinction: [
    (f) => `${f.name} was lost in a mass extinction that also took ${plural(f.others, 'other exercise')}. Witnesses report a new program in the sky.`,
    (f) => `After ${f.sessions}, ${f.name} perished alongside ${plural(f.others, 'other')}. Scientists blame a spreadsheet.`,
    (f) => `${f.name} never saw the new routine coming. Neither did the ${plural(f.others, 'other exercise')} found beside it.`,
  ],
  glory: [
    (f) => `${f.name} died doing what it loved: setting a record. It quit at the very top, which is more than most can say.`,
    (f) => `In its final session, ${f.name} hit an all-time best, finished the set, and was never seen again.`,
  ],
  replaced: [
    (f) => `${f.name} is gone after ${f.sessions}. ${f.heir} was seen with the family almost immediately.`,
    (f) => `After ${f.sessions} of loyal service, ${f.name} was replaced by ${f.heir}. Police are not treating the timing as a coincidence.`,
    (f) => `${f.name} evolved into ${f.heir}. Or so ${f.heir} claims.`,
  ],
  plateau: [
    (f) => `${f.name} died peacefully on a plateau, where it had been living for some time. It enjoyed the view.`,
    (f) => `After ${f.sessions}, ${f.name} stopped moving forward, and then stopped moving. The numbers had not changed. They never would.`,
    (f) => `${f.name} reached a comfortable weight, settled down, and never left. It is survived by the same two plates.`,
    (f) => `Cause of death: ${f.name} was waiting for Monday to add weight. It is still waiting.`,
  ],
  failure: [
    (f) => `${f.name} was taken to failure, and took that personally. It never returned.`,
    (f) => `${f.name} went out on a set to failure. The death certificate simply reads "as instructed".`,
  ],
  quiet: [
    (f) => `${f.name} slipped away during a quiet period in the fossil record. When training resumed, its place on the routine was empty.`,
    (f) => `When the gym lights came back on, everyone was there except ${f.name}.`,
  ],
  neglect: [
    (f) => `${f.name} died of natural causes after ${f.sessions}. One week it simply wasn't on the list.`,
    (f) => `Nobody can say exactly when ${f.name} left us. That is the saddest part.`,
    (f) => `${f.name} went out for a rest day and never came back.`,
  ],
};

const LEGACY: Line[] = [
  (f) => f.volume ? `In its lifetime it moved ${f.volume}, all of it back to where it started.` : `It leaves behind ${f.sets}.`,
  (f) => f.best ? `It will be remembered for a top set at ${f.best}.` : `It leaves behind ${f.sets} and no forwarding address.`,
  (f) => `It leaves behind ${f.sets} and a water bottle nobody has claimed.`,
  (f) => `It was ${f.age} old.`,
];

const pick = <T,>(list: T[], seed: number) => list[seed % list.length];

function lifespan(days: number): string {
  if (days < 1) return 'one day';
  if (days < 14) return plural(days + 1, 'day');
  if (days < 60) return plural(Math.round(days / 7), 'week');
  if (days < 700) return plural(Math.round(days / 30.4), 'month');
  return `${(days / 365.25).toFixed(1).replace('.0', '')} years`;
}

export function writeObituary(
  s: Species,
  cause: Cause,
  /** `turn` counts earlier deaths of the same cause, so neighbours never share a joke. */
  opts: { turn: number; unit: 'kg' | 'lbs'; heir: string | null; others: number; lazarusGap: number | null; mourners: string[]; epitaph: string },
): Obituary {
  const born = s.days[0];
  const died = s.days.at(-1)!;
  const facts: Facts = {
    name: spokenName(s.title, opts.heir),
    sessions: plural(s.days.length, 'session'),
    sets: plural(s.sets, 'set'),
    best: s.bestKg ? formatWeight(s.bestKg, opts.unit) : null,
    volume: s.volumeKg ? formatWeight(s.volumeKg, opts.unit) : null,
    age: lifespan(died - born),
    heir: opts.heir && spokenName(opts.heir, s.title),
    others: opts.others,
  };
  const seed = hash(s.id);
  const parts = [pick(CAUSES[cause], opts.turn)(facts)];
  if (opts.lazarusGap) parts.push(`It had already come back from the dead once, after ${lifespan(opts.lazarusGap)} away.`);
  // A lifetime of one or two sessions says it all. Longer lives get a closing line.
  if (cause !== 'barely') parts.push(pick(LEGACY, seed >>> 5)(facts));

  // The replacement already appears in the text when it is the cause.
  const survivors = cause === 'replaced' ? opts.mourners.filter((m) => m !== opts.heir) : opts.mourners;
  return {
    latin: latinName(s),
    dates: born === died ? formatDay(died) : `${formatDay(born)} – ${formatDay(died)}`,
    body: parts.join(' '),
    survivedBy: survivors.length ? survivors.slice(0, 2).map((m) => spokenName(m, s.title)).join(' and ') : null,
    epitaph: opts.epitaph,
  };
}
