import * as THREE from 'three';
import { PostFX } from './PostFX.js';
import { PlanarReflection, MIRROR } from './Reflection.js';

const STEP = 1 / 60;
const LEVELS = [
  { ratio: 0.85, shadow: 0, post: false, volumetric: false, mirror: 0, samples: 0 },
  { ratio: 1.15, shadow: 1024, post: true, volumetric: false, mirror: 0, samples: 2 },
  { ratio: 1.5, shadow: 1024, post: true, volumetric: true, steps: 12, mirror: 0.36, samples: 4 },
  { ratio: 2, shadow: 2048, post: true, volumetric: true, steps: 20, mirror: 0.5, samples: 4 },
];

/** Renderer, putaran waktu tetap 60 Hz, dan grafis adaptif. */
export class Engine {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.fx = new PostFX(this.renderer);
    this.mirror = new PlanarReflection(this.renderer);
    this.ground = null; // tinggi lantai yang memantul; null berarti tanpa pantulan
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 700);
    this.camera.layers.enable(1);
    this.mobile = matchMedia('(pointer: coarse)').matches;
    this.mode = 'auto';
    this.level = 2;
    this.accumulator = 0;
    this.slow = 0;
    this.fast = 0;
    this.paused = false;
    this.onUpdate = () => {};
    this.onRender = () => {};
    this.covered = () => false;
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  setSun(light) {
    this.sun = light;
    this.#apply();
  }

  /** mode: auto, low, medium, atau high */
  setQuality(mode) {
    this.mode = mode;
    if (mode === 'low') this.level = 0;
    if (mode === 'medium') this.level = 1;
    if (mode === 'high') this.level = 3;
    if (mode === 'auto') this.level = 2;
    this.#apply();
  }

  start() {
    this.last = performance.now();
    const frame = (now) => {
      requestAnimationFrame(frame);
      const elapsed = Math.max(0, Math.min((now - this.last) / 1000, 0.25)); // gambar pertama bisa bertanda waktu lebih lama dari start()
      this.last = now;
      if (this.covered()) return; // tertutup layar pembuka: tidak perlu digambar
      this.advance(Math.min(elapsed, 0.1));
      if (!document.hidden) this.#adapt(elapsed);
    };
    requestAnimationFrame(frame);
  }

  /** Satu frame: beberapa langkah fisika tetap, lalu gambar dengan interpolasi. */
  advance(delta) {
    if (!this.paused) {
      this.accumulator += delta;
      while (this.accumulator >= STEP) {
        this.onUpdate(STEP);
        this.accumulator -= STEP;
      }
    }
    this.onRender(this.accumulator / STEP, this.paused ? 0 : delta);
    const mirrored = LEVELS[this.level].mirror > 0 && this.ground !== null;
    MIRROR.mirrorPower.value = mirrored ? 1 : 0;
    if (mirrored) this.mirror.update(this.scene, this.camera, this.ground);
    this.clock = (this.clock ?? 0) + delta;
    this.fx.render(this.scene, this.camera, { sun: this.sun, time: this.clock, ground: this.ground ?? this.camera.position.y - 4 });
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.#apply();
  }

  #apply() {
    const { ratio, shadow, mirror } = LEVELS[this.level];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, ratio));
    this.renderer.setSize(innerWidth, innerHeight, false);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.fx.setQuality(LEVELS[this.level]);
    this.fx.resize(size.x, size.y);
    if (mirror) this.mirror.resize(size.x, size.y, mirror);
    if (!this.sun) return;
    this.sun.castShadow = shadow > 0;
    if (shadow && this.sun.shadow.mapSize.x !== shadow) {
      this.sun.shadow.mapSize.set(shadow, shadow);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  #adapt(elapsed) {
    if (this.mode !== 'auto') return;
    if (elapsed > 1 / 42) { this.slow += elapsed; this.fast = 0; } else {
      this.slow = Math.max(0, this.slow - elapsed * 0.5);
      if (elapsed < 1 / 56) this.fast += elapsed;
    }
    const top = 3;
    if (this.slow > 1.5 && this.level > 0) {
      this.level--; this.slow = 0; this.ceiling = this.level; this.#apply();
    } else if (this.fast > 12 && this.level < Math.min(top, this.ceiling ?? top)) {
      this.level++; this.fast = 0; this.#apply();
    }
  }
}
