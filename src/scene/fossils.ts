import type * as THREE from 'three';
import type { Family } from '../lib/geology/types';
import { BONE } from './palette';
import { Builder, shade } from './build';

/** What it was lifted with tints the bone: iron for barbells, bluish for machines. */
const TINT: Record<string, string> = {
  barbell: '#e3d3bd', dumbbell: '#f3dfb4', machine: '#d9e0e6', kettlebell: '#e8c9b4', none: BONE,
};
export const boneTint = (equipment: string) => TINT[equipment] ?? BONE;

const DARK = '#3a2c3c';
type V3 = [number, number, number];

/** Every model faces +z and fits in a circle of radius 1 or so. */
const MODELS: Record<Family, (b: Builder, bone: string) => void> = {
  // A ribcage.
  chest(b, bone) {
    b.rod(bone, [0, 0.85, 0.15], [0, -0.45, 0.3], 0.11);
    b.add('rock', bone, [0, 0.95, 0.1], [0.2, 0.15, 0.15]);
    for (let i = 0; i < 5; i++) {
      const y = 0.68 - i * 0.3;
      const w = 0.62 + Math.sin(((i + 1) / 5.5) * Math.PI) * 0.36;
      for (const s of [-1, 1]) {
        const tone = shade(bone, i % 2 ? -0.06 : 0.05);
        const pts: V3[] = [[0, y, 0.28], [s * w * 0.6, y + 0.1, 0.36], [s * w, y - 0.06, 0.02], [s * w * 0.78, y - 0.22, -0.3]];
        for (let k = 0; k < 3; k++) b.rod(tone, pts[k], pts[k + 1], 0.085);
        b.add('rock', tone, pts[1], 0.1).add('rock', tone, pts[2], 0.1);
      }
    }
  },
  // A curling spine with a small skull.
  back(b, bone) {
    const n = 9;
    const at = (i: number): V3 => {
      const t = i / (n - 1);
      return [Math.sin(t * Math.PI * 1.6) * 0.45 - 0.1, 0.75 - t * 1.7, 0.1 + Math.sin(t * Math.PI) * 0.15];
    };
    for (let i = 0; i < n; i++) {
      const [x, y, z] = at(i);
      const s = 1 - Math.abs(i - 3.5) * 0.09;
      const tone = shade(bone, i % 2 ? -0.07 : 0.04);
      b.add('box', tone, [x, y, z], [0.26 * s, 0.17, 0.24], [0, 0, 0.1 * i]);
      b.rod(tone, [x - 0.5 * s, y - 0.1, z - 0.1], [x + 0.5 * s, y + 0.06, z - 0.1], 0.06);
      b.rod(tone, [x, y, z + 0.08], [x, y + 0.06, z + 0.42 * s], 0.07, 'cone');
    }
    b.add('rock', bone, [-0.08, 0.98, 0.18], [0.32, 0.24, 0.3]);
    b.add('box', DARK, [-0.2, 1.02, 0.42], 0.09).add('box', DARK, [0.05, 1.02, 0.43], 0.09);
  },
  // The classic big bone, crossed with a smaller one.
  legs(b, bone) {
    const femur = (a: V3, c: V3, r: number, tone: THREE.Color) => {
      b.rod(tone, a, c, r);
      const dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy);
      const px = (-dy / l) * r * 1.15, py = (dx / l) * r * 1.15;
      for (const [x, y, z] of [a, c]) {
        b.add('ball', tone, [x + px, y + py, z], r * 1.55).add('ball', tone, [x - px, y - py, z], r * 1.55);
      }
    };
    femur([0.6, 0.62, -0.1], [-0.62, -0.5, -0.1], 0.12, shade(bone, -0.14));
    femur([-0.78, 0.66, 0.2], [0.8, -0.72, 0.2], 0.2, shade(bone, 0.03));
  },
  // A three-horned skull.
  shoulders(b, bone) {
    b.add('disc', shade(bone, -0.1), [0, 0.28, -0.18], [0.95, 0.12, 0.8], [Math.PI / 2 - 0.2, 0, 0]);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.02 + (i / 6) * 0.96);
      b.add('cone', bone, [Math.cos(a) * 0.98, 0.28 + Math.sin(a) * 0.82, -0.18], [0.13, 0.3, 0.1], [0, 0, a - Math.PI / 2]);
    }
    b.add('ball', bone, [0, 0.02, 0.16], [0.5, 0.48, 0.46]);
    b.add('box', shade(bone, 0.05), [0, -0.42, 0.34], [0.5, 0.5, 0.42], [0.25, 0, 0]);
    b.add('cone', shade(bone, -0.08), [0, -0.78, 0.4], [0.24, 0.34, 0.22], [Math.PI, 0, 0]);
    for (const s of [-1, 1]) {
      b.rod(bone, [s * 0.28, 0.3, 0.35], [s * 0.62, 1.05, 0.75], 0.12, 'cone');
      b.add('box', DARK, [s * 0.26, 0.04, 0.56], [0.18, 0.15, 0.12]);
    }
    b.rod(bone, [0, -0.22, 0.5], [0, 0.12, 0.95], 0.11, 'cone');
  },
  // A very small arm from a very large dinosaur.
  arms(b, bone) {
    b.rod(bone, [-0.72, 0.72, 0], [0.1, 0.22, 0.16], 0.15);
    b.add('ball', bone, [-0.76, 0.75, 0], 0.26).add('ball', bone, [0.14, 0.2, 0.16], 0.21);
    b.rod(shade(bone, -0.05), [0.14, 0.2, 0.2], [-0.06, -0.42, 0.26], 0.1);
    b.rod(shade(bone, 0.05), [0.28, 0.14, 0.12], [0.12, -0.42, 0.2], 0.08);
    b.add('rock', bone, [0.03, -0.48, 0.24], 0.19);
    for (const [x, y] of [[-0.36, -0.82], [0.06, -0.95], [0.44, -0.76]]) {
      b.rod(bone, [0.03, -0.5, 0.24], [x, y, 0.34], 0.07);
      b.rod(shade(bone, -0.25), [x, y, 0.34], [x * 1.3 + 0.04, y - 0.3, 0.46], 0.09, 'cone');
    }
  },
  // A trilobite. Note the six-pack.
  core(b, bone) {
    b.add('ball', bone, [0, 0.72, 0.06], [0.72, 0.4, 0.3]);
    for (const s of [-1, 1]) {
      b.add('rock', DARK, [s * 0.36, 0.78, 0.3], [0.13, 0.1, 0.09]);
      b.rod(bone, [s * 0.22, 1.02, 0.1], [s * 0.6, 1.42, 0.18], 0.04);
    }
    for (let i = 0; i < 6; i++) {
      const y = 0.36 - i * 0.24;
      const w = 0.68 - i * 0.075;
      const tone = shade(bone, i % 2 ? -0.1 : 0.04);
      b.add('box', tone, [0, y, 0.2], [0.26, 0.19, 0.3]);
      for (const s of [-1, 1]) {
        b.add('box', tone, [s * (0.14 + w * 0.32), y, 0.12], [w * 0.55, 0.19, 0.24], [0, s * 0.3, s * -0.12]);
        b.rod(tone, [s * w * 0.8, y - 0.03, 0.04], [s * (w + 0.2), y - 0.2, 0], 0.07, 'cone');
      }
    }
    b.add('ball', shade(bone, -0.05), [0, -1.06, 0.08], [0.26, 0.2, 0.18]);
  },
  // An ammonite, running in circles.
  cardio(b, bone) {
    const n = 26;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const a = t * Math.PI * 4.2;
      const r = 0.06 + t * t * 0.72 + t * 0.08;
      const s = 0.07 + t * 0.21;
      b.add(i % 2 ? 'rock' : 'ball', shade(bone, i % 2 ? -0.16 : 0.04), [Math.cos(a) * r, Math.sin(a) * r, 0.08 + (1 - t) * 0.16], [s, s, s * 1.1], [0, 0, a]);
    }
  },
  // A suspicious egg.
  other(b, bone) {
    b.add('ball', bone, [0, -0.12, 0.1], [0.68, 0.72, 0.6]).add('ball', bone, [0, 0.22, 0.1], [0.54, 0.74, 0.5]);
    for (const [x, y, z, s] of [[-0.3, 0.25, 0.52, 0.14], [0.26, -0.1, 0.62, 0.18], [0.1, 0.55, 0.5, 0.11], [-0.2, -0.45, 0.56, 0.12]]) {
      b.add('rock', '#c98f6b', [x, y, z], [s, s, 0.07]);
    }
    b.add('box', DARK, [0.02, 0.2, 0.62], [0.3, 0.05, 0.06], [0, 0, 0.6]).add('box', DARK, [0.2, 0.16, 0.6], [0.24, 0.05, 0.06], [0, 0, -0.7]);
  },
};

const cache = new Map<string, THREE.BufferGeometry>();

/** Shared between all fossils of the same family and equipment. */
export function fossilGeometry(family: Family, equipment: string): THREE.BufferGeometry {
  const bone = boneTint(equipment);
  const key = `${family}${bone}`;
  let g = cache.get(key);
  if (!g) {
    const b = new Builder();
    MODELS[family](b, bone);
    cache.set(key, (g = b.bake()));
  }
  return g;
}
