import * as THREE from 'three';
import type { Relic } from '../lib/geology/types';
import { rng } from '../lib/geology/util';
import { Builder, shade } from './build';
import type { Placed } from './layout';
import { BONE } from './palette';
import type { Particles } from './particles';

export const RELIC_HITS = 4;
const GOLD = '#ffc53a', INK = '#2a1b33';
type V3 = [number, number, number];

const bones = (b: Builder, color: THREE.ColorRepresentation, pts: V3[], r: number) => {
  for (let i = 1; i < pts.length; i++) b.rod(color as string, pts[i - 1], pts[i], r);
};

/** One of a kind, every one. They face +z and fit in a circle of radius 1 or so. */
const MODELS: Record<string, (b: Builder) => void> = {
  // A barbell from before iron.
  bonebell(b) {
    b.rod(BONE, [-1.05, -0.28, 0.1], [1.05, 0.28, 0.1], 0.1);
    for (const s of [-1, 1]) {
      const at = (d: number): V3 => [s * d, s * d * 0.27, 0.1];
      b.rod(GOLD, at(0.58), at(0.72), 0.62, 'disc').rod('#e0892a', at(0.74), at(0.86), 0.46, 'disc');
      const [x, y] = at(1.12);
      b.add('ball', BONE, [x, y + 0.12, 0.1], 0.17).add('ball', BONE, [x, y - 0.12, 0.1], 0.17);
    }
    b.add('ball', BONE, [0, 0.06, 0.28], [0.33, 0.3, 0.26]).add('box', shade(BONE, -0.06), [0, -0.22, 0.34], [0.34, 0.2, 0.26]);
    for (const s of [-1, 1]) b.add('box', INK, [s * 0.14, 0.06, 0.52], [0.14, 0.15, 0.08]);
    for (const x of [-0.08, 0, 0.08]) b.add('box', INK, [x, -0.27, 0.48], [0.025, 0.12, 0.03]);
  },
  millipede(b) {
    const n = 15;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), a = t * Math.PI * 2.1;
      const x = -0.95 + t * 1.9, y = Math.sin(a) * 0.48, slope = Math.cos(a) * 0.9;
      const c = i % 2 ? '#d8573e' : '#ffb347';
      b.add('ball', c, [x, y, 0.2], [0.15, 0.25, 0.22], [0, 0, slope * 0.5]);
      for (const s of [-1, 1]) bones(b, BONE, [[x, y, 0.15], [x - slope * 0.1 * s, y + s * 0.36, 0.28], [x - slope * 0.14 * s + 0.05, y + s * 0.5, 0.05]], 0.035);
    }
    b.add('ball', '#d8573e', [1.04, 0.32, 0.24], [0.26, 0.27, 0.25]);
    for (const s of [-1, 1]) {
      b.add('box', '#fffaf0', [1.06 + s * 0.11, 0.38, 0.46], [0.15, 0.17, 0.08]).add('box', INK, [1.08 + s * 0.11, 0.37, 0.5], [0.08, 0.1, 0.05]);
      b.rod(INK, [1.04 + s * 0.08, 0.52, 0.24], [1.08 + s * 0.24, 0.86, 0.3], 0.035);
    }
  },
  // A geode, split open.
  motherlode(b) {
    b.add('ball', '#5d4a5e', [0, 0, -0.12], [1.02, 0.9, 0.5]);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      b.add('rock', i % 2 ? '#7c6577' : '#8f7886', [Math.cos(a) * 0.9, Math.sin(a) * 0.78, 0.2], [0.23, 0.21, 0.28], [i, i * 2, 0]);
    }
    b.add('disc', '#4b2a78', [0, 0, 0.26], [0.78, 0.1, 0.68], [Math.PI / 2, 0, 0]);
    const tones = ['#b06bff', '#d9a4ff', '#8a45e6', '#ff9be8', '#f3dcff'];
    for (let i = 0; i < 19; i++) {
      const a = i * 2.4, r = Math.sqrt(i / 19) * 0.62, h = 0.48 - r * 0.28;
      b.add('gem', tones[i % tones.length], [Math.cos(a) * r, Math.sin(a) * r * 0.86, 0.34 + h * 0.4], [0.13, h, 0.13], [Math.PI / 2 - Math.sin(a) * r * 0.7, 0, -Math.cos(a) * r * 0.7]);
    }
  },
  amber(b) {
    b.add('ball', '#f08a1c', [0, -0.08, 0], [0.82, 0.92, 0.42]).add('ball', '#ffac33', [0, 0.06, 0.12], [0.72, 0.84, 0.38]);
    b.add('cone', '#f08a1c', [0, 0.92, 0], [0.34, 0.5, 0.26]).add('rock', '#ffe08a', [-0.36, 0.48, 0.4], [0.15, 0.22, 0.07]);
    // The customer.
    b.add('ball', INK, [0.04, -0.12, 0.5], [0.15, 0.3, 0.12]).add('ball', INK, [0.04, 0.24, 0.5], 0.14);
    for (const s of [-1, 1]) {
      for (const [y, d] of [[0.1, 0.18], [-0.08, 0.02], [-0.24, -0.16]]) bones(b, INK, [[0.04, y, 0.5], [0.04 + s * 0.3, y + d * 0.6, 0.52], [0.04 + s * 0.42, y + d - 0.16, 0.44]], 0.032);
      b.rod(INK, [0.04 + s * 0.05, 0.34, 0.5], [0.04 + s * 0.2, 0.54, 0.48], 0.028);
      b.add('gem', '#fff0c2', [0.04 + s * 0.17, -0.14, 0.58], [0.1, 0.3, 0.04], [0, 0, s * 0.45]);
    }
  },
  trackway(b) {
    b.add('box', '#b98e62', [0, 0, -0.02], [1.7, 1.95, 0.24], [0, 0, -0.12]).add('box', '#d6ad7b', [0, 0, 0.09], [1.56, 1.8, 0.12], [0, 0, -0.12]);
    for (const [x, y] of [[-0.36, -0.62], [0.32, -0.16], [-0.26, 0.3], [0.38, 0.7]]) {
      b.add('ball', '#6b4632', [x, y - 0.06, 0.16], [0.15, 0.13, 0.05]);
      for (const k of [-1, 0, 1]) b.rod('#6b4632', [x, y - 0.02, 0.17], [x + k * 0.17, y + 0.23 - Math.abs(k) * 0.05, 0.17], 0.052);
    }
    b.add('rock', '#b98e62', [0.84, -0.84, 0.1], 0.2).add('rock', '#d6ad7b', [-0.86, 0.94, 0.08], 0.16);
  },
  ammonite(b) {
    const n = 30;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), a = t * Math.PI * 4.4, r = 0.05 + t * t * 0.66 + t * 0.12, s = 0.08 + t * 0.23;
      b.add('ball', i % 2 ? '#e0892a' : GOLD, [Math.cos(a) * r, Math.sin(a) * r, 0.1 + (1 - t) * 0.2], [s, s, s * 1.15], [0, 0, a]);
    }
    for (const [x, y, s] of [[-0.62, 0.66, 0.16], [0.66, -0.6, 0.12]]) b.add('gem', '#fffbe6', [x, y, 0.5], [s * 0.4, s, s * 0.4]).add('gem', '#fffbe6', [x, y, 0.5], [s, s * 0.4, s * 0.4]);
  },
  // Still swimming.
  coelacanth(b) {
    const skin = '#3d74c9', dark = '#274a92', light = '#8fb8f2';
    b.add('ball', skin, [0.08, 0, 0.08], [0.78, 0.4, 0.28]).add('ball', light, [0.16, -0.15, 0.12], [0.6, 0.24, 0.24]);
    b.rod(skin, [-0.4, 0, 0.06], [-0.86, 0.02, 0.04], 0.2);
    for (const s of [-1, 0, 1]) b.add('gem', s ? dark : light, [-1.04, s * 0.24, 0.04], [0.24, 0.2, 0.07], [0, 0, -s * 0.5]);
    b.add('gem', dark, [0.14, 0.46, 0.06], [0.26, 0.27, 0.06], [0, 0, -0.35]).add('gem', dark, [-0.42, 0.34, 0.05], [0.18, 0.24, 0.06], [0, 0, 0.4]);
    for (const [x, y] of [[0.36, -0.42], [-0.2, -0.42]]) { b.rod(skin, [x, y + 0.14, 0.2], [x - 0.1, y - 0.04, 0.28], 0.08); b.add('gem', dark, [x - 0.16, y - 0.16, 0.3], [0.16, 0.22, 0.06], [0, 0, -0.5]); }
    for (const [x, y] of [[0.16, 0.14], [-0.08, 0.02], [-0.2, 0.2], [0.02, 0.26], [-0.5, 0.06], [0.2, -0.06]]) b.add('rock', '#dcebff', [x, y, 0.33 - Math.abs(x) * 0.18], [0.07, 0.06, 0.05]);
    b.add('box', '#fffaf0', [0.58, 0.1, 0.32], [0.24, 0.25, 0.09]).add('box', INK, [0.61, 0.09, 0.37], [0.14, 0.16, 0.06]).add('box', INK, [0.72, -0.12, 0.26], [0.24, 0.045, 0.12], [0, 0, 0.35]);
  },
  phoenix(b) {
    const flame = ['#ffd75a', '#ff9d3c', '#ef5a35', '#c9353f'];
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const a = 0.15 + i * 0.3, l = 1.05 - i * 0.09;
        b.add('gem', flame[Math.min(3, i)], [s * Math.cos(a) * l * 0.62, 0.08 + Math.sin(a) * l * 0.72, -0.02 - i * 0.03], [0.14, l * 0.5, 0.07], [0, 0, s * (a - Math.PI / 2)]);
      }
    }
    for (const [x, l, c] of [[-0.22, 0.42, 2], [0.22, 0.42, 2], [0, 0.56, 1]] as const) b.add('gem', flame[c], [x, -0.6, 0], [0.13, l, 0.07], [0, 0, x * 1.4]);
    b.add('ball', BONE, [0, 0, 0.16], [0.24, 0.34, 0.22]);
    for (const y of [0.1, -0.02, -0.14]) b.add('box', '#d8573e', [0, y, 0.34], [0.26, 0.045, 0.08]);
    b.rod(BONE, [0, 0.26, 0.16], [0, 0.5, 0.2], 0.08).add('ball', BONE, [0, 0.62, 0.24], [0.22, 0.2, 0.22]).add('cone', GOLD, [0.02, 0.55, 0.5], [0.09, 0.24, 0.09], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) b.add('box', INK, [s * 0.1, 0.65, 0.42], [0.09, 0.11, 0.06]);
    for (const x of [-0.1, 0, 0.1]) b.add('cone', flame[1], [x, 0.88 - Math.abs(x), 0.2], [0.06, 0.26, 0.05], [0, 0, -x * 4]);
  },
  meteorite(b) {
    b.add('rock', '#453a52', [0, 0, 0.05], [0.84, 0.76, 0.6], [0.3, 0.2, 0.5]).add('rock', '#594c66', [-0.26, 0.2, 0.22], [0.52, 0.46, 0.44], [1, 2, 0]);
    bones(b, '#ff7a2e', [[-0.62, -0.1, 0.5], [-0.24, -0.16, 0.66], [0.06, 0.1, 0.68], [0.3, 0.02, 0.6], [0.6, 0.24, 0.42]], 0.05);
    bones(b, '#ffd75a', [[-0.24, -0.16, 0.67], [-0.1, -0.48, 0.52]], 0.045); bones(b, '#ffd75a', [[0.06, 0.1, 0.69], [0.12, 0.46, 0.52]], 0.045);
    for (const [x, y] of [[0.42, -0.3], [-0.42, 0.36], [0.02, -0.34]]) b.add('disc', '#2a2036', [x, y, 0.54], [0.13, 0.07, 0.13], [Math.PI / 2, 0, 0]);
    for (const [x, y, s, c] of [[0.62, 0.66, 0.42, '#ff9d3c'], [0.86, 0.5, 0.3, '#ffd75a'], [0.44, 0.88, 0.32, '#ef5a35']] as const) b.add('cone', c, [x, y, -0.06], [0.2, s * 1.6, 0.14], [0, 0, -0.8]);
  },
  // Wears a crown. Earned it.
  'missing-link'(b) {
    b.add('ball', BONE, [0, 0.1, 0.08], [0.7, 0.58, 0.5]).add('box', shade(BONE, 0.05), [0, -0.34, 0.34], [0.8, 0.42, 0.62], [0.15, 0, 0]);
    b.add('box', shade(BONE, -0.12), [0, -0.78, 0.24], [0.7, 0.18, 0.56], [0.25, 0, 0]);
    for (let i = 0; i < 6; i++) b.add('cone', '#fffaf0', [-0.3 + i * 0.12, -0.6, 0.62], [0.06, 0.2, 0.06], [Math.PI, 0, 0]);
    for (const s of [-1, 1]) {
      b.add('box', INK, [s * 0.3, 0.12, 0.5], [0.3, 0.32, 0.16]).add('gem', '#6ff0d8', [s * 0.3, 0.12, 0.6], [0.09, 0.11, 0.06]);
      b.add('box', INK, [s * 0.12, -0.28, 0.66], [0.08, 0.1, 0.08]);
    }
    b.add('disc', GOLD, [0, 0.62, 0.08], [0.52, 0.2, 0.44]);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.22; b.add('cone', GOLD, [Math.cos(a) * 0.46, 0.84, 0.08 + Math.sin(a) * 0.38], [0.12, 0.34, 0.12]); }
    for (const [x, c] of [[-0.3, '#e5483f'], [0, '#6ff0d8'], [0.3, '#b06bff']] as const) b.add('gem', c, [x, 0.62, 0.52 - Math.abs(x) * 0.3], [0.09, 0.1, 0.06]);
  },
};

