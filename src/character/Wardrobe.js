import * as THREE from 'three';

/** Barang lemari. Semuanya dirakit dari bentuk sederhana, tanpa unduhan tambahan. */
/** Kartu sekali pakai untuk mengganti nama. Penggantian pertama gratis. */
export const NAME_CARD = { id: 'namecard', name: 'Kartu Ganti Nama', coins: 500, gems: 25 };

export const ITEMS = [
  { id: 'goggles', slot: 'head', name: 'Kacamata balap', price: 0, starter: true }, { id: 'starband', slot: 'head', name: 'Bando bintang', event: true },
  { id: 'scarf', slot: 'back', name: 'Syal bintang', gems: 25 },
  { id: 'crown', slot: 'head', name: 'Mahkota', price: 260 }, { id: 'party', slot: 'head', name: 'Topi pesta', price: 80 },
  { id: 'bunny', slot: 'head', name: 'Telinga kelinci', price: 140 }, { id: 'ribbon', slot: 'head', name: 'Pita besar', price: 100 },
  { id: 'wizard', slot: 'head', name: 'Topi penyihir', price: 180 }, { id: 'sprout', slot: 'head', name: 'Tunas ajaib', price: 60 },
  { id: 'fairy', slot: 'back', name: 'Sayap peri', price: 320 }, { id: 'angel', slot: 'back', name: 'Sayap awan', price: 380 },
  { id: 'cape', slot: 'back', name: 'Jubah pahlawan', price: 150 }, { id: 'pack', slot: 'back', name: 'Ransel bintang', price: 110 },
  { id: 'gold', slot: 'trail', name: 'Jejak bintang', price: 120, colors: [0xffd23e, 0xfff3a8] }, { id: 'heart', slot: 'trail', name: 'Jejak merah muda', price: 120, colors: [0xff6fa8, 0xffc2dd] },
  { id: 'rainbow', slot: 'trail', name: 'Jejak pelangi', price: 240, colors: [0xff5b5b, 0xffb03a, 0xffec4a, 0x6fe06a, 0x58b8ff, 0xb37bff] },
];
export const itemById = (id) => ITEMS.find((i) => i.id === id);

const toon = new Map();
const paint = (color, both) => { const k = `${color}|${both}`; if (!toon.has(k)) toon.set(k, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.18, side: both ? THREE.DoubleSide : THREE.FrontSide })); return toon.get(k); };
const SPHERE = new THREE.SphereGeometry(1, 16, 12), CONE = new THREE.ConeGeometry(1, 1, 18), TUBE = new THREE.CylinderGeometry(1, 1, 1, 20), RING = new THREE.TorusGeometry(1, 0.2, 8, 24);
const put = (g, geometry, color, p, s, r) => { const m = new THREE.Mesh(geometry, paint(color)); m.position.set(...p); m.scale.set(...(Array.isArray(s) ? s : [s, s, s])); if (r) m.rotation.set(...r); m.castShadow = true; g.add(m); return m; };

function outline(points, holes) { const shape = new THREE.Shape(); shape.moveTo(...points[0]); for (const c of points.slice(1)) c.length === 2 ? shape.lineTo(...c) : shape.bezierCurveTo(...c); return new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 14 }); }
const starPoints = (r) => Array.from({ length: 11 }, (_, i) => { const a = (i * Math.PI) / 5 + Math.PI / 2, k = i % 2 ? r * 0.48 : r; return [Math.cos(a) * k, Math.sin(a) * k]; });
const wing = (kind) => kind === 'fairy'
  ? [outline([[0, 0], [0.1, 0.5, 0.55, 0.85, 0.72, 0.6], [0.86, 0.35, 0.45, 0.02, 0, 0]]), outline([[0, 0], [0.3, 0.02, 0.62, -0.18, 0.5, -0.42], [0.36, -0.6, 0.06, -0.3, 0, 0]])]
  : [0, 1, 2, 3].map((i) => outline([[0, 0], [0.15, 0.24 - i * 0.02, 0.5 - i * 0.06, 0.34 - i * 0.05, 0.84 - i * 0.14, 0.3 - i * 0.2], [0.62 - i * 0.1, 0.02 - i * 0.14, 0.2, -0.1 - i * 0.05, 0, -0.04]]));

