import * as THREE from 'three';
import { buildCastleScenery } from './CastleScenery.js';
import { buildCandyScenery, buildSkyScenery } from './WonderScenery.js';

const SCENERY = { castle: buildCastleScenery, candy: buildCandyScenery, sky: buildSkyScenery };

const Y = new THREE.Vector3(0, 1, 0);

function random(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Langit, cahaya, tanah, hutan, bangunan, kabut, dan kunang-kunang. */
export class Environment {
  /** always: langit dan cahaya, tampil juga di lobi. root: isi arena. */
  constructor(scene, always, root, map) {
    this.always = always;
    this.scene = root;
    this.map = map;
    this.glows = [];
    this.uniforms = { time: { value: 0 } };
    scene.fog = new THREE.Fog(map.fog.color, map.fog.near, map.fog.far);
    this.#sky();
    this.worldScene = scene;
    this.hemisphere = new THREE.HemisphereLight(map.ambient.sky, map.ambient.ground, map.ambient.intensity * 0.82);
    this.sun = new THREE.DirectionalLight(map.sun.color, map.sun.intensity);
    this.offset = new THREE.Vector3(...map.sun.offset);
    const s = this.sun.shadow;
    Object.assign(s.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 110 });
    s.bias = -0.0006; s.normalBias = 0.04;
    // Cahaya isi dari depan agar wajah pelari tidak gelap di menu dan saat finis
    const fill = new THREE.DirectionalLight(0xffffff, 0.45);
    fill.position.set(0.5, 0.45, 1);
    always.add(this.hemisphere, this.sun, this.sun.target, fill);
  }

  /** Langit arena dijadikan peta lingkungan, sumber kilau semua bahan PBR. */
  light(renderer) {
    const studio = new THREE.Scene(), dome = this.dome.clone(), generator = new THREE.PMREMGenerator(renderer);
    dome.position.set(0, 0, 0); dome.scale.setScalar(0.1);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(50, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.map.ambient.ground })); ground.position.y = -6;
    studio.add(dome, ground);
    this.reflections?.dispose();
    this.reflections = generator.fromScene(studio, 0.03, 0.1, 200);
    generator.dispose(); ground.geometry.dispose(); ground.material.dispose();
    this.worldScene.environment = this.reflections.texture;
    this.worldScene.environmentIntensity = 0.48;
  }

  dispose() { this.reflections?.dispose(); this.worldScene.environment = null; }

  /** Dipanggil pembuat lintasan setiap memasang lentera. */
  addGlow(position, size) { this.glows.push({ position, size }); }

  /** Hutan disusun setelah lintasan jadi, supaya pohon tidak menutupi jalan. */
  populate(assets, course) {
    if (SCENERY[this.map.scenery]) { SCENERY[this.map.scenery](this.scene, course); this.#sprites(course.path, random(5)); return; }
    const map = this.map, rand = random(11), path = course.path;
    const box = new THREE.Box3().setFromPoints(path.map((n) => n.p));
    const centre = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const floor = -12;
    const clearance = (x, z) => { let best = Infinity; for (const n of path) best = Math.min(best, (n.p.x - x) ** 2 + (n.p.z - z) ** 2); return Math.sqrt(best); };
    const height = (x, z) => floor + Math.sin(x * 0.045) * 1.6 + Math.cos(z * 0.038 + x * 0.02) * 1.9 + Math.sin((x + z) * 0.11) * 0.6;

    const span = Math.max(size.x, size.z) + 420;
    const ground = new THREE.PlaneGeometry(span, span, 110, 110).rotateX(-Math.PI / 2).translate(centre.x, 0, centre.z);
    const p = ground.attributes.position, colors = [], low = new THREE.Color(map.ground.low), high = new THREE.Color(map.ground.high), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const y = height(p.getX(i), p.getZ(i));
      p.setY(i, y);
      c.lerpColors(low, high, THREE.MathUtils.clamp((y - floor + 3) / 6 + (rand() - 0.5) * 0.18, 0, 1));
      colors.push(c.r, c.g, c.b);
    }
    ground.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    ground.computeVertexNormals();
    this.scene.add(new THREE.Mesh(ground, new THREE.MeshLambertMaterial({ vertexColors: true })));
    const water = new THREE.Mesh(new THREE.PlaneGeometry(span, span).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: map.ground.water, emissive: map.ground.water, emissiveIntensity: 0.35, roughness: 0.25, transparent: true, opacity: 0.88 }));
    water.position.set(centre.x, floor - 1.5, centre.z);
    this.scene.add(water);

    const lists = {};
    const put = (name, x, z, scale, sink = 0) => {
      const s = scale * (0.85 + rand() * 0.35);
      (lists[name] ??= []).push(new THREE.Matrix4().compose(
        new THREE.Vector3(x, height(x, z) - sink, z), new THREE.Quaternion().setFromAxisAngle(Y, rand() * 6.28), new THREE.Vector3(s, s, s)));
    };
    // Bangunan penanda
    const taken = [];
    for (const [name, scale, side, at] of map.landmarks) {
      const node = path[Math.floor(at * (path.length - 1))];
      const x = node.p.x + Math.cos(node.yaw) * side, z = node.p.z - Math.sin(node.yaw) * side;
      if (clearance(x, z) < 24) continue;
      const y = height(x, z);
      const q = new THREE.Quaternion().setFromAxisAngle(Y, Math.atan2(node.p.x - x, node.p.z - z));
      (lists[name] ??= []).push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + 1.5, z), q, new THREE.Vector3(scale, scale, scale)));
      (lists.hill ??= []).push(new THREE.Matrix4().compose(new THREE.Vector3(x, y - 9.5, z), q, new THREE.Vector3(scale * 1.15, 9, scale * 1.15)));
      taken.push([x, z, scale]);
    }
    const end = course.finish, far = 75;
    const cx = end.p.x + Math.sin(end.yaw) * far, cz = end.p.z + Math.cos(end.yaw) * far;
    (lists.castle ??= []).push(new THREE.Matrix4().compose(new THREE.Vector3(cx, -6, cz), new THREE.Quaternion().setFromAxisAngle(Y, end.yaw + Math.PI), new THREE.Vector3(15, 15, 15)));
    taken.push([cx, cz, 20]);
    const free = (x, z, r) => clearance(x, z) > r && taken.every(([a, b, s]) => Math.hypot(a - x, b - z) > s + r * 0.4);

    // Pohon rapat dekat jalan, makin jarang ke luar
    path.forEach((node, i) => {
      for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
        const d = side * (16 + rand() * rand() * 56), along = (rand() - 0.5) * 9;
        const x = node.p.x + Math.cos(node.yaw) * d + Math.sin(node.yaw) * along, z = node.p.z - Math.sin(node.yaw) * d + Math.cos(node.yaw) * along;
        const roll = rand();
        if (!free(x, z, 15)) continue;
        if (roll < 0.36) put('pine', x, z, 12 + rand() * 7);
        else if (roll < 0.64) put('roundTree', x, z, 11 + rand() * 6);
        else if (roll < 0.74) put('goldPine', x, z, 1.9);
        else if (roll < 0.82) put('amberPine', x, z, 2.1);
        else if (roll < 0.9) put('deadTree', x, z, 2.7);
        else put('rock', x, z, 14, 0.4);
      }
    });
    for (let i = 0; i < 130; i++) {
      const a = rand() * 6.28, d = 40 + rand() * (span * 0.4);
      const x = centre.x + Math.cos(a) * d, z = centre.z + Math.sin(a) * d;
      if (free(x, z, 34)) put(rand() < 0.5 ? 'grove' : 'groveRound', x, z, 13);
    }
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.28 + rand() * 0.15;
      const x = centre.x + Math.cos(a) * (size.x / 2 + 125 + rand() * 30), z = centre.z + Math.sin(a) * (size.z / 2 + 125 + rand() * 30);
      if (free(x, z, 75)) put('mountain', x, z, 34, 6);
    }
    const shadowed = new Set(['pine', 'roundTree']);
    for (const [name, list] of Object.entries(lists)) this.scene.add(assets.instances(name, list, { cell: 90, cast: shadowed.has(name), receive: false }));
    this.#sprites(path, rand);
  }

  update(time, focus) {
    this.uniforms.time.value = time;
    this.dome.position.set(focus.x, focus.y > 200 ? focus.y : 0, focus.z);
    // Bayangan mengikuti pelari, dibulatkan agar tepinya tidak bergetar
    const snap = 60 / 1024;
    const x = Math.round(focus.x / snap) * snap, z = Math.round(focus.z / snap) * snap;
    this.sun.target.position.set(x, focus.y, z);
    this.sun.position.copy(this.sun.target.position).add(this.offset);
  }

  #sky() {
    const s = this.map.sky, color = (v) => ({ value: new THREE.Color(v) });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(560, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: color(s.top), middle: color(s.middle), horizon: color(s.horizon), glow: color(s.glow), ...this.uniforms },
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 d; uniform vec3 top, middle, horizon, glow; uniform float time;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          vec3 n = normalize(d); float h = n.y;
          vec3 c = mix(horizon, middle, smoothstep(-0.02, 0.26, h)); c = mix(c, top, smoothstep(0.2, 0.8, h));
          vec3 moon = normalize(vec3(0.35, 0.42, 0.84)); float m = dot(n, moon);
          c += glow * (smoothstep(0.9965, 0.9972, m) * 0.95 + pow(max(m, 0.0), 60.0) * 0.32);
          vec2 g = n.xz / (h + 0.25) * 42.0; float star = step(0.988, hash(floor(g))) * smoothstep(0.35, 0.0, length(fract(g) - 0.5));
          c += 0.5 * star * smoothstep(0.4, 0.8, h) * (0.6 + 0.4 * sin(time * 2.0 + floor(g.x)));
          vec2 q = n.xz / (abs(h) + 0.16) * 1.5 + time * 0.006; // awan lembut bertepi tegas
          float w = 0.0, a = 0.55; for (int i = 0; i < 4; i++) { vec2 f = fract(q), k = floor(q); f = f * f * (3.0 - 2.0 * f); w += a * mix(mix(hash(k), hash(k + vec2(1, 0)), f.x), mix(hash(k + vec2(0, 1)), hash(k + vec2(1, 1)), f.x), f.y); q = q * 2.1 + 3.7; a *= 0.5; }
          float cloud = smoothstep(0.56, 0.62, w) * smoothstep(0.02, 0.14, h);
          c = mix(c, mix(horizon, vec3(1.0), 0.6), cloud * 0.85); c = mix(c, vec3(1.0), smoothstep(0.68, 0.72, w) * cloud * 0.6);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    this.always.add(this.dome);
  }

  /** Cahaya lentera, kunang-kunang, dan gumpalan kabut: semuanya satu panggilan gambar per jenis. */
  #sprites(path, rand) {
    const build = (items, color, { pixel, drift, opacity, blending }) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(items.flatMap((i) => [i.x, i.y, i.z]), 3));
      geometry.setAttribute('seed', new THREE.Float32BufferAttribute(items.map(() => rand() * 6.28), 1));
      const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending,
        uniforms: { ...this.uniforms, color: { value: new THREE.Color(color) }, pixel: { value: pixel }, drift: { value: drift }, opacity: { value: opacity } },
        vertexShader: `attribute float seed; uniform float time, pixel, drift; varying float a;
          void main(){ vec3 p = position + drift * vec3(sin(time * .5 + seed), .6 * sin(time * .8 + seed * 2.), cos(time * .4 + seed * 1.7));
            vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v;
            gl_PointSize = pixel * projectionMatrix[1][1] * 300.0 / max(1.0, -v.z);
            a = (.72 + .28 * sin(time * 2.4 + seed * 5.)) * smoothstep(190.0, 60.0, -v.z); }`,
        fragmentShader: `uniform vec3 color; uniform float opacity; varying float a;
          void main(){ float r = length(gl_PointCoord - .5) * 2.0; gl_FragColor = vec4(color, opacity * a * pow(max(0.0, 1.0 - r), 2.0)); }`,
      }));
      points.frustumCulled = false;
      points.layers.set(1);
      this.scene.add(points);
    };
    const castle = this.map.scenery === 'castle';
    if (this.glows.length) build(this.glows.map((g) => g.position), castle ? 0xa8fff0 : 0xffd27a, { pixel: 3.4, drift: 0, opacity: 0.45, blending: THREE.AdditiveBlending });
    const near = (n, spread, lift, y0) => Array.from({ length: n }, () => { const node = path[Math.floor(rand() * path.length)]; return { x: node.p.x + (rand() - 0.5) * spread, y: node.p.y + y0 + rand() * lift, z: node.p.z + (rand() - 0.5) * spread }; });
    build(near(240, 40, 10, 0), castle ? 0xfff0a0 : 0xfffbd0, { pixel: 0.3, drift: 1.6, opacity: 0.9, blending: THREE.AdditiveBlending });
  }
}
