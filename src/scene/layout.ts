import type { Fossil, Gem, Layer, Relic, Site } from '../lib/geology/types';
import { rng } from '../lib/geology/util';

/** Camera pitch. A slight look down shows the tops of ledges, which is what makes the rock read as 3D. */
export const PITCH = (22 * Math.PI) / 180;
const COS = Math.cos(PITCH);
const SIN = Math.sin(PITCH);

export const BREAK_HEIGHT = 2.6;
export const BEDROCK_HEIGHT = 13;

/** Converts between page pixels and world units, so HTML buttons sit exactly on top of 3D things. */
export class View {
  readonly viewH: number;
  readonly viewW: number;
  readonly ppu: number;
  readonly camTop: number;
  readonly compact: boolean;

  constructor(readonly width: number, readonly height: number) {
    const aspect = width / height;
    this.viewH = Math.min(25, Math.max(17, 10.5 / aspect));
    this.viewW = this.viewH * aspect;
    this.ppu = height / this.viewH;
    this.compact = this.viewW < 18;
    this.camTop = (0.22 * this.viewH) / COS;
  }
  pageX(x: number) { return this.width / 2 + x * this.ppu; }
  pageY(y: number, z = 0) { return this.height / 2 - ((y - this.camTop) * COS - z * SIN) * this.ppu; }
  cameraY(scroll: number) { return this.camTop - scroll / (this.ppu * COS); }
  /** The world point on the plane z under a screen position. */
  worldAt(screenX: number, screenY: number, camY: number, z = 0) {
    return {
      x: (screenX - this.width / 2) / this.ppu,
      y: camY + ((this.height / 2 - screenY) / this.ppu + z * SIN) / COS,
    };
  }
}

export interface Placed<T> { item: T; x: number; y: number; radius: number }
export interface Band {
  index: number;
  layer: Layer;
  top: number;
  height: number;
  fossils: Placed<Fossil>[];
  gems: Placed<Gem>[];
  relics: Placed<Relic>[];
}
export interface Layout { /** Top of the first layer: the floor of the cavern. */ floor: number; bands: Band[]; finale: Placed<Relic> | null; bedrockTop: number; bottom: number }

export const RELIC_RADIUS = 1.1;

export function computeLayout(site: Site, view: Pick<View, 'viewW' | 'viewH' | 'compact'>): Layout {
  const cols = view.compact ? 2 : 3;
  const reach = view.compact ? view.viewW / 2 - 2.3 : Math.min(view.viewW / 2 - 5.5, 9);
  const maxSets = Math.max(1, ...site.layers.map((l) => (l.kind === 'training' ? l.sets : 0)));
  const bands: Band[] = [];
  // The way down: soil first, then a cavern a good two windows tall, with room for a stop at every idea.
  const floor = -(3.2 + view.viewH * 2.2);
  let top = floor;
  let side = 1;

  site.layers.forEach((layer, index) => {
    if (layer.kind === 'break') {
      bands.push({ index, layer, top, height: BREAK_HEIGHT, fossils: [], gems: [], relics: [] });
      top -= BREAK_HEIGHT;
      return;
    }
    const random = rng(`${layer.label}${layer.startDay}`);
    const rows = Math.ceil(layer.fossils.length / cols);
    const header = view.compact ? 1.5 : 1;
    // Room at the bottom for the ash, so no fossil hangs over it.
    const ash = layer.extinction ? 1.5 : 0;
    // Elbow room, so a rare find never ends up under a fossil.
    const spare = layer.relics.length ? (rows ? (view.compact ? 2.9 : 2) : 0.9) : 0;
    // Nothing can be dead in the last three months, so keep barren layers thin: the first find should come soon.
    const height = rows
      ? Math.max(3.8 + 2.4 * (layer.sets / maxSets), header + rows * 3.95 + 0.7 + ash + spare)
      : header + 1.2 + 1.6 * (layer.sets / maxSets) + ash + spare;
    const fossils = layer.fossils.map((item, i): Placed<Fossil> => {
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, layer.fossils.length - row * cols);
      const col = i % cols;
      // A lone fossil swings from side to side, so the way down meanders.
      const slot = inRow === 1 ? side * (0.35 + random() * 0.5) : -1 + (2 * col) / (inRow - 1);
      if (inRow === 1) side = -side;
      const rowH = (height - header - ash - spare) / rows;
      return {
        item,
        x: slot * reach * (inRow === 1 ? 1 : 0.92) + (random() - 0.5) * 0.5,
        y: top - header - rowH * (row + 0.5) + (random() - 0.5) * Math.min(0.5, rowH - 3.2),
        radius: 1.25 + Math.min(0.5, item.species.sets / 400),
      };
    });

    const gems: Placed<Gem>[] = [];
    for (const item of layer.gems) {
      // Try a few spots and keep the one with the most room around it.
      let best = { x: 0, y: 0, room: -Infinity };
      for (let t = 0; t < 24; t++) {
        const x = (random() * 2 - 1) * (reach + (view.compact ? 0.9 : 1.5));
        const y = top - header - 0.2 - random() * (height - header - 0.9 - ash);
        const room = Math.min(
          ...fossils.map((f) => Math.hypot(f.x - x, f.y - y) - f.radius - 0.9),
          ...gems.map((g) => Math.hypot(g.x - x, g.y - y) - 1.6),
          2,
        );
        if (room > best.room) best = { x, y, room };
      }
      if (best.room > -0.1) gems.push({ item, x: best.x, y: best.y, radius: 0.45 });
    }
    const relics: Placed<Relic>[] = [];
    const wide = view.viewW / 2 - (view.compact ? 1.7 : 2.8);
    for (const item of layer.relics) {
      let best = { x: 0, y: 0, room: -Infinity };
      for (let t = 0; t < 200 && best.room < 0.7; t++) {
        const x = (random() * 2 - 1) * wide;
        const y = top - header - 0.5 - random() * Math.max(0, height - header - 1.7 - ash);
        const room = Math.min(
          ...fossils.map((f) => Math.hypot(f.x - x, f.y - y) - f.radius * 1.15 - RELIC_RADIUS),
          ...gems.map((g) => Math.hypot(g.x - x, g.y - y) - 0.75 - RELIC_RADIUS),
          ...relics.map((r) => Math.hypot(r.x - x, r.y - y) - 2.2 * RELIC_RADIUS),
          // Not behind the date label.
          x < 6 - view.viewW / 2 && y > top - 2.4 ? 0.1 : 1,
        );
        if (room > best.room) best = { x, y, room };
      }
      relics.push({ item, x: best.x, y: best.y, radius: RELIC_RADIUS });
    }
    bands.push({ index, layer, top, height, fossils, gems, relics });
    top -= height;
  });
  const finale = site.finale && { item: site.finale, x: 0, y: top - 8.8, radius: 1.35 };
  return { floor, bands, finale, bedrockTop: top, bottom: top - BEDROCK_HEIGHT };
}
