import * as THREE from 'three';
import type { Family } from '../lib/geology/types';
import { rng } from '../lib/geology/util';
import { Builder, shade } from './build';
import { BONE, ROCK } from './palette';

/**
 * Living exercises. Each muscle family is the living version of the fossil it leaves behind, built
 * from jointed parts. They face +x, stand on y = 0, and are roughly 1.5 units tall.
 */
type V3 = [number, number, number];
const INK = '#2a1b33';
const WHITE = '#fffaf0';
const TOOTH = '#fff3d8';

interface Look { main: THREE.Color; dark: THREE.Color; light: THREE.Color; belly: THREE.Color; accent: string; band: string; random: () => number }
type Parts = Record<string, THREE.Object3D>;

/** Every family, plus the one that is nobody's exercise. */
export type Breed = Family | 'link';

class Rig {
  readonly root = new THREE.Group();
  readonly parts: Parts = {};
  readonly rest: Record<string, THREE.Vector3> = {};
  private geometries: THREE.BufferGeometry[] = [];
  constructor(private material: THREE.Material) {}

  /** Adds a joint at `at`. Everything drawn in it is relative to that joint. */
  part(name: string, at: V3, draw: (b: Builder) => void, parent = 'root'): this {
    const b = new Builder();
    draw(b);
    const g = b.bake();
    this.geometries.push(g);
    const mesh = new THREE.Mesh(g, this.material);
    mesh.position.set(...at);
    (this.parts[parent] ?? this.root).add(mesh);
    this.parts[name] = mesh;
    this.rest[name] = mesh.position.clone();
    return this;
  }
  dispose() { this.geometries.forEach((g) => g.dispose()); }
}

/** Big eyes do most of the work at this size. `lids` is a separate part, so they can blink. */
function face(rig: Rig, look: Look, o: { x: number; y: number; z: number; size?: number; parent?: string; brow?: boolean }) {
  const s = o.size ?? 1;
  const eyes = (draw: (b: Builder, side: number) => void) => (b: Builder) => { for (const side of [-1, 1]) draw(b, side); };
  rig.part('eyes', [o.x, o.y, 0], eyes((b, side) => {
    const z = side * o.z;
    b.add('box', WHITE, [0, 0, z], [0.24 * s, 0.27 * s, 0.09]);
    b.add('box', INK, [0.035 * s, -0.01, z + side * 0.04], [0.14 * s, 0.19 * s, 0.06]);
    b.add('box', WHITE, [0.075 * s, 0.05 * s, z + side * 0.065], [0.06 * s, 0.065 * s, 0.04]);
    if (o.brow) b.add('box', look.dark, [0.01, 0.18 * s, z + side * 0.03], [0.3 * s, 0.08, 0.13], [0, 0, -0.28]);
  }), o.parent ?? 'head');
  rig.part('lids', [o.x, o.y, 0], eyes((b, side) => {
    b.add('box', look.main, [0.01, 0, side * (o.z + 0.06)], [0.27 * s, 0.3 * s, 0.1]);
    b.add('box', look.dark, [0.01, -0.06 * s, side * (o.z + 0.1)], [0.25 * s, 0.05, 0.05]);
  }), o.parent ?? 'head');
  rig.parts.lids.visible = false;
}

const toes = (b: Builder, x: number, y: number, z: number, w: number) => {
  for (const k of [-1, 0, 1]) b.add('box', TOOTH, [x, y, z + k * w * 0.34], [0.09, 0.08, w * 0.22]);
};
const stubLeg = (look: Look, h: number, r: number) => (b: Builder) => {
  b.add('ball', look.main, [0, -0.02, 0], [r * 1.25, r * 1.3, r]);
  b.rod(look.main, [0, 0, 0], [0, -h + 0.06, 0], r * 0.85);
  b.add('box', look.dark, [0.03, -h + 0.07, 0], [r * 2.1, 0.14, r * 1.8]);
  toes(b, 0.03 + r * 1.05, -h + 0.05, 0, r * 1.8);
};
function fourLegs(rig: Rig, look: Look, x: number, y: number, z: number, r: number, front = 1) {
  rig.part('legFL', [x, y, z], stubLeg(look, y, r * front)).part('legFR', [x, y, -z], stubLeg(look, y, r * front));
  rig.part('legBL', [-x, y, z], stubLeg(look, y, r)).part('legBR', [-x, y, -z], stubLeg(look, y, r));
}
const spots = (b: Builder, look: Look, at: V3[], size: number) => {
  for (const [x, y, z] of at) for (const s of [-1, 1]) b.add('rock', look.dark, [x, y, z * s], [size * (0.8 + look.random() * 0.5), size * (0.8 + look.random() * 0.4), 0.07]);
};
const sweatband = (b: Builder, color: string, at: V3, r: number, tilt = 0) => b.add('disc', color, at, [r, 0.1, r], [0, 0, tilt]);

