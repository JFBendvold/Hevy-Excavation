import * as THREE from 'three';
import { rng } from '../lib/geology/util';
import { Builder, noise, shade, tone } from './build';
import { Creature } from './creatures';
import type { View } from './layout';
import { fossilGeometry } from './fossils';
import { BONE, GRASS } from './palette';
import type { Particles } from './particles';

type V3 = [number, number, number];
/** Soil between the meadow and the cavern. */
export const CRUST = 3.2;
/** Half the width of the hole in the meadow. One ground tile on each side. */
export const HOLE = 1.3;
const BACK = -9.5;
const CAVE = '#4a3a66', WOOD = '#a9794b', DARKWOOD = '#7a5236', IRON = '#565266', GLOW = '#6ff0d8', LAMP = '#ffd66b';

export type RideEvent = 'lamp' | 'slip' | 'roar' | 'land';
/** A lit ledge on the way down, with one thing on it to explain. */
export interface Stop { id: 'layers' | 'fossils' | 'gems'; x: number; y: number }
/** How far down the ride these things happen, from 0 to 1. */
export const SLIP = 0.61;
export const WAKE = 0.74;
const ROAR = 0.82;

/** The mine: a lift that rides along with the scroll, and the big dark room it travels through. */
export class Shaft {
  readonly group = new THREE.Group();
  /** 0 with the lift at the surface, 1 when it stands on the first rock. */
  progress = 0;
  private lift = new THREE.Group();
  private rope: THREE.Mesh;
  private wheel: THREE.Mesh;
  private far = new THREE.Group();
  private giant = new THREE.Group();
  private jaw = new THREE.Group();
  private eye: THREE.Mesh;
  private pupil: THREE.Mesh;
  private gaze = new THREE.Vector2();
  private lantern = new THREE.PointLight('#ffce7a', 0, 17, 1);
  private beam: THREE.Mesh;
  private bats: { mesh: THREE.Group; wings: THREE.Mesh[]; x: number; y: number; phase: number }[] = [];
  readonly stops: Stop[];
  private lamps: { stop: Stop; on: boolean; glow: number; bulb: THREE.Mesh; cone: THREE.Mesh }[] = [];
  private spot = new THREE.PointLight('#ffd9a0', 0, 9, 0.9);
  private showGems: THREE.Mesh[] = [];
  private close = new THREE.Group();
  /** The lift bouncing on its rope, and the giant making itself heard. */
  private bounce = 0;
  private bounceSpeed = 0;
  private roar = 0;
  private miner: Creature;
  private owned: { dispose(): void }[] = [];
  private glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private from: number;
  private to: number;
  private last: number | null = null;
  private sway = 0;

