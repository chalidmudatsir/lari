import * as THREE from 'three';

/**
 * Membuat peta PBR dari gambar dasar: normal dari tinggi permukaan, lalu
 * kekasaran (G) dan kelogaman (B) dari sifat bahan di tiap piksel.
 */
function derive(map, { bump = 1, nature, grain }) {
  const size = 512, source = map.image, canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = Math.max(64, Math.round((size * source.height) / source.width));
  const w = canvas.width, h = canvas.height, g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data, height = new Float32Array(w * h), normal = new Uint8Array(w * h * 4), orm = new Uint8Array(w * h * 4);
  for (let i = 0, y = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const r = px[i * 4] / 255, gr = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255, [rough, metal, relief] = nature(r, gr, b, x / w, y / h);
    height[i] = (r * 0.3 + gr * 0.59 + b * 0.11) * 0.8 + relief + (grain ? grain(x, y) * (rough > 0.6 ? 1 : 0.12) : 0);
    orm[i * 4] = 255; orm[i * 4 + 1] = rough * 255; orm[i * 4 + 2] = metal * 255; orm[i * 4 + 3] = 255;
  }
  const at = (x, y) => height[((y + h) % h) * w + ((x + w) % w)];
  for (let i = 0, y = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * bump * 2.2, dy = (at(x, y + 1) - at(x, y - 1)) * bump * 2.2, k = 127.5 / Math.hypot(dx, dy, 1);
    normal[i * 4] = dx * k + 127.5; normal[i * 4 + 1] = dy * k + 127.5; normal[i * 4 + 2] = k + 127.5; normal[i * 4 + 3] = 255;
  }
  const texture = (data) => { const t = new THREE.DataTexture(flip(data, w, h), w, h); t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  return { normalMap: texture(normal), orm: texture(orm) };
}

/** DataTexture tidak dibalik otomatis seperti CanvasTexture, jadi barisnya dibalik di sini. */
function flip(data, w, h) { const out = new Uint8Array(data.length), row = w * 4; for (let y = 0; y < h; y++) out.set(data.subarray(y * row, (y + 1) * row), (h - 1 - y) * row); return out; }

const weave = (x, y) => (((x + y) % 4 < 2 ? 1 : 0) + Math.sin(x * 1.9) * 0.3 + Math.random() * 0.5) * 0.045;
const speck = () => Math.random() * 0.03;
const isGold = (r, g, b) => r > 0.78 && g > 0.5 && b < 0.48 && r - b > 0.38;

/** Sifat bahan: [kekasaran, kelogaman, tinggi tambahan]. */
export const NATURE = {
  // Karpet kain kasar, marmer krem mengilap, pita emas
  carpet: { nature: (r, g, b) => (isGold(r, g, b) ? [0.26, 0.75, 0.3] : r - g > 0.3 ? [0.96, 0, 0.16] : [0.14, 0, 0]), grain: weave, bump: 1.1 },
  polished: { nature: (r, g, b) => (isGold(r, g, b) ? [0.24, 0.75, 0.25] : [r - b > 0.35 ? 0.16 : 0.09, 0, 0]), grain: speck, bump: 0.55 },
  wall: { nature: (r, g, b) => (isGold(r, g, b) ? [0.28, 0.7, 0.5] : b > 0.55 && r < 0.7 ? [0.72, 0, 0] : [0.42, 0, 0.12]), grain: speck, bump: 1.5 },
  cloth: { nature: (r, g, b) => (isGold(r, g, b) ? [0.3, 0.7, 0.2] : [0.9, 0, 0]), grain: weave, bump: 0.9 },
  glaze: { nature: () => [0.33, 0, 0], grain: speck, bump: 0.9 },
  rough: { nature: () => [0.84, 0, 0], grain: () => Math.random() * 0.1, bump: 1.6 },
  wet: { nature: () => [0.07, 0, 0], bump: 0.7 },
};

export function surface(map, kind, glow = 0, extra = {}) {
  const { normalMap, orm } = derive(map, NATURE[kind]);
  return new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: glow, ...extra });
}

/** Bahan polos. Logam memantulkan langit arena lewat peta lingkungan. */
export const matter = (color, { rough = 0.6, metal = 0, glow = 0, shine = 1 } = {}) => new THREE.MeshStandardMaterial({ color, envMapIntensity: shine, roughness: rough, metalness: metal, emissive: color, emissiveIntensity: glow });

/** Bahan yang memancarkan cahaya di atas 1,0 sehingga tertangkap bloom. */
export function light(color, power = 2) { const m = new THREE.MeshBasicMaterial({ color }); m.color.multiplyScalar(power); return m; }
