import type { Site } from '../lib/geology/types';
import { formatDay, formatWeight, plural } from '../lib/geology/util';

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  // Exercise names are user data, so they are only ever set as text.
  if (text) e.textContent = text;
  if (className) e.className = className;
  return e;
};

/** The whole site as plain text: for screen readers, and for browsers without WebGL. */
export function writeNotes(site: Site, into: HTMLElement) {
  into.replaceChildren();
  if (!site.first) { into.append(el('p', 'There are no workouts to dig through yet.')); return; }
  into.append(el('p', `${plural(site.workouts, 'workout')}, from ${formatDay(site.first.day)} to ${formatDay(site.last!.day)}.`));

  into.append(el('h3', `Still alive (${site.living.length})`));
  const alive = el('ul');
  for (const l of site.living) {
    alive.append(el('li', `${l.title}: ${plural(l.sessions, 'session')}${l.lazarusGap ? `. Lazarus species: it returned after ${l.lazarusGap} days.` : ''}`));
  }
  into.append(alive, el('h3', `Fossils (${site.fossils.length})`));
  for (const f of site.fossils) {
    into.append(el('h4', f.species.title), el('p', f.obituary.dates), el('p', f.obituary.body));
    if (f.obituary.survivedBy) into.append(el('p', `Survived by ${f.obituary.survivedBy}.`));
  }
  const rare = [...site.relics, ...(site.finale ? [site.finale] : [])];
  if (rare.length) into.append(el('h3', `Rare finds (${rare.length})`));
  for (const r of rare) into.append(el('h4', r.title), el('p', formatDay(r.day)), el('p', r.story));
  const list = (title: string, items: string[]) => {
    if (!items.length) return;
    const ul = el('ul');
    items.forEach((i) => ul.append(el('li', i)));
    into.append(el('h3', title), ul);
  };
  const names = new Map(site.fossils.map((f) => [f.id, f.species.title]));
  list('Mass extinctions', site.extinctions.map((e) => `${formatDay(e.endDay)}: ${e.victims.map((v) => names.get(v)).join(', ')}`));
  list('Quiet periods', site.layers.flatMap((l) => (l.kind === 'break' ? [`${l.label}, until ${formatDay(l.endDay)}`] : [])));
  list('PR gems', site.gems.map((g) => `${formatDay(g.day)}: ${g.title}, ${gemValue(g.kind, g.value, site.unit)}`));
}

export const gemValue = (kind: 'e1rm' | 'reps', value: number, unit: 'kg' | 'lbs') =>
  kind === 'e1rm' ? `${formatWeight(value, unit)} estimated 1RM` : plural(value, 'rep');
