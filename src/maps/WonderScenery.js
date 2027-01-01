import * as THREE from 'three';
import { cloudSea } from './CastleScenery.js';
import { THEMES } from './themes.js';
import { TEX } from './textures.js';

const Y = new THREE.Vector3(0, 1, 0);
const lambert = (color, glow = 0.12) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow });
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Sebar benda di kiri-kanan lintasan, tidak pernah menutupi jalan. */
function scatter(course, seed) {
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const clear = (x, z) => Math.sqrt(course.path.reduce((m, n) => Math.min(m, (n.p.x - x) ** 2 + (n.p.z - z) ** 2), Infinity));
  const spots = (near, far, gap, every = 1) => {
    const list = [];
    course.path.forEach((n, i) => { if (i % every) return; for (const side of [-1, 1]) { const d = side * (near + rand() * (far - near)), x = n.p.x + Math.cos(n.yaw) * d, z = n.p.z - Math.sin(n.yaw) * d; if (clear(x, z) > gap) list.push({ x, z, y: n.p.y, r: rand(), turn: rand() * 6.28 }); } });
    return list;
  };
  return { rand, spots };
}

/** Gambar satu benda majemuk di banyak tempat dengan InstancedMesh. */
function plant(root, parts, places) {
  if (!places.length) return;
  const base = new THREE.Matrix4(), local = new THREE.Matrix4();
  for (const { geometry, material, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } of parts) {
    const mesh = new THREE.InstancedMesh(geometry, material, places.length);
    local.compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(...s));
    places.forEach(({ x, y, z, turn, k }, i) => mesh.setMatrixAt(i, base.compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y, turn), V(k, k, k)).multiply(local)));
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
}

const BALL = new THREE.SphereGeometry(1, 20, 14), ROD = new THREE.CylinderGeometry(1, 1, 1, 14), CONE = new THREE.ConeGeometry(1, 1, 20), HOOK = new THREE.TorusGeometry(1, 0.26, 10, 20, Math.PI), DONUT = new THREE.TorusGeometry(1, 0.46, 14, 28);

/** Lolipop, tongkat gula, es krim, donat, dan bukit gula-gula. */
export function buildCandyScenery(root, course) {
  const { rand, spots } = scatter(course, 91), cane = THEMES.candy().trim, white = lambert(0xffffff);
  const low = (l, drop, k0, k1) => l.map((q) => ({ ...q, y: q.y - drop, k: k0 + q.r * (k1 - k0) }));
  const mix = spots(19, 56, 16), groups = [[], [], [], [], []];
  mix.forEach((q, i) => groups[i % 5].push(q));
  const lolly = (a, b) => new THREE.MeshLambertMaterial({ map: TEX.lolly(a, b), emissive: 0xffffff, emissiveMap: TEX.lolly(a, b), emissiveIntensity: 0.15 });
  const pop = (face) => [{ geometry: ROD, material: white, p: [0, 7, 0], s: [0.32, 14, 0.32] }, { geometry: ROD, material: [face, face, face], p: [0, 16.4, 0], r: [Math.PI / 2, 0, 0], s: [4, 1.1, 4] }].map((part) => (Array.isArray(part.material) ? { ...part, material: part.material[0] } : part));
  plant(root, pop(lolly('#ff5f8f', '#ffffff')), low(groups[0], 9, 0.8, 1.3)); plant(root, pop(lolly('#58c8ff', '#fff3a8')), low(groups[1], 9, 0.8, 1.3));
  plant(root, [{ geometry: ROD, material: cane, p: [0, 7, 0], s: [0.9, 14, 0.9] }, { geometry: HOOK, material: cane, p: [2.4, 14, 0], s: [2.4, 2.4, 3.4] }], low(groups[2], 8, 0.8, 1.3));
  plant(root, [{ geometry: CONE, material: lambert(0xe3a055), p: [0, 4, 0], r: [Math.PI, 0, 0], s: [2.6, 8, 2.6] }, { geometry: BALL, material: lambert(0xffb5d8), p: [0, 9, 0], s: [3, 2.8, 3] }, { geometry: BALL, material: lambert(0xbff0d8), p: [0, 12.2, 0], s: [2.4, 2.3, 2.4] }, { geometry: BALL, material: lambert(0xe2393f), p: [0, 14.8, 0], s: [0.7, 0.7, 0.7] }], low(groups[3], 7, 0.7, 1.2));
  plant(root, [{ geometry: DONUT, material: lambert(0xe3a055), p: [0, 4, 0], s: [4, 4, 4] }, { geometry: DONUT, material: lambert(0xff8fc4), p: [0, 4, 0.45], s: [4, 4, 3.5] }], low(groups[4], 6, 0.7, 1.2));
  const hills = [0xffb5d8, 0xc9b0ff, 0xaeeede, 0xfff0a8].map((c) => lambert(c, 0.2));
  hills.forEach((material, i) => plant(root, [{ geometry: BALL, material, s: [1, 0.62, 1] }], spots(50, 150, 46, 3).filter((_, j) => j % 4 === i).map((q) => ({ ...q, y: -26, k: 22 + q.r * 20 }))));
  root.add(cloudSea(spots(8, 130, 0).map((q) => [q.x, -24 - rand() * 4, q.z, 7 + rand() * 9])));
}

