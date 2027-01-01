import * as THREE from 'three';

/** Gambar untuk panggung lobi, semuanya dilukis di kanvas saat dibutuhkan. */
function paint(w, h, draw, repeat) {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}
const star = (g, x, y, r, turn = 0, inner = 0.48) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2 + turn, k = i % 2 ? r * inner : r; g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } g.closePath(); };
const wing = (g, x, y, s, side) => { for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x, y + i * s * 0.16); g.quadraticCurveTo(x + side * s * (0.7 - i * 0.08), y - s * (0.28 - i * 0.16), x + side * s * (1.15 - i * 0.2), y - s * (0.55 - i * 0.27)); g.quadraticCurveTo(x + side * s * (0.95 - i * 0.16), y + s * (0.1 + i * 0.16), x, y + s * (0.2 + i * 0.16)); g.fill(); } };
const ring = (g, x, y, r, width, color) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = width; g.strokeStyle = color; g.stroke(); };

export const ART = {
  /** Batu teras bersusun kipas dengan lingkaran emas. */
  paving: () => paint(1024, 1024, (g, w) => {
    const c = w / 2; g.fillStyle = '#c3c8e2'; g.fillRect(0, 0, w, w);
    for (let r = 0; r < 9; r++) { const a = 90 + r * 48, n = 12 + r * 4; for (let i = 0; i < n; i++) { const p = (i / n) * Math.PI * 2 + (r % 2 ? Math.PI / n : 0), q = (Math.PI * 2) / n, v = 196 + ((i * 7 + r * 13) % 5) * 7; g.beginPath(); g.arc(c, c, a + 44, p + 0.012, p + q - 0.012); g.arc(c, c, a + 3, p + q - 0.016, p + 0.016, true); g.fillStyle = `rgb(${v},${v + 4},${v + 24})`; g.fill(); } }
    ring(g, c, c, 322, 10, '#8f9ed6'); ring(g, c, c, 500, 20, '#8f9ed6');
  }),
  /** Permukaan panggung: bintang emas di tengah biru tua. */
  emblem: () => paint(1024, 1024, (g, w) => {
    const c = w / 2; g.fillStyle = '#2b4a92'; g.fillRect(0, 0, w, w);
    ring(g, c, c, 484, 34, '#e9ecf8'); ring(g, c, c, 436, 34, '#ffc94a'); ring(g, c, c, 404, 8, '#68e4ff'); ring(g, c, c, 250, 12, '#5f86dc');
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.strokeStyle = '#5f86dc'; g.lineWidth = i % 2 ? 4 : 9; g.beginPath(); g.moveTo(c + Math.cos(a) * 268, c + Math.sin(a) * 268); g.lineTo(c + Math.cos(a) * 384, c + Math.sin(a) * 384); g.stroke(); }
    star(g, c, c, 372, Math.PI); g.fillStyle = '#ffcf55'; g.fill(); g.lineWidth = 12; g.strokeStyle = '#fff2b8'; g.stroke(); star(g, c, c, 190, Math.PI); g.fillStyle = '#ffe48d'; g.fill();
  }),
  banner: (light, dark) => paint(256, 448, (g, w, h) => {
    g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h * 0.8); g.lineTo(w / 2, h); g.lineTo(0, h * 0.8); g.closePath(); g.clip();
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, light); s.addColorStop(1, dark); g.fillStyle = s; g.fillRect(0, 0, w, h);
    g.beginPath(); g.moveTo(9, 0); g.lineTo(9, h * 0.785); g.lineTo(w / 2, h - 12); g.lineTo(w - 9, h * 0.785); g.lineTo(w - 9, 0); g.lineWidth = 18; g.strokeStyle = '#ffcf55'; g.stroke(); g.fillStyle = '#ffcf55'; g.fillRect(0, 0, w, 22);
    g.fillStyle = '#ffffff'; wing(g, w / 2 - 22, h * 0.42, 78, -1); wing(g, w / 2 + 22, h * 0.42, 78, 1);
    star(g, w / 2, h * 0.44, 46); g.fillStyle = '#ffd95e'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff6cf'; g.stroke();
  }),
  swirl: () => paint(512, 512, (g, w) => {
    const c = w / 2, r = g.createRadialGradient(c, c, 10, c, c, c); r.addColorStop(0, '#cfa6ff'); r.addColorStop(0.45, '#7f5cf0'); r.addColorStop(0.85, '#3f6cf2'); r.addColorStop(1, '#8ff0ff'); g.fillStyle = r; g.fillRect(0, 0, w, w);
    g.lineCap = 'round'; for (let k = 0; k < 7; k++) { g.beginPath(); for (let i = 0; i < 70; i++) { const a = k * 0.9 + i * 0.07, d = 46 + i * 3; g.lineTo(c + Math.cos(a) * d, c + Math.sin(a) * d); } g.lineWidth = 9; g.strokeStyle = k % 2 ? '#c9b6ff88' : '#8fe6ff88'; g.stroke(); }
    for (let i = 0; i < 40; i++) { const a = i * 2.4, d = 30 + ((i * 53) % 210); star(g, c + Math.cos(a) * d, c + Math.sin(a) * d, 3 + (i % 4) * 2); g.fillStyle = '#ffffff'; g.fill(); }
  }),
  /** Tanda pelari, gambar sendiri dari garis tebal. */
  runner: () => paint(256, 256, (g) => {
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = '#ffffff'; g.shadowColor = '#8fe6ff'; g.shadowBlur = 22;
    g.beginPath(); g.arc(158, 56, 21, 0, 7); g.fill();
    const limb = (width, ...p) => { g.lineWidth = width; g.beginPath(); p.forEach(([x, y]) => g.lineTo(x, y)); g.stroke(); };
    limb(32, [140, 96], [118, 142]); limb(18, [142, 92], [176, 116], [200, 98]); limb(18, [134, 92], [96, 92], [78, 122]); limb(21, [122, 146], [158, 168], [146, 212]); limb(21, [114, 146], [98, 186], [54, 190]);
  }),
  water: () => paint(128, 256, (g, w, h) => {
    for (let x = 0; x < w; x += 4) { const e = Math.min(1, Math.min(x, w - x) / 22); g.fillStyle = `rgba(${200 + ((x * 37) % 55)},240,255,${e * (0.62 + ((x * 13) % 30) / 100)})`; g.fillRect(x, 0, 4, h); }
    g.fillStyle = '#ffffffcc'; for (let i = 0; i < 46; i++) g.fillRect(14 + ((i * 47) % (w - 28)), (i * 71) % h, 3, 26);
  }, true),
  balloon: () => paint(512, 256, (g, w, h) => { const c = ['#ff8fc0', '#fff3f8', '#ffd15c', '#fff3f8', '#b58cff', '#fff3f8', '#ff8fc0', '#fff3f8', '#6fc9ff', '#fff3f8']; c.forEach((k, i) => { g.fillStyle = k; g.fillRect((i * w) / c.length, 0, w / c.length + 1, h); }); for (let i = 0; i < 3; i++) { star(g, 85 + i * 171, h * 0.52, 34); g.fillStyle = '#ffc93a'; g.fill(); } }),
  cloud: (n) => paint(512, 256, (g, w, h) => {
    const puffs = Array.from({ length: 22 }, (_, i) => { const t = i / 21, lift = Math.sin(t * Math.PI); return [60 + t * (w - 120), h * 0.74 - lift * (34 + ((i * 37 * n) % 62)), 24 + lift * (22 + ((i * 53 * n) % 26))]; });
    for (const [dy, color] of [[10, '#a9cdf2'], [3, '#d9ecff'], [-5, '#ffffff']]) { g.fillStyle = color; for (const [x, y, r] of puffs) { g.beginPath(); g.arc(x, y + dy, r * (dy < 0 ? 0.9 : 1), 0, 7); g.fill(); } }
    g.globalCompositeOperation = 'destination-out'; const f = g.createLinearGradient(0, h * 0.62, 0, h * 0.9); f.addColorStop(0, '#0000'); f.addColorStop(1, '#000'); g.fillStyle = f; g.fillRect(0, h * 0.6, w, h * 0.4);
  }),
};