const cache = new Map<string, THREE.BufferGeometry>();
export function relicGeometry(id: string): THREE.BufferGeometry {
  let g = cache.get(id);
  if (!g) { const b = new Builder(); MODELS[id](b); cache.set(id, (g = b.bake())); }
  return g;
}

/** A flat star with `points` points. */
function star(points: number, outer: number, inner: number) {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? inner : i % 4 ? outer * 0.8 : outer;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(s);
}
const haloShape = star(12, 2.1, 1.05), glintShape = star(4, 0.62, 0.11);
const haloMat = new THREE.MeshBasicMaterial({ color: '#ffce5c', transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide });
// Marked transparent so it is drawn after the rock instead of being painted over by it.
const glintMat = new THREE.MeshBasicMaterial({ color: '#fffbe0', transparent: true, depthWrite: false, side: THREE.DoubleSide });
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

/** A rare find. Nothing shows on the rock but a glint, until it starts to crack. */
export class RelicNode {
  readonly group = new THREE.Group();
  /** How far the rock sticks out here. */
  readonly z: number;
  private cracks: THREE.Mesh[] = [];
  private pit: THREE.Mesh;
  private model: THREE.Mesh;
  private halo = new THREE.Mesh(haloShape, haloMat);
  private glint = new THREE.Mesh(glintShape, glintMat);
  private punch = 0;
  private reveal = -1;
  private phase: number;
  hits = 0;

