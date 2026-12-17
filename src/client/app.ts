import { demoHistory } from '../data/demo';
import { excavate } from '../lib/geology/layers';
import type { Fossil, Gem, Relic, Site } from '../lib/geology/types';
import { formatDay, formatWeight, plural, spokenName } from '../lib/geology/util';
import { loadHistory } from '../lib/hevy/load';
import type { Chunk, History } from '../lib/hevy/types';
import { HITS } from '../scene/dig';
import type { Placed } from '../scene/layout';
import { FAMILY_NAME, QUIET_ROCK, ROCK } from '../scene/palette';
import { RELIC_HITS } from '../scene/relics';
import { SLIP, WAKE } from '../scene/shaft';
import { World } from '../scene/world';
import { el, gemValue, writeNotes } from './notes';
import { lowerPick, movePick, raisePick, swing } from './pickaxe';
import { setSound, sound } from './sound';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const screen = $('screen'), dig = $('dig'), gauge = $('gauge'), track = $('gauge-track'), needle = $('gauge-needle');
const obituary = $<HTMLDialogElement>('obituary'), notes = $<HTMLDialogElement>('notes'), hunt = $<HTMLDialogElement>('hunt'), connect = $<HTMLDialogElement>('connect');
const motion = matchMedia('(prefers-reduced-motion: reduce)');

let world: World | null = null;
let site: Site;
let dug = new Set<string>();
let taken = new Set<string>();
let found = new Set<string>();
let hinted = new Set<string>();
let gemCount = 0;
/** Every other rare find is out, but the last one has not stirred yet. */
let stir = false;
const buttons = new Map<string, HTMLButtonElement>();
const pageY = new Map<string, number>();

// ---------------------------------------------------------------- progress

const storageKey = () => `hevy-excavation:${site.source}`;
function restore() {
  let saved: Record<string, unknown> = {};
  try { saved = JSON.parse(localStorage.getItem(storageKey()) ?? '{}') ?? {}; } catch { /* private mode, or nonsense */ }
  // Only keep what still exists: new workouts can change what is in the ground.
  const kept = (key: string, items: { id: string }[]) => {
    const ids = new Set(items.map((i) => i.id)), list = saved[key];
    return new Set((Array.isArray(list) ? list : []).filter((id: string) => ids.has(id)));
  };
  const rare = [...site.relics, ...(site.finale ? [site.finale] : [])];
  dug = kept('dug', site.fossils);
  taken = kept('gems', site.gems);
  found = kept('relics', rare);
  hinted = kept('hints', rare);
}
function save() {
  try {
    localStorage.setItem(storageKey(), JSON.stringify({ dug: [...dug], gems: [...taken], relics: [...found], hints: [...hinted] }));
  } catch { /* private mode */ }
}

// ---------------------------------------------------------------- building the page

const QUIET = ['The dust settled.', 'Even mountains take a deload.', 'This is when the rock grows.', 'The ground enjoyed the rest.'];

/**
 * On touch screens the address bar comes and goes while you scroll, and some browsers resize the whole
 * page when it does. So there the height is measured once per width, and the picture reaches far enough
 * down to fill the window when the bar is away.
 */
const touch = matchMedia('(pointer: coarse)').matches;
let lastSize = { w: 0, h: 0, spare: 0 };
function size() {
  const w = document.documentElement.clientWidth;
  if (touch && w === lastSize.w) return lastSize;
  screen.style.height = '';
  const h = screen.clientHeight;
  if (!touch) return { w, h, spare: 0 };
  const device = w > h ? Math.min(window.screen.width, window.screen.height) : Math.max(window.screen.width, window.screen.height);
  const spare = Math.min(260, Math.max(0, device - h));
  screen.style.height = `${h + spare}px`;
  document.documentElement.style.setProperty('--vh', `${h / 100}px`);
  return { w, h, spare };
}

function open(history: History) {
  site = excavate(history);
  restore();
  writeNotes(site, $('notes-body'));
  $('disconnect').hidden = site.source !== 'hevy';
  $('dig-demo').textContent = site.source === 'demo' ? 'Try the demo' : 'Demo site';
  build();
}

