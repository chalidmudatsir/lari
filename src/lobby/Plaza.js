import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Avatar } from '../character/Avatar.js';
import { SHAPE } from '../maps/detail.js';
import { matter, light, surface } from '../maps/surfaces.js';
import { addFloor, reflective } from '../engine/Reflection.js';
import { ART } from './art.js';

export const PLAZA_HEIGHT = 400;
/** Nuansa warna dan kabut lobi, lepas dari arena yang sedang terpasang. */
export const PLAZA_LOOK = {
  grade: { lift: [0, 0.004, 0.012], gain: [1.02, 1.01, 1.02], saturation: 1.16, contrast: 1.1, bloom: 0.42, vignette: 0.1 },
  mist: { density: 0.0012, falloff: 0.12, shaft: 0.8, color: 0xdff2ff },
};
const STAND = 0.56;
const { damp } = THREE.MathUtils;
const Y = new THREE.Vector3(0, 1, 0);

/** Mengumpulkan bentuk per bahan lalu menyatukannya, supaya seluruh pemandangan cukup beberapa gambar saja. */
class Kit {
  constructor() { this.parts = new Map(); this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); }
  add(geometry, material, [x, y, z], scale = 1, [rx, ry, rz] = [0, 0, 0]) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone(), s = Array.isArray(scale) ? scale : [scale, scale, scale];
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(this.m.compose(new THREE.Vector3(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz)), new THREE.Vector3(...s)));
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(g);
    return this;
  }
  finish(root, shadow = true) { for (const [material, list] of this.parts) { const m = new THREE.Mesh(mergeGeometries(list), material); m.castShadow = shadow; m.receiveShadow = shadow; root.add(m); } }
}

let seed = 11;
const rand = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const BOX = SHAPE.beam, BALL = new THREE.SphereGeometry(1, 10, 7), ROUND = new THREE.SphereGeometry(1, 18, 12), CONE = new THREE.ConeGeometry(1, 1, 18), TUBE = new THREE.CylinderGeometry(1, 1, 1, 24), PLANE = new THREE.PlaneGeometry(1, 1);

/** Bongkah batu pulau melayang: lebar di atas, meruncing tak beraturan ke bawah. */
function rock(steps = 11) {
  const g = new THREE.ConeGeometry(1, 1, steps, 5).rotateX(Math.PI).translate(0, -0.5, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.24 * Math.sin(x * 7 + y * 9) * Math.cos(z * 6 - y * 5); p.setXYZ(i, x * k * (1 - y * 0.35), y * (1 + 0.12 * Math.sin(x * 9)), z * k * (1 - y * 0.35)); }
  const flat = g.toNonIndexed(); flat.computeVertexNormals(); return flat;
}
const ROCK = rock();

/** Lobi utama: teras di langit, pelari di panggung bercahaya, portal, dan kastel melayang di kejauhan. */
export class Plaza {
  constructor(scene, assets) {
    this.assets = assets; this.scene = scene;
    this.group = new THREE.Group();
    this.group.position.y = PLAZA_HEIGHT;
    this.group.visible = false;
    scene.add(this.group);
    this.focus = new THREE.Vector3(0, PLAZA_HEIGHT + STAND, 0);
    this.fog = new THREE.Fog(0xa9dcff, 45, 190);
    this.turn = 0; this.goal = 0; this.hop = 0; this.time = 0;
    this.runners = []; this.floaters = [];
    this.#build();
  }

