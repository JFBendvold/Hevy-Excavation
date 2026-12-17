import * as THREE from 'three';

const MAX = 360;

/** One pool for every crumb, spark and speck of dust. */
export class Particles {
  readonly mesh: THREE.InstancedMesh;
  private p = new Float32Array(MAX * 3);
  private v = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private span = new Float32Array(MAX).fill(1);
  private size = new Float32Array(MAX);
  private weight = new Float32Array(MAX);
  private next = 0;
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();

  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ flatShading: true }), MAX);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX; i++) this.mesh.setColorAt(i, this.color.set('#fff'));
    this.update(0);
  }

  emit(x: number, y: number, z: number, color: THREE.ColorRepresentation, o: { vx?: number; vy?: number; vz?: number; size?: number; life?: number; weight?: number } = {}) {
    const i = this.next;
    this.next = (i + 1) % MAX;
    this.p.set([x, y, z], i * 3);
    this.v.set([o.vx ?? 0, o.vy ?? 0, o.vz ?? 0], i * 3);
    this.life[i] = this.span[i] = o.life ?? 1;
    this.size[i] = o.size ?? 0.15;
    this.weight[i] = o.weight ?? 1;
    this.mesh.setColorAt(i, this.color.set(color));
    this.mesh.instanceColor!.needsUpdate = true;
  }

  burst(x: number, y: number, z: number, colors: THREE.ColorRepresentation[], count: number, force: number, size = 0.2) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const f = force * (0.4 + Math.random() * 0.8);
      this.emit(x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5, z + 0.4, colors[i % colors.length], {
        vx: Math.cos(a) * f, vy: Math.sin(a) * f + force * 0.5, vz: 2 + Math.random() * 4,
        size: size * (0.5 + Math.random()), life: 0.7 + Math.random() * 0.6,
      });
    }
  }

  update(dt: number) {
    const { dummy: d, p, v } = this;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { d.scale.setScalar(0); d.updateMatrix(); this.mesh.setMatrixAt(i, d.matrix); continue; }
      this.life[i] -= dt;
      v[i * 3 + 1] -= 22 * this.weight[i] * dt;
      for (let k = 0; k < 3; k++) p[i * 3 + k] += v[i * 3 + k] * dt;
      const t = Math.max(0, this.life[i] / this.span[i]);
      d.position.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      d.rotation.set(this.life[i] * 7 + i, this.life[i] * 5, 0);
      d.scale.setScalar(this.size[i] * Math.min(1, t * 2.5));
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
