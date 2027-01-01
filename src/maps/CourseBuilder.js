import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MovingPlatform, FallingPlatform, Pendulum, Spinner, RollingBarrel, PowerBox } from '../obstacles/Obstacles.js';
import { THEMES } from './themes.js';
import { SHAPE } from './detail.js';
import { addFloor } from '../engine/Reflection.js';

const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const cell = (p) => `${Math.floor(p.x / 110)}|${Math.floor(p.z / 110)}`;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { beam: BOX, shaft: PILLAR, collar: RING, baluster: POST, knob: BALL, gem: GEM, disc: DISC } = SHAPE;
const RING_SCALE = 1.36; // kepala pilar sedikit lebih lebar dari batangnya

/**
 * Menyusun lintasan seperti kura-kura: kursor maju, berbelok, dan
 * meninggalkan jalan, rintangan, checkpoint, serta jalur acuan (path).
 * Sumbu lokal: +z maju, +x kiri pelari. Semua ukuran mengikuti lebar tema.
 */
export class CourseBuilder {
  constructor(context, themeName) {
    this.theme = THEMES[themeName]();
    this.ctx = { ...context, theme: this.theme };
    this.width = this.theme.width; this.half = this.width / 2;
    this.cursor = V(0, 0, 0);
    this.yaw = 0;
    this.batches = new Map();
    this.panels = new Map();
    Object.assign(this, { obstacles: [], boxes: [], checkpoints: [], path: [], hints: [], covers: [] });
  }

  get q() { return new THREE.Quaternion().setFromAxisAngle(Y, this.yaw); }
  point(x = 0, y = 0, z = 0) { return V(x, y, z).applyQuaternion(this.q).add(this.cursor); }
  forward(d) { this.cursor.copy(this.point(0, 0, d)); return this; }

  /** Bentuk diam dikumpulkan per geometri dan bahan, lalu digambar sekali jalan. */
  solid(geometry, material, position, scale, rotation = this.q) {
    if (geometry === RING) scale = [scale[0] * RING_SCALE, scale[1], scale[2] * RING_SCALE];
    if (geometry === PILLAR) scale = [scale[0] * 1.02, scale[1], scale[2] * 1.02];
    if (geometry === POST) scale = [scale[0] * 0.15, scale[1], scale[2] * 0.15];
    const key = `${geometry.uuid}|${material.uuid}`;
    if (!this.batches.has(key)) this.batches.set(key, { geometry, material, list: [] });
    this.batches.get(key).list.push(new THREE.Matrix4().compose(position, rotation, V(...scale)));
    return this;
  }

