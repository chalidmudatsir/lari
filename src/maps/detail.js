import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V2 = (x, y) => new THREE.Vector2(x, y);
const lathe = (points, segments = 28) => new THREE.LatheGeometry(points.map(([r, y]) => V2(r, y)), segments);

/** Batang pilar beralur, setinggi satu satuan. */
function fluted(flutes = 14) {
  const g = new THREE.CylinderGeometry(0.93, 1, 1, flutes * 3, 3), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r < 0.5) continue;
    const groove = 1 - 0.075 * Math.pow(Math.abs(Math.cos(Math.atan2(z, x) * flutes * 0.5)), 1.5), swell = 1 + 0.03 * Math.cos(p.getY(i) * Math.PI);
    p.setXYZ(i, x * groove * swell, p.getY(i), z * groove * swell);
  }
  g.computeVertexNormals();
  return g;
}

function starShape(points = 5, inner = 0.5) { const s = new THREE.Shape(); for (let i = 0; i < points * 2; i++) { const a = (i * Math.PI) / points + Math.PI / 2, r = i % 2 ? inner : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); return s; }
const place = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
const merge = (list) => mergeGeometries(list.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; }));

/** Bentuk terperinci yang dipakai berulang lewat InstancedMesh. */
export const SHAPE = {
  beam: new RoundedBoxGeometry(1, 1, 1, 1, 0.06),
  shaft: fluted(),
  /** Kepala dan kaki pilar berprofil. */
  collar: lathe([[0, -0.5], [0.98, -0.5], [1, -0.38], [0.84, -0.24], [0.8, -0.08], [0.9, 0.06], [0.99, 0.2], [0.94, 0.32], [1, 0.38], [1, 0.5], [0, 0.5]], 20),
  /** Tiang pagar bubut. */
  baluster: lathe([[0, -0.5], [1.5, -0.5], [1.5, -0.42], [0.8, -0.36], [0.7, -0.24], [1.25, -0.02], [1.3, 0.08], [0.8, 0.26], [0.7, 0.36], [1.4, 0.42], [1.4, 0.5], [0, 0.5]], 9),
  knob: new THREE.SphereGeometry(0.42, 14, 9),
  gem: new THREE.OctahedronGeometry(0.5, 0),
  disc: new THREE.CylinderGeometry(1, 0.94, 1, 64),
  /** Rusuk lengkung langit-langit, lebar 2 dan tinggi 1. */
  arch: (() => { const s = new THREE.Shape(); s.absarc(0, 0, 1, 0, Math.PI, false); s.absarc(0, 0, 0.9, Math.PI, 0, true); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.1, bevelSegments: 2, curveSegments: 20 }).translate(0, 0, -0.5); })(),
  /** Bingkai panel dinding timbul, lebar 1 dan tinggi 1. */
  frame: (() => { const path = (r, top, w) => { const s = new THREE.Shape(); s.moveTo(-w, 0); s.lineTo(-w, top); s.absarc(0, top, r, Math.PI, 0, true); s.lineTo(w, 0); s.closePath(); return s; }; const outer = path(0.5, 0.52, 0.5); outer.holes.push(path(0.44, 0.52, 0.44)); return new THREE.ExtrudeGeometry(outer, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 14 }); })(),
  star: new THREE.ExtrudeGeometry(starShape(), { depth: 0.16, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.14, bevelSegments: 4 }),
  /** Kandelar: rangka emas. */
  chandelier: merge([
    place(new THREE.TorusGeometry(1.6, 0.09, 8, 36), 0, 0, 0, Math.PI / 2), place(new THREE.TorusGeometry(0.95, 0.07, 8, 28), 0, 0.75, 0, Math.PI / 2), new THREE.CylinderGeometry(0.05, 0.05, 3, 8).translate(0, 1.7, 0), new THREE.SphereGeometry(0.26, 14, 10).translate(0, 0.4, 0),
    ...Array.from({ length: 8 }, (_, i) => new THREE.CylinderGeometry(0.09, 0.05, 0.22, 8).translate(Math.cos((i * Math.PI) / 4) * 1.6, 0.14, Math.sin((i * Math.PI) / 4) * 1.6)),
    ...Array.from({ length: 4 }, (_, i) => new THREE.CylinderGeometry(0.03, 0.03, 1.95, 6).rotateZ(0.95).translate(0.8, 0.48, 0).rotateY((i * Math.PI) / 2)),
  ]),
  flames: merge([...Array.from({ length: 8 }, (_, i) => new THREE.SphereGeometry(0.11, 8, 8).scale(1, 1.9, 1).translate(Math.cos((i * Math.PI) / 4) * 1.6, 0.42, Math.sin((i * Math.PI) / 4) * 1.6)), new THREE.OctahedronGeometry(0.3).scale(1, 1.6, 1).translate(0, -0.35, 0)]),
  /** Lampu dinding. */
  sconce: merge([lathe([[0, -0.45], [0.12, -0.4], [0.07, -0.2], [0.3, 0], [0.34, 0.08], [0, 0.08]], 16), new THREE.CylinderGeometry(0.05, 0.05, 0.6, 8).rotateX(Math.PI / 2).translate(0, -0.1, -0.3)]),
  bulb: new THREE.SphereGeometry(0.24, 14, 12).scale(1, 1.35, 1).translate(0, 0.32, 0),
};