const BUILD = {
  goggles(g, top) {
    const y = top * 0.55, band = put(g, RING, 0x2b3350, [0, y, 0.0], [0.232, 0.232, 0.13], [Math.PI / 2 - 0.1, 0, 0]);
    for (const s of [-1, 1]) { const turn = [Math.PI / 2, 0, -s * 0.34]; put(g, TUBE, 0xffb62e, [s * 0.1, y + 0.035, 0.235], [0.092, 0.07, 0.078], turn); put(g, TUBE, 0x2b3350, [s * 0.1, y + 0.035, 0.25], [0.08, 0.07, 0.066], turn); put(g, SPHERE, 0x7fe0ff, [s * 0.106, y + 0.036, 0.268], [0.07, 0.056, 0.032], [0, s * 0.34, 0]); put(g, SPHERE, 0xffffff, [s * 0.106 - 0.02, y + 0.055, 0.293], [0.018, 0.012, 0.01]); }
  },
  starband(g, top) { put(g, RING, 0x5fd0ff, [0, top * 0.8, -0.02], [0.24, 0.24, 0.1]); for (const s of [-1, 1]) { put(g, TUBE, 0xffffff, [s * 0.13, top * 0.8 + 0.3, -0.02], [0.008, 0.2, 0.008], [0, 0, -s * 0.3]); const star = new THREE.Mesh(outline(starPoints(0.1)), paint(0xffd23e)); star.position.set(s * 0.165, top * 0.8 + 0.43, -0.03); star.castShadow = true; g.add(star); } },
  scarf(g) {
    put(g, RING, 0x2f5fc4, [0, 0.07, 0.1], [0.125, 0.115, 0.26], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) { const tail = new THREE.Mesh(outline([[0, 0], [0.1, -0.1, 0.16, -0.3, 0.34, -0.5], [0.24, -0.56], [0.08, -0.38, 0.02, -0.2, -0.07, -0.06]]), paint(s < 0 ? 0x2f5fc4 : 0x3f7be0, true)); tail.scale.x = s; tail.position.set(s * 0.05, 0.05, -0.06); tail.rotation.set(0.35, s * 0.3, 0); tail.castShadow = true; g.add(tail); const star = new THREE.Mesh(outline(starPoints(0.08)), paint(0xffd23e)); star.position.set(s * 0.35, -0.46, -0.3); g.add(star); }
  },
  crown(g, top) { put(g, TUBE, 0xffc93a, [0, top * 0.93, 0.01], [0.2, 0.12, 0.2]); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, x = Math.sin(a) * 0.18, z = Math.cos(a) * 0.18; put(g, CONE, 0xffc93a, [x, top * 0.93 + 0.12, z], [0.055, 0.15, 0.055]); put(g, SPHERE, i % 2 ? 0xff5b8a : 0x58c8ff, [x, top * 0.93 + 0.21, z], 0.035); } },
  party(g, top) { put(g, CONE, 0x58c8ff, [0.06, top + 0.12, 0], [0.17, 0.42, 0.17], [0, 0, -0.16]); put(g, RING, 0xffd23e, [0.03, top - 0.07, 0], [0.16, 0.16, 0.16], [Math.PI / 2, 0.16, 0]); put(g, SPHERE, 0xff6fa8, [0.1, top + 0.35, 0], 0.075); },
  bunny(g, top) { for (const s of [-1, 1]) { put(g, SPHERE, 0xfffaf5, [s * 0.14, top + 0.17, 0], [0.085, 0.27, 0.055], [0, 0, -s * 0.2]); put(g, SPHERE, 0xffa6c4, [s * 0.14, top + 0.17, 0.035], [0.05, 0.2, 0.035], [0, 0, -s * 0.2]); } },
  ribbon(g, top) { const y = top * 0.97; for (const s of [-1, 1]) { put(g, SPHERE, 0xff4f7e, [s * 0.17, y, 0.02], [0.18, 0.12, 0.08], [0, 0, s * 0.35]); put(g, SPHERE, 0xe0305f, [s * 0.1, y - 0.09, -0.06], [0.06, 0.13, 0.04], [0, 0, s * 0.5]); } put(g, SPHERE, 0xffd23e, [0, y, 0.06], 0.065); },
  wizard(g, top) { const y = top * 0.88; put(g, TUBE, 0x5b3fc4, [0, y, 0], [0.42, 0.035, 0.42]); put(g, CONE, 0x5b3fc4, [0, y + 0.28, 0], [0.25, 0.56, 0.25]); put(g, TUBE, 0xffd23e, [0, y + 0.07, 0], [0.235, 0.07, 0.235]); const star = new THREE.Mesh(outline(starPoints(0.08)), paint(0xffe98a)); star.position.set(0, y + 0.22, 0.17); star.rotation.x = -0.4; g.add(star); },
  sprout(g, top) { put(g, TUBE, 0x58b845, [0, top + 0.09, 0], [0.018, 0.22, 0.018]); for (const s of [-1, 1]) put(g, SPHERE, 0x86d957, [s * 0.11, top + 0.22, 0], [0.13, 0.03, 0.075], [0, 0, s * 0.45]); },
  fairy(g) { wings(g, 'fairy', [0x9fe8ff, 0xffb8ea], 0.95); },
  angel(g) { wings(g, 'angel', [0xffffff, 0xf3f6ff, 0xe2eaff, 0xd2deff], 1); },
  cape(g) { const cloth = new THREE.CylinderGeometry(0.19, 0.42, 0.82, 16, 1, true, Math.PI * 0.62, Math.PI * 0.76), m = new THREE.Mesh(cloth, paint(0xe2393f, true)); m.position.set(0, -0.32, 0.1); m.rotation.x = 0.16; m.castShadow = true; g.add(m); put(g, RING, 0xffd23e, [0, 0.1, 0.1], [0.15, 0.13, 0.2], [Math.PI / 2, 0, 0]); },
  pack(g) { put(g, SPHERE, 0xffb03a, [0, -0.08, -0.06], [0.2, 0.23, 0.13]); put(g, SPHERE, 0xe5861a, [0, -0.17, -0.13], [0.13, 0.1, 0.08]); const star = new THREE.Mesh(outline(starPoints(0.1)), paint(0xfff3b0)); star.position.set(0, 0.03, -0.2); star.rotation.y = Math.PI; g.add(star); },
};
function wings(g, kind, colors, size) {
  for (const s of [-1, 1]) {
    const side = new THREE.Group();
    wing(kind).forEach((geometry, i) => { const m = new THREE.Mesh(geometry, paint(colors[i % colors.length], true)); m.position.z = -i * 0.014; m.castShadow = true; side.add(m); });
    side.scale.set(s * size, size, size); side.position.set(s * 0.05, 0, -0.06); side.rotation.y = s * 0.45;
    side.userData.flap = s;
    g.add(side);
  }
}

