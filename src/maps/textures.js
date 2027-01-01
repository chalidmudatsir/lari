import * as THREE from 'three';

/** Semua tekstur arena digambar di sini, jadi tajam, ringan, dan tanpa unduhan tambahan. */
function paint(w, h, draw, { repeat = true, smooth = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  if (!smooth) map.magFilter = THREE.NearestFilter;
  return map;
}
const poly = (g, color, points) => { g.fillStyle = color; g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const soft = (g, w, h, a, n = 260) => { for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? `rgba(255,255,255,${a})` : `rgba(40,0,30,${a})`; const s = 4 + Math.random() * 26; g.fillRect(Math.random() * w, Math.random() * h, s, s * 0.3); } };

export function star(g, x, y, r, color, points = 5, inner = 0.48, turn = -Math.PI / 2) {
  poly(g, color, Array.from({ length: points * 2 }, (_, i) => { const a = turn + (i * Math.PI) / points, k = i % 2 ? r * inner : r; return [x + Math.cos(a) * k, y + Math.sin(a) * k]; }));
}

/** Lambang RUNIVERSE: bintang dengan dua jejak lari. */
export function crest(g, x, y, r, main = '#ffd23e', shade = '#e08a17') {
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { g.strokeStyle = i % 2 ? shade : main; g.lineWidth = r * 0.17; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, r * (1.08 + i * 0.27), s > 0 ? -0.5 : Math.PI - 0.55, s > 0 ? 0.55 : Math.PI + 0.5); g.stroke(); }
  star(g, x, y + r * 0.07, r, shade); star(g, x, y, r * 0.94, main); star(g, x, y, r * 0.42, '#fff6cf');
}