function build() {
  if (!world) return;
  lastSize = size();
  world.load(site, lastSize.w, lastSize.h, !!site.finale && found.has(site.finale.id), lastSize.spare);
  gemCount = 0;
  const { view, layout } = world;
  dig.replaceChildren();
  caveSigns.length = 0;
  buttons.clear();
  pageY.clear();
  track.replaceChildren(needle);
  dig.style.height = `${view.pageY(layout.bottom)}px`;

  const quarterly = site.layers.some((l) => /^Q\d /.test(l.label));
  const signs: Record<string, [string, string]> = {
    layers: [`Every layer is a ${quarterly ? 'quarter' : 'month'}`, 'Deeper is older. The colour is what you trained more than usual.'],
    fossils: ['Fossils are exercises you gave up', site.fossils.length ? `${site.fossils.length} ${site.fossils.length === 1 ? 'is' : 'are'} buried below. Hit one ${HITS} times to read its obituary.` : 'None so far. Nothing has died on your watch.'],
    gems: ['Gems are personal records', 'Pick them up as you pass.'],
  };
  for (const stop of world.stops) sign(signs[stop.id], stop.x - (view.compact && stop.x > 0 ? 0.35 : 0), stop.y - 0.75);
  const right = view.viewW * (view.compact ? 0.27 : 0.33);
  sign(['That was only the rope', ''], right, layout.floor * 0.565, SLIP + 0.015);
  sign(['This is where you dig', site.relics.length ? `${plural(site.relics.length, 'rare find')} ${site.relics.length === 1 ? 'is' : 'are'} hidden in the rock. Listen for a hollow sound.` : 'Hit the rock and see what comes out.'], view.viewW * -0.31, layout.floor + (view.compact ? 6.6 : 4.4));

  let quiet = 0;
  for (const band of layout.bands) {
    const { layer } = band;
    const stripe = el('b');
    stripe.style.cssText = `top:${depth(band.top)};height:${(-100 * band.height) / layout.bottom}%;background:${layer.kind === 'break' ? QUIET_ROCK : ROCK[layer.family]}`;
    track.append(stripe);

    if (layer.kind === 'break') {
      place(el('div', `${layer.label}. ${QUIET[quiet++ % QUIET.length]}`, 'tag break'), band.top - band.height / 2);
      continue;
    }
    const tag = el('div', '', 'tag');
    tag.append(el('strong', layer.label), `${plural(layer.sets, 'set')}, rich in ${FAMILY_NAME[layer.family]}`);
    place(tag, band.top - 0.55, 1);
    if (layer.extinction) {
      place(el('div', `Mass extinction: ${plural(layer.extinction.victims.length, 'exercise')} lost`, 'tag doom'), band.top - band.height + 0.95, 0.5);
    }

    for (const f of band.fossils) {
      const b = el('button', '', 'find');
      b.addEventListener('click', (e) => strike(f.item, b, e));
      wire(b, f.item.id, f.x, f.y, f.radius * 1.15);
      const mark = el('s');
      mark.style.top = depth(f.y);
      mark.id = `mark-${f.item.id}`;
      track.append(mark);
      if (dug.has(f.item.id)) world.setDug(f.item.id, true);
      describe(f.item, HITS);
    }
    for (const g of band.gems) {
      const b = el('button', '', 'find');
      b.setAttribute('aria-label', `Pick up gem: ${g.item.title} PR`);
      b.addEventListener('click', (e) => swingAt(e, b, true, () => pocket(g.item, b)));
      wire(b, g.item.id, g.x, g.y, Math.max(0.75, 24 / view.ppu));
      gemCount++;
      if (taken.has(g.item.id)) { b.dataset.taken = ''; world.setCollected(g.item.id, true); }
    }
    for (const r of band.relics) hide(r);
  }

  const rock = el('div', '', 'bedrock');
  rock.append(el('h2', 'Bedrock'));
  if (site.first) {
    const names = new Intl.ListFormat('en').format(site.first.exercises.slice(0, 3).map((n) => spokenName(n)));
    const whose = site.source === 'demo' ? 'the' : 'your';
    rock.append(el('p', `${formatDay(site.first.day)}: ${whose} first recorded workout.`), el('p', `It all began with ${names}.`));
  } else rock.append(el('p', 'No workouts yet. Log one in Hevy and the ground will start to form.'));
  place(rock, layout.bedrockTop - (view.compact ? 3.6 : 4));
  if (layout.finale && awake()) { world.wake(layout.finale.item.id, true); hide(layout.finale); }

  dig.classList.add('ready');
  world.setScroll(scrollY, true);
  shelve();
}

