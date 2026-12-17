import * as THREE from 'three';
import type { Family, Relic, Site } from '../lib/geology/types';
import { FossilNode, GemNode, HITS } from './dig';
import { fossilGeometry } from './fossils';
import { computeLayout, PITCH, View, type Layout, type Placed } from './layout';
import { BEDROCK } from './palette';
import { RelicNode, relicGeometry, RELIC_HITS } from './relics';
import { Particles } from './particles';
import { PixelPass } from './pixelPass';
import { CRUST, Shaft, SLIP, type RideEvent } from './shaft';
import { bandColor, buildStrata, type StrataMesh } from './strata';
import { Surface } from './surface';

/** Drawn pixels from top to bottom of the screen. Lower is chunkier. */
const ROWS = 300;

export class World {
  view!: View;
  layout!: Layout;
  private renderer: THREE.WebGLRenderer;
  private pass: PixelPass;
  private scene = new THREE.Scene();
  private stone = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private sun = new THREE.DirectionalLight('#ffd9a8', 2.6);
  private sky = new THREE.HemisphereLight('#ffe9d2', '#6d5478', 1.6);
  private lamp = new THREE.PointLight('#ffdcae', 0, 26, 1.1);
  private particles = new Particles();
  private strata: StrataMesh[] = [];
  private surface: Surface | null = null;
  private shaft: Shaft | null = null;
  private cold = true;
  /** Called when something happens on the ride down. */
  onRide: (event: RideEvent) => void = () => {};
  private fossils = new Map<string, FossilNode>();
  private gems = new Map<string, GemNode>();
  private relics = new Map<string, RelicNode>();
  private rumble = 0;
  private site!: Site;
  private spare = 0;
  /** For touch: fingers scroll smoothly by themselves, and easing on top of that only makes the rock trail behind. */
  glued = false;
  private guest = false;

  private scroll = 0;
  private camY = 0;
  private shake = 0;
  private pointer: { x: number; y: number } | null = null;
  private lampAt = new THREE.Vector2();
  private hovered: string | null = null;
  private frame = 0;
  private last = 0;
  private time = 0;
  private slow = 0;
  private coarser = 1;
  private paused = false;
  /** Average frame time in milliseconds, for testing. */
  frameMs = 16;

