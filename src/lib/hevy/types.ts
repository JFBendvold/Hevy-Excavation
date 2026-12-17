/** The only fields the dig needs. Everything else from Hevy is dropped on the server. */
export interface SetEntry {
  type: string;
  kg: number | null;
  reps: number | null;
  meters: number | null;
  seconds: number | null;
}

export interface ExerciseEntry {
  id: string;
  title: string;
  sets: SetEntry[];
}

export interface Workout {
  id: string;
  title: string;
  /** ISO timestamp */
  start: string;
  end: string;
  exercises: ExerciseEntry[];
}

export interface Template {
  id: string;
  title: string;
  muscle: string;
  equipment: string;
}

export interface History {
  source: 'demo' | 'hevy';
  unit: 'kg' | 'lbs';
  workouts: Workout[];
  templates: Template[];
}

/** Part of a history, as the server hands it to the browser. */
export interface Chunk {
  workouts: Workout[];
  /** The page to ask for next, or null when this was the last part. */
  next: number | null;
  pages: number;
  unit?: 'kg' | 'lbs';
  templates?: Template[];
}