const depth = (y: number) => `${(100 * y) / world!.layout.bottom}%`;
/** Text on the way down. It appears when the lift gets there, or `after` that part of the ride, and goes before it reaches the corner buttons. */
const caveSigns: { e: HTMLElement; y: number; after: number }[] = [];
function sign([title, text]: [string, string], x: number, y: number, after = 0) {
  const e = el('div', '', 'tag cave');
  e.append(el('strong', title));
  if (text) e.append(el('span', text));
  e.style.left = `${world!.view.pageX(x)}px`;
  place(e, y, 1);
  caveSigns.push({ e, y, after });
}

function place(e: HTMLElement, y: number, z = 0) { e.style.top = `${world!.view.pageY(y, z)}px`; dig.append(e); }

/** Puts an invisible button over something in the rock. */
function wire(b: HTMLButtonElement, id: string, x: number, y: number, r: number, z = 0.6) {
  const { view } = world!;
  b.style.left = `${view.pageX(x)}px`;
  b.style.width = b.style.height = `${r * 2 * view.ppu}px`;
  b.addEventListener('pointerenter', () => world!.setHover(id));
  b.addEventListener('pointerleave', () => world!.setHover(null));
  b.addEventListener('focus', () => { if (b.matches(':focus-visible')) { goTo(id); world!.setHover(id); } });
  b.addEventListener('blur', () => world!.setHover(null));
  buttons.set(id, b);
  pageY.set(id, view.pageY(y, z));
  place(b, y, z);
}

function goTo(id: string) {
  const y = pageY.get(id);
  if (y !== undefined) scrollTo({ top: y - innerHeight / 2, behavior: motion.matches ? 'auto' : 'smooth' });
}

// ---------------------------------------------------------------- digging

const left = new Map<string, number>();
function describe(f: Fossil, hits: number) {
  left.set(f.id, hits);
  const b = buttons.get(f.id);
  b?.setAttribute('aria-label', dug.has(f.id)
    ? `Read obituary: ${f.species.title}`
    : `Buried fossil. ${plural(hits, 'hit')} to dig it up`);
  document.getElementById(`mark-${f.id}`)?.classList.toggle('found', dug.has(f.id));
}

/** Swings the pickaxe at wherever this click happened, then runs `land` on contact. */
function swingAt(e: MouseEvent, target: HTMLElement | null, sparks: boolean, land: () => void) {
  // Enter and Space report no position, so aim at the middle of the button.
  const byKey = e.detail === 0 && target;
  const r = target?.getBoundingClientRect();
  sound.whoosh();
  swing({
    x: byKey && r ? r.left + r.width / 2 : e.clientX,
    y: byKey && r ? r.top + r.height / 2 : e.clientY,
    brief: !!byKey || (e as PointerEvent).pointerType !== 'mouse',
    calm: motion.matches, sparks, land,
  });
}

function strike(f: Fossil, b: HTMLButtonElement, e: MouseEvent) {
  if (!world) return;
  if (dug.has(f.id)) { world.hit(f.id); showObituary(f, b); return; }
  swingAt(e, b, true, () => land(f, b));
}

function land(f: Fossil, b: HTMLButtonElement) {
  // A very fast fourth click can arrive after the fossil is already out.
  if (!world || dug.has(f.id)) return;
  const remaining = world.hit(f.id);
  if (remaining > 0) {
    sound.hit(HITS - remaining - 1);
    navigator.vibrate?.(12);
    describe(f, remaining);
    return;
  }
  sound.reveal();
  navigator.vibrate?.([20, 40, 30]);
  dug.add(f.id);
  save();
  describe(f, 0);
  shelve();
  setTimeout(() => showObituary(f, b), motion.matches ? 0 : 750);
}

function pocket(g: Gem, b: HTMLButtonElement) {
  if (taken.has(g.id)) return;
  world?.collect(g.id);
  sound.gem();
  taken.add(g.id);
  save();
  b.dataset.taken = '';
  toast(`${g.title} PR: ${gemValue(g.kind, g.value, site.unit)}, up from ${g.kind === 'e1rm' ? formatWeight(g.previous, site.unit) : g.previous}`);
  shelve();
}

