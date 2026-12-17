import * as THREE from 'three';
import type { Living } from '../lib/geology/types';
import { rng } from '../lib/geology/util';
import { Builder, noise, shade } from './build';
import { Creature } from './creatures';
import { GRASS } from './palette';
import { HOLE } from './shaft';

const BACK = -13;
type V3 = [number, number, number];

/** Meadow, dig camp, trees and hills. */
function scenery(halfW: number, compact: boolean): THREE.BufferGeometry {
  const b = new Builder();
  const random = rng('surface');
  const step = 1.3;
  const ground = (x: number, z: number) => (z > -0.5 ? 0 : noise(x * 0.25, z * 0.3, 8) * 0.28 * Math.min(1, -z / 3));
  // Counted from the middle, so the hole for the lift falls exactly on two tiles.
  for (let x = -step * Math.ceil(halfW / step); x < halfW; x += step) {
    const hole = Math.abs(x + step / 2) < HOLE;
    for (let z = 0.9; z > BACK; z -= step) {
      if (hole && z > -1.6) continue;
      const p = (px: number, pz: number): V3 => [px, ground(px, pz), pz];
      const a = p(x, z), c = p(x + step, z), d = p(x, z - step), e = p(x + step, z - step);
      const tone = () => shade(GRASS, noise(x * 0.3, z * 0.3, 9) * 0.16 + (random() - 0.5) * 0.12);
      b.tri(tone(), a, c, d).tri(tone(), c, e, d);
    }
    if (hole) continue;
    // Turf hanging over the cliff edge, with soil below it.
    const h = 0.35 + random() * 0.55;
    b.tri(shade(GRASS, -0.12 - random() * 0.15), [x, 0, 0.9], [x + step / 2, -h, 0.95], [x + step, 0, 0.9]);
    // Its top must stay clearly below the grass: at the same height the two flicker through each other.
    b.add('box', shade('#7a5238', random() * 0.14 - 0.07), [x + step / 2, -0.42, 0.3], [step, 0.6, 1.1]);
  }
  for (let i = 0; i < halfW * 5; i++) {
    const x = (random() * 2 - 1) * halfW, z = -0.2 - random() * 11;
    if (Math.abs(x) < 1.9 && z > -2.4) continue;
    const y = ground(x, z);
    if (random() > 0.3) b.add('cone', shade(GRASS, 0.1 + random() * 0.2), [x, y + 0.14, z], [0.07, 0.35, 0.07]);
    else b.add('rock', ['#f4e3a1', '#ef8f8f', '#f7f3e8'][Math.floor(random() * 3)], [x, y + 0.2, z], 0.09);
  }

  const tree = (x: number, z: number, s: number) => {
    const y = ground(x, z);
    b.rod('#6b4632', [x, y, z], [x, y + 1.1 * s, z], 0.16 * s);
    for (let k = 0; k < 3; k++) b.add('cone', shade('#3f7a5a', k * 0.1 + random() * 0.06), [x, y + (1.5 + k * 0.75) * s, z], [(1 - k * 0.24) * s, 1.25 * s, (1 - k * 0.24) * s], [0, random() * 3, 0]);
  };
  // A clearing in the middle, so the title has a calm backdrop.
  for (let x = -halfW; x < halfW; x += 1.5 + random() * 1.7) if (Math.abs(x) > (compact ? 2.6 : 6.8)) tree(x, BACK + 0.6 + random() * 2, 0.7 + random() * 0.55);
  for (let x = -halfW - 4; x < halfW + 4; x += 4.5) {
    const s = 2.2 + random() * 2;
    b.add('cone', shade('#7a5c8c', random() * 0.12), [x, -1, BACK - 4 - random() * 3], [s * 1.5, s * 1.5, s], [0, random() * 3, 0]);
  }

  // Camp. On narrow screens it moves in towards the middle.
  const cx = compact ? -2.9 : -8.2;
  const tent = (x: number, z: number) => {
    const A: V3 = [x - 1.3, 0.05, z + 1], B: V3 = [x + 1.3, 0.05, z + 1], T: V3 = [x, 1.9, z + 1];
    const A2: V3 = [x - 1.3, 0.05, z - 1.3], B2: V3 = [x + 1.3, 0.05, z - 1.3], T2: V3 = [x, 1.9, z - 1.3];
    const c1 = shade('#e4793c', 0.08), c2 = shade('#c95b32', 0);
    b.tri(c1, A, T, A2).tri(c1, T, T2, A2).tri(c2, B, B2, T).tri(c2, B2, T2, T);
    b.tri(shade('#f0b072', 0), A, B, T).tri(shade('#3a2636', 0), [x - 0.5, 0.06, z + 1.02], [x + 0.5, 0.06, z + 1.02], [x, 1.35, z + 1.02]);
  };
  tent(cx, -4.2);
  const rx = compact ? 3 : 7.6;
  // A squat rack, obviously.
  for (const s of [-0.8, 0.8]) {
    b.rod('#4c4760', [rx + s, 0, -3.6], [rx + s, 1.9, -3.6], 0.08);
    b.rod('#4c4760', [rx + s, 0.05, -4.2], [rx + s, 0.05, -3], 0.08);
    b.add('disc', '#b8433a', [rx + s * 1.65, 1.4, -3.45], [0.5, 0.16, 0.5], [0, 0, Math.PI / 2]);
    b.add('disc', '#3c5c9c', [rx + s * 1.9, 1.4, -3.45], [0.4, 0.14, 0.4], [0, 0, Math.PI / 2]);
  }
  b.rod('#c9cad6', [rx - 1.75, 1.4, -3.45], [rx + 1.75, 1.4, -3.45], 0.06);
  // Spoil heap with a shovel in it.
  const hx = compact ? 3.4 : -4.6;
  b.add('rock', '#8a6045', [hx, 0.15, -1.6], [0.95, 0.6, 0.7]).add('rock', '#76503a', [hx + 0.6, 0.1, -1.3], [0.55, 0.4, 0.5]);
  b.rod('#a9794b', [hx, 0.4, -1.5], [hx + 0.35, 1.75, -1.7], 0.06).add('box', '#a9794b', [hx + 0.36, 1.8, -1.7], [0.4, 0.09, 0.09]);
  return b.bake();
}