  constructor(canvas: HTMLCanvasElement, public calm: boolean, private onFrame: (camY: number) => void) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // The pixel pass converts colours itself.
    this.pass = new PixelPass(this.renderer);
    this.sun.position.set(6, 9, 10);
    this.scene.add(this.sun, this.sky, this.lamp, this.particles.mesh);
  }

  /** `guest`: the last rare find is out, and has joined the others on the surface. */
  load(site: Site, width: number, height: number, guest = false, spare = 0) {
    this.clear();
    this.spare = spare;
    this.site = site;
    this.guest = guest;
    this.view = new View(width, height);
    this.layout = computeLayout(site, this.view);
    const halfW = this.view.viewW / 2 + 3;
    this.strata = buildStrata(this.layout, halfW, this.stone);
    this.strata.forEach((s) => this.scene.add(s.mesh));
    this.populate();
    this.shaft = new Shaft(this.layout.floor, this.rideColors(), this.view, halfW, this.stone);
    this.scene.add(this.shaft.group);
    this.cold = true;
    const down = new THREE.Raycaster(), from = new THREE.Vector3(), back = new THREE.Vector3(0, 0, -1);
    const bury = (r: Placed<Relic>, color: string, asleep = false) => {
      const walls = this.strata.filter((s) => s.top > r.y - 3 && s.bottom < r.y + 3).map((s) => s.mesh);
      const surface = (x: number, y: number) => {
        down.set(from.set(x, y, 12), back);
        const hit = down.intersectObjects(walls, false)[0];
        return hit ? hit.point.z : 0;
      };
      const node = new RelicNode(r, color, surface, this.stone, asleep);
      this.relics.set(r.item.id, node);
      this.scene.add(node.group);
    };
    if (this.layout.finale) bury(this.layout.finale, BEDROCK, true);
    for (const band of this.layout.bands) {
      for (const f of band.fossils) {
        const node = new FossilNode(f, bandColor(band), this.stone);
        this.fossils.set(f.item.id, node);
        this.scene.add(node.group);
      }
      for (const g of band.gems) {
        const node = new GemNode(g);
        this.gems.set(g.item.id, node);
        this.scene.add(node.mesh);
      }
      for (const r of band.relics) bury(r, bandColor(band));
    }
    this.resizePass();
    this.camY = this.view.cameraY(this.scroll);
  }

  /** The first few layers, because the core sample on the way down shows them. */
  private rideColors() {
    const rocks = this.layout.bands.filter((b) => b.layer.kind !== 'break').slice(0, 5).map(bandColor);
    return rocks.length ? rocks : [BEDROCK];
  }

  private populate() {
    if (this.surface) { this.scene.remove(this.surface.group); this.surface.dispose(); }
    const { view, site } = this;
    const guest = this.guest && site.finale ? `${site.finale.title}, at large` : null;
    this.surface = new Surface(site.living, view.viewW / 2 + 3, Math.min(view.viewW / 2 - 1.5, 13.5), view.compact, this.stone, guest);
    this.scene.add(this.surface.group);
  }

  private clear() {
    for (const r of this.relics.values()) { this.scene.remove(r.group); r.dispose(); }
    this.relics.clear();
    for (const s of this.strata) { this.scene.remove(s.mesh); s.mesh.geometry.dispose(); }
    for (const f of this.fossils.values()) { this.scene.remove(f.group); f.dispose(); }
    for (const g of this.gems.values()) { this.scene.remove(g.mesh); g.dispose(); }
    if (this.surface) { this.scene.remove(this.surface.group); this.surface.dispose(); this.surface = null; }
    if (this.shaft) { this.scene.remove(this.shaft.group); this.shaft.dispose(); this.shaft = null; }
    this.strata = [];
    this.fossils.clear();
    this.gems.clear();
  }

  private resizePass() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixel = Math.max(2, Math.round(((this.view.height * dpr) / ROWS) * this.coarser));
    this.pass.resize(this.view.width, this.view.height, dpr, pixel, this.view.viewH, this.spare);
  }

  setScroll(px: number, jump = false) {
    this.scroll = px;
    if (jump) this.camY = this.view.cameraY(px);
  }
  setPointer(x: number, y: number) { this.pointer = { x, y }; }
  setHover(id: string | null) { this.hovered = id; }
  setPaused(paused: boolean) { this.paused = paused; }

  /** Returns how many hits are left. */
  hit(id: string): number {
    const node = this.fossils.get(id);
    if (!node) return 0;
    const was = node.dug;
    node.hit(this.particles);
    if (!was && !this.calm) this.shake = node.dug ? 1 : 0.6;
    return HITS - node.hits;
  }
  setDug(id: string, dug: boolean) { const n = this.fossils.get(id); if (dug) n?.open(); else n?.bury(); }
  collect(id: string) { this.gems.get(id)?.collect(this.particles); }
  setCollected(id: string, taken: boolean) { this.gems.get(id)?.restore(taken); }

  /** Returns how many hits are left. */
  hitRelic(id: string): number {
    const node = this.relics.get(id);
    if (!node) return 0;
    const was = node.found;
    node.hit(this.particles);
    if (!was && !this.calm) this.shake = node.found ? 1.25 : 0.65;
    return RELIC_HITS - node.hits;
  }
  setFound(id: string) { const n = this.relics.get(id); if (n) { n.asleep = false; n.open(); } }
  relicZ(id: string) { return this.relics.get(id)?.z ?? 0.6; }
  /** The last one stirs. `quietly` when it was already awake on an earlier visit. */
  wake(id: string, quietly = false) {
    const n = this.relics.get(id);
    if (n) n.asleep = false;
    if (!quietly && !this.calm) this.rumble = 1.5;
  }
  welcome() { this.guest = true; this.populate(); }
  /** How close a knock on the rock is to something hidden: 0 is nowhere near, 1 is right on it. */
  closeness(x: number, y: number) {
    let best = 0;
    for (const n of this.relics.values()) {
      if (n.found || n.asleep) continue;
      const w = this.view.worldAt(x, y, this.camY, n.z);
      best = Math.max(best, 1 - Math.hypot(w.x - n.placed.x, w.y - n.placed.y) / 5);
    }
    return best;
  }

  isRock(x: number, y: number) {
    const at = this.view.worldAt(x, y, this.camY, 0.8).y;
    return at <= this.layout.floor || (at <= -0.2 && at > -CRUST);
  }
  /** How far down the ride the lift is, from 0 to 1. */
  get ridden() { return this.shaft?.progress ?? 1; }
  get stops() { return this.shaft?.stops ?? []; }
  /** Where the page is scrolled to when the rope slips. */
  slipping() { return this.landing() * SLIP; }
  /** Where the page is scrolled to when the lift has just landed. */
  landing() { return this.view.pageY(this.layout.floor) - this.view.height * 0.52; }

  /** A harmless hit on bare rock. */
  chip(x: number, y: number, close = 0) {
    const w = this.view.worldAt(x, y, this.camY, 0.8);
    const band = this.layout.bands.find((b) => w.y <= b.top && w.y > b.top - b.height);
    this.particles.burst(w.x, w.y, 0.9, [band ? bandColor(band) : w.y > this.layout.floor ? '#7a5238' : BEDROCK, '#f3e2c0'], 9, 3, 0.13);
    if (close > 0) this.particles.burst(w.x, w.y, 1.1, ['#fff1c4', '#ffce5c'], Math.ceil(close * 8), 3.5, 0.09);
    if (!this.calm) this.shake = Math.max(this.shake, 0.3);
  }

  animalAt(x: number, y: number) {
    if (!this.surface || this.camY < -6) return null;
    const ray = new THREE.Raycaster();
    const w = this.view.worldAt(x, y, this.camY);
    ray.set(
      new THREE.Vector3(w.x, w.y + 40 * Math.sin(PITCH), 40 * Math.cos(PITCH)),
      new THREE.Vector3(0, -Math.sin(PITCH), -Math.cos(PITCH)),
    );
    return this.surface.pick(ray);
  }

  start() {
    this.last = performance.now();
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      const raw = now - this.last;
      this.last = now;
      if (this.paused || document.hidden) return;
      if (this.glued) this.scroll = scrollY;
      this.tick(Math.min(0.05, raw / 1000));
      if (raw < 200) this.adapt(raw);
    };
    this.frame = requestAnimationFrame(loop);
  }

  /** Draws bigger pixels if the device cannot keep up. */
  private adapt(ms: number) {
    this.frameMs += (ms - this.frameMs) * 0.05;
    this.slow = this.frameMs > 24 ? this.slow + 1 : 0;
    if (this.slow > 90 && this.coarser < 2) {
      this.coarser += 0.35;
      this.slow = 0;
      this.resizePass();
    }
  }

  private tick(dt: number) {
    this.time += dt;
    const { view, calm, time } = this;
    const goal = view.cameraY(this.scroll);
    this.camY = calm || this.glued ? goal : this.camY + (goal - this.camY) * (1 - Math.exp(-dt * 16));
    if (Math.abs(goal - this.camY) < 0.002) this.camY = goal;

    // Daylight fades into lantern light.
    const dark = this.shaft?.darkness(this.camY) ?? 0;
    const depth = Math.max(dark * 0.9, THREE.MathUtils.smoothstep(this.layout.floor - this.camY, 0, 45));
    this.sun.intensity = (2.5 - depth * 1.35) * (1 - dark * 0.55);
    this.sky.intensity = (1.6 - depth * 0.6) * (1 - dark * 0.3);
    const aim = this.pointer
      ? view.worldAt(this.pointer.x, this.pointer.y, this.camY, 1)
      : { x: calm ? 0 : Math.sin(time * 0.4) * view.viewW * 0.15, y: this.camY };
    const ease = 1 - Math.exp(-dt * 12);
    this.lampAt.x += (aim.x - this.lampAt.x) * ease;
    this.lampAt.y += (aim.y - this.lampAt.y) * (Math.abs(aim.y - this.lampAt.y) > 12 ? 1 : ease);
    this.lamp.position.set(this.lampAt.x, this.lampAt.y, 5);
    this.lamp.intensity = depth * (15 + (calm ? 0 : Math.sin(time * 11) * 0.5 + Math.sin(time * 5.3) * 0.5));

    const top = this.camY + view.viewH * 0.85;
    const bottom = this.camY - view.viewH * 0.85;
    const near = (y: number) => y < top + 2 && y > bottom - 2;
    for (const s of this.strata) s.mesh.visible = s.bottom < top && s.top > bottom;
    for (const [id, n] of this.fossils) {
      n.group.visible = near(n.placed.y);
      if (n.group.visible) n.update(dt, time, this.hovered === id, calm);
    }
    for (const [id, n] of this.gems) {
      const show = near(n.placed.y);
      n.mesh.visible = show;
      if (show) n.update(dt, time, this.hovered === id, calm);
    }
    for (const [id, n] of this.relics) {
      n.group.visible = !n.asleep && near(n.placed.y);
      if (!n.group.visible) continue;
      const lit = this.pointer && 1 - THREE.MathUtils.smoothstep(Math.hypot(this.lampAt.x - n.placed.x, this.lampAt.y - n.placed.y), 1.2, 5.5);
      n.update(dt, time, this.hovered === id, n.placed === this.layout.finale ? 1 : lit, calm);
    }
    if (this.surface) {
      this.surface.group.visible = this.camY > -view.viewH;
      if (this.surface.group.visible) this.surface.update(dt, calm);
    }
    const event = this.shaft?.update(dt, time, this.camY, calm, this.particles, this.pointer);
    if (event) {
      if (!calm) this.shake = Math.max(this.shake, { lamp: 0, slip: 0.7, roar: 0.8, land: 0.85 }[event]);
      this.onRide(event);
    }

    if (!calm && depth > 0.3 && Math.random() < dt * 5) {
      this.particles.emit((Math.random() - 0.5) * view.viewW, this.camY + (Math.random() - 0.5) * view.viewH, 2.5, '#ffe2ac', {
        vx: (Math.random() - 0.5) * 0.4, vy: 0.2, size: 0.045, life: 3.5, weight: 0.003,
      });
    }
    this.particles.update(dt);

    if (this.rumble > 0) { this.rumble -= dt; this.shake = Math.max(this.shake, 0.6); }
    this.shake = Math.max(0, this.shake - dt * 5);
    const s = this.shake * this.shake * 0.28;
    if (this.cold) { this.cold = false; this.pass.warmUp(this.scene); }
    this.pass.render(this.scene, Math.sin(time * 71) * s, this.camY + Math.cos(time * 83) * s, view.camTop, time);
    this.onFrame(this.camY);
  }

  private thumbs = new Map<string, string>();
  /** Small portraits for cards and the museum. */
  thumbnail(family: Family, equipment: string) { return this.portrait(`${family}/${equipment}`, fossilGeometry(family, equipment)); }
  relicThumbnail(id: string) { return this.portrait(`relic/${id}`, relicGeometry(id)); }

  private portrait(key: string, geometry: THREE.BufferGeometry): string {
    const known = this.thumbs.get(key);
    if (known) return known;
    const N = 72;
    const target = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const scene = new THREE.Scene();
    const light = new THREE.DirectionalLight('#fff0d8', 2.6);
    light.position.set(-4, 7, 8);
    const mesh = new THREE.Mesh(geometry, this.stone);
    mesh.rotation.y = -0.3;
    scene.add(light, new THREE.HemisphereLight('#ffffff', '#7a5f86', 1.5), mesh);
    const camera = new THREE.OrthographicCamera(-1.45, 1.45, 1.45, -1.45, 0.1, 20);
    camera.position.set(0, 1.6, 8);
    camera.lookAt(0, 0, 0);
    this.renderer.setRenderTarget(target);
    this.renderer.setClearColor('#000000', 0);
    this.renderer.clear();
    this.renderer.render(scene, camera);
    const px = new Uint8Array(N * N * 4);
    this.renderer.readRenderTargetPixels(target, 0, 0, N, N, px);
    this.renderer.setRenderTarget(null);
    target.dispose();

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = N;
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const from = ((N - 1 - y) * N + x) * 4, to = (y * N + x) * 4;
      for (let k = 0; k < 3; k++) image.data[to + k] = 255 * Math.pow(px[from + k] / 255, 1 / 2.2);
      image.data[to + 3] = px[from + 3] > 127 ? 255 : 0;
    }
    ctx.putImageData(image, 0, 0);
    const url = canvas.toDataURL();
    this.thumbs.set(key, url);
    return url;
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.clear();
    this.particles.dispose();
    this.stone.dispose();
    this.pass.dispose();
    this.renderer.dispose();
  }
}
