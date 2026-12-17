import * as THREE from 'three';

type V3 = [number, number, number];
const UNIT = {
  box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
  rock: new THREE.IcosahedronGeometry(1, 0),
  ball: new THREE.IcosahedronGeometry(1, 1),
  tube: new THREE.CylinderGeometry(1, 1, 1, 6).toNonIndexed(),
  disc: new THREE.CylinderGeometry(1, 1, 1, 10).toNonIndexed(),
  cone: new THREE.ConeGeometry(1, 1, 5).toNonIndexed(),
  gem: new THREE.OctahedronGeometry(1, 0),
};
export type Shape = keyof typeof UNIT;

const UP = new THREE.Vector3(0, 1, 0);

/** Collects coloured primitives into one mesh: one draw call per model, and no asset files. */
export class Builder {
  private positions: number[] = [];
  private colors: number[] = [];
  private v = new THREE.Vector3();
  private m = new THREE.Matrix4();

  add(shape: Shape, color: string | THREE.Color, at: V3, scale: V3 | number, rot: V3 | THREE.Quaternion = [0, 0, 0]): this {
    const q = rot instanceof THREE.Quaternion ? rot : new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
    const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
    this.m.compose(new THREE.Vector3(...at), q, s);
    const c = new THREE.Color(color);
    const p = UNIT[shape].getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      this.v.fromBufferAttribute(p, i).applyMatrix4(this.m);
      this.positions.push(this.v.x, this.v.y, this.v.z);
      this.colors.push(c.r, c.g, c.b);
    }
    return this;
  }

  /** A rod between two points. */
  rod(color: string | THREE.Color, a: V3, b: V3, r: number, shape: 'tube' | 'cone' | 'disc' = 'tube'): this {
    const from = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(from);
    const length = dir.length();
    const mid = from.clone().addScaledVector(dir, 0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize());
    return this.add(shape, color, [mid.x, mid.y, mid.z], [r, length, r], q);
  }

  tri(color: THREE.Color, a: V3, b: V3, c: V3): this {
    this.positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.colors.push(color.r, color.g, color.b);
    return this;
  }

  bake(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    // No shared vertices, so normals come out flat: that is the low-poly look.
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

export const shade = (hex: string | THREE.Color, amount: number) => {
  const c = new THREE.Color(hex);
  return amount >= 0 ? c.lerp(new THREE.Color('#fff3d6'), amount) : c.lerp(new THREE.Color('#1d1630'), -amount);
};

/** Brighter or darker rock. Scales the colour, so it stays saturated where `shade` would turn it chalky. */
export const tone = (color: THREE.Color, amount: number) =>
  color.clone().multiplyScalar(amount >= 0 ? 1 + amount * 2.2 : 1 / (1 - amount * 2)).lerp(new THREE.Color('#ffe9b8'), Math.max(0, amount) * 0.12);

/** Cheap smooth value noise in two dimensions, roughly -1 to 1. */
export function noise(x: number, y: number, seed = 0): number {
  const h = (i: number, j: number) => {
    let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed + 11, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
  };
  const xi = Math.floor(x), yi = Math.floor(y);
  const s = (t: number) => t * t * (3 - 2 * t);
  const u = s(x - xi), v = s(y - yi);
  const a = h(xi, yi) * (1 - u) + h(xi + 1, yi) * u;
  const b = h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u;
  return a * (1 - v) + b * v;
}