// ---------------------------------------------------------------- rare finds

const awake = () => !!site.finale && site.relics.every((r) => found.has(r.id));
/** The last one is not mentioned until it wakes up. */
const rareFinds = () => (awake() && !stir ? [...site.relics, site.finale!] : site.relics);

function hide(p: Placed<Relic>) {
  const { item: r } = p;
  const b = el('button', '', 'find');
  b.addEventListener('click', (e) => {
    if (found.has(r.id)) { world?.hitRelic(r.id); showRelic(r, b); return; }
    swingAt(e, b, true, () => crack(r, b));
  });
  wire(b, r.id, p.x, p.y, p.radius, world!.relicZ(r.id));
  if (found.has(r.id)) { world!.setFound(r.id); flag(p); }
  labelRelic(r, RELIC_HITS);
}
function labelRelic(r: Relic, hits: number) {
  buttons.get(r.id)?.setAttribute('aria-label', found.has(r.id) ? `Read about ${r.title}` : `Hollow rock. ${plural(hits, 'hit')} to break it open`);
}
/** Marks a find on the depth gauge, once it is no longer a secret. */
function flag(p: Placed<Relic>) {
  const mark = el('s', '', 'rare');
  mark.style.top = depth(p.y);
  track.append(mark);
}

function crack(r: Relic, b: HTMLButtonElement) {
  if (!world || found.has(r.id)) return;
  const remaining = world.hitRelic(r.id);
  if (remaining > 0) {
    sound.hit(RELIC_HITS - remaining - 1);
    sound.hollow(1);
    navigator.vibrate?.(16);
    labelRelic(r, remaining);
    return;
  }
  const last = r === site.finale;
  if (last) sound.finale(); else sound.rare();
  navigator.vibrate?.([30, 40, 30, 40, 80]);
  found.add(r.id);
  save();
  labelRelic(r, 0);
  const placed = [...world.layout.bands.flatMap((l) => l.relics), world.layout.finale].find((p) => p?.item === r);
  if (placed) flag(placed);
  if (last) world.welcome();
  // The last of the ordinary ones wakes the one below, once its own card has been read.
  else if (awake()) stir = true;
  shelve();
  $('open-hunt').classList.remove('bump');
  void $('open-hunt').offsetWidth; // Restarts the animation.
  $('open-hunt').classList.add('bump');
  const showing = site;
  setTimeout(() => { if (site === showing && found.has(r.id)) showRelic(r, b); }, motion.matches ? 0 : last ? 1700 : 1150);
}

function wakeLast() {
  if (!stir || !world || !site.finale || !world.layout.finale) return;
  stir = false;
  world.wake(site.finale.id);
  sound.rumble();
  navigator.vibrate?.([200, 60, 200, 60, 400]);
  hide(world.layout.finale);
  shelve();
  toast('The ground shook. Something woke up in the bedrock.', 6000);
}

function listHunt() {
  const layerOf = (r: Relic) => site.layers.find((l) => l.kind === 'training' && l.relics.includes(r));
  $('hunt-list').replaceChildren(...rareFinds().map((r) => {
    const li = el('li'), text = el('div'), b = el('button');
    if (found.has(r.id)) {
      const img = el('img');
      img.src = world!.relicThumbnail(r.id);
      img.alt = '';
      text.append(el('strong', r.title), `Found in ${layerOf(r)?.label ?? 'the rock'}`);
      b.textContent = 'Read it';
      b.setAttribute('aria-label', `Read about ${r.title}`);
      b.addEventListener('click', () => { hunt.close(); goTo(r.id); showRelic(r, buttons.get(r.id)!); });
      li.append(img, text, b);
      return li;
    }
    const q = el('i', '?');
    q.ariaHidden = 'true';
    text.append(el('strong', 'Still hidden'), r.clue);
    li.append(q, text);
    if (r === site.finale) return li; // Its clue already says where.
    const where = `Look in ${layerOf(r)?.label ?? 'the rock'}.`;
    if (hinted.has(r.id)) text.append(el('span', where, 'hint'));
    else {
      b.textContent = 'Give me a hint';
      b.addEventListener('click', () => {
        hinted.add(r.id);
        save();
        const hint = el('span', where, 'hint');
        hint.tabIndex = -1;
        text.append(hint);
        b.remove();
        hint.focus();
      });
      li.append(b);
    }
    return li;
  }));
}

