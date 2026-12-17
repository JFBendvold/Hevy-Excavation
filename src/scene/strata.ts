import * as THREE from 'three';
import { rng } from '../lib/geology/util';
import { Builder, noise, shade, tone } from './build';
import type { Band, Layout } from './layout';
import { BEDROCK_HEIGHT } from './layout';
import { ASH, BEDROCK, QUIET_ROCK, ROCK } from './palette';

type V3 = [number, number, number];
interface Niche { x: number; y: number; r: number }

/** The wavy line between two layers. Neighbours share it, so there are never holes. */
// The first one is level, because the lift lands on it.
const edge = (x: number, y: number, i: number) =>
  i === 0 ? y : y + noise(x * 0.16, i * 7.3, 3) * 0.75 + noise(x * 0.55, i * 3.1, 4) * 0.25;

export const bandColor = (band: Band) => (band.layer.kind === 'break' ? QUIET_ROCK : ROCK[band.layer.family]);

interface Slab {
  index: number; top: number; bottom: number; color: string; niches: Niche[]; /** Kept free of loose objects. */ hidden: Niche[];
  kind: 'training' | 'break' | 'bedrock'; ash: boolean; halfW: number;
}

function slab(s: Slab): THREE.BufferGeometry {
  const b = new Builder();
  const random = rng(s.index * 977 + 5);
  const cols = Math.ceil((s.halfW * 2) / 1.15);
  const rows = Math.max(2, Math.round((s.top - s.bottom) / 1.05));
  const bulge = s.kind === 'break' ? -0.5 : random() * 0.9;

  const grid: V3[][] = [];
  for (let r = 0; r <= rows; r++) {
    const row: V3[] = [];
    for (let c = 0; c <= cols; c++) {
      const bx = -s.halfW + (c / cols) * s.halfW * 2;
      const inner = r > 0 && r < rows;
      const x = bx + (c > 0 && c < cols ? (random() - 0.5) * 0.5 : 0);
      const t = r / rows;
      const y0 = edge(x, s.top, s.index);
      const y1 = edge(x, s.bottom, s.index + 1);
      const y = y0 + (y1 - y0) * t + (inner ? (random() - 0.5) * 0.4 : 0);
      let z = bulge + noise(x * 0.42, y * 0.42, 1) * 0.75 + noise(x * 1.1, y * 1.1, 2) * 0.28;
      if (r <= 1) z += 0.35;
      for (const n of s.niches) {
        const d = Math.hypot(n.x - x, n.y - y) / n.r;
        const k = THREE.MathUtils.smoothstep(d, 0.75, 1.5);
        z = -0.25 * (1 - k) + z * k;
      }
      row.push([x, y, z]);
    }
    grid.push(row);
  }

  const base = new THREE.Color(s.color);
  for (let r = 0; r < rows; r++) {
    // Thin bands within the layer, like real sediment.
    const stripe = (noise(r * 1.7, s.index * 2.3, 6) * 0.5) * 0.28;
    for (let c = 0; c < cols; c++) {
      const a = grid[r][c], d = grid[r][c + 1], e = grid[r + 1][c], f = grid[r + 1][c + 1];
      const ash = s.ash && r >= rows - (s.top - s.bottom > 6 ? 2 : 1);
      for (const [p, q, w] of (c + r) % 2 ? [[a, e, d], [d, e, f]] : [[a, e, f], [a, f, d]]) {
        const jitter = (random() - 0.5) * 0.16;
        b.tri(ash ? shade(ASH, random() > 0.93 ? 0.35 : Math.max(0, jitter)) : tone(base, stripe + jitter + (r === 0 ? 0.08 : 0)), p, q, w);
      }
    }
  }
  // The ledge on top, running back into the cliff.
  for (let c = 0; c < cols; c++) {
    const a = grid[0][c], d = grid[0][c + 1];
    const top = tone(base, 0.3 + random() * 0.12);
    b.tri(top, [a[0], a[1], -3], a, d).tri(top, [a[0], a[1], -3], d, [d[0], d[1], -3]);
  }
  decorate(b, s, grid, random);
  return b.bake();
}