const SPECIES: Record<Breed, (rig: Rig, look: Look) => void> = {
  /** A runner that has never skipped leg day. */
  legs(rig, look) {
    rig.part('body', [0, 1.02, 0], (b) => {
      b.add('ball', look.main, [0, 0, 0], [0.5, 0.33, 0.31], [0, 0, 0.25]);
      b.add('ball', look.belly, [0.12, -0.1, 0], [0.4, 0.26, 0.26], [0, 0, 0.3]);
      b.rod(look.main, [0.3, 0.1, 0], [0.56, 0.5, 0], 0.16);
      for (let i = 0; i < 4; i++) b.add('box', look.accent, [-0.3 + i * 0.17, 0.25 + i * 0.045, 0], [0.08, 0.14, 0.36 - Math.abs(i - 1.5) * 0.05], [0, 0, 0.25]);
    });
    rig.part('tail', [-0.4, -0.03, 0], (b) => {
      b.rod(look.main, [0.1, 0, 0], [-0.5, 0.12, 0], 0.18).add('cone', look.main, [-0.78, 0.2, 0], [0.16, 0.7, 0.15], [0, 0, Math.PI / 2 - 0.25]);
      b.add('box', look.accent, [-0.3, 0.15, 0], [0.09, 0.22, 0.32], [0, 0, 0.2]).add('box', look.accent, [-0.56, 0.2, 0], [0.09, 0.2, 0.26], [0, 0, 0.2]);
    }, 'body');
    rig.part('head', [0.56, 0.55, 0], (b) => {
      b.add('ball', look.main, [0.02, 0.1, 0], [0.31, 0.28, 0.26]);
      b.add('box', look.main, [0.34, 0.03, 0], [0.36, 0.22, 0.3]).add('box', look.belly, [0.32, -0.1, 0], [0.36, 0.08, 0.27]);
      b.add('box', INK, [0.37, -0.05, 0], [0.32, 0.035, 0.31]).add('box', INK, [0.5, 0.1, 0], [0.05, 0.05, 0.2]);
      sweatband(b, look.band, [-0.02, 0.22, 0], 0.29, 0.2);
      b.add('box', look.band, [-0.34, 0.2, 0], [0.2, 0.07, 0.05], [0, 0, 0.5]);
    }, 'body');
    face(rig, look, { x: 0.1, y: 0.1, z: 0.23 });
    const arm = (b: Builder) => b.rod(look.main, [0, 0, 0], [0.16, -0.16, 0], 0.06).rod(look.dark, [0.16, -0.16, 0], [0.28, -0.1, 0], 0.05);
    rig.part('armL', [0.36, -0.02, 0.24], arm, 'body').part('armR', [0.36, -0.02, -0.24], arm, 'body');
    // Those thighs.
    const leg = (b: Builder) => {
      b.add('ball', look.light, [0.02, -0.08, 0], [0.33, 0.4, 0.2], [0, 0, -0.25]);
      b.add('rock', look.accent, [-0.04, 0.08, 0], [0.16, 0.08, 0.215]);
      b.rod(look.main, [0.08, -0.36, 0], [-0.12, -0.6, 0], 0.11).rod(look.dark, [-0.12, -0.58, 0], [0, -0.86, 0], 0.08);
      b.add('box', look.dark, [0.11, -0.88, 0], [0.36, 0.12, 0.24]);
      toes(b, 0.3, -0.89, 0, 0.26);
    };
    rig.part('legL', [-0.04, 0.95, 0.27], leg).part('legR', [-0.04, 0.95, -0.27], leg);
  },

  /** All spine, all plates. */
  back(rig, look) {
    fourLegs(rig, look, 0.42, 0.46, 0.25, 0.17);
    rig.part('body', [0, 0.74, 0], (b) => {
      b.add('ball', look.main, [-0.04, 0.06, 0], [0.76, 0.46, 0.4]);
      b.add('ball', look.belly, [0, -0.14, 0], [0.62, 0.3, 0.35]);
      spots(b, look, [[-0.34, 0.12, 0.34], [0.02, 0.2, 0.36], [0.34, 0.06, 0.34]], 0.1);
    });
    const plate = (size: number) => (b: Builder) => {
      b.add('gem', look.accent, [0, size * 0.75, 0], [size * 0.62, size, 0.09]);
      b.add('gem', shade(look.accent, 0.45), [0, size * 0.6, 0], [size * 0.34, size * 0.6, 0.12]);
    };
    [[-0.66, 0.22, 0.2], [-0.42, 0.38, 0.29], [-0.12, 0.46, 0.36], [0.2, 0.42, 0.32], [0.48, 0.28, 0.22]].forEach(([x, y, s], i) => {
      rig.part(`plate${i}`, [x, y, i % 2 ? 0.08 : -0.08], plate(s), 'body');
    });
    rig.part('tail', [-0.64, 0.02, 0], (b) => {
      b.rod(look.main, [0.12, 0, 0], [-0.42, -0.06, 0], 0.2).add('cone', look.main, [-0.66, -0.06, 0], [0.18, 0.6, 0.16], [0, 0, Math.PI / 2]);
      for (const x of [-0.56, -0.76]) for (const s of [-1, 1]) b.rod(TOOTH, [x, 0.02, s * 0.06], [x - 0.12, 0.28, s * 0.22], 0.06, 'cone');
    }, 'body');
    rig.part('head', [0.68, -0.04, 0], (b) => {
      b.rod(look.main, [-0.12, 0, 0], [0.14, 0.05, 0], 0.18);
      b.add('ball', look.main, [0.28, 0.08, 0], [0.31, 0.25, 0.24]);
      b.add('box', look.light, [0.52, 0, 0], [0.2, 0.2, 0.28]).add('box', INK, [0.5, -0.06, 0], [0.2, 0.035, 0.29]).add('box', INK, [0.6, 0.06, 0], [0.04, 0.05, 0.17]);
      for (const s of [-1, 1]) b.add('box', '#f58aa0', [0.36, -0.05, s * 0.23], [0.1, 0.07, 0.04]);
    }, 'body');
    face(rig, look, { x: 0.3, y: 0.13, z: 0.22, size: 0.95 });
  },

  /** Three horns and a frill, just like its skull. */
  shoulders(rig, look) {
    fourLegs(rig, look, 0.36, 0.44, 0.26, 0.17, 1.25);
    rig.part('body', [-0.04, 0.72, 0], (b) => {
      b.add('ball', look.main, [0, 0, 0], [0.64, 0.42, 0.4]).add('ball', look.main, [0.28, 0.1, 0], [0.4, 0.4, 0.46]);
      b.add('ball', look.belly, [0.02, -0.14, 0], [0.54, 0.28, 0.34]);
      spots(b, look, [[-0.34, 0.12, 0.31], [-0.06, 0.2, 0.35], [-0.18, -0.06, 0.38]], 0.09);
    });
    rig.part('tail', [-0.56, 0.02, 0], (b) => b.add('cone', look.main, [-0.22, -0.02, 0], [0.2, 0.62, 0.18], [0, 0, Math.PI / 2 + 0.2]), 'body');
    rig.part('head', [0.56, 0.16, 0], (b) => {
      const tilt = 0.5;
      b.add('disc', look.accent, [-0.02, 0.22, 0], [0.56, 0.1, 0.6], [0, 0, Math.PI / 2 - tilt]);
      b.add('disc', look.light, [0.04, 0.2, 0], [0.4, 0.1, 0.43], [0, 0, Math.PI / 2 - tilt]);
      // Studs along the rim, following the frill's tilt.
      for (let i = 0; i < 7; i++) {
        const a = (i / 6 - 0.5) * 3.3;
        b.add('rock', TOOTH, [-0.02 + Math.sin(tilt) * Math.cos(a) * 0.56, 0.22 + Math.cos(tilt) * Math.cos(a) * 0.56, Math.sin(a) * 0.6], 0.1);
      }
      b.add('ball', look.main, [0.24, 0, 0], [0.34, 0.29, 0.28]);
      b.add('box', look.main, [0.5, -0.1, 0], [0.26, 0.24, 0.28]).add('rock', look.dark, [0.64, -0.14, 0], [0.13, 0.17, 0.13]);
      b.add('box', INK, [0.5, -0.17, 0], [0.22, 0.035, 0.29]);
      for (const s of [-1, 1]) b.rod(TOOTH, [0.24, 0.2, s * 0.16], [0.62, 0.62, s * 0.24], 0.1, 'cone');
      b.rod(TOOTH, [0.54, 0, 0], [0.74, 0.26, 0], 0.09, 'cone');
    }, 'body');
    face(rig, look, { x: 0.32, y: 0.03, z: 0.25, size: 0.95, brow: true });
  },

  /** Curls every day. The arms have not noticed. */
  arms(rig, look) {
    rig.part('body', [0, 0.9, 0], (b) => {
      b.add('ball', look.main, [0, 0, 0], [0.42, 0.5, 0.36], [0, 0, -0.35]);
      b.add('ball', look.belly, [0.12, -0.04, 0], [0.34, 0.42, 0.29], [0, 0, -0.35]);
      for (let i = 0; i < 4; i++) b.add('cone', look.accent, [-0.08 - i * 0.12, 0.5 - i * 0.2, 0], [0.09, 0.2, 0.08], [0, 0, 0.7 + i * 0.12]);
    });
    rig.part('tail', [-0.28, -0.2, 0], (b) => {
      b.rod(look.main, [0.1, 0.04, 0], [-0.36, -0.1, 0], 0.23).add('cone', look.main, [-0.66, -0.12, 0], [0.21, 0.72, 0.19], [0, 0, Math.PI / 2 + 0.02]);
      b.add('box', look.accent, [-0.3, 0.08, 0], [0.09, 0.18, 0.3]).add('box', look.accent, [-0.56, 0.04, 0], [0.08, 0.16, 0.24]);
    }, 'body');
    rig.part('head', [0.16, 0.58, 0], (b) => {
      b.add('ball', look.main, [0.04, 0.14, 0], [0.38, 0.32, 0.31]);
      b.add('box', look.main, [0.4, 0.12, 0], [0.5, 0.28, 0.42]);
      b.add('box', INK, [0.64, 0.2, 0], [0.05, 0.06, 0.22]);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.add('cone', TOOTH, [0.26 + i * 0.12, -0.05, s * 0.18], [0.05, 0.12, 0.05], [Math.PI, 0, 0]);
    }, 'body');
    rig.part('jaw', [0.1, -0.04, 0], (b) => {
      b.add('box', '#c2405a', [0.26, 0.0, 0], [0.42, 0.06, 0.3]).add('box', look.light, [0.26, -0.08, 0], [0.5, 0.13, 0.38]);
    }, 'head');
    face(rig, look, { x: 0.16, y: 0.22, z: 0.29, size: 1, brow: true });
    const arm = (b: Builder) => {
      b.rod(look.main, [0, 0, 0], [0.16, -0.08, 0], 0.07).rod(look.light, [0.16, -0.08, 0], [0.26, 0.04, 0], 0.06);
      b.rod('#e9ecf5', [0.3, 0.08, -0.2], [0.3, 0.08, 0.2], 0.045);
      for (const s of [-1, 1]) b.rod('#3fd0c9', [0.3, 0.08, s * 0.13], [0.3, 0.08, s * 0.24], 0.13, 'disc');
    };
    rig.part('armL', [0.32, 0.08, 0.33], arm, 'body').part('armR', [0.32, 0.08, -0.33], arm, 'body');
    const leg = (b: Builder) => {
      b.add('ball', look.main, [0, -0.04, 0], [0.26, 0.31, 0.18]);
      b.rod(look.main, [0.04, -0.2, 0], [-0.06, -0.5, 0], 0.11).add('box', look.dark, [0.08, -0.59, 0], [0.38, 0.14, 0.26]);
      toes(b, 0.28, -0.6, 0, 0.28);
    };
    rig.part('legL', [-0.06, 0.66, 0.24], leg).part('legR', [-0.06, 0.66, -0.24], leg);
  },

  /** Upper body first, upper body second. */
  chest(rig, look) {
    rig.part('body', [0, 0.62, 0], (b) => {
      b.add('ball', look.main, [-0.04, -0.02, 0], [0.28, 0.3, 0.28]);
      b.add('ball', look.main, [0.02, 0.4, 0], [0.43, 0.42, 0.52]);
      for (const s of [-1, 1]) b.add('ball', look.belly, [0.26, 0.4, s * 0.2], [0.24, 0.25, 0.23]);
      b.add('box', look.belly, [0.18, 0.06, 0], [0.2, 0.26, 0.3]);
      b.add('disc', INK, [-0.03, -0.1, 0], [0.31, 0.14, 0.31]).add('box', '#ffcf4d', [0.28, -0.1, 0], [0.07, 0.15, 0.18]);
      for (let i = 0; i < 3; i++) b.add('cone', look.accent, [-0.4 + i * 0.02, 0.6 - i * 0.22, 0], [0.1, 0.22, 0.09], [0, 0, 1.1]);
    });
    rig.part('tail', [-0.22, -0.12, 0], (b) => b.add('cone', look.main, [-0.24, -0.06, 0], [0.19, 0.66, 0.17], [0, 0, Math.PI / 2 + 0.25]), 'body');
    rig.part('head', [0.1, 0.78, 0], (b) => {
      b.add('ball', look.main, [0.04, 0.12, 0], [0.28, 0.25, 0.25]);
      b.add('ball', look.accent, [0, 0.27, 0], [0.24, 0.17, 0.21]);
      b.add('box', look.belly, [0.28, 0.02, 0], [0.22, 0.17, 0.27]).add('box', INK, [0.31, -0.01, 0], [0.19, 0.035, 0.28]).add('box', INK, [0.39, 0.07, 0], [0.03, 0.05, 0.15]);
    }, 'body');
    face(rig, look, { x: 0.14, y: 0.13, z: 0.22, size: 0.85, brow: true });
    const arm = (s: number) => (b: Builder) => {
      b.add('ball', look.light, [0, -0.02, s * 0.04], [0.22, 0.22, 0.19]);
      b.add('ball', look.main, [0.06, -0.24, s * 0.1], [0.16, 0.2, 0.15]).rod(look.main, [0.08, -0.32, s * 0.1], [0.24, -0.5, s * 0.06], 0.13);
      b.add('rock', look.dark, [0.28, -0.54, s * 0.05], 0.15);
    };
    rig.part('armL', [0.02, 0.5, 0.5], arm(1), 'body').part('armR', [0.02, 0.5, -0.5], arm(-1), 'body');
    const leg = (b: Builder) => {
      b.rod(look.main, [0, 0.04, 0], [0, -0.28, 0], 0.13).add('box', look.dark, [0.06, -0.33, 0], [0.32, 0.13, 0.24]);
      toes(b, 0.23, -0.34, 0, 0.25);
    };
    rig.part('legL', [-0.03, 0.4, 0.16], leg).part('legR', [-0.03, 0.4, -0.16], leg);
  },

  /** A trilobite with a visible six-pack. It folds in the middle. */
  core(rig, look) {
    const segment = (b: Builder, x: number, s: number, odd: boolean) => {
      b.add('ball', odd ? look.accent : look.main, [x, 0.02, 0], [0.16, 0.44 * s, 0.54 * s]);
      b.add('box', odd ? shade(look.accent, 0.35) : look.light, [x, 0.38 * s, 0], [0.15, 0.12, 0.26 * s]);
      for (const k of [-1, 1]) b.rod(TOOTH, [x, -0.06, k * 0.48 * s], [x - 0.1, -0.16, k * 0.68 * s], 0.06, 'cone');
    };
    rig.part('body', [0, 0.32, 0], (b) => { [0.02, 0.2, 0.38].forEach((x, i) => segment(b, x, 1 - i * 0.03, i % 2 === 1)); });
    rig.part('tail', [-0.06, 0, 0], (b) => {
      [-0.1, -0.27, -0.43, -0.57].forEach((x, i) => segment(b, x, 0.94 - i * 0.16, i % 2 === 0));
      b.rod(look.dark, [-0.62, 0, 0], [-0.92, 0.08, 0], 0.07, 'cone');
    }, 'body');
    rig.part('head', [0.5, 0, 0], (b) => {
      b.add('ball', look.main, [0.08, 0.02, 0], [0.3, 0.36, 0.5]).add('box', look.belly, [0.28, -0.1, 0], [0.2, 0.18, 0.48]);
      b.add('box', INK, [0.385, -0.08, 0], [0.03, 0.04, 0.22]);
      for (const s of [-1, 1]) {
        b.add('ball', look.light, [0.14, 0.32, s * 0.24], [0.16, 0.17, 0.13]);
        b.rod(look.dark, [0.28, 0.18, s * 0.1], [0.56, 0.5, s * 0.2], 0.035).add('rock', look.accent, [0.58, 0.52, s * 0.21], 0.075);
      }
    }, 'body');
    face(rig, look, { x: 0.18, y: 0.36, z: 0.33, size: 0.95 });
    const feet = (b: Builder) => { for (const x of [-0.34, 0, 0.34]) b.rod(look.dark, [x, 0.06, 0], [x + 0.05, -0.2, 0], 0.07); };
    rig.part('legL', [0, 0.2, 0.34], feet).part('legR', [0, 0.2, -0.34], feet);
  },

  /** The only snail with running shoes. Still a snail. */
  cardio(rig, look) {
    rig.part('body', [0, 0.46, 0], (b) => {
      b.add('ball', look.belly, [0.06, 0, 0], [0.72, 0.17, 0.27]);
      b.rod(look.belly, [0.46, 0, 0], [0.64, 0.4, 0], 0.18);
      b.add('cone', look.belly, [-0.72, 0, 0], [0.15, 0.4, 0.18], [0, 0, Math.PI / 2]);
    });
    rig.part('shell', [-0.14, 0.42, 0], (b) => {
      // The same spiral as the ammonite it will become.
      const n = 24;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), a = t * Math.PI * 4 - 0.9, r = 0.04 + t * 0.36, s = 0.08 + t * 0.17;
        b.add('ball', i % 2 ? look.accent : look.main, [Math.cos(a) * r, Math.sin(a) * r + 0.06, 0], [s, s, 0.34 - t * 0.1]);
      }
    }, 'body');
    rig.part('head', [0.66, 0.46, 0], (b) => {
      b.add('ball', look.belly, [0.04, 0.02, 0], [0.26, 0.22, 0.22]);
      b.add('box', INK, [0.22, -0.06, 0], [0.12, 0.035, 0.24]);
      sweatband(b, look.band, [0.02, 0.13, 0], 0.24);
      for (const s of [-1, 1]) {
        b.rod(look.belly, [0.02, 0.15, s * 0.1], [0.1, 0.44, s * 0.15], 0.055);
        b.add('box', '#f58aa0', [0.12, -0.04, s * 0.19], [0.1, 0.07, 0.05]);
      }
    }, 'body');
    face(rig, look, { x: 0.11, y: 0.48, z: 0.16, size: 0.9 });
    const shoe = (b: Builder) => {
      b.rod(look.belly, [0, 0.06, 0], [0, -0.2, 0], 0.075).rod(WHITE, [0, -0.12, 0], [0, -0.2, 0], 0.095);
      b.add('box', '#e5483f', [0.05, -0.25, 0], [0.3, 0.13, 0.19]).add('box', WHITE, [0.06, -0.31, 0], [0.34, 0.06, 0.21]).add('box', WHITE, [0.08, -0.24, 0], [0.06, 0.15, 0.2]);
    };
    rig.part('legFL', [0.34, 0.35, 0.17], shoe).part('legFR', [0.34, 0.35, -0.17], shoe);
    rig.part('legBL', [-0.36, 0.35, 0.17], shoe).part('legBR', [-0.36, 0.35, -0.17], shoe);
  },

  /** The Missing Link: all bones, one crown, no worries. */
  link(rig, look) {
    const glow = '#6ff0d8';
    rig.part('body', [0, 0.95, 0], (b) => {
      b.rod(look.main, [-0.4, -0.12, 0], [0.34, 0.26, 0], 0.11).rod(look.main, [0.34, 0.26, 0], [0.46, 0.56, 0], 0.1);
      for (let i = 0; i < 4; i++) {
        const x = -0.18 + i * 0.16, y = i * 0.08 - 0.02, r = 0.3 - Math.abs(i - 1.6) * 0.04;
        for (const s of [-1, 1]) b.rod(look.main, [x, y, 0], [x + 0.06, y - 0.16, s * r], 0.055).rod(look.main, [x + 0.06, y - 0.16, s * r], [x + 0.1, y - 0.4, s * 0.1], 0.05);
        b.add('gem', look.accent, [x - 0.04, y + 0.14, 0], [0.07, 0.13, 0.05]);
      }
      b.add('gem', glow, [0.1, -0.1, 0], [0.13, 0.17, 0.13]).add('rock', look.dark, [-0.34, -0.14, 0], [0.2, 0.16, 0.24]);
    });
    rig.part('tail', [-0.42, -0.14, 0], (b) => {
      for (let i = 0; i < 6; i++) b.add('box', i % 2 ? look.dark : look.main, [-0.08 - i * 0.14, 0.02 + i * i * 0.014, 0], [0.13, 0.2 - i * 0.022, 0.18 - i * 0.02], [0, 0, -i * 0.05]);
    }, 'body');
    rig.part('head', [0.48, 0.6, 0], (b) => {
      b.add('ball', look.main, [0.04, 0.12, 0], [0.34, 0.29, 0.29]).add('box', look.main, [0.4, 0.06, 0], [0.42, 0.22, 0.36]).add('box', INK, [0.56, 0.12, 0], [0.06, 0.06, 0.2]);
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.add('cone', WHITE, [0.3 + i * 0.12, -0.08, s * 0.15], [0.05, 0.11, 0.05], [Math.PI, 0, 0]);
      b.add('disc', look.accent, [-0.02, 0.38, 0], [0.27, 0.12, 0.27]);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.add('cone', look.accent, [-0.02 + Math.cos(a) * 0.23, 0.52, Math.sin(a) * 0.23], [0.08, 0.22, 0.08]); }
    }, 'body');
    rig.part('jaw', [0.12, -0.06, 0], (b) => b.add('box', look.main, [0.26, -0.07, 0], [0.46, 0.1, 0.32]), 'head');
    face(rig, look, { x: 0.13, y: 0.15, z: 0.26, size: 1.05 });
    const arm = (b: Builder) => b.rod(look.main, [0, 0, 0], [0.16, -0.15, 0], 0.055).rod(look.main, [0.16, -0.15, 0], [0.3, -0.06, 0], 0.05);
    rig.part('armL', [0.3, 0.06, 0.2], arm, 'body').part('armR', [0.3, 0.06, -0.2], arm, 'body');
    const leg = (b: Builder) => {
      b.rod(look.main, [0, 0, 0], [0.12, -0.36, 0], 0.09).add('ball', look.main, [0.12, -0.36, 0], 0.11).rod(look.main, [0.12, -0.36, 0], [-0.06, -0.7, 0], 0.07);
      b.add('box', look.dark, [0.07, -0.76, 0], [0.34, 0.11, 0.24]);
      toes(b, 0.25, -0.77, 0, 0.26);
    };
    rig.part('legL', [-0.26, 0.84, 0.2], leg).part('legR', [-0.26, 0.84, -0.2], leg);
  },

  /** Not finished hatching, already training. */
  other(rig, look) {
    const shell = '#fff1d2';
    const zigzag = (b: Builder, y: number, r: number, up: boolean) => {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        b.add('cone', shell, [Math.cos(a) * r, y, Math.sin(a) * r], [0.14, 0.2, 0.1], [up ? 0 : Math.PI, -a, 0]);
      }
    };
    rig.part('body', [0, 0.56, 0], (b) => {
      b.add('ball', shell, [0, -0.04, 0], [0.5, 0.42, 0.47]);
      zigzag(b, 0.2, 0.4, true);
      for (const [x, y, z] of [[0.3, 0, 0.32], [-0.1, -0.1, 0.44], [0.42, -0.14, -0.1], [-0.3, 0.06, 0.32], [0.2, 0.02, -0.4]]) b.add('rock', look.main, [x, y, z], 0.1);
    });
    rig.part('head', [0.02, 0.26, 0], (b) => {
      b.add('ball', look.accent, [0, 0.1, 0], [0.36, 0.34, 0.34]).add('box', shade(look.accent, 0.35), [0.32, 0.04, 0], [0.18, 0.16, 0.28]);
      b.add('box', INK, [0.35, 0.02, 0], [0.16, 0.035, 0.29]);
      for (const s of [-1, 1]) b.add('box', '#f58aa0', [0.24, 0, s * 0.26], [0.1, 0.07, 0.05]);
    }, 'body');
    rig.part('cap', [-0.02, 0.36, 0], (b) => { b.add('ball', shell, [0, 0.08, 0], [0.34, 0.2, 0.33]); zigzag(b, 0.02, 0.28, false); b.add('rock', look.main, [0.12, 0.22, 0.14], 0.09); }, 'head');
    face(rig, { ...look, main: new THREE.Color(look.accent) }, { x: 0.18, y: 0.14, z: 0.28 });
    const leg = (b: Builder) => { b.rod(look.accent, [0, 0.04, 0], [0, -0.22, 0], 0.08).add('box', shade(look.accent, -0.25), [0.06, -0.25, 0], [0.28, 0.1, 0.2]); };
    rig.part('legL', [0, 0.3, 0.17], leg).part('legR', [0, 0.3, -0.17], leg);
  },
};