export const TEX = {
  /** Karpet merah selebar jalan, diapit marmer dan pita emas. */
  carpet: () => paint(1024, 1024, (g, w, h) => {
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#fff0d2' : '#f2d9ae'; g.fillRect(i * 128, j * 128, 128, 128); }
    g.fillStyle = '#f59a23'; g.fillRect(104, 0, w - 208, h); g.fillStyle = '#ffd75a'; g.fillRect(114, 0, w - 228, h);
    g.fillStyle = '#c2302f'; g.fillRect(136, 0, w - 272, h);
    for (let y = -1; y < 3; y++) for (let x = 0; x < 3; x++) { const cx = 136 + 125 + x * 250, cy = y * 512 + (x % 2 ? 256 : 0) + 128; poly(g, '#d8443a', [[cx, cy - 250], [cx + 122, cy], [cx, cy + 250], [cx - 122, cy]]); poly(g, '#b52a31', [[cx, cy - 110], [cx + 54, cy], [cx, cy + 110], [cx - 54, cy]]); }
    for (let y = 0; y < h; y += 64) for (const x of [125, w - 125]) star(g, x, y + 32, 9, '#d6711b', 4, 0.5);
    soft(g, w, h, 0.03);
  }),
  /** Lantai catur marun dan krem. */
  checker: () => paint(1024, 1024, (g, w, h) => {
    const n = 8, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const on = (i + j) % 2;
      g.fillStyle = on ? '#b4503c' : '#fbe6cf'; g.fillRect(i * s, j * s, s, s);
      g.fillStyle = on ? '#c8654a' : '#fff5e6'; g.fillRect(i * s + 6, j * s + 6, s - 12, 10); g.fillRect(i * s + 6, j * s + 6, 10, s - 12);
      g.fillStyle = on ? '#98402f' : '#e9cba9'; g.fillRect(i * s + 6, j * s + s - 14, s - 12, 8);
    }
    for (const x of [0, w - 40]) { g.fillStyle = '#8a3a22'; g.fillRect(x, 0, 40, h); g.fillStyle = '#ffc63c'; g.fillRect(x ? x : 30, 0, 10, h); }
    soft(g, w, h, 0.025);
  }),
  /** Panel dinding ungu berbingkai emas. */
  wall: () => paint(1024, 1024, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#5a43b8'); sky.addColorStop(1, '#7f63dd'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4c36a3'; for (let i = 0; i < 16; i += 2) g.fillRect(i * 64, 0, 64, h);
    const frame = (x, y, a, b, r, fill) => { g.fillStyle = '#b5690f'; g.beginPath(); g.roundRect(x - 16, y - 10, a + 32, b + 32, r + 14); g.fill(); g.fillStyle = '#ffd34a'; g.beginPath(); g.roundRect(x - 16, y - 16, a + 32, b + 30, r + 14); g.fill(); g.fillStyle = '#fff0a8'; g.beginPath(); g.roundRect(x - 9, y - 9, a + 18, 12, 6); g.fill(); g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, a, b, r); g.fill(); };
    frame(150, 130, w - 300, 560, [300, 300, 20, 20], '#f4e9ff');
    frame(206, 190, w - 412, 470, [250, 250, 12, 12], '#8a6be6');
    crest(g, w / 2, 430, 120);
    g.fillStyle = '#fff2d4'; g.fillRect(0, 770, w, 254); g.fillStyle = '#f0d3a0'; for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(i * 256 + 26, 818, 204, 156, 18); g.fill(); g.fillStyle = '#fff9e8'; g.beginPath(); g.roundRect(i * 256 + 38, 830, 180, 132, 12); g.fill(); g.fillStyle = '#f0d3a0'; }
    for (const y of [758, 1004]) { g.fillStyle = '#d98a1c'; g.fillRect(0, y, w, 24); g.fillStyle = '#ffdc5c'; g.fillRect(0, y, w, 14); }
    g.fillStyle = '#ffd34a'; g.fillRect(0, 0, w, 34); g.fillStyle = '#c9790f'; g.fillRect(0, 34, w, 10);
  }),
  ceiling: () => paint(512, 512, (g, w, h) => { g.fillStyle = '#e39a2e'; g.fillRect(0, 0, w, h); poly(g, '#ffd873', [[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]); poly(g, '#fff0b5', [[w / 2, 90], [w - 90, h / 2], [w / 2, h - 90], [90, h / 2]]); star(g, w / 2, h / 2, 80, '#eaa233', 8, 0.6); }),
  /** Papan besar di atas pintu. */
  banner: () => paint(1024, 512, (g, w, h) => {
    g.fillStyle = '#5b3fc4'; g.fillRect(0, 0, w, h); g.fillStyle = '#6d50d8'; for (let i = 0; i < w; i += 128) g.fillRect(i, 0, 64, h);
    g.strokeStyle = '#ffd23e'; g.lineWidth = 34; g.strokeRect(17, 17, w - 34, h - 34); g.strokeStyle = '#fff0a0'; g.lineWidth = 8; g.strokeRect(40, 40, w - 80, h - 80);
    crest(g, w / 2, h / 2, 150);
  }, { repeat: false }),
  /** Meja taplak berwarna untuk platform bergerak. */
  cloth: (a, b) => paint(512, 512, (g, w) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * 128, j * 128, 128, 128); } g.strokeStyle = '#ffd34a'; g.lineWidth = 30; g.strokeRect(15, 15, w - 30, w - 30); }, { repeat: false }),
  cracked: () => paint(512, 512, (g, w) => {
    g.fillStyle = '#ff7a3c'; g.fillRect(0, 0, w, w); g.fillStyle = '#ff9a58'; g.fillRect(36, 36, w - 72, w - 72);
    g.strokeStyle = '#8f2d12'; g.lineWidth = 9; g.lineJoin = 'round';
    for (const line of [[[250, 20], [220, 130], [290, 210], [240, 300], [300, 400], [270, 490]], [[30, 200], [130, 230], [230, 250]], [[290, 210], [390, 180], [490, 230]], [[240, 300], [140, 380], [110, 490]], [[300, 400], [400, 380], [480, 430]]]) { g.beginPath(); line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
  }, { repeat: false }),
  /** Kotak hadiah kain perca dengan sayap bintang. */
  gift: (c) => paint(256, 256, (g, w) => {
    c.forEach((k, i) => { g.fillStyle = k; g.fillRect((i % 2) * 128, (i >> 1) * 128, 128, 128); });
    g.strokeStyle = '#ffffffcc'; g.lineWidth = 6; g.setLineDash([16, 12]); g.strokeRect(14, 14, w - 28, w - 28); g.beginPath(); g.moveTo(128, 14); g.lineTo(128, 242); g.moveTo(14, 128); g.lineTo(242, 128); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#fff'; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(128 + s * (52 + i * 6), 104 + i * 24, 44 - i * 9, 13, s * -0.35, 0, 7); g.fill(); }
    star(g, 128, 130, 46, '#e08a17'); star(g, 128, 126, 43, '#ffd23e');
  }, { repeat: false }),
  /** Jalan batu di hutan. */
  path: () => paint(1024, 1024, (g, w, h) => {
    g.fillStyle = '#7ccb4b'; g.fillRect(0, 0, w, h); g.fillStyle = '#8fdb58'; for (let i = 0; i < 500; i++) g.fillRect((i * 389) % w, (i * 617) % h, 5, 14);
    g.fillStyle = '#c99b63'; g.fillRect(96, 0, w - 192, h); g.fillStyle = '#dcb37c'; g.fillRect(118, 0, w - 236, h);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 6; i++) { const x = 130 + i * 128 + (j % 2 ? 0 : -34), y = j * 128; g.fillStyle = '#b98c58'; g.beginPath(); g.roundRect(Math.max(126, x + 4), y + 10, 116, 112, 26); g.fill(); g.fillStyle = (i * 3 + j) % 4 ? '#f2dcb4' : '#e8c894'; g.beginPath(); g.roundRect(Math.max(126, x + 4), y + 4, 116, 110, 26); g.fill(); }
  }),
  frosting: () => paint(1024, 1024, (g, w, h) => {
    g.fillStyle = '#ffe3ef'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff9fca'; g.fillRect(96, 0, w - 192, h); g.fillStyle = '#ffb5d8'; for (let y = -256; y < h; y += 256) poly(g, '#ffb5d8', [[96, y + 256], [w / 2, y], [w - 96, y + 256], [w - 96, y + 384], [w / 2, y + 128], [96, y + 384]]);
    const colors = ['#ffffff', '#ffe14d', '#6fd6ff', '#b58bff', '#8be86a', '#ff5f8f'];
    for (let i = 0; i < 170; i++) { g.save(); g.translate(((i * 397) % (w - 240)) + 120, (i * 631) % h); g.rotate(i); g.fillStyle = colors[i % 6]; g.beginPath(); g.roundRect(-15, -5, 30, 10, 5); g.fill(); g.restore(); }
    for (const x of [96, w - 96]) for (let y = 32; y < h; y += 64) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 32, 0, 7); g.fill(); }
  }),
  wafer: () => paint(512, 512, (g, w) => { g.fillStyle = '#e9a85c'; g.fillRect(0, 0, w, w); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = '#c98240'; g.fillRect(i * 64 + 8, j * 64 + 8, 48, 48); g.fillStyle = (i + j) % 2 ? '#f6c582' : '#f0b96e'; g.fillRect(i * 64 + 14, j * 64 + 14, 42, 42); } }),
  syrup: () => paint(1024, 1024, (g, w, h) => { g.fillStyle = '#c9641c'; g.fillRect(0, 0, w, h); g.fillStyle = '#f0942f'; g.fillRect(70, 0, w - 140, h); for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#ffb957' : '#ffd98a'; const x = 120 + i * 92; g.beginPath(); g.roundRect(x, (i * 211) % 400, 26, 520, 13); g.fill(); g.beginPath(); g.roundRect(x + 40, (i * 367) % 700, 12, 260, 6); g.fill(); } }),
  cane: () => paint(128, 128, (g, w) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, w); g.fillStyle = '#ff4f6e'; for (let i = -1; i < 3; i++) poly(g, '#ff4f6e', [[0, i * 64], [w, i * 64 + 64], [w, i * 64 + 96], [0, i * 64 + 32]]); }),
  lolly: (a, b) => paint(256, 256, (g, w) => { for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? a : b; g.beginPath(); g.moveTo(128, 128); for (let t = 0; t <= 14; t++) { const r = (t / 14) * 190, o = (i * Math.PI) / 6 + t * 0.16; g.lineTo(128 + Math.cos(o) * r, 128 + Math.sin(o) * r); } for (let t = 14; t >= 0; t--) { const r = (t / 14) * 190, o = ((i + 1) * Math.PI) / 6 + t * 0.16; g.lineTo(128 + Math.cos(o) * r, 128 + Math.sin(o) * r); } g.fill(); } }, { repeat: false }),
  leaf: (slick) => paint(1024, 1024, (g, w, h) => {
    g.fillStyle = slick ? '#5fc8e8' : '#58b845'; g.fillRect(0, 0, w, h); const [dark, light] = slick ? ['#8fe3f7', '#c9f6ff'] : ['#6fce52', '#a5ec78'];
    for (let y = -256; y < h + 256; y += 256) for (const s of [-1, 1]) poly(g, dark, [[w / 2, y + 40], [w / 2 + s * 500, y - 190], [w / 2 + s * 500, y - 70], [w / 2, y + 168]]);
    g.fillStyle = light; g.fillRect(w / 2 - 20, 0, 40, h); for (let y = 0; y < h; y += 256) for (const s of [-1, 1]) poly(g, light, [[w / 2, y + 30], [w / 2 + s * 500, y - 205], [w / 2 + s * 500, y - 190], [w / 2, y + 56]]);
    for (let y = -256; y < h; y += 256) for (const s of [-1, 1]) poly(g, light, [[w / 2, y + 286], [w / 2 + s * 500, y + 51], [w / 2 + s * 500, y + 66], [w / 2, y + 312]]);
  }),
  cloudway: () => paint(1024, 1024, (g, w, h) => { g.fillStyle = '#eaf6ff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#cfe8fb'; const x = (i * 311) % w, y = (i * 517) % h; for (const [a, b, r] of [[0, 0, 46], [44, 12, 34], [-42, 14, 32]]) for (const o of [-h, 0, h]) { g.beginPath(); g.arc(x + a, y + b + o, r, 0, 7); g.fill(); } } }),
  planks: () => paint(1024, 1024, (g, w, h) => { for (let j = 0; j < 16; j++) { g.fillStyle = ['#c98a4b', '#d99a58', '#bd7e42'][j % 3]; g.fillRect(0, j * 64, w, 64); g.fillStyle = '#8f5a2b'; g.fillRect(0, j * 64 + 58, w, 6); for (const x of [40, w - 52]) { g.fillStyle = '#6f4420'; g.beginPath(); g.arc(x, j * 64 + 30, 7, 0, 7); g.fill(); } } }),
  chess: () => paint(256, 64, (g) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#ffffff' : '#2b1740'; g.fillRect(i * 16, j * 16, 16, 16); } }, { repeat: false, smooth: false }),
  /** Garis peringatan di tepi bawah palang rendah. */
  stripes: () => paint(256, 64, (g, w, h) => { g.fillStyle = '#ffd23e'; g.fillRect(0, 0, w, h); for (let i = -1; i < 5; i++) poly(g, '#5b2fb0', [[i * 64, h], [i * 64 + 32, h], [i * 64 + 64, 0], [i * 64 + 32, 0]]); }),
};