// ---------------------------------------------------------------- cards

interface Card {
  image: string; tint: string; tag: string; name: string; dates: string; body: string; epitaph: string;
  latin?: string; survived?: string; stats?: [string, string][];
}
let returnTo: HTMLElement | null = null;
function showCard(c: Card, from: HTMLElement) {
  $<HTMLImageElement>('ob-image').src = c.image;
  obituary.style.setProperty('--specimen', c.tint);
  const write = (id: string, text = '') => { $(id).textContent = text; $(id).hidden = !text; };
  write('ob-tag', c.tag);
  write('ob-name', c.name);
  write('ob-latin', c.latin);
  write('ob-dates', c.dates);
  write('ob-body', c.body);
  write('ob-survived', c.survived);
  write('ob-epitaph', c.epitaph);
  $('ob-stats').hidden = !c.stats;
  $('ob-stats').replaceChildren(...(c.stats ?? []).map(([k, v]) => { const d = el('div'); d.append(el('dt', k), el('dd', v)); return d; }));
  if (obituary.open) obituary.close();
  // Open on the side that keeps the find in view.
  const r = from.getBoundingClientRect();
  obituary.classList.toggle('left', r.left + r.width / 2 > innerWidth / 2);
  returnTo = from;
  obituary.show();
  obituary.scrollTop = 0;
  $('ob-name').focus({ preventScroll: true });
}

function showObituary(f: Fossil, from: HTMLElement) {
  if (!world) return;
  const { species: s, obituary: o } = f;
  const stats: [string, string][] = [['sessions', String(s.days.length)], ['sets', String(s.sets)]];
  if (s.bestKg) stats.push(['heaviest', formatWeight(s.bestKg, site.unit)]);
  else if (s.bestReps) stats.push(['most reps', String(s.bestReps)]);
  showCard({
    image: world.thumbnail(s.family, s.equipment), tint: ROCK[s.family], stats,
    tag: f.lazarusGap ? 'Lazarus species' : f.cause === 'barely' ? 'Barely lived' : f.cause === 'extinction' ? 'Mass extinction victim' : `Specimen ${site.fossils.indexOf(f) + 1}`,
    name: s.title, latin: o.latin, dates: o.dates, body: o.body, epitaph: `“${o.epitaph}”`,
    survived: o.survivedBy ? `Survived by ${o.survivedBy}.` : 'It leaves no survivors.',
  }, from);
}

function showRelic(r: Relic, from: HTMLElement) {
  if (!world) return;
  const missing = site.relics.filter((x) => !found.has(x.id)).length;
  showCard({
    image: world.relicThumbnail(r.id), tint: '#4a3a63', tag: r === site.finale ? 'The rarest find' : 'Rare find',
    name: r.title, dates: formatDay(r.day), body: r.story,
    epitaph: r === site.finale ? 'You found every rare find on the site.' : missing ? `${missing} still hidden` : 'Is that all of them?',
  }, from);
}
function closeObituary() {
  if (!obituary.open) return;
  obituary.close();
  returnTo?.focus({ preventScroll: true });
  wakeLast();
}