  /** `asleep` ones cannot be seen, heard or hit. */
  constructor(readonly placed: Placed<Relic>, private rock: string, surface: (x: number, y: number) => number, material: THREE.Material, public asleep = false) {
    const { item, x, y, radius } = placed;
    const random = rng(`relic${item.id}`);
    this.phase = random() * 6;
    let top = surface(x, y);
    for (let i = 0; i < 8; i++) top = Math.max(top, surface(x + Math.cos(i * 0.785) * 0.7, y + Math.sin(i * 0.785) * 0.7));
    this.z = top;
    this.group.position.set(x, y, 0);

    // Each hit spreads the cracks, and what is behind them starts to shine through.
    for (let k = 1; k < RELIC_HITS; k++) {
      const b = new Builder();
      const arms = 3 + k;
      for (let i = 0; i < arms; i++) {
        let a = (i / arms) * Math.PI * 2 + random() * 0.8, px = 0, py = 0;
        for (let s = 0; s <= k; s++) {
          const l = radius * (0.2 + random() * 0.16), nx = px + Math.cos(a) * l, ny = py + Math.sin(a) * l;
          const from: V3 = [px, py, surface(x + px, y + py) + 0.07], to: V3 = [nx, ny, surface(x + nx, y + ny) + 0.07];
          b.rod(s < k - 1 ? '#ffd75a' : INK, from, to, 0.075 - s * 0.012);
          px = nx; py = ny; a += (random() - 0.5) * 1.3;
        }
      }
      const mesh = new THREE.Mesh(b.bake(), glowMat);
      mesh.visible = false;
      this.cracks.push(mesh);
    }

    const b = new Builder();
    b.add('disc', '#231a2e', [0, 0, top + 0.22], [radius * 1.02, 0.1, radius * 0.98], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2, r = 0.2 + random() * 0.14;
      b.add('rock', shade(rock, random() * 0.4 - 0.25), [Math.cos(a) * radius * 1.05, Math.sin(a) * radius * 1.05, top + 0.2], r, [random() * 3, random() * 3, 0]);
    }
    this.pit = new THREE.Mesh(b.bake(), material);
    this.model = new THREE.Mesh(relicGeometry(item.id), material);
    // Behind the pit, so only the rays show and the find stands out against the dark.
    this.halo.position.z = top + 0.1;
    this.glint.position.set((random() - 0.5) * 0.5, (random() - 0.5) * 0.5, top + 0.3);
    this.pit.visible = this.model.visible = this.halo.visible = this.glint.visible = false;
    this.group.add(...this.cracks, this.pit, this.model, this.halo, this.glint);
  }