/** Satu barang berdiri sendiri, untuk foto di toko dan tas. */
export function showpiece(id) { const g = new THREE.Group(); build(id, g, 0.3); return g; }

/** Rakit barang. Barang tambahan dari admin memakai bentuk yang sudah ada dengan warna utama lain. */
function build(id, g, arg) {
  const item = itemById(id), shape = BUILD[item?.base ?? id];
  if (!shape) return false;
  shape(g, arg);
  if (!item?.tone) return true;
  const all = item.base === 'fairy' || item.base === 'angel'; let main = null, n = 0;
  g.traverse((o) => { if (o.isMesh) main ??= o.material.color.getHex(); });
  if (item.base === 'goggles') main = 0xffb62e;
  const tone = new THREE.Color(item.tone), near = new THREE.Color(main);
  g.traverse((o) => {
    if (!o.isMesh) return;
    const c = o.material.color, same = Math.abs(c.r - near.r) + Math.abs(c.g - near.g) + Math.abs(c.b - near.b) < 0.5;
    if (all || same) o.material = paint(tone.clone().lerp(new THREE.Color(0xffffff), all ? Math.min(0.5, (n++ % 4) * 0.16) : 0).getHex(), o.material.side === THREE.DoubleSide);
  });
  return true;
}

/** Pasang barang ke tulang kepala dan punggung; mengembalikan sayap yang perlu dikepakkan. */
export function dress(model, skin, worn = {}) {
  const wings = [];
  const attach = (bone, id, arg, place) => { const g = new THREE.Group(); if (!build(id, g, arg)) return; place?.(g); bone.add(g); g.traverse((o) => { if (o.userData.flap) wings.push(o); }); };
  const head = model.getObjectByName('head'), back = model.getObjectByName('upperChest');
  let y = 0; for (let b = head; b && b !== model; b = b.parent) y += b.position.y;
  skin.geometry.boundingBox ?? skin.geometry.computeBoundingBox();
  attach(head, worn.head, Math.min(0.62, (skin.geometry.boundingBox.max.y - y) * 0.95));
  attach(back, worn.back, 0, (g) => g.position.set(0, 0.06, -0.1));
  return wings;
}