function shelve() {
  if (!world) return;
  const n = site.fossils.length, missing = n - dug.size;
  const rare = rareFinds(), lost = rare.filter((r) => !found.has(r.id)).length;
  $('open-hunt').hidden = $('rare').hidden = !rare.length;
  $('hunt-count').textContent = `${rare.length - lost}/${rare.length}`;
  $('museum-count').textContent = !n
    ? 'Nothing has died here yet. Every exercise you have tried is still going.'
    : `${dug.size} of ${plural(n, 'fossil')} and ${taken.size} of ${plural(gemCount, 'gem')} recovered. ${missing ? `${plural(missing, 'fossil is', 'fossils are')} still down there.` : lost ? `${plural(lost, 'rare find is', 'rare finds are')} still hidden.` : 'The site is fully excavated.'}`;
  $('rebury').hidden = dug.size + taken.size + found.size === 0;
  $('rare-shelf').replaceChildren(...rare.map((r) => {
    const li = el('li'), b = el('button');
    if (found.has(r.id)) {
      const img = el('img');
      img.src = world!.relicThumbnail(r.id);
      img.alt = '';
      b.append(img, r.title);
      b.addEventListener('click', () => showRelic(r, b));
    } else {
      b.className = 'unknown';
      const q = el('i', '?');
      q.ariaHidden = 'true';
      b.append(q, 'Read the clue');
      b.addEventListener('click', openHunt);
    }
    li.append(b);
    return li;
  }));
  $('shelf').replaceChildren(...site.fossils.map((f) => {
    const li = el('li'), b = el('button');
    if (dug.has(f.id)) {
      const img = el('img');
      img.src = world!.thumbnail(f.species.family, f.species.equipment);
      img.alt = '';
      b.append(img, f.species.title);
      b.addEventListener('click', () => showObituary(f, b));
    } else {
      b.className = 'unknown';
      const q = el('i', '?');
      q.ariaHidden = 'true';
      b.append(q, 'Still buried');
      b.setAttribute('aria-label', 'Still buried. Go to it');
      b.addEventListener('click', () => { goTo(f.id); buttons.get(f.id)?.focus({ preventScroll: true }); });
    }
    li.append(b);
    return li;
  }));
}

let toastTimer = 0;
function toast(text: string, ms = 3200) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => $('toast').classList.remove('show'), ms);
}

// ---------------------------------------------------------------- every frame

let shownPlace = '';
function onFrame(camY: number) {
  if (!world) return;
  const { layout } = world;
  needle.style.top = `${Math.min(100, Math.max(0, (100 * camY) / layout.bottom))}%`;
  $('gauge-depth').textContent = `${Math.max(0, -camY).toFixed(0)} m down`;
  for (const s of caveSigns) s.e.classList.toggle('lit', world.ridden >= s.after && Math.abs(camY - s.y) < world.view.viewH * 0.36);
  const layer = layout.bands.find((b) => camY <= b.top && camY > b.top - b.height)?.layer;
  const place = layer ? (layer.kind === 'break' ? 'Quiet period' : layer.label) : camY > -1 ? 'Surface' : camY > layout.floor ? 'On the way down' : 'Bedrock';
  if (place !== shownPlace) $('gauge-date').textContent = shownPlace = place;
}

function onScroll() {
  world?.setScroll(scrollY);
  const museum = $('museum').getBoundingClientRect().top;
  gauge.toggleAttribute('data-hidden', scrollY < innerHeight * 0.35 || museum < innerHeight * 0.6);
  $('open-hunt').toggleAttribute('data-hidden', museum < innerHeight * 0.9);
  world?.setPaused(museum <= 0);
}

// ---------------------------------------------------------------- input

let toldHollow = false;
let pointerDown = { x: 0, y: 0 };
let mouse: { x: number; y: number } | null = null;
/** The pickaxe stands in for the cursor over the dig, and nowhere else. */
const overDig = (t: EventTarget | null) => t instanceof Element && dig.contains(t);
addEventListener('scroll', () => {
  onScroll();
  if (mouse) movePick(mouse.x, mouse.y, overDig(document.elementFromPoint(mouse.x, mouse.y)));
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { mouse = null; movePick(0, 0, false); });
addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button === 0 && overDig(e.target)) raisePick(motion.matches);
});
// After the click handlers have run, so a real swing takes over from the raised pose.
addEventListener('pointerup', () => setTimeout(lowerPick));
addEventListener('pointercancel', lowerPick);
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') { mouse = { x: e.clientX, y: e.clientY }; movePick(e.clientX, e.clientY, overDig(e.target)); }
  if (e.pointerType === 'mouse') world?.setPointer(e.clientX, e.clientY);
  const animal = e.pointerType === 'mouse' && e.target === dig ? world?.animalAt(e.clientX, e.clientY) : null;
  name(animal?.name ?? null, e.clientX, e.clientY);
}, { passive: true });
function name(text: string | null, x = 0, y = 0) {
  const tag = $('nametag');
  tag.hidden = !text;
  if (text) { tag.textContent = text; tag.style.transform = `translate(${Math.min(x + 14, innerWidth - 220)}px, ${y - 40}px)`; }
}
dig.addEventListener('pointerdown', (e) => { pointerDown = { x: e.clientX, y: e.clientY }; });
dig.addEventListener('click', (e) => {
  if (e.target !== dig || !world || Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y) > 8) return;
  if (obituary.open) { closeObituary(); return; }
  const animal = world.animalAt(e.clientX, e.clientY);
  if (animal) { animal.jump(); sound.boing(); name(animal.name, e.clientX, e.clientY); return; }
  // Hitting plain rock does nothing useful, but it should still feel good.
  const solid = world.isRock(e.clientX, e.clientY);
  swingAt(e, null, solid, () => {
    if (!solid || !world) return;
    const close = world.closeness(e.clientX, e.clientY);
    world.chip(e.clientX, e.clientY, close);
    sound.chip();
    if (close <= 0) return;
    sound.hollow(close);
    if (!toldHollow) { toldHollow = true; toast('That sounded hollow. Something is hidden nearby.'); }
  });
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && ![hunt, notes, connect].some((d) => d.open)) closeObituary(); });
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-close]')) {
  b.addEventListener('click', () => (b.closest('dialog') === obituary ? closeObituary() : b.closest('dialog')!.close()));
}
for (const d of [notes, hunt, connect]) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
function openHunt() { listHunt(); hunt.showModal(); hunt.scrollTop = 0; $('hunt-title').focus(); }
$('open-hunt').addEventListener('click', openHunt);

