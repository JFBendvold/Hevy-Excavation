export type Family = 'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core' | 'cardio' | 'other';

export interface Species {
  id: string;
  title: string;
  muscle: string;
  equipment: string;
  family: Family;
  /** Day numbers (UTC) of each session, oldest first, one per day. */
  days: number[];
  sets: number;
  reps: number;
  /** Total kg moved, when the exercise has weight. */
  volumeKg: number;
  bestKg: number | null;
  bestReps: number | null;
  /** Best estimated 1RM (or reps, for unweighted work) per session, oldest first. */
  scores: (number | null)[];
  scoreKind: 'e1rm' | 'reps' | null;
  lastSessionHadFailure: boolean;
}

export type Cause =
  | 'barely' | 'extinction' | 'glory' | 'replaced' | 'plateau' | 'failure' | 'quiet' | 'neglect';

export interface Obituary {
  latin: string;
  dates: string;
  body: string;
  survivedBy: string | null;
  epitaph: string;
}

export interface Fossil {
  id: string;
  species: Species;
  diedDay: number;
  bornDay: number;
  cause: Cause;
  replacedBy: string | null;
  /** Longest comeback gap in days, if it returned from the dead before finally dying. */
  lazarusGap: number | null;
  obituary: Obituary;
}

export interface Gem {
  id: string;
  title: string;
  family: Family;
  day: number;
  kind: 'e1rm' | 'reps';
  value: number;
  previous: number;
}

/** A hidden, one-of-a-kind find. */
export interface Relic {
  id: string;
  title: string;
  day: number;
  /** Shown while it is still missing. Never names the date. */
  clue: string;
  story: string;
}

export interface Extinction {
  startDay: number;
  endDay: number;
  victims: string[];
}

export interface Living {
  id: string;
  title: string;
  family: Family;
  sessions: number;
  lazarusGap: number | null;
}

export interface TrainingLayer {
  kind: 'training';
  label: string;
  startDay: number;
  endDay: number;
  workouts: number;
  sets: number;
  /** The family trained more than usual in this period, not simply the most. */
  family: Family;
  fossils: Fossil[];
  gems: Gem[];
  relics: Relic[];
  extinction: Extinction | null;
}

export interface BreakLayer {
  kind: 'break';
  label: string;
  startDay: number;
  endDay: number;
  days: number;
}

export type Layer = TrainingLayer | BreakLayer;

export interface Site {
  source: 'demo' | 'hevy';
  unit: 'kg' | 'lbs';
  /** Newest first: the order you meet them when digging. */
  layers: Layer[];
  fossils: Fossil[];
  gems: Gem[];
  relics: Relic[];
  finale: Relic | null;
  living: Living[];
  extinctions: Extinction[];
  workouts: number;
  first: { day: number; title: string; exercises: string[] } | null;
  last: { day: number } | null;
}