  #build() {
    const g = this.group, kit = new Kit(), far = new Kit();
    const m = {
      stone: matter(0xd9dcec, { rough: 0.62, glow: 0.04 }), deep: matter(0x8f97bd, { rough: 0.7, glow: 0.03 }), navy: matter(0x24407e, { rough: 0.35, glow: 0.06 }), gold: matter(0xffcb52, { rough: 0.24, metal: 0.5, glow: 0.2, shine: 2 }),
      cyan: light(0x58dcff, 1.15), white: matter(0xf7f9ff, { rough: 0.5, glow: 0.1 }), roof: matter(0x4f86e6, { rough: 0.45, glow: 0.1 }), rock: matter(0x8d86ad, { rough: 0.95, glow: 0.08 }), grass: matter(0x74cf52, { rough: 0.9, glow: 0.08 }), leaf: matter(0x4fae48, { rough: 0.85, glow: 0.07 }),
      pink: matter(0xff9fcb, { rough: 0.85, glow: 0.16 }), rose: matter(0xffc4e0, { rough: 0.85, glow: 0.18 }), bark: matter(0x8a5a48, { rough: 0.9, glow: 0.04 }), road: matter(0xf0a8e6, { rough: 0.5, glow: 0.2 }), lamp: light(0xffe7a0, 1.8),
      cloud: new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xcfe9ff, emissiveIntensity: 0.4 }), petal: matter(0xff8fc0, { rough: 0.7, glow: 0.22 }), pane: light(0xffe9ad, 1.25),
    };
    this.#sky();

    // Lantai teras dan panggung
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(6.6, 72).rotateX(-Math.PI / 2), reflective(surface(ART.paving(), 'polished', 0.05)));
    this.floor.receiveShadow = true; g.add(this.floor);
    kit.add(SHAPE.disc, m.deep, [0, -0.5, 0], [6.8, 0.98, 6.8]);
    kit.add(TUBE, m.deep, [0, 0.1, 0], [1.2, 0.2, 1.2]).add(new THREE.CylinderGeometry(0.9, 1, 1, 48), m.stone, [0, 0.34, 0], [1.1, 0.3, 1.1]).add(TUBE, m.navy, [0, 0.505, 0], [0.95, 0.06, 0.95]);
    kit.add(new THREE.TorusGeometry(1, 0.01, 8, 72), m.cyan, [0, 0.2, 0], [1.18, 1.18, 1.18], [Math.PI / 2, 0, 0]).add(new THREE.TorusGeometry(1, 0.01, 8, 72), m.cyan, [0, 0.5, 0], [0.97, 0.97, 0.97], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; kit.add(BOX, m.cyan, [Math.sin(a) * 1.045, 0.34, Math.cos(a) * 1.045], [i % 3 ? 0.1 : 0.4, 0.06, 0.05], [0, a, 0]); }
    const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.945, 64).rotateX(-Math.PI / 2), surface(ART.emblem(), 'polished', 0.12)); emblem.position.y = STAND - 0.012; emblem.receiveShadow = true; g.add(emblem);

    // Pagar batu melingkar dengan panji bersayap
    const banner = new THREE.MeshStandardMaterial({ map: ART.banner('#2f5fc4', '#17347c'), emissive: 0xffffff, emissiveIntensity: 0.12, side: THREE.DoubleSide, alphaTest: 0.5 }); banner.emissiveMap = banner.map;
    const pennant = banner.clone(); pennant.map = pennant.emissiveMap = ART.banner('#ff86b8', '#d84f92');
    const open = 0.2; // bukaan pagar ke arah jalan portal
    for (let i = 0; i <= 64; i++) {
      const a = Math.PI * (0.45 + (i / 64) * 1.1), x = Math.sin(a) * 6.2, z = Math.cos(a) * 6.2, turn = Math.abs(a - Math.PI + 0.36) < open;
      if (turn) continue;
      kit.add(SHAPE.baluster, m.stone, [x, 0.46, z], [0.085, 0.7, 0.085]);
      kit.add(BOX, m.stone, [x, 0.87, z], [0.36, 0.13, 0.26], [0, a, 0]).add(BOX, m.deep, [x, 0.07, z], [0.36, 0.14, 0.3], [0, a, 0]);
      if (i % 8 === 4) {
        kit.add(BOX, m.stone, [x, 0.6, z], [0.56, 1.2, 0.56], [0, a, 0]).add(BOX, m.white, [x, 1.24, z], [0.68, 0.14, 0.68], [0, a, 0]).add(ROUND, m.gold, [x, 1.42, z], 0.15);
        kit.add(PLANE, banner, [x * 0.948, 0.74, z * 0.948], [0.56, 0.92, 1], [0, a + Math.PI, 0]);
      }
    }
    // Menara batu berselimut daun di kiri, tiang panji merah muda
    kit.add(BOX, m.stone, [-3.5, 2.6, -2.4], [1.3, 6.4, 1.3], [0, 0.3, 0]).add(BOX, m.deep, [-3.5, 0.3, -2.4], [1.7, 0.8, 1.7], [0, 0.3, 0]).add(BOX, m.white, [-3.5, 4.1, -2.4], [1.6, 0.35, 1.6], [0, 0.3, 0]);
    kit.add(BOX, m.stone, [-5.2, 5.3, -2], [4.6, 0.9, 1.1], [0, 0.3, 0]).add(PLANE, banner, [-3.12, 2.75, -1.68], [0.98, 1.75, 1], [0, 0.3, 0]).add(TUBE, m.gold, [-3.1, 3.66, -1.64], [0.035, 1.3, 0.035], [0, 0.3, Math.PI / 2]);
    kit.add(TUBE, m.gold, [-2.25, 1.9, -5.15], [0.045, 3.8, 0.045]).add(ROUND, m.gold, [-2.25, 3.85, -5.15], 0.12).add(PLANE, pennant, [-1.86, 2.85, -5.13], [0.7, 1.6, 1]);
    for (let i = 0; i < 46; i++) { const y = rand(0.2, 5.6), edge = rand() < 0.5; kit.add(BALL, rand() < 0.14 ? m.petal : m.leaf, edge ? [-2.82 + rand(-0.1, 0.1), y, -2.1 + rand(-0.5, 0.3)] : [-4.1 + rand(-0.25, 0.25), y, -1.65 + rand(-0.1, 0.1)], [rand(0.09, 0.2), rand(0.07, 0.15), rand(0.09, 0.18)], [rand(0, 3), rand(0, 3), 0]); }

    // Semak dan bunga di tepi depan
    for (const s of [-1, 1]) for (let i = 0; i < 34; i++) { const x = s * rand(2.5, 4.4), z = rand(1.1, 2.7); kit.add(BALL, rand() < 0.22 ? m.petal : rand() < 0.5 ? m.leaf : m.grass, [x, rand(0.02, 0.34), z], [rand(0.1, 0.22), rand(0.06, 0.13), rand(0.1, 0.2)], [rand(0, 3), rand(0, 3), 0]); }

    // Jalan merah muda menuju portal
    const road = new THREE.CatmullRomCurve3([[2.1, -0.05, -5.7], [2.6, -0.5, -9], [4.6, -1, -13], [5, -1, -17], [4.5, -0.8, -21.5]].map((p) => new THREE.Vector3(...p)));
    this.road = road;
    for (let i = 0; i < 30; i++) {
      const a = road.getPointAt(i / 30), b = road.getPointAt((i + 1) / 30), d = b.clone().sub(a), yaw = Math.atan2(d.x, d.z), c = a.add(b).multiplyScalar(0.5), pitch = -Math.atan2(d.y, Math.hypot(d.x, d.z));
      far.add(BOX, m.road, [c.x, c.y - 0.15, c.z], [2.1, 0.3, d.length() * 1.12], [pitch, yaw, 0]);
      for (const s of [-1, 1]) far.add(BOX, m.white, [c.x + Math.cos(yaw) * s * 1.1, c.y + 0.02, c.z - Math.sin(yaw) * s * 1.1], [0.14, 0.34, d.length() * 1.12], [pitch, yaw, 0]);
    }
    const island = (x, y, z, r, h, trees = 0) => {
      far.add(ROCK, m.rock, [x, y - 0.1, z], [r, h, r], [0, rand(0, 6), 0]).add(ROUND, m.grass, [x, y - r * 0.1, z], [r * 1.06, r * 0.2, r * 1.06]);
      for (let i = 0; i < trees; i++) { const a = rand(0, 6.28), d = r * rand(0.5, 0.85), s = r * rand(0.16, 0.26); far.add(TUBE, m.bark, [x + Math.sin(a) * d, y + s * 0.9, z + Math.cos(a) * d], [s * 0.14, s * 2, s * 0.14]); blossom(x + Math.sin(a) * d, y + s * 2.4, z + Math.cos(a) * d, s, rand() < 0.6); }
    };
    const blossom = (x, y, z, s, pink = true) => { for (let k = 0; k < 16; k++) { const a = k * 2.4, d = Math.sqrt(k / 16) * 0.95, up = 0.62 - d * 0.75 + rand(-0.12, 0.12); far.add(BALL, pink ? (up > 0.25 ? m.rose : m.pink) : up > 0.25 ? m.grass : m.leaf, [x + Math.sin(a) * d * s, y + up * s, z + Math.cos(a) * d * s], s * rand(0.34, 0.5)); } };
    const spire = (x, y, z, r, h) => { far.add(TUBE, m.white, [x, y + h / 2, z], [r, h, r]).add(TUBE, m.gold, [x, y + h, z], [r * 1.15, r * 0.25, r * 1.15]).add(CONE, m.roof, [x, y + h + r * 1.6, z], [r * 1.35, r * 3.1, r * 1.35]).add(ROUND, m.gold, [x, y + h + r * 3.2, z], r * 0.16); for (let k = 0; k < 2; k++) far.add(ROUND, m.pane, [x, y + h * (0.5 + k * 0.28), z + r * 0.93], [r * 0.2, r * 0.36, r * 0.12]); };
    const castle = (x, y, z, s) => { far.add(BOX, m.white, [x, y + s, z], [s * 3.2, s * 2, s * 1.8]); [[0, 0.3, 0.55, 4.6], [-1, 0.7, 0.42, 3.1], [1, 0.7, 0.42, 3.4], [-1.9, 0.9, 0.36, 2.1], [1.9, 0.9, 0.36, 2.3], [-0.5, 1, 0.3, 2.5], [0.55, 1, 0.3, 2.3]].forEach(([dx, dz, r, h]) => spire(x + dx * s, y, z + dz * s, r * s, h * s)); };
    const fall = (x, y, z, w, h) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.water); f.position.set(x, y - h / 2, z); g.add(f); };
    this.water = new THREE.MeshBasicMaterial({ map: ART.water(), transparent: true, depthWrite: false, fog: false });

    island(4.6, -1, -22.5, 4.6, 7);
    for (const [x, z, s] of [[1.2, -24.5, 1.1], [8, -24.5, 1.25], [0.9, -21.8, 0.7], [8.3, -21.4, 0.75]]) { far.add(TUBE, m.bark, [x, -0.4, z], [s * 0.13, s * 1.8, s * 0.13]); blossom(x, -0.4 + s * 1.3, z, s); }
    this.#portal(far, m, [4.5, -0.85, -21.6]);
    island(13.5, 6.5, -46, 7.5, 11, 7); castle(13.5, 6.9, -46, 1.75); fall(10.3, 6.2, -38.7, 1.7, 9); fall(14.4, 6, -38.4, 1.1, 7);
    island(-8, 2.2, -38, 4.6, 7, 5); spire(-8.8, 2.4, -38, 0.7, 3); spire(-7.2, 2.4, -38.6, 0.5, 2.1); fall(-6.3, 2, -33.5, 0.9, 6);
    island(3.1, 3.2, -44, 2.4, 4, 3); island(8.6, 2.6, -33, 2.1, 3.4, 3); island(-17, 6, -56, 6, 9, 6); castle(-17, 6.4, -56, 1.1); island(24, 1, -50, 6, 9, 8); island(20, 11, -60, 3.6, 5, 4);
    for (const [x, y, z, s] of [[10.6, -1.8, -18, 1.5], [0, -2.6, -17, 1.1], [10.8, -2, -22, 1.9], [-9.5, -1.9, -15, 1.5], [-5.6, -2.4, -18, 1.3], [10.5, -2.2, -13, 1.4]]) { far.add(ROCK, m.rock, [x, y - 1, z], [s * 1.5, s * 2.4, s * 1.5]).add(ROUND, m.grass, [x, y - 1, z], [s * 1.55, s * 0.35, s * 1.55]).add(TUBE, m.bark, [x, y, z], [s * 0.12, s * 1.9, s * 0.12]); blossom(x, y + s * 1.3, z, s); }

    // Lintasan pelangi yang melingkar di langit
    for (const [points, r] of [[[[7, 9, -50], [13, 13, -58], [22, 11, -50], [17, 8, -38], [9, 7, -40], [7, 9, -50]], 0.28], [[[-15, 4, -44], [-8, 8, -46], [-3, 7.5, -38], [-5, 5, -31], [-11, 4, -34]], 0.22]]) {
      const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
      [0xff9fd6, 0xfff0a8, 0xa9e8ff].forEach((c, k) => { const t = new THREE.Mesh(new THREE.TubeGeometry(curve, 90, r * 0.5, 6), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75, fog: false })); t.position.y = k * r * 0.95; g.add(t); });
    }
    this.#balloon(m);
    kit.finish(g); far.finish(g, false);

    const puffs = new THREE.InstancedMesh(ROUND, m.cloud, 120), mat = new THREE.Matrix4();
    for (let i = 0; i < 120; i++) { const a = rand(0, 6.28), d = 16 + Math.sqrt(rand()) * 95, s = rand(3, 8); puffs.setMatrixAt(i, mat.makeScale(s * 1.7, s * 0.62, s * 1.2).setPosition(Math.sin(a) * d, -13 - rand(0, 5), Math.cos(a) * d - 20)); }
    puffs.computeBoundingSphere(); g.add(puffs);
  }

  /** Kubah langit biru dengan awan lukis. */
  #sky() {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(230, 40, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vP; void main(){ float h = clamp(vP.y * 1.7 + 0.06, 0.0, 1.0); vec3 c = mix(vec3(0.52, 0.82, 1.0), vec3(0.13, 0.46, 0.94), smoothstep(0.0, 0.55, h)); c = mix(c, vec3(0.05, 0.25, 0.74), smoothstep(0.45, 1.0, h)); gl_FragColor = vec4(c, 1.0); }',
    }));
    dome.renderOrder = -2; this.group.add((this.dome = dome));
    const maps = [1, 2, 3].map((n) => ART.cloud(n));
    [[-38, 20, -120, 60], [30, 13, -130, 74], [78, 34, -120, 62], [-88, 34, -110, 70], [4, 44, -125, 54], [-60, 8, -125, 66], [70, 9, -130, 70]].forEach(([x, y, z, s], i) => {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 0.5), new THREE.MeshBasicMaterial({ map: maps[i % 3], transparent: true, depthWrite: false, fog: false }));
      c.position.set(x, y, z); c.renderOrder = -1; c.userData = { x, drift: 1.5 + (i % 3) }; this.group.add(c); (this.clouds ??= []).push(c);
    });
  }

  #portal(kit, m, [x, y, z]) {
    kit.add(TUBE, m.stone, [x, y + 0.15, z], [3, 0.35, 1.7]);
    for (let i = 0; i <= 14; i++) { const a = Math.PI * (-0.12 + (i / 14) * 1.24), r = 2.15; kit.add(BOX, i % 2 ? m.stone : m.white, [x + Math.cos(a) * r, y + 2.2 + Math.sin(a) * r, z], [0.62, 0.62, 0.8], [0, 0, a]); }
    kit.add(new THREE.TorusGeometry(1.76, 0.07, 8, 48), m.cyan, [x, y + 2.2, z + 0.25]);
    kit.add(SHAPE.star, m.gold, [x, y + 4.75, z + 0.2], 0.55).add(SHAPE.star, m.gold, [x - 1.9, y + 3.5, z + 0.35], 0.3).add(SHAPE.star, m.gold, [x + 1.9, y + 3.5, z + 0.35], 0.3);
    for (const s of [-1, 1]) { kit.add(BOX, m.stone, [x + s * 2.3, y + 0.9, z], [0.9, 1.7, 1]).add(CONE, m.roof, [x + s * 2.9, y + 3, z - 0.5], [0.5, 1.3, 0.5]).add(TUBE, m.white, [x + s * 2.9, y + 1.2, z - 0.5], [0.38, 2.4, 0.38]); }
    this.swirl = new THREE.Mesh(new THREE.CircleGeometry(1.76, 48), new THREE.MeshBasicMaterial({ map: ART.swirl(), fog: false })); this.swirl.material.color.multiplyScalar(1.15);
    this.swirl.position.set(x, y + 2.2, z + 0.1);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: ART.runner(), transparent: true, fog: false })); sign.material.color.multiplyScalar(1.5); sign.position.set(x, y + 2.15, z + 0.35);
    this.group.add(this.swirl, sign);
  }

  #balloon(m) {
    const b = new THREE.Group(), kit = new Kit(), skin = new THREE.MeshStandardMaterial({ map: ART.balloon(), roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.16 }); skin.emissiveMap = skin.map;
    kit.add(ROUND, skin, [0, 0, 0], [1.3, 1.45, 1.3]).add(new THREE.CylinderGeometry(1, 0.45, 1, 20), skin, [0, -1.25, 0], [0.72, 0.6, 0.72]).add(BOX, m.bark, [0, -2.35, 0], [0.55, 0.42, 0.55]);
    for (const s of [-1, 1]) for (const t of [-1, 1]) kit.add(TUBE, m.gold, [s * 0.25, -1.85, t * 0.25], [0.02, 0.75, 0.02]);
    kit.finish(b, false); b.position.set(-5, 7, -26); this.group.add(b);
    this.floaters.push({ node: b, y: 7 });
  }

  /** Pantulan langit lobi untuk semua bahan PBR; dibuat sekali. */
  light(renderer) {
    const studio = new THREE.Scene(), dome = this.dome.clone(), generator = new THREE.PMREMGenerator(renderer);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(200, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xb9c6e8 })); ground.position.y = -20;
    studio.add(dome, ground); this.sheen = generator.fromScene(studio, 0.03, 0.1, 400).texture; generator.dispose();
  }

  /** Pinjam matahari dan suasana arena selama lobi terbuka, lalu kembalikan saat ditutup. */
  #borrow(environment) {
    const { scene } = this, { sun, hemisphere: hemi, dome, offset } = environment, was = { offset: offset.clone(), fog: scene.fog, map: scene.environment, power: scene.environmentIntensity, sun: sun.color.clone(), strength: sun.intensity, sky: hemi.color.clone(), ground: hemi.groundColor.clone(), fill: hemi.intensity };
    scene.fog = this.fog; scene.environment = this.sheen; scene.environmentIntensity = 0.5; dome.visible = false;
    offset.set(-15, 38, 20); sun.color.set(0xfff1d6); sun.intensity = 1.7; hemi.color.set(0xffffff); hemi.groundColor.set(0xb5c6ee); hemi.intensity = 1.25;
    this.giveBack = () => { scene.fog = was.fog; scene.environment = was.map; scene.environmentIntensity = was.power; dome.visible = true; offset.copy(was.offset); sun.color.copy(was.sun); sun.intensity = was.strength; hemi.color.copy(was.sky); hemi.groundColor.copy(was.ground); hemi.intensity = was.fill; this.giveBack = null; };
  }

  show(look, guests, environment) {
    this.hide();
    this.group.visible = true;
    this.#borrow(environment);
    addFloor(this.floor); // daftar lantai dikosongkan tiap kali arena berganti
    this.turn = this.goal = 0;
    this.dress(look, false);
    // Pelari lain berlatih di jalan menuju portal
    this.runners = guests.map((guest, i) => { const a = new Avatar(this.assets, this.group, { ...guest, name: '' }); a.animator.play('run', 0); a.at = 0.34 + i * 0.17; a.side = (i - 1) * 0.6; a.detail(false, false); return a; });
  }

  /** Pasang penampilan baru pada pelari pemain. */
  dress(look, hop = true) {
    this.hero?.dispose();
    this.hero = new Avatar(this.assets, this.group, { ...look, name: '' });
    this.hero.root.position.y = STAND;
    this.hero.animator.play('pose', 0);
    if (hop) { this.hop = 1; this.hero.animator.play('cheer', 0.1); this.hero.until = 1.4; }
  }

  hide() {
    this.giveBack?.();
    this.group.visible = false;
    this.hero?.dispose(); this.hero = null;
    for (const a of this.runners) a.dispose();
    this.runners = [];
  }

  /** Seret untuk memutar pelari. */
  spin(dx) { this.turn += dx * 0.011; this.goal = this.turn; }
  face(back) { this.goal = back ? Math.PI * 0.82 : 0; }

  update(dt) {
    const t = (this.time += dt), { hero } = this, p = new THREE.Vector3(), q = new THREE.Vector3();
    for (const a of this.runners) {
      a.at += dt * 0.03; if (a.at > 0.94) a.at = 0.3;
      this.road.getPointAt(a.at, p); this.road.getTangentAt(a.at, q);
      const yaw = Math.atan2(q.x, q.z);
      a.root.position.set(p.x + Math.cos(yaw) * a.side, p.y + 0.02, p.z - Math.sin(yaw) * a.side); a.root.rotation.y = yaw;
      a.root.scale.setScalar(Math.min(1, (0.94 - a.at) * 14, (a.at - 0.29) * 20));
      a.animator.update(dt, 7);
    }
    if (hero.until > 0 && (hero.until -= dt) <= 0) hero.animator.play('pose', 0.3);
    hero.animator.update(dt, 0); hero.flap(t, false);
    this.hop = Math.max(0, this.hop - dt * 2.4);
    this.turn = damp(this.turn, this.goal, 6, dt);
    hero.root.position.y = STAND + Math.sin(this.hop * Math.PI) * 0.35;
    hero.root.rotation.y = this.turn;
    this.swirl.rotation.z = -t * 0.5;
    this.water.map.offset.y = t * 0.35;
    for (const { node, y } of this.floaters) { node.position.y = y + Math.sin(t * 0.5) * 0.3; node.rotation.y = t * 0.08; }
    for (const c of this.clouds) c.position.x = c.userData.x + Math.sin(t * 0.02 * c.userData.drift) * 6;
  }

  /** Kamera memberi ruang untuk menu: di samping pada layar lebar, di bawah pada layar tegak. */
  frame(camera, dt, reduced, panel) {
    const wide = camera.aspect > 1, sway = reduced ? 0 : Math.sin(this.time * 0.35) * 0.1, k = 1 - Math.exp(-dt * 5);
    const far = wide ? (panel ? 4.9 : 4.85) : panel ? 7.6 : 8;
    // panel berisi bagian lebar layar yang tertutup; pelari digeser ke tengah ruang sisanya
    const shift = wide && panel ? Math.tan(Math.PI / 10) * far * camera.aspect * panel : 0;
    camera.position.lerp(new THREE.Vector3(shift + sway, PLAZA_HEIGHT + (wide ? 1.2 : 1.7), far), k);
    this.aim ??= new THREE.Vector3();
    this.aim.lerp(new THREE.Vector3(shift, PLAZA_HEIGHT + (wide ? (panel ? 1.25 : 1.3) : panel ? -0.35 : 0.36), 0), k);
    camera.lookAt(this.aim);
    camera.fov = damp(camera.fov, wide ? 36 : 42, 6, dt);
    camera.updateProjectionMatrix();
  }
}