/** Loose stones, cracks and the occasional lost weight plate. */
function decorate(b: Builder, s: Slab, grid: V3[][], random: () => number) {
  const clear = (x: number, y: number, r: number) => [...s.niches, ...s.hidden].every((n) => Math.hypot(n.x - x, n.y - y) > n.r + r);
  const height = s.top - s.bottom;
  const surfaceZ = (x: number, y: number) => {
    let best = grid[0][0], d = Infinity;
    for (const row of grid) for (const p of row) {
      const k = (p[0] - x) ** 2 + (p[1] - y) ** 2;
      if (k < d) { d = k; best = p; }
    }
    return best[2];
  };
  for (let i = 0; i < s.halfW * 0.9; i++) {
    const p = grid[0][Math.floor(random() * grid[0].length)];
    const r = 0.12 + random() * 0.25;
    if (s.index > 0 && clear(p[0], p[1], r)) {
      b.add('rock', shade(s.color, random() * 0.4 - 0.15), [p[0], p[1] + r * 0.4, p[2] - 0.25 - random() * 0.4], [r, r * 0.8, r], [random() * 3, random() * 3, 0]);
    }
  }
  if (s.kind === 'break') {
    for (let i = 0; i < s.halfW * 0.5; i++) {
      let x = (random() * 2 - 1) * s.halfW;
      let y = s.top - 0.3;
      for (let k = 0; k < 4; k++) {
        const nx = x + (random() - 0.5) * 0.9;
        const ny = y - height * 0.2;
        b.rod('#7d6f63', [x, y, surfaceZ(x, y) + 0.06], [nx, ny, surfaceZ(nx, ny) + 0.06], 0.05);
        x = nx; y = ny;
      }
    }
    return;
  }
  for (let i = 0; i < s.halfW * 0.35; i++) {
    const x = (random() * 2 - 1) * (s.halfW - 1);
    const y = s.top - 0.9 - random() * (height - 1.8);
    // Keep the date label readable.
    if (!clear(x, y, 0.9) || (x < 8 - s.halfW && y > s.top - 2.2)) continue;
    const z = surfaceZ(x, y);
    const kind = random();
    if (kind < 0.3) {
      const c = ['#b8433a', '#3c5c9c', '#d8b13c', '#3f7d52'][Math.floor(random() * 4)];
      const tilt: V3 = [Math.PI / 2 + (random() - 0.5), 0, (random() - 0.5) * 1.2];
      b.add('disc', c, [x, y, z], [0.5, 0.16, 0.5], tilt).add('disc', '#2b2531', [x, y, z], [0.14, 0.2, 0.14], tilt);
    } else if (kind < 0.42) {
      const a = random() * 3;
      const dx = Math.cos(a) * 0.45, dy = Math.sin(a) * 0.45;
      b.rod('#a9aab8', [x - dx, y - dy, z + 0.15], [x + dx, y + dy, z + 0.15], 0.07);
      for (const k of [-1, 1]) b.rod('#45414f', [x + dx * k * 0.75, y + dy * k * 0.75, z + 0.15], [x + dx * k * 1.25, y + dy * k * 1.25, z + 0.15], 0.24);
    } else {
      const r = 0.25 + random() * 0.4;
      b.add('rock', shade(s.color, random() * 0.3 - 0.25), [x, y, z], [r, r * 0.8, r * 0.7], [random() * 3, random() * 3, 0]);
    }
  }
}

export interface StrataMesh { mesh: THREE.Mesh; top: number; bottom: number }

export function buildStrata(layout: Layout, halfW: number, material: THREE.Material): StrataMesh[] {
  const slabs: Slab[] = layout.bands.map((band) => ({
    index: band.index, top: band.top, bottom: band.top - band.height, color: bandColor(band), halfW,
    kind: band.layer.kind, ash: band.layer.kind === 'training' && !!band.layer.extinction,
    hidden: band.relics.map((r) => ({ x: r.x, y: r.y, r: r.radius })),
    niches: [
      ...band.fossils.map((f) => ({ x: f.x, y: f.y, r: f.radius + 0.15 })),
      ...band.gems.map((g) => ({ x: g.x, y: g.y, r: 0.6 })),
    ],
  }));
  slabs.push({
    index: layout.bands.length, top: layout.bedrockTop, bottom: layout.bedrockTop - BEDROCK_HEIGHT - 12,
    color: BEDROCK, halfW, kind: 'bedrock', ash: false, niches: [],
    hidden: layout.finale ? [{ x: layout.finale.x, y: layout.finale.y, r: layout.finale.radius }] : [],
  });
  return slabs.map((s) => ({ mesh: new THREE.Mesh(slab(s), material), top: s.top + 1.5, bottom: s.bottom - 1.5 }));
}
