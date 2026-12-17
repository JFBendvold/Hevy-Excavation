import type { Family } from './types';

const DAY = 86_400_000;

export const toDay = (iso: string) => Math.floor(Date.parse(iso) / DAY);
export const dayToDate = (day: number) => new Date(day * DAY);

const fmt = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...opts });
const full = fmt({ month: 'long', day: 'numeric', year: 'numeric' });
const month = fmt({ month: 'long', year: 'numeric' });
export const formatDay = (day: number) => full.format(dayToDate(day));
export const formatMonth = (day: number) => month.format(dayToDate(day));

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Small deterministic generator, so the same history always gives the same site. */
export function rng(seed: number | string) {
  let a = typeof seed === 'string' ? hash(seed) : seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FAMILIES: Record<string, Family> = {
  chest: 'chest',
  lats: 'back', upper_back: 'back', lower_back: 'back', traps: 'back',
  quadriceps: 'legs', hamstrings: 'legs', calves: 'legs', glutes: 'legs', abductors: 'legs', adductors: 'legs',
  shoulders: 'shoulders', neck: 'shoulders',
  biceps: 'arms', triceps: 'arms', forearms: 'arms',
  abdominals: 'core',
  cardio: 'cardio',
};
export const familyOf = (muscle: string): Family => FAMILIES[muscle] ?? 'other';

export function formatWeight(kg: number, unit: 'kg' | 'lbs'): string {
  const v = unit === 'lbs' ? kg * 2.2046226 : kg;
  const rounded = v >= 1000 ? Math.round(v) : Math.round(v * 2) / 2;
  return `${rounded.toLocaleString('en-US')} ${unit}`;
}

const split = (title: string) => /^(.*?)\s*\(([^)]+)\)\s*$/.exec(title);

/**
 * "Bench Press (Barbell)" reads badly mid-sentence. Returns "Bench Press", or "Barbell Bench Press"
 * when `other` would otherwise end up with the same name.
 */
export function spokenName(title: string, other?: string | null): string {
  const m = split(title);
  if (!m) return title;
  const base = (t: string) => split(t)?.[1] ?? t;
  return other && base(other) === m[1] ? `${m[2]} ${m[1]}` : m[1];
}

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