export class Surface {
  readonly group = new THREE.Group();
  private animals: { creature: Creature; shadow: THREE.Mesh; name: string }[] = [];
  private clouds: THREE.Mesh[] = [];
  private owned: { dispose(): void }[] = [];

  constructor(living: Living[], private halfW: number, reach: number, compact: boolean, material: THREE.Material, guest: string | null = null) {
    const ground = scenery(halfW, compact);
    this.owned.push(ground);
    this.group.add(new THREE.Mesh(ground, material));

    const random = rng('clouds');
    const shadowMat = new THREE.MeshBasicMaterial({ color: '#33502f', transparent: true, opacity: 0.45, depthWrite: false });
    const shadowGeo = new THREE.CircleGeometry(0.55, 8).rotateX(-Math.PI / 2);
    this.owned.push(shadowMat, shadowGeo);
    const shown = living.slice(0, compact ? 6 : 10);
    // Lanes run between the tent, the rack and the spoil heap. Behind the title and buttons only the
    // front lane is free, so anyone living in the middle walks there.
    const lanes = compact ? [-0.1, -4.4, -8.4] : [-0.1, -6.7, -2.6, -8.6];
    // The last rare find gets the best spot: front and centre.
    if (guest) shown.splice(Math.floor(shown.length / 2), shown.length > (compact ? 5 : 9) ? 1 : 0, { id: 'missing-link', title: guest, family: 'other', sessions: 350, lazarusGap: 0 });
    shown.forEach((l, i) => {
      const isGuest = l.id === 'missing-link';
      // Half on each side of the lift. Narrow screens have no width to spare, so there they stand in rows.
      const side = i % 2 ? 1 : -1, nth = Math.floor(i / 2), each = Math.ceil(shown.length / 2);
      const lane = lanes[nth % lanes.length];
      const home = side * (compact ? [2.9, 4.3, 2.9][nth % 3] : 3.6 + (Math.max(0, reach - 3.6) * nth) / Math.max(1, each - 1));
      const middle = !compact && Math.abs(home) < 5.5;
      const z = isGuest ? 0.2 : middle ? (i % 2 ? -1.15 : 0.2) : lane;
      // The more often you do it, the bigger and healthier it is.
      const size = 0.92 + Math.min(0.38, l.sessions / 350);
      const creature = new Creature(isGuest ? 'link' : l.family, l.id, size, home, compact ? 0.6 : middle ? 0.9 : 1.6, z, material);
      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.scale.setScalar(size * 1.15);
      this.group.add(creature.group, shadow);
      this.animals.push({ creature, shadow, name: isGuest ? l.title : `${l.title}, ${l.sessions} sessions` });
      this.owned.push(creature);
    });

    for (let i = 0; i < 5; i++) {
      const b = new Builder();
      for (let k = 0; k < 4; k++) b.add('ball', shade('#b9718f', random() * 0.22), [k * 0.95 - 1.4, random() * 0.35, 0], [0.9 + random() * 0.4, 0.45 + random() * 0.3, 0.5]);
      const geo = b.bake();
      const cloud = new THREE.Mesh(geo, material);
      cloud.position.set((random() * 2 - 1) * halfW, 3.4 + random() * 4.5, -22);
      this.owned.push(geo);
      this.clouds.push(cloud);
      this.group.add(cloud);
    }
  }

  update(dt: number, calm: boolean) {
    if (!calm) for (const c of this.clouds) {
      c.position.x += dt * 0.25;
      if (c.position.x > this.halfW + 3) c.position.x = -this.halfW - 3;
    }
    for (const { creature, shadow } of this.animals) {
      creature.update(dt, calm);
      shadow.position.set(creature.position.x, 0.07, creature.position.z);
      // Shrinks while it is in the air.
      shadow.visible = creature.position.y < 0.9;
    }
  }

  /** The animal nearest to a ray, if any. */
  pick(ray: THREE.Raycaster): { name: string; jump(): void; position: THREE.Vector3 } | null {
    let best: (typeof this.animals)[number] | null = null;
    let nearest = Infinity;
    for (const a of this.animals) {
      const hit = ray.intersectObject(a.creature.group, true)[0];
      if (hit && hit.distance < nearest) { best = a; nearest = hit.distance; }
    }
    return best && { name: best.name, jump: () => best.creature.jump(), position: best.creature.position };
  }

  dispose() { this.owned.forEach((o) => o.dispose()); }
}
