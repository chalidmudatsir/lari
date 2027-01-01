import * as THREE from 'three';
import { THEMES } from './themes.js';

const Y = new THREE.Vector3(0, 1, 0);

/** Menara dongeng: badan krem, atap kerucut, cincin emas, jendela, dan bendera. */
export function tower(height = 16, radius = 3, roof = 0) {
  const t = THEMES.castle(), g = new THREE.Group();
  const add = (geometry, material, y, x = 0, z = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  const roofs = [t.block, t.hurdle, t.metal];
  add(new THREE.CylinderGeometry(radius * 0.92, radius * 1.08, height, 20), t.cream, height / 2);
  add(new THREE.CylinderGeometry(radius * 1.28, radius * 0.95, 1.6, 20), t.gold, height + 0.6);
  add(new THREE.CylinderGeometry(radius * 1.22, radius * 1.22, radius * 1.1, 20), t.cream, height + 1.3 + radius * 0.5);
  add(new THREE.ConeGeometry(radius * 1.6, radius * 3, 20), roofs[roof % 3], height + 1.3 + radius * 2.55);
  add(new THREE.SphereGeometry(radius * 0.22, 12, 8), t.gold, height + 1.3 + radius * 4.15);
  add(new THREE.CylinderGeometry(radius * 1.16, radius * 1.16, 0.5, 20), t.gold, height * 0.35);
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; const w = add(new THREE.SphereGeometry(radius * 0.3, 10, 8), t.lamp, height * 0.68, Math.sin(a) * radius * 0.94, Math.cos(a) * radius * 0.94); w.scale.set(1, 1.8, 0.35); w.rotation.y = a; }
  return g;
}

/** Menara dan pulau awan di sekitar lintasan istana. */
export function buildCastleScenery(root, course) {
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const clear = (x, z) => Math.sqrt(course.path.reduce((m, n) => Math.min(m, (n.p.x - x) ** 2 + (n.p.z - z) ** 2), Infinity));
  const kinds = [tower(26, 4, 0), tower(20, 3, 1), tower(34, 5, 2)];
  const places = kinds.map(() => []), clouds = [];
  course.path.forEach((n, i) => {
    for (const side of [-1, 1]) {
      const d = side * (30 + rand() * 46), x = n.p.x + Math.cos(n.yaw) * d, z = n.p.z - Math.sin(n.yaw) * d;
      if (i % 5 === (side > 0 ? 0 : 2) && clear(x, z) > 26) places[Math.floor(rand() * 3)].push([x, n.p.y - 16 - rand() * 10, z, 0.8 + rand() * 0.7]);
      for (let k = 0; k < 2; k++) { const e = side * (12 + rand() * 110), cx = n.p.x + Math.cos(n.yaw) * e, cz = n.p.z - Math.sin(n.yaw) * e; clouds.push([cx, -19 - rand() * 5, cz, 5 + rand() * 8]); }
    }
  });
  const { finish } = course;
  for (const [x, z, s] of [[0, 62, 2.3], [-24, 50, 1.5], [24, 50, 1.5], [-42, 64, 1.2], [42, 64, 1.2]]) {
    const c = Math.cos(finish.yaw), n = Math.sin(finish.yaw);
    places[x ? 1 : 2].push([finish.p.x + c * x + n * z, finish.p.y - 22, finish.p.z - n * x + c * z, s]);
  }
  kinds.forEach((kind, i) => {
    if (!places[i].length) return;
    kind.updateMatrixWorld(true);
    kind.traverse((part) => {
      if (!part.isMesh) return;
      const m = new THREE.InstancedMesh(part.geometry, part.material, places[i].length), t = new THREE.Matrix4();
      places[i].forEach(([x, y, z, s], k) => m.setMatrixAt(k, t.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y, k), new THREE.Vector3(s, s, s)).multiply(part.matrixWorld)));
      m.computeBoundingSphere();
      root.add(m);
    });
  });
  root.add(cloudSea(clouds));
}

/** Lautan awan dari bola pipih. */
export function cloudSea(list) {
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 9), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffd9f2, emissiveIntensity: 0.35 }), list.length), m = new THREE.Matrix4();
  list.forEach(([x, y, z, s], i) => mesh.setMatrixAt(i, m.makeScale(s * 1.6, s * 0.6, s * 1.2).setPosition(x, y, z)));
  mesh.computeBoundingSphere();
  return mesh;
}
