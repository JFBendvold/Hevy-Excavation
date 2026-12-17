import * as THREE from 'three';
import type { Fossil, Gem } from '../lib/geology/types';
import { rng } from '../lib/geology/util';
import { Builder, shade, tone } from './build';
import { fossilGeometry } from './fossils';
import type { Placed } from './layout';
import { ROCK } from './palette';
import type { Particles } from './particles';

export const HITS = 3;

/** A fossil and the three shells of rock around it. */
export class FossilNode {
  readonly group = new THREE.Group();
  private bones: THREE.Mesh;
  private shells: THREE.Mesh[] = [];
  private punch = 0;
  private reveal = -1;
  private tilt: number;
  hits = 0;

  constructor(readonly placed: Placed<Fossil>, private rock: string, material: THREE.Material) {
    const { item, x, y, radius } = placed;
    const random = rng(item.id);
    this.group.position.set(x, y, 0);
    this.tilt = (random() - 0.5) * 0.9;

    this.bones = new THREE.Mesh(fossilGeometry(item.species.family, item.species.equipment), material);
    this.bones.scale.setScalar(radius);
    this.bones.position.z = 0.15;
    this.bones.rotation.z = this.tilt;
    this.group.add(this.bones);

    // Each shell covers the whole circle loosely. Together they leave only glimpses of bone.
    for (let s = 0; s < HITS; s++) {
      const b = new Builder();
      const n = 8;
      for (let i = 0; i < n; i++) {
        const a = ((i + s / HITS) / n) * Math.PI * 2 + random() * 0.4;
        const ring = i % 4 === s ? 0.3 : 0.82;
        const r = radius * (0.25 + random() * 0.15);
        b.add('rock', tone(new THREE.Color(rock), random() * 0.36 - 0.16),
          [Math.cos(a) * radius * ring, Math.sin(a) * radius * ring, 0.45 + random() * 0.4 + (ring < 0.5 ? 0.35 : 0)],
          [r, r * (0.8 + random() * 0.3), r * 0.8], [random() * 3, random() * 3, random() * 3]);
      }
      const shell = new THREE.Mesh(b.bake(), material);
      this.shells.push(shell);
      this.group.add(shell);
    }
  }

  get dug() { return this.hits >= HITS; }

  hit(particles: Particles) {
    if (this.dug) { this.reveal = 0.35; return; }
    this.shells[this.hits].visible = false;
    this.hits++;
    this.punch = 1;
    const { x, y } = this.group.position;
    const tones = [shade(this.rock, 0.2), shade(this.rock, 0), shade(this.rock, -0.25)];
    particles.burst(x, y, 0.8, tones, this.dug ? 34 : 18, this.dug ? 7 : 4.5);
    if (this.dug) {
      this.reveal = 0;
      particles.burst(x, y, 1.2, ['#fff1c4', '#ffd27a'], 14, 5, 0.1);
    }
  }

  /** Show as already dug, without ceremony. */
  open() {
    this.hits = HITS;
    this.reveal = 10;
    this.shells.forEach((s) => (s.visible = false));
  }
  bury() {
    this.hits = 0;
    this.reveal = -1;
    this.shells.forEach((s) => (s.visible = true));
  }

  update(dt: number, time: number, hovered: boolean, calm: boolean) {
    const r = this.placed.radius;
    this.punch = Math.max(0, this.punch - dt * 6);
    const shake = calm ? 0 : this.punch * 0.12;
    this.group.position.x = this.placed.x + Math.sin(time * 90) * shake;
    this.group.scale.setScalar(1 + (hovered && !this.dug ? 0.05 : 0) - this.punch * 0.06);

    if (this.reveal < 0) return;
    this.reveal += dt;
    const t = calm ? 10 : this.reveal;
    // Overshoot, one full turn, then settle into a slow sway.
    const pop = t < 0.9 ? 1 + Math.sin(Math.min(1, t / 0.9) * Math.PI) * 0.45 * (1 - t / 1.8) : 1;
    const spin = t < 1.1 ? (1 - (1 - t / 1.1) ** 3) * Math.PI * 2 : 0;
    const sway = calm ? 0 : Math.sin(time * 1.3 + this.placed.x) * 0.16;
    this.bones.scale.setScalar(r * pop * (hovered ? 1.07 : 1));
    this.bones.rotation.y = spin + sway;
    this.bones.rotation.z = this.tilt * Math.max(0, 1 - t * 1.4) * 0.8 + this.tilt * 0.2;
    this.bones.position.z = 0.15 + Math.min(1, t * 2.5) * 0.75;
  }

  dispose() { this.shells.forEach((s) => s.geometry.dispose()); }
}

const gemShape = new THREE.OctahedronGeometry(1, 0);

export class GemNode {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private taken = -1;
  collected = false;

  constructor(readonly placed: Placed<Gem>) {
    const color = tone(new THREE.Color(ROCK[placed.item.family]), 0.5);
    this.mesh = new THREE.Mesh(gemShape, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.5, flatShading: true }));
    this.mesh.position.set(placed.x, placed.y, 0.45);
  }

  collect(particles: Particles) {
    if (this.collected) return;
    this.collected = true;
    this.taken = 0;
    particles.burst(this.placed.x, this.placed.y, 0.8, ['#fff6d0', this.mesh.material.color], 16, 5, 0.1);
  }
  restore(collected: boolean) {
    this.collected = collected;
    this.taken = collected ? 10 : -1;
    this.mesh.visible = !collected;
  }

  update(dt: number, time: number, hovered: boolean, calm: boolean) {
    if (this.taken >= 0) {
      this.taken += dt;
      const t = Math.min(1, this.taken / 0.5);
      this.mesh.scale.set(0.3 * (1 - t), 0.42 * (1 + t * 2) * (1 - t), 0.3 * (1 - t));
      this.mesh.position.y = this.placed.y + t * 1.8;
      this.mesh.visible = t < 1;
      return;
    }
    const s = hovered ? 1.25 : 1;
    this.mesh.position.y = this.placed.y;
    this.mesh.scale.set(0.3 * s, 0.42 * s, 0.3 * s);
    this.mesh.rotation.y = calm ? 0.5 : time * 1.6 + this.placed.x;
    // A quick glint now and then.
    this.mesh.material.emissiveIntensity = 0.5 + (calm ? 0 : Math.max(0, Math.sin(time * 1.9 + this.placed.y * 3) - 0.85) * 5);
  }
  dispose() { this.mesh.material.dispose(); }
}