/** Batang kacang raksasa, daun melayang, pulau langit, dan awan. */
export function buildSkyScenery(root, course) {
  const { rand, spots } = scatter(course, 37), green = lambert(0x4fb043), light = lambert(0x8fdd58), wood = lambert(0x9a6a3c), stone = lambert(0xb7a78f);
  const box = new THREE.Box3().setFromPoints(course.path.map((n) => n.p)), c = box.getCenter(V(0, 0, 0));
  // Dua batang saling melilit, jauh di samping lintasan
  const far = spots(42, 62, 36, 7).slice(0, 7);
  for (const q of far) for (const phase of [0, Math.PI]) {
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 26 }, (_, i) => V(q.x + Math.cos(i * 0.55 + phase) * (5 + Math.sin(i) * 1.5), -50 + i * 9, q.z + Math.sin(i * 0.55 + phase) * 5)));
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 120, 2.6, 10), phase ? light : green));
  }
  plant(root, [{ geometry: BALL, material: light, p: [6, 0, 0], r: [0, 0, 0.35], s: [7, 0.5, 3.4] }, { geometry: ROD, material: green, p: [6, 0.35, 0], r: [0, 0, Math.PI / 2 + 0.35], s: [0.22, 13, 0.22] }], far.flatMap((q) => Array.from({ length: 18 }, (_, i) => ({ x: q.x, z: q.z, y: -30 + i * 11, turn: i * 2.4, k: 1.2 + rand() * 0.8 }))));
  const leaves = spots(18, 48, 15, 2);
  plant(root, [{ geometry: BALL, material: light, s: [4, 0.4, 2.2] }, { geometry: ROD, material: green, p: [0, 0.3, 0], r: [0, 0, Math.PI / 2], s: [0.16, 8, 0.16] }], leaves.map((q) => ({ ...q, y: q.y - 6 + q.r * 14, k: 0.7 + q.r })));
  plant(root, [{ geometry: ROD, material: green, p: [0, 0, 0], s: [8, 1.6, 8] }, { geometry: CONE, material: stone, p: [0, -6, 0], r: [Math.PI, 0, 0], s: [7.6, 11, 7.6] }, { geometry: ROD, material: wood, p: [2, 3, 1], s: [0.5, 5, 0.5] }, { geometry: BALL, material: light, p: [2, 7, 1], s: [3, 2.8, 3] }, { geometry: BALL, material: green, p: [-2.6, 2, -1.5], s: [1.8, 1.5, 1.8] }], spots(34, 80, 28, 4).map((q) => ({ ...q, y: q.y - 10 + q.r * 16, k: 0.9 + q.r * 0.7 })));
  root.add(cloudSea(spots(10, 130, 0).flatMap((q) => [[q.x, -22 - rand() * 5, q.z, 7 + rand() * 9], ...(rand() < 0.16 && Math.abs(q.r) > 0.5 ? [[q.x + 60, q.y + 4 + rand() * 20, q.z, 4 + rand() * 4]] : [])])));
  // Istana raksasa di puncak
  const { finish } = course, s = Math.sin(finish.yaw), k = Math.cos(finish.yaw), gold = THEMES.castle().gold, cream = THEMES.castle().cream;
  plant(root, [{ geometry: ROD, material: cream, p: [0, 20, 0], s: [9, 50, 9] }, { geometry: ROD, material: gold, p: [0, 45, 0], s: [10.5, 2, 10.5] }, { geometry: CONE, material: lambert(0x5aa9f0), p: [0, 57, 0], s: [13, 23, 13] }], [[0, 78, 1.3], [-30, 66, 0.8], [30, 66, 0.8]].map(([x, z, size]) => ({ x: finish.p.x + k * x + s * z, y: finish.p.y - 14, z: finish.p.z - s * x + k * z, turn: 0, k: size })));
}