const jump = (clientY: number) => {
  if (!world) return;
  const r = track.getBoundingClientRect();
  const y = ((clientY - r.top) / r.height) * world.layout.bottom;
  scrollTo({ top: world.view.pageY(y) - innerHeight / 2 });
};
track.addEventListener('pointerdown', (e) => { track.setPointerCapture(e.pointerId); jump(e.clientY); });
track.addEventListener('pointermove', (e) => { if (track.hasPointerCapture(e.pointerId)) jump(e.clientY); });

const SOUND_KEY = 'hevy-excavation:sound';
let soundOn = true;
try { soundOn = localStorage.getItem(SOUND_KEY) !== 'off'; } catch { /* private mode */ }
function showSound() {
  setSound(soundOn);
  $('sound').setAttribute('aria-pressed', String(soundOn));
  $('sound').textContent = soundOn ? 'Sound on' : 'Sound off';
}
showSound();
$('sound').addEventListener('click', () => {
  soundOn = !soundOn;
  showSound();
  sound.toggle();
  try { localStorage.setItem(SOUND_KEY, soundOn ? 'on' : 'off'); } catch { /* private mode */ }
});
$('open-notes').addEventListener('click', () => { notes.showModal(); $('notes-title').focus(); });
$('to-top').addEventListener('click', () => scrollTo({ top: 0, behavior: motion.matches ? 'auto' : 'smooth' }));
$('rebury').addEventListener('click', () => {
  for (const s of [dug, taken, found, hinted]) s.clear();
  stir = false;
  save();
  closeObituary();
  build();
  toast('Everything is back in the ground.');
});

let ride = 0;
const stopRide = () => cancelAnimationFrame(ride);
for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(type, stopRide, { passive: true });
/** Takes the lift. Any scroll, touch or key press takes over from it. */
function descend() {
  const from = scrollY, to = world ? world.landing() + innerHeight * 0.06 : innerHeight;
  if (motion.matches || from >= to) { scrollTo({ top: to }); return; }
  stopRide();
  // Slows down where there is something to read, and lets go when the rope does.
  const bump = (y: number, at: number, width: number) => Math.exp(-(((y - at) / (innerHeight * width)) ** 2));
  const stops = world!.stops.map((s) => world!.view.pageY(s.y) - innerHeight * 0.5), slip = world!.slipping(), giant = world!.landing() * (WAKE + 0.07);
  const speed = (y: number) => {
    const ends = Math.min(1, 0.22 + y / (innerHeight * 0.5), 0.3 + (to - y) / (innerHeight * 0.35));
    return ends * stops.reduce((v, at) => v * (1 - 0.66 * bump(y, at, 0.2)), (1 + 1.2 * bump(y, slip, 0.12)) * (1 - 0.6 * bump(y, giant, 0.16)));
  };
  const N = 400, times = [0];
  for (let i = 1; i <= N; i++) times.push(times[i - 1] + 1 / speed(from + ((to - from) * (i - 0.5)) / N));
  const start = performance.now(), length = 13500 * Math.max(0.15, (to - from) / to);
  let i = 0;
  const step = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - start) / length)) * times[N];
    while (i < N - 1 && times[i + 1] < t) i++;
    scrollTo({ top: from + ((to - from) * (i + Math.min(1, (t - times[i]) / (times[i + 1] - times[i])))) / N });
    if (t < times[N]) ride = requestAnimationFrame(step);
  };
  ride = requestAnimationFrame(step);
}
$('dig-demo').addEventListener('click', () => {
  survey++; // Drops a history that is still on its way.
  if (site.source !== 'demo') { closeObituary(); open(demoHistory()); }
  descend();
});