const ACCENT: Record<Breed, string> = {
  link: '#ffc53a',
  legs: '#8a4a22', back: '#ff9d3c', shoulders: '#ff8052', arms: '#ffd45e', chest: '#ffb347', core: '#ffd75a', cardio: '#fff0cf', other: '#6fc7a0',
};
/** Rock colours are muted. The living get a little more colour in their cheeks. */
const SKIN: Record<Breed, string> = { ...ROCK, link: BONE, legs: '#f0a53a', back: '#4a86dc', shoulders: '#25b0b4', arms: '#b05fc0', chest: '#e2573f', core: '#3f8f4e', cardio: '#ef6c8c', other: '#c98f5b' };

const BANDS = ['#e5483f', '#3f7fd0', '#fff3e0', '#d65db1', '#2fb59a'];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export class Creature {
  readonly group: THREE.Group;
  private rig: Rig;
  private look: Look;
  private x = 0;
  private goal = 0;
  private wait: number;
  private walking = 0;
  private training = 0;
  private stride = 0;
  private clock: number;
  private blink = 2;
  private turn = 0;
  private jumpT = -1;
  private bottom: number;

  constructor(readonly family: Breed, id: string, private size: number, private home: number, private range: number, z: number, material: THREE.Material) {
    const random = rng(`creature${id}`);
    // Same species, slightly different individuals.
    const main = new THREE.Color(SKIN[family]).offsetHSL((random() - 0.5) * 0.09, 0, (random() - 0.5) * 0.12);
    this.look = { main, dark: shade(main, -0.38), light: shade(main, 0.22), belly: shade(main, 0.62), accent: ACCENT[family], band: BANDS[Math.floor(random() * BANDS.length)], random };
    this.rig = new Rig(material);
    SPECIES[family](this.rig, this.look);
    this.group = this.rig.root;
    this.group.scale.setScalar(size);
    this.group.position.z = z;
    this.clock = random() * 20;
    this.wait = random() * 4;
    this.x = this.goal = home + (random() - 0.5) * range;
    this.turn = random() > 0.5 ? 1 : 0;
    this.bottom = 0.03;
  }

  get position() { return this.group.position; }
  /** Safety first. */
  wearHelmet() {
    this.rig.part('helmet', [-0.02, 0.2, 0], (b) => {
      b.add('disc', '#e5a92c', [0.06, 0.02, 0], [0.44, 0.07, 0.36]).add('ball', '#ffcf3f', [0, 0.06, 0], [0.34, 0.28, 0.31]);
      b.add('box', '#565266', [0.3, 0.16, 0], [0.12, 0.17, 0.17]).add('box', '#fffbe0', [0.37, 0.16, 0], [0.04, 0.12, 0.12]);
    }, 'head');
  }
  jump() { if (this.jumpT < 0) this.jumpT = 0; }

  update(dt: number, calm: boolean) {
    const { look: { random }, rig: { parts, rest } } = this;
    this.clock += dt;
    const t = this.clock;

    // Walk somewhere, then train for a while.
    const distance = this.goal - this.x;
    const going = !calm && Math.abs(distance) > 0.05 && this.jumpT < 0;
    if (going) {
      const pace = this.family === 'legs' ? 1.5 : this.family === 'cardio' ? 0.45 : 0.85;
      this.x += Math.sign(distance) * Math.min(Math.abs(distance), pace * this.walking * dt);
      this.stride += dt * pace * this.walking * (this.family === 'cardio' ? 26 : 8.5) / this.size;
      this.wait = 3 + random() * 4;
    } else if (!calm) {
      this.wait -= dt;
      if (this.wait <= 0) this.goal = this.home + (random() - 0.5) * 2 * this.range;
    }
    const ease = Math.min(1, dt * 7);
    this.walking += ((going ? 1 : 0) - this.walking) * ease;
    this.training += ((!going && !calm && this.wait > 0.5 ? 1 : 0) - this.training) * ease;

    // Turns by way of the viewer, so we always see a face and never just a backside.
    if (going) this.turn += ((distance < 0 ? 1 : 0) - this.turn) * Math.min(1, dt * 6);
    const toCamera = 0.5 + this.training * 0.22;
    this.group.rotation.y = -(toCamera + this.turn * (Math.PI - toCamera * 2));

    // Reset to rest, then layer the movement on top.
    for (const name in parts) { parts[name].position.copy(rest[name]); parts[name].rotation.set(0, 0, 0); parts[name].scale.setScalar(1); }
    const walk = this.walking, train = this.training;
    const swing = Math.sin(this.stride) * 0.6 * walk;
    const set = (name: string, angle: number) => { if (parts[name]) parts[name].rotation.z += angle; };
    if (parts.legFL) { set('legFL', swing); set('legBR', swing); set('legFR', -swing); set('legBL', -swing); }
    else { set('legL', swing); set('legR', -swing); }
    const bob = Math.abs(Math.cos(this.stride)) * 0.06 * walk;
    const breath = calm ? 0 : Math.sin(t * 2.4) * 0.5 + 0.5;
    parts.body.position.y += bob + breath * 0.015;
    set('head', Math.sin(this.stride * 2) * 0.05 * walk + (breath - 0.5) * 0.06);
    if (parts.tail && this.family !== 'core') parts.tail.rotation.y += (calm ? 0 : Math.sin(t * 2.6)) * 0.3;
    if (!calm) this.exercise(train, t, set);

    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 1.5 + random() * 3.5;
    parts.lids.visible = !calm && this.blink < 0;

    let lift = 0, squash = 1;
    if (this.jumpT >= 0) {
      this.jumpT += dt / 0.62;
      const j = this.jumpT;
      if (j >= 1) this.jumpT = -1;
      const air = clamp01((j - 0.14) / 0.68);
      lift = calm ? 0 : Math.sin(air * Math.PI) * 1.15;
      squash = calm ? 1 : j < 0.14 ? 1 - (j / 0.14) * 0.28 : j < 0.82 ? 1 + Math.sin(air * Math.PI) * 0.14 : 1 - Math.sin(((j - 0.82) / 0.18) * Math.PI) * 0.25;
      if (air > 0 && air < 1 && !calm) { set('armL', 1.1); set('armR', 1.1); if (parts.jaw) set('jaw', -0.35); }
    }
    this.group.scale.set(this.size * (2 - squash), this.size * squash, this.size * (2 - squash));
    this.group.position.x = this.x;
    this.group.position.y = this.bottom + lift;
  }

  /** What each species does when it stops walking. `k` fades it in and out. */
  private exercise(k: number, t: number, set: (name: string, angle: number) => void) {
    if (k < 0.01) return;
    const { parts } = this.rig;
    const rep = (speed: number) => (1 - Math.cos(t * speed)) / 2;
    switch (this.family) {
      case 'legs': { // Squats, all the way down.
        const d = rep(3.4) * k;
        parts.body.position.y -= d * 0.34;
        for (const n of ['legL', 'legR']) { parts[n].position.y -= d * 0.3; parts[n].scale.y = 1 - d * 0.32; parts[n].scale.x = 1 + d * 0.14; }
        set('armL', d * 1.2); set('armR', d * 1.2); set('body', -d * 0.12);
        break;
      }
      case 'arms': { // Curls. Full range of motion, such as it is.
        const a = Math.sin(t * 4.4);
        set('armL', (0.15 + a * 0.75) * k); set('armR', (0.15 - a * 0.75) * k);
        set('jaw', -0.22 * rep(4.4) * k); set('head', 0.08 * a * k);
        break;
      }
      case 'chest': { // Pec bounce.
        const p = Math.max(0, Math.sin(t * 5));
        parts.body.scale.set(1 + p * 0.1 * k, 1 + p * 0.03 * k, 1 + p * 0.07 * k);
        for (const [n, s] of [['armL', 1], ['armR', -1]] as const) { parts[n].rotation.x += s * -0.45 * k; parts[n].rotation.z += (0.9 + p * 0.25) * k; }
        set('head', 0.12 * k);
        break;
      }
      case 'back': // A wave down the plates.
        for (let i = 0; i < 5; i++) {
          const w = Math.max(0, Math.sin(t * 4 - i * 0.8)) * k;
          parts[`plate${i}`].scale.set(1 + w * 0.12, 1 + w * 0.35, 1);
        }
        set('body', Math.sin(t * 2) * 0.04 * k); set('head', rep(2) * 0.25 * k);
        break;
      case 'shoulders': { // Overhead press, using its head.
        const p = rep(3.2) * k;
        set('head', p * 0.5); parts.head.position.y += p * 0.12; set('body', p * 0.1);
        break;
      }
      case 'core': { // Crunches.
        const c = rep(3.8) * k;
        parts.body.position.y += c * 0.12; set('body', c * 0.35); set('tail', -c * 0.75); set('head', c * 0.3);
        break;
      }
      case 'cardio': { // Sprinting on the spot.
        const s = Math.sin(t * 17) * 0.8 * k;
        set('legFL', s); set('legBR', s); set('legFR', -s); set('legBL', -s);
        parts.body.position.y += Math.abs(s) * 0.07; set('shell', Math.sin(t * 17) * 0.06 * k);
        break;
      }
      case 'link': { // It has been waiting a long time for this dance.
        const s = Math.sin(t * 6);
        parts.body.position.y += Math.abs(s) * 0.12 * k; parts.body.rotation.x += s * 0.18 * k;
        set('armL', (0.9 + s * 0.6) * k); set('armR', (0.9 - s * 0.6) * k); set('jaw', -0.3 * Math.abs(s) * k); set('head', Math.cos(t * 6) * 0.14 * k);
        set('legL', Math.max(0, s) * 0.5 * k); set('legR', Math.max(0, -s) * 0.5 * k);
        break;
      }
      default: { // Peekaboo.
        const p = rep(2.2) * k;
        parts.head.position.y -= (1 - p) * 0.16 * k; parts.cap.position.y += p * 0.1; set('cap', p * 0.25);
        set('body', Math.sin(t * 4.4) * 0.07 * k);
      }
    }
  }

  dispose() { this.rig.dispose(); }
}
