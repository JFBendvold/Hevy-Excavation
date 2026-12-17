import * as THREE from 'three';
import { PITCH } from './layout';

/**
 * Renders the scene small and scales it up with hard pixel edges.
 *
 * Moving a camera over a low-resolution grid normally makes edges shimmer. Here the camera only ever
 * moves in whole low-res pixels, and the leftover fraction shifts the finished picture instead. The
 * result is stable pixels and smooth motion at the same time.
 */
export class PixelPass {
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 90);
  private target: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private blitCamera = new THREE.Camera();
  private blitScene = new THREE.Scene();
  private texel = 1;
  private low = new THREE.Vector2(1, 1);
  /** Drawn rows without the spare ones at the bottom. */
  private rows = 1;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
    });
    const triangle = new THREE.BufferGeometry();
    triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: this.target.texture },
        tDepth: { value: this.target.depthTexture },
        pixel: { value: 4 },
        shift: { value: new THREE.Vector2() },
        grid: { value: new THREE.Vector2() },
        size: { value: new THREE.Vector2(1, 1) },
        range: { value: this.camera.far - this.camera.near },
        skyOffset: { value: 0 },
        below: { value: 0 },
        time: { value: 0 },
      },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D tColor;
        uniform sampler2D tDepth;
        uniform float pixel, range, skyOffset, time, below;
        uniform vec2 shift, grid, size;

        float bayer(ivec2 p) {
          int x = p.x & 3, y = p.y & 3;
          int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
          return (float(m[y * 4 + x]) + 0.5) / 16.0 - 0.5;
        }
        vec3 toSrgb(vec3 c) {
          c = clamp(c, 0.0, 1.0);
          return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
        }
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

        // Sunset, painted in sRGB and dithered like everything else.
        vec3 sky(vec2 p) {
          float h = p.y / size.y - skyOffset;
          vec3 c = mix(vec3(1.0, 0.80, 0.52), vec3(0.98, 0.55, 0.45), smoothstep(0.38, 0.58, h));
          c = mix(c, vec3(0.66, 0.35, 0.52), smoothstep(0.55, 0.78, h));
          c = mix(c, vec3(0.25, 0.22, 0.43), smoothstep(0.74, 1.05, h));
          // On narrow screens the sun sits low, clear of the title.
          bool narrow = size.x < size.y;
          vec2 sun = p - vec2(size.x * (narrow ? 0.5 : 0.85), size.y * ((narrow ? 0.57 : 0.80) + skyOffset));
          float r = min(size.y * 0.085, size.x * 0.13);
          if (length(sun) < r) c = vec3(1.0, 0.93, 0.70);
          else c += vec3(0.16, 0.08, 0.0) * smoothstep(r * 3.2, r, length(sun));
          vec2 cell = floor(p - vec2(0.0, skyOffset * size.y));
          float star = hash(cell);
          if (star > 0.9985 && h > 0.72) c += 0.45 * (0.6 + 0.4 * sin(time * 2.0 + star * 9000.0));
          return c;
        }

        void main() {
          ivec2 p = ivec2(floor(gl_FragCoord.xy / pixel + shift)) + 1;
          float d = texelFetch(tDepth, p, 0).r;
          vec3 c;
          if (d >= 1.0) {
            c = sky(vec2(p) - vec2(0.0, floor(below)));
          } else {
            c = toSrgb(texelFetch(tColor, p, 0).rgb);
            // A dark pixel where something nearer ends, a light one along upper edges.
            float right = texelFetch(tDepth, p + ivec2(1, 0), 0).r;
            float left = texelFetch(tDepth, p - ivec2(1, 0), 0).r;
            float down = texelFetch(tDepth, p - ivec2(0, 1), 0).r;
            float up = texelFetch(tDepth, p + ivec2(0, 1), 0).r;
            float side = max(max(right, left), down) - d;
            if (side * range > 0.7) c *= 0.62;
            else if ((up - d) * range > 0.7) c = min(c * 1.22 + 0.03, 1.0);
          }
          const float LEVELS = 18.0;
          c = floor(c * LEVELS + 0.5 + bayer(p + ivec2(grid)) * 0.9) / LEVELS;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.quad = new THREE.Mesh(triangle, material);
    this.quad.frustumCulled = false;
    this.blitScene.add(this.quad);
  }

  /** `pixel` is how many device pixels wide one drawn pixel is. `spare` is extra picture below the normal view. */
  resize(width: number, height: number, dpr: number, pixel: number, viewH: number, spare = 0) {
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height + spare, false);
    const below = (spare * dpr) / pixel;
    const w = Math.ceil((width * dpr) / pixel) + 3;
    const h = Math.ceil(((height + spare) * dpr) / pixel) + 3;
    this.rows = Math.ceil((height * dpr) / pixel) + 3;
    this.low.set(w, h);
    this.target.setSize(w, h);
    this.texel = (viewH * pixel) / (height * dpr);
    // The spare pixel on the left and bottom is hidden, so the visible area stays centred.
    const halfW = (width * dpr) / pixel / 2;
    const halfH = (height * dpr) / pixel / 2;
    this.camera.left = -(halfW + 1) * this.texel;
    this.camera.right = this.camera.left + w * this.texel;
    this.camera.bottom = -(halfH + below + 1) * this.texel;
    this.camera.top = this.camera.bottom + h * this.texel;
    this.camera.updateProjectionMatrix();
    const u = this.quad.material.uniforms;
    u.pixel.value = pixel;
    u.size.value.set(w, this.rows);
    u.below.value = below;
  }

  /** Draws everything once, unseen, so nothing has to be prepared in the middle of a scroll. */
  warmUp(scene: THREE.Scene) {
    const changed: [THREE.Object3D, boolean, boolean][] = [];
    scene.traverse((o) => {
      if ((o as THREE.Light).isLight) return;
      changed.push([o, o.visible, o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
    });
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, this.camera);
    this.renderer.setRenderTarget(null);
    for (const [o, visible, culled] of changed) { o.visible = visible; o.frustumCulled = culled; }
  }

  render(scene: THREE.Scene, x: number, y: number, camTop: number, time: number) {
    const cos = Math.cos(PITCH);
    const sin = Math.sin(PITCH);
    const tx = Math.floor(x / this.texel);
    const ty = Math.floor((y * cos) / this.texel);
    const u = this.quad.material.uniforms;
    u.shift.value.set(x / this.texel - tx, (y * cos) / this.texel - ty);
    u.grid.value.set(((tx % 4) + 4) % 4, ((ty % 4) + 4) % 4);
    u.skyOffset.value = ((camTop * cos) / this.texel - ty) / this.rows * 0.8;
    u.time.value = time;

    const snappedY = (ty * this.texel) / cos;
    this.camera.position.set(tx * this.texel, snappedY + 40 * sin, 40 * cos);
    this.camera.rotation.set(-PITCH, 0, 0);

    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.blitScene, this.blitCamera);
  }

  dispose() {
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}