  get found() { return this.hits >= RELIC_HITS; }

  hit(particles: Particles) {
    if (this.found) { this.reveal = 0.35; return; }
    this.hits++;
    this.punch = 1;
    this.cracks.forEach((c, i) => (c.visible = i === this.hits - 1));
    const { x, y } = this.group.position;
    const stone = [shade(this.rock, 0.2), shade(this.rock, -0.2), '#ffd75a'];
    particles.burst(x, y, this.z + 0.3, stone, this.found ? 40 : 14, this.found ? 8 : 4.5);
    if (this.found) {
      this.reveal = 0;
      this.pit.visible = this.model.visible = this.halo.visible = true;
      particles.burst(x, y, this.z + 0.8, ['#fff6c8', GOLD, '#ff9d3c'], 46, 10, 0.13);
    }
  }
  open() { this.hits = RELIC_HITS; this.reveal = 10; this.pit.visible = this.model.visible = this.halo.visible = true; }

  /** `near` is 0 to 1: how close the lantern is. Without a pointer it is null, and glints come by themselves. */
  update(dt: number, time: number, hovered: boolean, near: number | null, calm: boolean) {
    this.punch = Math.max(0, this.punch - dt * 6);
    this.group.position.x = this.placed.x + (calm ? 0 : Math.sin(time * 90) * this.punch * 0.08);
    if (!this.found) {
      const wave = Math.max(0, Math.sin(time * 2.2 + this.phase));
      const size = this.hits ? 0 : near === null ? (calm ? 0.35 : 0.85 * wave ** 30) : near * (calm ? 0.6 : 0.2 + wave ** 6);
      this.glint.visible = size > 0.1;
      this.glint.scale.setScalar(size);
      this.glint.rotation.z = calm ? 0 : wave * 0.5;
      return;
    }
    this.glint.visible = false;
    this.reveal += dt;
    const t = calm ? 10 : this.reveal;
    const grow = Math.min(1, t * 3.5), pop = t < 1.2 ? 1 + Math.sin((t / 1.2) * Math.PI) * 0.6 : 1;
    this.model.scale.setScalar(this.placed.radius * 0.98 * grow * pop * (hovered ? 1.07 : 1));
    this.model.position.z = this.z + 0.95;
    this.model.position.y = calm ? 0 : Math.sin(time * 1.7 + this.phase) * 0.07;
    const spin = t < 1.5 ? (1 - (1 - t / 1.5) ** 3) * Math.PI * 4 : 0;
    this.model.rotation.y = spin + (calm ? -0.25 : Math.sin(time * 1.1 + this.phase) * 0.35);
    this.halo.rotation.z = calm ? 0 : time * 0.25;
    this.halo.scale.setScalar(this.placed.radius * 0.84 * grow * (calm ? 1 : pop + Math.sin(time * 2.3) * 0.04));
  }

  dispose() { this.cracks.forEach((c) => c.geometry.dispose()); this.pit.geometry.dispose(); }
}