  /** Satu permukaan bertekstur; tekstur berulang setiap `repeat` meter. */
  panel(material, width, height, position, rotation, repeatX, repeatY, offset = 0) {
    const geometry = new THREE.PlaneGeometry(width, height), uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (width / repeatX), (uv.getY(i) * height) / repeatY + offset);
    geometry.applyQuaternion(rotation).translate(position.x, position.y, position.z);
    const key = `${material.uuid}|${cell(position)}`;
    if (!this.panels.has(key)) this.panels.set(key, { material, list: [] });
    this.panels.get(key).list.push(geometry);
  }

  way(z = 0, act = 'run', ref = null, x = 0, y = 0) {
    this.path.push({ p: this.point(x, y, z), yaw: this.yaw, act, ref });
    return this;
  }

  /** Sisipkan titik aksi di urutan yang benar pada jalan yang sudah dipasang. */
  #mark(z, act, ref = null) {
    const along = (node) => node.p.clone().sub(this.cursor).applyAxisAngle(Y, -this.yaw).z;
    let i = this.path.length;
    while (i > 0 && this.path[i - 1].yaw === this.yaw && along(this.path[i - 1]) > z) i--;
    this.path.splice(i, 0, { p: this.point(0, 0, z), yaw: this.yaw, act, ref });
  }

  hint(text, z = 0) { this.hints.push({ p: this.point(0, 0, z), text, shown: false }); return this; }

  /** Jalan lurus; rise membuat tanjakan atau tangga. floor memilih lantai tema. */
  road(run, { rise = 0, floor = 0, rail = true, glide = false } = {}) {
    const { theme, width, half } = this, length = Math.hypot(run, rise), tilt = -Math.atan2(rise, run);
    const q = this.q.multiply(new THREE.Quaternion().setFromAxisAngle(X, tilt)), start = this.cursor.clone();
    const local = (x, y, z) => V(x, y, z).applyQuaternion(q).add(start);
    const flat = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.PI)).multiply(new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2));
    this.panel(theme.floors[floor], width, length, local(0, 0, length / 2), flat, width, width);
    this.solid(BOX, theme.side, local(0, -0.63, length / 2), [width, 1.2, length], q);
    for (const s of [-1, 1]) this.solid(BOX, theme.trim, local(s * (half + 0.2), -0.1, length / 2), [0.5, 0.55, length], q);
    if (rise && theme.id === 'castle') for (let z = 0.8; z < length - 0.3; z += 1.1) this.solid(BOX, theme.trim, local(0, 0.02, z), [width, 0.07, 0.16], q);
    if (rail && !this.hall) for (let z = 2; z < length; z += 6) for (const s of [-1, 1]) this.solid(POST, theme.trim, local(s * (half + 0.2), 0.65, z), [1, 1.3, 1], this.q).solid(BALL, theme.ivory, local(s * (half + 0.2), 1.45, z), [0.8, 0.8, 0.8], this.q);
    this.ctx.physics.fixedBox(local(0, -0.6, length / 2), q, V(half, 0.6, length / 2 + 0.05), glide ? { glide: true } : undefined);
    const steps = Math.max(2, Math.round(length / 5));
    for (let i = 0; i <= steps; i++) this.path.push({ p: local(0, 0, (i / steps) * length), yaw: this.yaw, act: 'run', ref: null });
    this.forward(run); this.cursor.y += rise;
    return this;
  }

  /** Mulai lorong beratap. Semua yang dipasang sampai hallEnd berada di dalamnya. */
  hallBegin() { this.hall = { start: this.cursor.clone(), low: this.cursor.y, high: this.cursor.y }; return this; }

  hallEnd() {
    const { theme, half, hall, q } = this, end = this.cursor.clone(), length = Math.hypot(end.x - hall.start.x, end.z - hall.start.z);
    const low = Math.min(hall.start.y, end.y), high = Math.max(hall.start.y, end.y), base = low - 9, top = high + 12, wall = half + 0.6;
    const at = (x, y, z) => V(x, 0, z).applyQuaternion(q).add(V(hall.start.x, y, hall.start.z));
    for (const s of [-1, 1]) {
      const face = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Y, -s * Math.PI / 2));
      // Setiap bentang punya ketinggian sendiri agar dinding mengikuti tangga
      const bays = Math.max(1, Math.round(length / 12)), bay = length / bays;
      for (let i = 0; i < bays; i++) {
        const mid = (i + 0.5) * bay, floorY = THREE.MathUtils.lerp(hall.start.y, end.y, mid / length);
        this.panel(theme.wall, bay, 12, at(s * wall, floorY + 6 - 0.4, mid), face, bay, 12);
        this.solid(BOX, theme.side, at(s * (wall + 0.5), floorY - 5.3, mid), [1, 10, bay]);
        this.solid(BOX, theme.gold, at(s * (wall - 0.15), floorY + 11.4, mid), [0.7, 0.7, bay]);
        // Ukiran timbul, bintang, lampu dinding, lis, dan kandelar
        this.solid(SHAPE.frame, theme.gold, at(s * (wall - 0.02), floorY + 3.25, mid), [bay * 0.72, 7.1, 2.4], face).solid(SHAPE.star, theme.starlight, at(s * (wall - 0.16), floorY + 6.65, mid), [0.95, 0.95, 0.5], face);
        for (const e of [-0.4, 0.4]) { const p = at(s * (wall - 0.62), floorY + 3.7, mid + e * bay); this.solid(SHAPE.sconce, theme.gold, p, [1, 1, 1], face).solid(SHAPE.bulb, theme.lamp, p, [1, 1, 1], face); }
        this.solid(BOX, theme.gold, at(s * (wall - 0.1), floorY + 2.75, mid), [0.3, 0.22, bay]).solid(BOX, theme.gold, at(s * (wall - 0.1), floorY + 0.12, mid), [0.4, 0.34, bay]);
        if (s > 0 && i % 2 === 0) { const p = at(0, floorY + 8.9, mid); this.solid(SHAPE.chandelier, theme.gold, p, [1.35, 1.35, 1.35]).solid(SHAPE.flames, theme.lamp, p, [1.35, 1.35, 1.35]); this.ctx.glow(p, 1); }
      }
      for (let i = 0; i <= bays; i++) {
        const z = Math.min(length - 0.9, Math.max(0.9, i * bay)), y = THREE.MathUtils.lerp(hall.start.y, end.y, z / length);
        this.solid(PILLAR, theme.ivory, at(s * (wall - 0.1), y + 5.2, z), [1, 10.6, 1]);
        for (const [h, k] of [[0.25, 0.9], [0.8, 0.35], [9.4, 0.4], [10.3, 0.9]]) this.solid(RING, theme.gold, at(s * (wall - 0.1), y + h, z), [1, k, 1]);
        this.solid(GEM, theme.gem, at(s * (wall - 1.7), y + 6.4, z), [0.8, 1.5, 0.8]);
        if (s > 0) this.solid(BOX, theme.gold, at(0, y + 11.3, z), [half * 2 + 1, 0.9, 0.9]);
        this.ctx.glow(at(s * (wall - 1.7), y + 6.4, z), 1);
        if (s > 0) this.solid(SHAPE.arch, theme.gold, at(0, y + 8.1, z), [half + 0.4, 3.4, 0.8]);
      }
      this.ctx.physics.wall(at(s * (wall + 0.5), (base + top) / 2, length / 2), q, V(0.5, (top - base) / 2, length / 2));
    }
    const slope = new THREE.Quaternion().setFromAxisAngle(X, -Math.atan2(end.y - hall.start.y, length));
    this.panel(theme.ceiling, half * 2 + 1.2, Math.hypot(length, end.y - hall.start.y), at(0, (hall.start.y + end.y) / 2 + 11.8, length / 2), q.clone().multiply(slope).multiply(new THREE.Quaternion().setFromAxisAngle(X, Math.PI / 2)), 9, 9);
    this.#facade(at(0, hall.start.y, 0), q, -1); this.#facade(at(0, end.y, length), q, 1);
    this.hall = null;
    return this;
  }

  /** Muka gedung di ujung lorong: dinding, menara kembar, dan papan lambang. */
  #facade(p, q, side) {
    const { theme, half } = this, at = (x, y, z) => V(x, y, z * side).applyQuaternion(q).add(p);
    for (const s of [-1, 1]) {
      this.solid(BOX, theme.block, at(s * (half + 4.1), 2.5, -0.6), [7, 23, 1.4], q);
      this.solid(BOX, theme.gold, at(s * (half + 4.1), 13.9, -0.6), [7.6, 0.9, 1.9], q);
      this.solid(PILLAR, theme.ivory, at(s * (half + 0.9), 5.4, 0.5), [1.25, 11.5, 1.25], q);
      for (const h of [0.3, 1, 10, 11]) this.solid(RING, theme.gold, at(s * (half + 0.9), h, 0.5), [1.25, h === 1 || h === 10 ? 0.35 : 0.9, 1.25], q);
    }
    this.solid(BOX, theme.block, at(0, 14.4, -0.6), [half * 2 + 1.6, 5.6, 1.4], q);
    const face = side < 0 ? q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.PI)) : q.clone();
    this.panel(theme.banner, 11, 5.5, at(0, 14.5, 0.2), face, 11, 5.5);
    for (let x = -half - 7; x <= half + 7.1; x += 2.3) this.solid(BOX, theme.block, at(x, 18.6, -0.6), [1.3, 1.4, 1.5], q);
    this.solid(SHAPE.star, theme.starlight, at(0, 20.6, -0.2), [1.7, 1.7, 1.7], face);
    this.solid(BOX, theme.gold, at(0, 17.5, -0.6), [half * 2 + 17, 0.9, 1.9], q);
  }

  /** Panggung bundar untuk belokan. Jalan berikutnya menempel rapat di tepinya. */
  island(radius = 14, turnDegrees = 0, extra) {
    const { theme } = this, inset = Math.sqrt(radius ** 2 - this.half ** 2) - 0.4, centre = this.point(0, -0.04, inset);
    this.solid(DISC, theme.side, centre.clone().add(V(0, -1, 0)), [radius, 2, radius]);
    const top = addFloor(new THREE.Mesh(new THREE.CircleGeometry(radius, 64).rotateX(-Math.PI / 2), theme.marble)); top.position.copy(centre); top.position.y += 0.01; top.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.52, radius * 0.6, 48).rotateX(-Math.PI / 2), theme.trim); ring.position.copy(centre); ring.position.y += 0.025; ring.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.RingGeometry(radius * 0.94, radius, 48).rotateX(-Math.PI / 2), theme.trim); rim.position.copy(ring.position);
    this.ctx.root.add(top, ring, rim);
    this.ctx.physics.fixedCylinder(centre.clone().add(V(0, -1, 0)), 1, radius * 0.99);
    const enter = this.yaw, leave = this.yaw - THREE.MathUtils.degToRad(turnDegrees); // positif = belok kanan
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2, open = (yaw) => Math.abs(Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw))) < Math.asin(this.half / radius) + 0.07;
      if (open(enter + Math.PI) || open(leave)) continue;
      const p = V(centre.x + Math.sin(a) * (radius - 0.35), centre.y, centre.z + Math.cos(a) * (radius - 0.35));
      this.solid(POST, theme.trim, p.clone().add(V(0, 0.65, 0)), [1, 1.3, 1]).solid(BALL, theme.ivory, p.clone().add(V(0, 1.45, 0)), [0.8, 0.8, 0.8]);
    }
    this.cursor.copy(this.point(0, 0, inset));
    if (extra) extra(centre, inset); else this.way(0);
    this.yaw = leave;
    return this.forward(inset);
  }

  spinner(radius, turnDegrees, options = {}) {
    return this.island(radius, turnDegrees, (centre, inset) => {
      const ref = new Spinner(this.ctx, { position: centre, radius: inset, ...options });
      this.obstacles.push(ref);
      for (const [x, z] of [[4.2, -inset * 0.6], [6, 0], [4.2, inset * 0.6]]) this.path.push({ p: V(x, 0, z).applyQuaternion(this.q).add(centre), yaw: this.yaw, act: 'spinner', ref });
    });
  }

  /** Perosotan panjang: pelari meluncur otomatis dan lebih kencang. */
  chute(run, drop) { return this.road(run, { rise: -drop, floor: 2, glide: true }); }

  /** Tembok panjat selebar jalan; jalan berikutnya ada di atasnya. */
  climb(height = 7) {
    const { theme, half } = this, top = this.cursor.y + height;
    this.way(-1.2);
    this.solid(BOX, theme.climb ?? theme.block, this.point(0, height / 2 - 0.65, 0.9), [half * 2, height + 1.2, 1.8]);
    for (let y = 0.7; y < height - 0.2; y += 0.95) for (let i = 0; i < 6; i++) this.solid(BOX, theme.gold, this.point(-half + 1.6 + i * ((half * 2 - 3.2) / 5), y, -0.05), [1.9, 0.2, 0.26]);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) this.solid(BOX, theme.goldDark, this.point(-half + 1.6 + i * ((half * 2 - 3.2) / 5) + s, height / 2, -0.02), [0.16, height, 0.2]);
    this.solid(BOX, theme.trim, this.point(0, height - 0.1, 0.05), [half * 2 + 0.6, 0.4, 0.5]);
    this.ctx.physics.fixedBox(this.point(0, height / 2 - 0.6, 0.9), this.q, V(half, height / 2 + 0.6, 0.9), { climb: true, top, yaw: this.yaw });
    this.cursor.y = top;
    this.forward(1.8);
    return this.way(0.6);
  }

  gap(distance, kind = 'jump') { this.way(-1, kind); this.forward(distance); return this.way(1.8); }

  /** Rintangan selebar jalan: lompati. */
  hurdle(z) {
    const { theme, half } = this;
    this.solid(BOX, theme.hurdle, this.point(0, 0.55, z), [half * 2 - 0.6, 1.1, 0.9]).solid(BOX, theme.gold, this.point(0, 1.13, z), [half * 2 - 0.4, 0.16, 1.1]);
    for (let x = -half + 0.5; x <= half; x += (half * 2 - 1) / 6) this.solid(BOX, theme.gold, this.point(x, 0.58, z), [0.35, 1.2, 1.12]);
    this.ctx.physics.fixedBox(this.point(0, 0.6, z), this.q, V(half, 0.6, 0.5));
    this.#mark(z - 2.9, 'jump');
    return this;
  }

  /** Palang rendah: hanya bisa dilewati dengan meluncur. */
  lowBar(z) {
    const { theme, half } = this;
    // Palang berdiri sendiri, supaya bisa disembunyikan saat pelari sudah lewat dan kamera masih di belakangnya
    const bar = new THREE.Group();
    const add = (geometry, material, x, y, dz, scale, turn) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, dz); if (scale) m.scale.set(...scale); if (turn) m.rotation.y = turn; m.castShadow = true; bar.add(m); };
    const stripe = new THREE.PlaneGeometry(half * 2, 0.5); for (let i = 0; i < 4; i++) stripe.attributes.uv.setX(i, stripe.attributes.uv.getX(i) * half);
    add(BOX, theme.block, 0, 3.05, 0, [half * 2 + 0.6, 3.1, 1.2]); add(BOX, theme.gold, 0, 4.7, 0, [half * 2 + 1, 0.4, 1.6]);
    add(stripe, theme.stripes, 0, 1.78, -0.63, null, Math.PI); add(new THREE.PlaneGeometry(5, 2.5), theme.banner, 0, 3.3, -0.63, null, Math.PI);
    bar.position.copy(this.point(0, 0, z)); bar.rotation.y = this.yaw;
    this.ctx.root.add(bar);
    this.covers.push({ bar, p: bar.position, yaw: this.yaw });
    for (const s of [-1, 1]) this.solid(BOX, theme.gold, this.point(s * (half + 0.1), 0.9, z), [0.7, 1.9, 1.6]);
    this.ctx.physics.fixedBox(this.point(0, 3.1, z), this.q, V(half + 0.3, 1.65, 0.6));
    this.#mark(z - 3.6, 'slide');
    return this;
  }

  /** Dua bandul bersebelahan di bawah gerbang emas. */
  pendulums(z, { speed = 1.5, phase = 0 } = {}) {
    const { theme, half } = this;
    const refs = [-1, 1].map((s) => new Pendulum(this.ctx, { position: this.point(s * 4.6, 0, z), yaw: this.yaw, x: s * 4.6, speed, phase: phase + (s > 0 ? 1.4 : 0) }));
    this.obstacles.push(...refs);
    this.solid(BOX, theme.gold, this.point(0, 8.9, z), [half * 2 + 1.6, 0.8, 0.9]);
    for (const s of [-1, 1]) this.solid(PILLAR, theme.ivory, this.point(s * (half + 0.35), 4.2, z), [0.5, 9, 0.5]);
    this.#mark(z - 2.8, 'pendulum', refs);
    return this;
  }

  /** Tiga tong menggelinding di jalurnya masing-masing. */
  barrels(z, { speed = 1.5, phase = 0 } = {}) {
    const refs = [-5.8, 0, 5.8].map((x, i) => new RollingBarrel(this.ctx, { position: this.point(x, 0, z), yaw: this.yaw, x, speed, phase: phase + i * 2 }));
    this.obstacles.push(...refs);
    this.#mark(z - 2.9, 'barrel', refs);
    return this;
  }

  /** Sebaris kotak Fury melintang jalan. */
  powerRow(z) {
    [-7, -4.2, -1.4, 1.4, 4.2, 7].forEach((x, i) => {
      const box = new PowerBox(this.ctx, { position: this.point(x, 1.15, z), phase: i });
      this.boxes.push(box); this.obstacles.push(box);
    });
    return this;
  }

  /** Barisan meja bergerak, tiga lajur. axis: 'side' atau 'up'. */
  movers(rows, { axis = 'side', amplitude = 1.3, speed = 0.9, spacing = 8.4, rise = 0 } = {}) {
    for (let r = 0; r < rows; r++) {
      this.forward(r ? spacing : spacing * 0.82);
      this.cursor.y += rise;
      const refs = [-5.9, 0, 5.9].map((x, i) => new MovingPlatform(this.ctx, {
        position: this.point(x), yaw: this.yaw, amplitude, speed, phase: r * 1.7 + i * 2.1, color: r + i,
        axis: axis === 'up' ? V(0, 1, 0) : V(1, 0, 0).applyQuaternion(this.q),
      }));
      refs.forEach((ref, i) => { ref.x = [-5.9, 0, 5.9][i]; });
      this.obstacles.push(...refs);
      this.path.push({ p: this.cursor.clone(), yaw: this.yaw, act: 'mover', ref: refs });
    }
    this.forward(spacing * 0.82);
    this.cursor.y += rise;
    return this.way(2, 'exit');
  }

  /** Ubin retak, tiga lajur berselang-seling. */
  fallers(rows, spacing = 7.2) {
    for (let r = 0; r < rows; r++) {
      this.forward(r ? spacing : spacing * 0.8);
      const xs = r % 2 ? [-4.6, 1, 6.4] : [-6.4, -1, 4.6];
      const refs = xs.map((x) => { const ref = new FallingPlatform(this.ctx, { position: this.point(x), yaw: this.yaw }); ref.x = x; return ref; });
      this.obstacles.push(...refs);
      this.path.push({ p: this.cursor.clone(), yaw: this.yaw, act: 'faller', ref: refs });
    }
    this.forward(spacing * 0.8);
    return this.way(2, 'exit');
  }

  checkpoint(z = 2) {
    const { theme, half } = this;
    const flags = [-1, 1].map((s) => {
      const post = new THREE.Group();
      const pole = new THREE.Mesh(POST, theme.gold); pole.scale.set(0.19, 4.4, 0.19); pole.position.y = 2.2;
      const gem = new THREE.Mesh(GEM, theme.gem); gem.scale.set(1.5, 2.2, 1.5); gem.position.y = 5.2;
      const cloth = new THREE.Mesh(BOX, theme.hurdle); cloth.scale.set(1.7, 1.1, 0.08); cloth.position.set(-s * 0.95, 3.6, 0);
      post.add(pole, gem, cloth);
      post.position.copy(this.point(s * (half - 0.9), 0, z)); post.rotation.y = this.yaw;
      this.ctx.root.add(post);
      return post;
    });
    this.panel(theme.chess, half * 2, 0.5, this.point(0, 0.025, z), this.q.multiply(new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2)), 8, 2);
    this.checkpoints.push({ p: this.point(0, 0, z), yaw: this.yaw, flags });
    return this;
  }

  /** Gerbang start atau finis selebar jalan. */
  gate(z, finish = false) {
    const { theme, half } = this;
    for (const s of [-1, 1]) {
      this.solid(PILLAR, theme.ivory, this.point(s * (half + 0.9), 4.2, z), [1, 9, 1]);
      for (const h of [0.4, 8.5]) this.solid(RING, theme.gold, this.point(s * (half + 0.9), h, z), [1.1, 0.9, 1.1]);
      this.solid(GEM, theme.gem, this.point(s * (half + 0.9), 10.2, z), [1.6, 2.4, 1.6]);
    }
    this.solid(BOX, theme.block, this.point(0, 8.7, z), [half * 2 + 2, 2.6, 0.9]).solid(BOX, theme.gold, this.point(0, 10.1, z), [half * 2 + 3, 0.4, 1.3]).solid(BOX, theme.gold, this.point(0, 7.3, z), [half * 2 + 2, 0.35, 1.2]);
    this.solid(SHAPE.star, theme.starlight, this.point(0, 11.6, z), [1.2, 1.2, 1.2], this.q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.PI)));
    for (const s of [0, 1]) this.panel(theme.chess, half * 2, 1.7, this.point(0, 8.7, z + (s ? 0.47 : -0.47)), this.q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, s ? 0 : Math.PI)), 6.8, 1.7);
    this.panel(theme.chess, half * 2, 2.2, this.point(0, 0.03, z), this.q.multiply(new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2)), 8.8, 2.2);
    if (finish) this.finish = { p: this.point(0, 0, z), yaw: this.yaw };
    return this;
  }

  build() {
    const { root } = this.ctx;
    for (const { geometry, material, list } of this.batches.values()) {
      // Dipecah per wilayah agar yang di luar pandangan tidak digambar
      const cells = new Map();
      for (const m of list) { const k = cell({ x: m.elements[12], z: m.elements[14] }); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(m); }
      for (const group of cells.values()) {
        const mesh = new THREE.InstancedMesh(geometry, material, group.length);
        group.forEach((m, i) => mesh.setMatrixAt(i, m));
        mesh.castShadow = ![this.theme.side, this.theme.gem, this.theme.lamp, this.theme.starlight].includes(material) && geometry !== SHAPE.arch; mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        root.add(mesh);
      }
    }
    for (const { material, list } of this.panels.values()) {
      const mesh = new THREE.Mesh(mergeGeometries(list), material);
      mesh.receiveShadow = true;
      root.add(mesh);
      if (material.userData.mirror) addFloor(mesh);
      for (const g of list) g.dispose();
    }
    let distance = 0;
    this.path.forEach((node, i) => { if (i) distance += node.p.distanceTo(this.path[i - 1].p); node.s = distance; });
    this.length = distance;
    return this;
  }
}