let survey = 0;
const mine = $<HTMLButtonElement>('dig-mine');
const say = (text: string) => { $('status').textContent = text; };
function askToConnect(note = '') {
  $('connect-note').textContent = note;
  if (!connect.open) connect.showModal();
  $('connect-title').focus();
}
class NotConnected extends Error {}

async function digMine() {
  if (site.source === 'hevy') { descend(); return; }
  const run = ++survey;
  mine.disabled = true;
  say('Surveying your training history…');
  try {
    const history = await loadHistory(async (from) => {
      const res = await fetch(`/api/history?from=${from}`);
      const body = await res.json();
      if (res.status === 401) throw new NotConnected(body.error);
      if (!res.ok) throw new Error(body.error);
      return body as Chunk;
    }, (done) => { if (run === survey) say(`Surveying your training history… ${Math.round(done * 100)}%`); });
    if (run !== survey) { say(''); return; }
    closeObituary();
    open(history);
    if (!site.workouts) { say('There are no workouts in this account yet. Log one in Hevy and the ground will start to form.'); return; }
    say(`${plural(site.workouts, 'workout')}, ${plural(site.fossils.length, 'fossil')}. Careful with the brush.`);
    descend();
  } catch (e) {
    if (e instanceof NotConnected) { say(''); askToConnect(); }
    else say(e instanceof Error && e.message ? e.message : 'Something went wrong while surveying.');
  } finally { mine.disabled = false; }
}
mine.addEventListener('click', digMine);
$('disconnect').addEventListener('click', async () => {
  const gone = await fetch('/api/disconnect', { method: 'POST' }).then((r) => r.ok, () => false);
  if (!gone) { toast('Could not disconnect. Check your connection and try again.'); return; }
  try { localStorage.removeItem(storageKey()); } catch { /* private mode */ }
  closeObituary();
  open(demoHistory());
  say('');
  scrollTo({ top: 0 });
  toast('Disconnected. This is the demo site again.');
});

// ---------------------------------------------------------------- start

let resizeTimer = 0;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    const { w, h } = size();
    if (!world || (w === lastSize.w && h === lastSize.h)) return;
    // Keep the same spot in the rock in view.
    const at = scrollY / Math.max(1, dig.offsetHeight);
    build();
    scrollTo({ top: at * dig.offsetHeight });
  }, 120);
});
motion.addEventListener('change', () => { if (world) world.calm = motion.matches; });

try {
  world = new World($<HTMLCanvasElement>('world'), motion.matches, onFrame);
} catch {
  // No WebGL: the same content, as text.
  $('status').textContent = 'Your browser cannot draw the dig site, so here are the field notes instead.';
}
if (world) world.glued = touch;
open(demoHistory());
if (world) {
  (world as World).onRide = (event) => { sound[event](); if (event !== 'lamp') navigator.vibrate?.(event === 'land' ? 25 : 40); };
  (world as World).start();
  onScroll();
  if (import.meta.env.DEV) Object.assign(window, { __world: world });
} else {
  gauge.hidden = true;
  $('museum').hidden = true;
  notes.showModal();
}

// Back from Hevy's approval page.
const back = new URLSearchParams(location.search).get('dig');
if (back) {
  window.history.replaceState(null, '', location.pathname);
  if (back === 'mine') void digMine();
  else if (back === 'declined') say('No problem. The demo site is open to everyone.');
  else if (back === 'setup') say('Hevy login is not set up on this server yet. See the README.');
  else askToConnect('That did not work. Please try connecting again.');
}