  constructor(private floor: number, rocks: string[], private view: View, halfW: number, private material: THREE.Material) {
    this.from = view.camTop;
    const aside = view.compact ? view.viewW * 0.325 : Math.min(7.4, view.viewW * 0.22);
    // The lift lands a little below the middle of the window.
    this.to = floor + view.viewH * 0.1;
    this.owned.push(this.glow);
    this.group.add(this.mesh(this.soil(halfW)), this.mesh(this.ground(halfW, rocks[0])), this.mesh(this.headframe()));

    this.far.add(this.mesh(this.wall(halfW)), this.mesh(this.mushrooms(halfW, aside), this.glow));
    this.group.add(this.far);

    // Whatever is in the back wall, it is asleep until someone comes by with a lantern.
    const size = Math.min(1, view.viewW / 19);
    this.giant.scale.setScalar(size);
    const { body, jaw, eye, pupil } = this.skeleton();
    this.eye = this.mesh(eye, this.glow);
    this.pupil = this.mesh(pupil, this.glow);
    this.eye.add(this.pupil);
    this.jaw.position.set(5.1, 0.95, 0);
    this.jaw.add(this.mesh(jaw));
    this.giant.add(this.mesh(body), this.jaw, this.eye);
    this.group.add(this.giant);

    const ropeShape = new Builder().add('box', '#d9c08c', [0, 0.5, 0], [0.09, 1, 0.09]).bake();
    this.rope = this.mesh(ropeShape);
    this.rope.position.set(0, 0, -0.1);
    this.wheel = this.mesh(new Builder().add('disc', IRON, [0, 0, 0], [0.5, 0.16, 0.5], [Math.PI / 2, 0, 0]).add('box', '#d9c08c', [0, 0, 0.1], [0.8, 0.1, 0.06]).add('box', '#d9c08c', [0, 0, 0.1], [0.1, 0.8, 0.06]).bake());
    this.wheel.position.set(0, 3.15, 0.15);
    this.group.add(this.rope, this.wheel);

    this.miner = new Creature('legs', 'miner', 0.95, 0, 0, -0.1, material);
    this.miner.wearHelmet();
    this.owned.push(this.miner);
    this.lantern.position.set(0.9, 1.6, 3.6);
    this.lift.add(this.mesh(this.cage()), this.mesh(new Builder().add('ball', LAMP, [0.78, 1.62, 0.62], [0.15, 0.19, 0.15]).bake(), this.glow), this.miner.group);
    this.group.add(this.lift, this.lantern);

    const depth = -floor - CRUST;
    this.stops = [
      { id: 'layers', x: -aside, y: -CRUST - depth * 0.16 },
      { id: 'fossils', x: aside, y: -CRUST - depth * 0.35 },
      { id: 'gems', x: -aside, y: -CRUST - depth * 0.54 },
    ];
    for (const stop of this.stops) this.exhibit(stop, halfW, rocks);
    this.close.add(this.mesh(this.teeth()));
    this.group.add(this.close, this.spot);

    // Daylight falling through the hole.
    const b = new THREE.BufferGeometry();
    const end = -CRUST - view.viewH * 0.8;
    const at: number[] = [], tint: number[] = [];
    // Nested, so the middle is brightest and the edges stay soft.
    for (const w of [1, 0.78, 0.56, 0.34]) {
      at.push(-HOLE * w, -1, 0, HOLE * w, -1, 0, -3.6 * w, end, 0, HOLE * w, -1, 0, 3.6 * w, end, 0, -3.6 * w, end, 0);
      for (const a of [0.055, 0.055, 0, 0.055, 0, 0]) tint.push(1, 0.62, 0.36, a);
    }
    b.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    b.setAttribute('color', new THREE.Float32BufferAttribute(tint, 4));
    const light = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    this.owned.push(b, light);
    this.beam = new THREE.Mesh(b, light);
    this.beam.position.z = -2.5;
    this.group.add(this.beam);

    const random = rng('bats');
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.1, 0, 0.75, 0.2, 0, 0.35, -0.16, 0, 0, 0.1, 0, 0.35, -0.16, 0, 0, -0.14, 0], 3));
    wing.computeVertexNormals();
    const fur = new THREE.MeshLambertMaterial({ color: '#17101f', side: THREE.DoubleSide });
    this.owned.push(wing, fur);
    for (let i = 0; i < (view.compact ? 7 : 13); i++) {
      const bat = new THREE.Group();
      const wings = [1, -1].map((s) => { const w = new THREE.Mesh(wing, fur); w.scale.x = s; bat.add(w); return w; });
      bat.add(this.mesh(new Builder().add('ball', '#2a1b33', [0, 0, 0], [0.13, 0.17, 0.12]).add('cone', '#2a1b33', [-0.07, 0.18, 0], [0.05, 0.12, 0.04]).add('cone', '#2a1b33', [0.07, 0.18, 0], [0.05, 0.12, 0.04]).bake()));
      this.group.add(bat);
      this.bats.push({ mesh: bat, wings, x: (random() * 2 - 1) * view.viewW * 0.42, y: -CRUST - 2.5 - random() * (-floor - CRUST - 6), phase: random() * 9 });
    }
  }

  private mesh(g: THREE.BufferGeometry, material: THREE.Material = this.material) { this.owned.push(g); return new THREE.Mesh(g, material); }

  /** The cut through the soil: roots, stones, bones and whatever else people bury. */
  private soil(halfW: number) {
    const b = new Builder(), random = rng('soil');
    const step = 1.3, n = Math.ceil(halfW / step), rows = 4;
    const tones = ['#7a5238', '#6b4632', '#5c3b30', '#4c3030'];
    const at = (c: number, r: number): V3 => {
      const edge = c === -1 || c === 1;
      const y = r === 0 ? -0.35 : -(CRUST * r) / rows + noise(c * 0.8, r * 1.3, 12) * 0.28 - (r === rows ? Math.abs(noise(c * 1.7, 3, 5)) * 0.9 : 0);
      return [c * step + (edge ? 0 : noise(c, r, 7) * 0.3), y, 0.35 + noise(c * 0.7, r * 0.9, 9) * 0.35];
    };
    for (let c = -n; c < n; c++) {
      if (c === -1 || c === 0) continue;
      for (let r = 0; r < rows; r++) {
        const color = () => shade(tones[r], (random() - 0.5) * 0.14);
        b.tri(color(), at(c, r), at(c, r + 1), at(c + 1, r)).tri(color(), at(c + 1, r), at(c, r + 1), at(c + 1, r + 1));
      }
      const [x, , z] = at(c, 2), y = -0.8 - random() * 1.9, kind = random();
      if (kind < 0.4) b.add('rock', shade('#8d7f7a', random() * 0.3 - 0.15), [x + random(), y, z + 0.1], [0.2 + random() * 0.25, 0.18 + random() * 0.14, 0.2], [random(), random() * 3, 0]);
      else if (kind < 0.52) { b.rod(BONE, [x, y, z + 0.25], [x + 0.6, y + 0.22, z + 0.25], 0.07); for (const [dx, dy] of [[0, 0], [0.6, 0.22]]) b.add('ball', BONE, [x + dx, y + dy + 0.07, z + 0.25], 0.11).add('ball', BONE, [x + dx, y + dy - 0.07, z + 0.25], 0.11); }
      // Roots, dangling into the dark.
      for (let k = 0; k < 2; k++) {
        let [px, py] = [x + random() * step, -CRUST * (0.55 + random() * 0.3)];
        for (let s = 0; s < 4; s++) {
          const nx = px + (random() - 0.5) * 0.5, ny = py - 0.35 - random() * 0.35;
          b.rod(shade('#b08a62', random() * 0.2 - 0.2), [px, py, 0.75], [nx, ny, 0.75], 0.075 - s * 0.015);
          [px, py] = [nx, ny];
        }
      }
    }
    // The shaft itself, shored up with planks.
    b.add('box', '#38262c', [0, -CRUST / 2 - 0.1, -1.9], [HOLE * 2 + 0.6, CRUST + 0.2, 0.2]);
    for (const s of [-1, 1]) b.add('box', WOOD, [s * (HOLE + 0.02), -CRUST / 2 - 0.2, 0.75], [0.24, CRUST + 0.5, 0.3]);
    for (let y = -0.7; y > -CRUST; y -= 0.95) b.add('box', DARKWOOD, [0, y, -1.7], [HOLE * 2 + 0.2, 0.18, 0.12], [0, 0, noise(y, 2, 1) * 0.06]);
    return b.bake();
  }

  /** The floor of the cavern, level with the top of the first rock layer. */
  private ground(halfW: number, rock: string) {
    const b = new Builder(), random = rng('cave floor');
    const base = new THREE.Color(rock), step = 1.5;
    const p = (x: number, z: number): V3 => [x, this.floor + (z > -3 ? -0.03 : Math.abs(noise(x * 0.4, z * 0.4, 3)) * 0.5), z];
    for (let x = -halfW - 1; x < halfW + 1; x += step) for (let z = -2.4; z > BACK - 3; z -= step) {
      const c = () => tone(base, 0.16 + (random() - 0.5) * 0.2 + z * 0.028);
      b.tri(c(), p(x, z), p(x + step, z), p(x, z - step)).tri(c(), p(x + step, z), p(x + step, z - step), p(x, z - step));
    }
    for (let i = 0; i < halfW * 0.9; i++) {
      const x = (random() * 2 - 1) * halfW, z = -2 - random() * 6, h = 0.5 + random() * 1.5;
      if (Math.abs(x) < 2.2) continue;
      if (random() < 0.6) b.add('cone', shade('#6d5a86', random() * 0.3 - 0.2), [x, this.floor + h / 2, z], [0.22 + h * 0.16, h, 0.22 + h * 0.16], [0, random() * 3, 0]);
      else b.add('rock', tone(base, random() * 0.3 - 0.2), [x, this.floor + 0.15, z], [0.4 * h + 0.15, 0.3 * h + 0.1, 0.4], [0, random() * 3, 0]);
    }
    // Where the lift comes to rest.
    for (let i = 0; i < 4; i++) b.add('box', i % 2 ? WOOD : DARKWOOD, [0, this.floor + 0.03, -1.1 + i * 0.5], [3, 0.12, 0.44]);
    return b.bake();
  }

  private wall(halfW: number) {
    const b = new Builder(), random = rng('cave wall');
    // Starts below the meadow, or it would stand in front of the sunset.
    const step = 2.1, top = -4.6, bottom = this.floor - 9, w = halfW + 2;
    const p = (c: number, r: number): V3 => {
      const x = -w + c * step, y = top - r * step;
      return [x + noise(c, r, 2) * 0.9, y + noise(c, r, 3) * 0.9, BACK + noise(c * 0.6, r * 0.6, 4) * 1.5];
    };
    for (let c = 0; -w + c * step < w; c++) for (let r = 0; top - r * step > bottom; r++) {
      const color = () => shade(CAVE, (random() - 0.5) * 0.2 - 0.05);
      b.tri(color(), p(c, r), p(c, r + 1), p(c + 1, r)).tri(color(), p(c + 1, r), p(c, r + 1), p(c + 1, r + 1));
    }
    return b.bake();
  }

  /** Something that glows, but cannot be mistaken for a gem. */
  private mushrooms(halfW: number, aside: number) {
    const b = new Builder(), random = rng('mushrooms');
    const colors = [GLOW, '#8f7bff', '#4fb7e8'];
    for (let i = 0; i < halfW * 1.5; i++) {
      const x = (random() * 2 - 1) * halfW, y = -CRUST - 3 - random() * (-this.floor - CRUST - 2), c = colors[i % colors.length];
      if (Math.abs(Math.abs(x) - aside) < 2.4) continue; // The signs go there.
      b.add('rock', '#2b2140', [x, y - 0.12, BACK + 2], [0.8, 0.18, 0.4], [0, random() * 3, 0.1]);
      for (let k = 0; k < 3; k++) {
        const px = x + (k - 1) * 0.42 + random() * 0.16, h = 0.25 + random() * 0.55, w = 0.17 + random() * 0.17;
        b.add('tube', shade(c, -0.55), [px, y + h / 2, BACK + 2.2], [0.05, h, 0.05]);
        b.add('ball', shade(c, random() * 0.2 - 0.3), [px, y + h, BACK + 2.2], [w, w * 0.55, w]).add('box', shade(c, 0.5), [px - w * 0.3, y + h + w * 0.3, BACK + 2.2 + w * 0.7], 0.06);
      }
    }
    return b.bake();
  }

  /** Black rock close to the eye. It rushes past faster than everything else, which is most of the speed. */
  private teeth() {
    const b = new Builder(), random = rng('teeth');
    const edge = this.view.viewW / 2, reach = this.view.compact ? 0.7 : 2.6;
    for (let y = -CRUST - 5; y > this.floor + 2; y -= 1.6 + random() * 2.2) {
      const s = random() > 0.5 ? 1 : -1, l = reach * (0.5 + random() * 0.8), w = 0.4 + random() * 0.6;
      b.rod(shade('#1a1126', random() * 0.06), [s * (edge + 1), y, 4.5], [s * (edge - l), y - 0.4 + random() * 0.8, 4.5], w, 'cone');
      b.add('rock', '#150e20', [s * (edge + 0.4), y - 0.3, 4.4], [0.9, w * 1.5, 0.5], [0, 0, random()]);
    }
    return b.bake();
  }

  private exhibit(stop: Stop, halfW: number, rocks: string[]) {
    const s = Math.sign(stop.x), random = rng(stop.id), group = new THREE.Group();
    const size = this.view.compact ? 0.82 : 1.15;
    group.position.set(stop.x, stop.y, 0);

    // The ledge: thin where it reaches into the cavern, thick where it meets the wall.
    const l = new Builder(), out = halfW - Math.abs(stop.x), inner = this.view.compact ? -1.5 : -2.6, step = 0.9;
    const n = Math.ceil((out - inner) / step);
    const top = (i: number, z: number): V3 => [s * (inner + i * step), noise(i * 0.7, z, 8) * 0.1 - (i === 0 ? 0.12 : 0), z];
    const low = (i: number): V3 => [s * (inner + i * step + (i ? 0 : 0.3)), -0.45 - Math.min(2.6, i * 0.42) - Math.abs(noise(i * 1.3, stop.y, 6)) * 0.7, 0.6];
    for (let i = 0; i < n; i++) {
      const c = (d: number) => shade('#66528a', d + (random() - 0.5) * 0.12);
      l.tri(c(0.06), top(i, 1), top(i + 1, 1), top(i, -2.6)).tri(c(0.06), top(i + 1, 1), top(i + 1, -2.6), top(i, -2.6));
      l.tri(c(-0.22), top(i, 1), low(i), top(i + 1, 1)).tri(c(-0.22), top(i + 1, 1), low(i), low(i + 1));
    }
    // A lamp post, so there is something to switch on.
    const px = s * 1.55 * size, height = 3.5 * size;
    l.rod(DARKWOOD, [px, 0, -1.2], [px, height, -1.2], 0.09).rod(DARKWOOD, [px, height - 0.1, -1.2], [0, height, 0.1], 0.07);
    l.add('cone', IRON, [0, height - 0.18, 0.1], [0.34, 0.28, 0.34]);

    const m = new Builder();
    if (stop.id === 'layers') {
      // A core sample, cut from the very rock that is waiting below.
      for (let i = 0; i < 5; i++) {
        const c = new THREE.Color(rocks[i % rocks.length]), y = 2.28 - i * 0.5, w = 0.95 + noise(i, 2, 3) * 0.1;
        m.add('disc', tone(c, 0.12), [0, y, 0], [w, 0.5, w * 0.8], [0, i * 0.5, 0]).add('rock', tone(c, -0.12), [w * 0.5, y, w * 0.6], [0.16, 0.12, 0.1]);
      }
      m.add('disc', GRASS, [0, 2.6, 0], [1, 0.16, 0.85]);
      for (let i = 0; i < 5; i++) m.add('cone', shade(GRASS, 0.1), [-0.6 + i * 0.3, 2.78, 0.2 - (i % 2) * 0.4], [0.07, 0.3, 0.07]);
    } else if (stop.id === 'fossils') {
      // A block of grey stone, half chipped away.
      const stone = (d: number) => shade('#5d5570', d + (random() - 0.5) * 0.12);
      m.add('box', stone(0), [0, 1.2, -0.75], [3, 2.4, 0.7], [0, 0, 0.03]).add('box', stone(0.06), [-0.25, 2.5, -0.8], [2.1, 0.5, 0.6], [0, 0, -0.09]);
      for (const [x, y, w] of [[-1.4, 0.35, 0.5], [1.4, 0.4, 0.55], [1.35, 2.1, 0.4], [-1.4, 1.7, 0.38], [-0.6, 0.15, 0.4], [0.6, 0.15, 0.36]]) m.add('rock', stone(0.04), [x, y, -0.3], [w, w * 0.9, w * 0.8], [random() * 3, random() * 3, 0]);
      m.add('disc', '#241a30', [0, 1.35, -0.42], [1.15, 0.12, 1.15], [Math.PI / 2, 0, 0]);
      // Whoever was here left their pickaxe.
      m.rod(WOOD, [1.95, 0, 0.5], [1.5, 1.7, 0.1], 0.07).rod('#b9c0cc', [1.5, 1.7, 0.1], [0.95, 1.5, 0.2], 0.1, 'cone').rod('#b9c0cc', [1.5, 1.7, 0.1], [2.1, 1.72, 0.1], 0.1, 'cone');
      const fossil = new THREE.Mesh(fossilGeometry('shoulders', 'dumbbell'), this.material); // Shared, so not ours to dispose.
      fossil.position.set(0, 1.35 * size, 0.25);
      fossil.scale.setScalar(size * 0.98);
      group.add(fossil);
    } else {
      const c = new THREE.Color(rocks[2 % rocks.length]);
      for (const [x, y, w] of [[0, 0.45, 1.15], [-0.75, 0.3, 0.7], [0.8, 0.35, 0.75], [0.1, 1.05, 0.7]]) m.add('rock', tone(c, (random() - 0.5) * 0.3), [x, y, -0.35], [w, w * 0.8, 0.6], [random(), random() * 3, 0]);
      for (const [i, [x, y, k]] of [[-0.85, 1.15, 0.9], [0.05, 2.05, 1.3], [0.9, 1.3, 1]].entries()) {
        const color = tone(new THREE.Color(rocks[i % rocks.length]), 0.5);
        const material = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.5, flatShading: true });
        const gem = this.mesh(new THREE.OctahedronGeometry(1, 0), material);
        this.owned.push(material);
        gem.position.set(x * size, y * size, 0.4);
        gem.scale.set(0.34 * k, 0.48 * k, 0.34 * k);
        this.showGems.push(gem);
        group.add(gem);
      }
    }
    const model = this.mesh(m.bake());
    model.scale.setScalar(size);

    const bulb = this.mesh(new Builder().add('ball', '#fff0b8', [0, 0, 0], [0.17, 0.2, 0.17]).bake(), this.glow);
    bulb.position.set(0, height - 0.42, 0.12);
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute([-0.2, 0, 0, 0.2, 0, 0, -1.9, -height + 0.5, 0, 0.2, 0, 0, 1.9, -height + 0.5, 0, -1.9, -height + 0.5, 0], 3));
    const light = new THREE.MeshBasicMaterial({ color: '#ffb866', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    this.owned.push(light);
    const cone = this.mesh(shape, light);
    cone.position.set(0, height - 0.45, -0.9);
    group.add(this.mesh(l.bake()), model, bulb, cone);
    this.group.add(group);
    this.lamps.push({ stop, on: false, glow: 0, bulb, cone });
  }

  /** Roughly sixteen units from nose to tail. It never skipped leg day. */
  private skeleton() {
    const b = new Builder(), bone = (d: number) => shade(BONE, -0.16 + d);
    const spine = new THREE.CatmullRomCurve3([[-8.6, -2.6, 0], [-6, -0.9, 0], [-3, 0.7, 0], [-0.6, 1.3, 0], [2, 1, 0], [3.6, 1.7, 0], [4.9, 2.6, 0.2]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const N = 30;
    for (let i = 0; i <= N; i++) {
      const t = i / N, q = spine.getPoint(t), s = 0.16 + Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.75) * 0.27;
      b.add('rock', bone(i % 2 ? -0.08 : 0.04), [q.x, q.y, q.z], [s * 1.05, s, s]);
      b.rod(bone(-0.05), [q.x, q.y, q.z], [q.x - 0.12, q.y + s * 2.3, q.z], s * 0.4, 'cone');
      if (t > 0.47 && t < 0.76) {
        const l = 2.5 - Math.abs(t - 0.62) * 6;
        b.rod(bone(0), [q.x, q.y, 0.2], [q.x + 0.35, q.y - l * 0.55, 1], 0.13).rod(bone(-0.06), [q.x + 0.35, q.y - l * 0.55, 1], [q.x + 0.05, q.y - l, 0.5], 0.11);
      }
    }
    // Hips and those legs.
    b.add('rock', bone(0), [-1.1, 0.8, 0.2], [1, 0.75, 0.5]);
    for (const [x, z, d] of [[-1.2, 0.9, 0.04], [-0.1, -0.4, -0.2]]) {
      b.rod(bone(d), [x, 0.7, z], [x + 1.1, -1.7, z], 0.3).add('ball', bone(d), [x + 1.1, -1.75, z], 0.42).add('ball', bone(d), [x, 0.65, z], 0.42);
      b.rod(bone(d), [x + 1.1, -1.75, z], [x + 0.1, -3.7, z], 0.22).rod(bone(d), [x + 0.1, -3.7, z], [x + 0.55, -4.7, z], 0.17);
      for (const k of [-0.4, 0.1, 0.6]) b.rod(bone(d), [x + 0.55, -4.7, z], [x + 1.15 + k * 0.4, -4.95, z + k * 0.6], 0.12).rod(bone(d - 0.2), [x + 1.15 + k * 0.4, -4.95, z + k * 0.6], [x + 1.55 + k * 0.4, -5.05, z + k * 0.6], 0.11, 'cone');
    }
    // Arms that were doing their best.
    for (const z of [0.9, -0.2]) b.rod(bone(0), [2.5, 0.3, z], [3, -0.5, z + 0.1], 0.12).rod(bone(0), [3, -0.5, z + 0.1], [3.6, -0.2, z + 0.1], 0.09).rod(bone(-0.2), [3.6, -0.2, z + 0.1], [3.85, -0.45, z + 0.1], 0.07, 'cone');
    // Skull.
    b.add('ball', bone(0.02), [5.7, 2.2, 0.3], [1.15, 0.95, 0.75]).add('box', bone(0.05), [7.1, 1.75, 0.3], [1.9, 0.75, 0.95], [0, 0, -0.1]).add('box', bone(-0.05), [5.9, 2.85, 0.4], [1.2, 0.28, 0.9], [0, 0, 0.12]);
    b.add('ball', '#1b1226', [6.1, 2.15, 0.85], [0.42, 0.4, 0.3]).add('ball', '#1b1226', [7.65, 1.95, 0.75], [0.17, 0.12, 0.1]).add('ball', '#1b1226', [5.1, 1.95, 0.85], [0.22, 0.34, 0.2]);
    for (let i = 0; i < 7; i++) b.add('cone', BONE, [6.35 + i * 0.25, 1.22 - i * 0.02, 0.7], [0.1, 0.42 - (i % 2) * 0.14, 0.1], [Math.PI, 0, 0]);
    const j = new Builder().add('box', bone(-0.02), [1.45, -0.35, 0.3], [2.9, 0.36, 0.85], [0, 0, -0.06]).add('ball', bone(0), [0.05, -0.1, 0.4], [0.35, 0.5, 0.35]);
    for (let i = 0; i < 6; i++) j.add('cone', BONE, [1.4 + i * 0.26, -0.06, 0.65], [0.09, 0.34 - (i % 2) * 0.1, 0.09]);
    const eye = new Builder().add('ball', GLOW, [0, 0, 0], [0.25, 0.27, 0.1]).bake();
    const pupil = new Builder().add('box', '#10302f', [0, 0, 0.12], [0.11, 0.3, 0.06]).bake();
    return { body: b.bake(), jaw: j.bake(), eye, pupil };
  }

  private headframe() {
    const b = new Builder();
    for (const s of [-1, 1]) {
      b.rod(WOOD, [s * 1.75, 0, 0.55], [s * 0.35, 3.3, 0], 0.12).rod(DARKWOOD, [s * 1.75, 0, -1.6], [s * 0.35, 3.3, -0.2], 0.12);
      b.rod(DARKWOOD, [s * 1.3, 1.08, 0.38], [s * 1.3, 1.08, -1.15], 0.07);
      // Planks around the hole, so nobody falls in.
      b.add('box', WOOD, [s * (HOLE + 0.2), 0.06, -0.4], [0.4, 0.14, 2.7]);
    }
    b.add('box', WOOD, [0, 3.3, 0], [1.2, 0.2, 0.35]).rod(WOOD, [-0.95, 1.9, 0.24], [0.95, 1.9, 0.24], 0.08);
    b.add('box', DARKWOOD, [0, 0.06, -1.9], [HOLE * 2 + 0.8, 0.14, 0.4]);
    return b.bake();
  }

  private cage() {
    const b = new Builder();
    for (let i = 0; i < 4; i++) b.add('box', i % 2 ? WOOD : DARKWOOD, [0, -0.06, -0.78 + i * 0.44], [1.95, 0.16, 0.42]);
    for (const x of [-0.9, 0.9]) for (const z of [-0.85, 0.62]) b.add('box', IRON, [x, 1.05, z], [0.1, 2.2, 0.1]);
    b.add('box', WOOD, [0, 2.18, -0.1], [2.05, 0.16, 1.75]).add('box', '#e5b23c', [0, 2.3, 0.72], [2.05, 0.16, 0.12]);
    for (let i = 0; i < 4; i++) b.add('box', '#2a1b33', [-0.78 + i * 0.52, 2.3, 0.79], [0.2, 0.17, 0.04], [0, 0, 0.5]);
    for (const s of [-1, 1]) b.rod(IRON, [s * 0.85, 2.25, -0.1], [0, 2.95, -0.1], 0.05);
    b.add('box', IRON, [0, 0.62, 0.64], [1.8, 0.07, 0.07]).add('box', IRON, [0.78, 1.95, 0.62], [0.05, 0.4, 0.05]).add('disc', IRON, [0.78, 1.82, 0.62], [0.16, 0.06, 0.16]);
    return b.bake();
  }

  /** How dark it is: 0 in daylight and among the rock layers, 1 in the middle of the cavern. */
  darkness(camY: number) {
    const s = THREE.MathUtils.smoothstep;
    return s(-camY, 0, this.view.viewH * 0.55) * (1 - s(-camY, -this.to - this.view.viewH * 0.3, -this.to + this.view.viewH * 0.25));
  }

  /** Returns what just happened, if anything did. Only on the way down, and not when the page jumps. */
  update(dt: number, time: number, camY: number, calm: boolean, particles: Particles, pointer: { x: number; y: number } | null): RideEvent | null {
    const was = this.progress;
    const p = (this.progress = Math.min(1, Math.max(0, (this.from - camY) / (this.from - this.to))));
    const speed = this.last === null || dt === 0 ? 0 : (camY - this.last) / dt;
    this.last = camY;
    const near = camY > this.floor - this.view.viewH;
    // The lantern stays on the books: a change in the number of lights makes every material recompile.
    for (const part of this.group.children) if (part !== this.lantern && part !== this.spot) part.visible = near;
    if (!near) { this.lantern.intensity = this.spot.intensity = 0; return null; }
    const step = p - was, passed = (at: number) => was < at && p >= at && step < 0.2;
    let event: RideEvent | null = null;

    const ramp = THREE.MathUtils.smoothstep;
    // The rope slips: the lift drops out from under the camera, which then catches up with it.
    const slip = ramp(p, SLIP - 0.01, SLIP + 0.02) - ramp(p, SLIP + 0.05, SLIP + 0.2);
    if (passed(SLIP)) { event = 'slip'; this.bounceSpeed = -9; }
    if (passed(ROAR)) { event = 'roar'; this.roar = 1; }
    this.roar = Math.max(0, this.roar - dt / 1.5);
    const tick = Math.min(dt, 1 / 30);
    this.bounceSpeed += (-110 * this.bounce - 5 * this.bounceSpeed) * tick;
    this.bounce = p >= 1 || calm ? 0 : this.bounce + this.bounceSpeed * tick;
    const y = Math.max(this.floor + 0.12, this.floor * p + 0.14 - slip * this.view.viewH * 0.19 + this.bounce);
    const moving = p > 0 && p < 1 ? Math.min(1, Math.abs(speed) / 14) : 0;
    this.sway += (moving - this.sway) * Math.min(1, dt * 5);
    this.lift.position.y = y;
    this.lantern.position.y = y + 1.6;
    this.lift.rotation.z = calm ? 0 : Math.sin(time * 3.1) * (0.012 + this.sway * 0.045) * (p > 0 && p < 1 ? 1 : 0) - ramp(p, SLIP, SLIP + 0.02) * (1 - ramp(p, 0.97, 1)) * 0.11 + Math.sin(time * 47) * this.roar * 0.05;
    this.rope.position.y = y + 2.9;
    this.rope.scale.y = Math.max(0.1, 3.1 - y - 2.9);
    this.wheel.rotation.z = y * 1.6;
    this.miner.update(dt, calm);

    const dark = this.darkness(camY);
    this.lantern.intensity = dark * (15 + (calm ? 0 : Math.sin(time * 13) * 0.9 + Math.sin(time * 7.7) * 0.9));
    // Far things move less than near things.
    const off = camY - (this.floor - CRUST) / 2;
    this.far.position.y = calm ? 0 : Math.min(2.4, off * 0.28);
    this.giant.position.set(this.view.compact ? -0.2 : -0.4, this.floor * 0.77 + (calm ? 0 : (camY - this.floor * 0.77) * 0.16) + Math.sin(time * 53) * this.roar * 0.06, -6.3);
    this.close.position.y = calm ? 0 : -off * 0.3;

    // It notices.
    const awake = THREE.MathUtils.smoothstep(p, WAKE, WAKE + 0.04);
    const blink = !calm && Math.sin(time * 1.1) > 0.985 ? 0.1 : 1;
    this.eye.visible = awake > 0.02;
    this.eye.scale.set(1, awake * blink, 1);
    // It watches the cursor, or the lift when there is no cursor to watch.
    const size = this.giant.scale.x, eyeX = this.giant.position.x + 6.1 * size, eyeY = this.giant.position.y + 2.31 * size;
    const target = pointer ? this.view.worldAt(pointer.x, pointer.y, camY, this.giant.position.z + 1.25 * size) : { x: 0, y: y + 1 };
    const dx = target.x - eyeX, dy = target.y - eyeY, pull = 1 / Math.max(1.2, Math.hypot(dx, dy)), follow = Math.min(1, dt * 14);
    this.gaze.x += (dx * pull - this.gaze.x) * follow;
    this.gaze.y += (dy * pull - this.gaze.y) * follow;
    // The eye rolls in its socket, and the pupil a little further.
    // It sits in front of the socket, so seen from above it has to sit a little higher to look centred.
    this.eye.position.set(6.1 + this.gaze.x * 0.14, 2.31 + this.gaze.y * 0.11, 1.25);
    this.pupil.position.set(this.gaze.x * 0.14, this.gaze.y * 0.11, 0);
    this.jaw.rotation.z = -0.02 - THREE.MathUtils.smoothstep(p, ROAR - 0.03, ROAR + 0.01) * 0.2 - Math.sin(Math.min(1, this.roar * 1.4) * Math.PI / 2) * 0.32 - (calm ? 0 : Math.sin(time * 1.6) * 0.025);

    // Each lamp comes on as the lift gets there. One real light is shared between them.
    let best = this.lamps[0];
    for (const lamp of this.lamps) {
      const on = camY < lamp.stop.y + this.view.viewH * 0.36;
      if (on && !lamp.on && step > 0 && step < 0.2) event ??= 'lamp';
      lamp.on = on;
      lamp.glow += ((on ? 1 : 0) - lamp.glow) * (calm ? 1 : Math.min(1, dt * 9));
      const flicker = calm || lamp.glow > 0.97 || lamp.glow < 0.03 ? 1 : 0.6 + Math.random() * 0.4;
      lamp.bulb.scale.setScalar(Math.max(0.01, lamp.glow * flicker));
      (lamp.cone.material as THREE.MeshBasicMaterial).opacity = 0.08 * lamp.glow * flicker;
      if (Math.abs(camY - lamp.stop.y) < Math.abs(camY - best.stop.y)) best = lamp;
    }
    this.spot.position.set(best.stop.x, best.stop.y + 2.9, 3);
    this.spot.intensity = (best.stop.id === 'fossils' ? 2 : 9) * best.glow * (1 - ramp(Math.abs(camY - best.stop.y), this.view.viewH * 0.4, this.view.viewH * 0.62));
    this.showGems.forEach((gem, i) => {
      gem.rotation.y = calm ? 0.5 : time * 1.6 + i * 2;
      (gem.material as THREE.MeshLambertMaterial).emissiveIntensity = 0.5 + (calm ? 0 : Math.max(0, Math.sin(time * 1.9 + i * 2) - 0.85) * 5);
    });

    if (!calm && slip > 0.05 && p < SLIP + 0.09 && Math.abs(speed) > 1) {
      // Brakes.
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) particles.emit(s * 1.05, y + 2.1, 0.8, Math.random() > 0.4 ? '#ffd66b' : '#fff6d0', { vx: s * (1 + Math.random() * 5), vy: 4 + Math.random() * 7, size: 0.05 + Math.random() * 0.07, life: 0.35 + Math.random() * 0.4, weight: 0.9 });
    }
    if (!calm && this.roar > 0.35 && Math.random() < dt * 40) {
      particles.emit((Math.random() - 0.5) * this.view.viewW, camY + this.view.viewH * 0.55, 1.5, '#8f7a9c', { vy: -2, size: 0.08 + Math.random() * 0.14, life: 1.6, weight: 0.7 });
    }

    for (const bat of this.bats) {
      const t = calm ? bat.phase : time * 0.8 + bat.phase;
      bat.mesh.position.set(bat.x + Math.sin(t) * 2.6 + Math.sin(t * 2.3) * 0.8, bat.y + Math.sin(t * 1.7) * 1.1, -3.2 + Math.cos(t) * 1.2);
      const flap = calm ? 0.2 : Math.sin(time * 17 + bat.phase * 5) * 0.85;
      bat.wings[0].rotation.z = flap;
      bat.wings[1].rotation.z = -flap;
    }

    if (!calm && moving > 0.15 && Math.random() < dt * 45 * moving) {
      // Grit blown off the shaft as the lift rushes past.
      const s = Math.random() > 0.5 ? 1 : -1;
      particles.emit(s * (1.2 + Math.random() * 0.5), y + Math.random() * 2, 1.2, y > -CRUST ? '#8a6045' : '#ffcf87', { vx: s * (0.5 + Math.random()), vy: -speed * 0.25, size: 0.06 + Math.random() * 0.05, life: 0.6, weight: 0.25 });
    }
    const landed = was < 1 && p >= 1 && was > 0;
    if (landed) event = 'land';
    if (landed && !calm) {
      for (const s of [-1, 1]) for (let i = 0; i < 16; i++) particles.emit(s * 1.3, this.floor + 0.2, 0.9 - Math.random() * 2, i % 3 ? '#d8cdb4' : '#a9988a', { vx: s * (2 + Math.random() * 6), vy: 1 + Math.random() * 3.4, vz: Math.random() * 2, size: 0.12 + Math.random() * 0.16, life: 0.7 + Math.random() * 0.5, weight: 0.4 });
    }
    return event;
  }

  dispose() { this.owned.forEach((o) => o.dispose()); }
}
