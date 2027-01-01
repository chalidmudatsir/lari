import * as THREE from 'three';

const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const TAU = Math.PI * 2;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const mesh = (geometry, material, scale, position) => {
  const m = new THREE.Mesh(geometry, material);
  if (scale) m.scale.set(...scale);
  if (position) m.position.set(...position);
  m.castShadow = m.receiveShadow = true;
  return m;
};

/** Meja bertaplak yang berayun sepanjang sumbu tertentu dan membawa pelari. */
export class MovingPlatform {
  constructor({ physics, theme, root }, { position, yaw, axis, amplitude, speed, phase = 0, size = 4.6, color = 0 }) {
    Object.assign(this, { base: position.clone(), axis: axis.clone(), amplitude, speed, phase });
    this.rotation = new THREE.Quaternion().setFromAxisAngle(Y, yaw);
    this.mesh = new THREE.Group();
    const cloth = theme.cloths[color % theme.cloths.length], { goldDark } = theme;
    this.mesh.add(mesh(BOX, [goldDark, goldDark, cloth, goldDark, goldDark, goldDark], [size, 0.7, size], [0, -0.35, 0]), mesh(BOX, theme.wood, [size * 0.72, 1, size * 0.72], [0, -1.1, 0]));
    this.mesh.quaternion.copy(this.rotation);
    root.add(this.mesh);
    this.at = new THREE.Vector3(); this.next = new THREE.Vector3(); this.delta = new THREE.Vector3();
    this.body = physics.kinematic(this.pose(0, this.at), this.rotation);
    physics.attach(this.body, physics.R.ColliderDesc.cuboid(size / 2, 0.35, size / 2).setTranslation(0, -0.35, 0), this);
  }

  /** Posisi permukaan atas pada waktu t. */
  pose(t, out) { return out.copy(this.base).addScaledVector(this.axis, Math.sin(t * this.speed + this.phase) * this.amplitude); }

  update(t, dt) {
    this.pose(t, this.at); this.pose(t + dt, this.next);
    this.delta.subVectors(this.next, this.at);
    this.body.setNextKinematicTranslation(this.next);
  }

  carry() { return this.delta; }
  render(t) { this.pose(t, this.mesh.position); }
}

/** Bergetar saat diinjak, jatuh sebagai benda dinamis Rapier, lalu muncul lagi. */
export class FallingPlatform {
  constructor({ physics, theme, root, emit }, { position, yaw, size = 4.4 }) {
    this.physics = physics; this.emit = emit;
    this.home = position.clone();
    this.rotation = new THREE.Quaternion().setFromAxisAngle(Y, yaw);
    this.mesh = new THREE.Group();
    const { cracked, goldDark } = theme;
    this.mesh.add(mesh(BOX, [goldDark, goldDark, cracked, goldDark, goldDark, goldDark], [size, 0.6, size], [0, -0.3, 0]));
    root.add(this.mesh);
    this.body = physics.kinematic(position, this.rotation);
    physics.attach(this.body, physics.R.ColliderDesc.cuboid(size / 2, 0.3, size / 2).setTranslation(0, -0.3, 0).setDensity(1), this);
    this.reset();
  }

  reset() {
    const { RigidBodyType } = this.physics.R;
    this.state = 'idle'; this.timer = 0;
    this.body.setBodyType(RigidBodyType.KinematicPositionBased, true);
    this.body.setTranslation(this.home, true);
    this.body.setRotation(this.rotation, true);
  }

  touch() { if (this.state === 'idle') { this.state = 'shake'; this.timer = 0.85; this.emit('crack', this.home); } }

  update(t, dt) {
    if (this.state === 'idle') return;
    this.timer -= dt;
    if (this.timer > 0) return;
    if (this.state === 'shake') {
      this.state = 'fall'; this.timer = 1.7;
      this.body.setBodyType(this.physics.R.RigidBodyType.Dynamic, true);
      this.body.setAngvel({ x: Math.random() - 0.5, y: 0, z: Math.random() - 0.5 }, true);
    } else this.reset();
  }

  render(t) {
    this.mesh.position.copy(this.body.translation());
    this.mesh.quaternion.copy(this.body.rotation());
    if (this.state === 'shake') this.mesh.position.x += Math.sin(t * 70) * 0.06;
  }
}

/** Bola raksasa berayun melintang, digantung di gerbang emas. */
export class Pendulum {
  constructor({ physics, theme, root }, { position, yaw, x = 0, speed = 1.5, phase = 0, swing = 0.62 }) {
    Object.assign(this, { speed, phase, yaw, x, swing });
    this.length = 7;
    this.pivot = position.clone(); this.pivot.y += 8.5;
    this.right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    this.mesh = new THREE.Group();
    const ball = new THREE.SphereGeometry(1.25, 24, 16), band = new THREE.TorusGeometry(1.24, 0.16, 8, 28);
    const spike = new THREE.ConeGeometry(0.34, 0.8, 8);
    this.mesh.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, this.length, 8), theme.goldDark, null, [0, -this.length / 2, 0]), mesh(ball, theme.metal, null, [0, -this.length, 0]));
    const ring = mesh(band, theme.gold, null, [0, -this.length, 0]); ring.rotation.x = Math.PI / 2;
    this.mesh.add(ring, mesh(band, theme.gold, null, [0, -this.length, 0]));
    for (const s of [-1, 1]) { const tip = mesh(spike, theme.gold, null, [s * 1.5, -this.length, 0]); tip.rotation.z = -s * Math.PI / 2; this.mesh.add(tip); }
    this.mesh.position.copy(this.pivot);
    root.add(this.mesh);
    this.q = new THREE.Quaternion();
    this.body = physics.kinematic(this.pivot, this.pose(0, this.q));
    physics.attachHazard(this.body, physics.R.ColliderDesc.ball(1.3).setTranslation(0, -this.length, 0), this);
  }

  angle(t) { return Math.sin(t * this.speed + this.phase) * this.swing; }
  /** Posisi samping bola terhadap tengah jalan. */
  side(t) { return this.x + Math.sin(this.angle(t)) * this.length; }
  pose(t, out) { return out.setFromAxisAngle(Y, this.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(Z, this.angle(t))); }
  update(t, dt) { this.time = t; this.body.setNextKinematicRotation(this.pose(t + dt, this.q)); }
  render(t) { this.pose(t, this.mesh.quaternion); }
  push() {
    const way = Math.sign(Math.cos(this.time * this.speed + this.phase)) || 1;
    return { x: this.right.x * way * 9, y: 6.5, z: this.right.z * way * 9 };
  }
}

/** Kotak pengisi meteran Fury: diambil dengan menyentuhnya, muncul lagi setelah beberapa detik. */
export class PowerBox {
  constructor({ theme, root, emit }, { position, phase = 0 }) {
    this.base = position.clone(); this.phase = phase; this.emit = emit; this.wait = 0;
    this.mesh = mesh(BOX, theme.gifts[phase % theme.gifts.length], [1.25, 1.25, 1.25]);
    root.add(this.mesh);
  }

  /** Mengembalikan true bila pelari ini mengambilnya. */
  tryTake(p) {
    if (this.wait > 0 || Math.hypot(p.x - this.base.x, p.z - this.base.z) > 1.3 || Math.abs(p.y + 0.9 - this.base.y) > 1.6) return false;
    this.wait = 3.5;
    this.emit('box', this.base);
    return true;
  }

  update(t, dt) { this.wait = Math.max(0, this.wait - dt); }
  reset() { this.wait = 0; }
  render(t) {
    this.mesh.visible = this.wait <= 0;
    this.mesh.position.copy(this.base);
    this.mesh.position.y += Math.sin(t * 2.4 + this.phase) * 0.14;
    this.mesh.rotation.set(0.35, t * 1.2 + this.phase, 0.2);
  }
}

/** Lengan berputar mengelilingi air mancur permata: lompati. */
export class Spinner {
  constructor({ physics, theme, root }, { position, radius, speed = 0.9, arms = 2, phase = 0 }) {
    Object.assign(this, { centre: position.clone(), speed, phase, arms });
    const core = new THREE.Group();
    core.add(mesh(new THREE.CylinderGeometry(1.7, 2, 0.5, 20), theme.cream, null, [0, 0.25, 0]), mesh(new THREE.CylinderGeometry(0.7, 1, 2.2, 14), theme.gold, null, [0, 1.3, 0]), mesh(new THREE.OctahedronGeometry(1.05), theme.gem, [0.8, 1.3, 0.8], [0, 3.6, 0]));
    core.position.copy(position);
    root.add(core);
    physics.fixedCylinder(position.clone().add({ x: 0, y: 1.5, z: 0 }), 1.5, 1.6);
    this.mesh = new THREE.Group();
    this.mesh.position.copy(position);
    this.body = physics.kinematic(position);
    const length = radius - 1.2, beam = new THREE.CylinderGeometry(0.3, 0.3, length, 12), ball = new THREE.SphereGeometry(0.62, 16, 12), stripe = new THREE.CylinderGeometry(0.34, 0.34, 0.5, 12);
    for (let i = 0; i < arms; i++) {
      const arm = new THREE.Group();
      arm.rotation.y = (i / arms) * TAU;
      const bar = mesh(beam, theme.hurdle, null, [1 + length / 2, 0.55, 0]); bar.rotation.z = Math.PI / 2;
      arm.add(bar, mesh(ball, theme.gold, null, [1 + length, 0.62, 0]));
      for (let k = 1; k < 5; k++) { const ring = mesh(stripe, theme.cream, null, [1 + (length * k) / 5, 0.55, 0]); ring.rotation.z = Math.PI / 2; arm.add(ring); }
      this.mesh.add(arm);
      const q = new THREE.Quaternion().setFromAxisAngle(Y, arm.rotation.y);
      const c = new THREE.Vector3(1 + length / 2, 0.55, 0).applyQuaternion(q);
      physics.attachHazard(this.body, physics.R.ColliderDesc.cuboid(length / 2, 0.28, 0.28).setTranslation(c.x, c.y, c.z).setRotation(q), this);
    }
    root.add(this.mesh);
    this.q = new THREE.Quaternion();
  }

  update(t, dt) { this.time = t; this.body.setNextKinematicRotation(this.q.setFromAxisAngle(Y, (t + dt) * this.speed + this.phase)); }
  render(t) { this.mesh.rotation.y = t * this.speed + this.phase; }
  push(p) {
    const dx = p.x - this.centre.x, dz = p.z - this.centre.z, r = Math.hypot(dx, dz) || 1, s = Math.sign(this.speed);
    return { x: (dz / r) * s * 6 + (dx / r) * 2, y: 6.5, z: (-dx / r) * s * 6 + (dz / r) * 2 };
  }
}

/** Tong besar yang menggelinding melintang jalan. */
export class RollingBarrel {
  constructor({ physics, theme, root }, { position, yaw, x = 0, amplitude = 2.2, speed = 1.5, phase = 0 }) {
    Object.assign(this, { amplitude, speed, phase, x });
    this.radius = 1;
    this.base = position.clone(); this.base.y += this.radius;
    this.right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    this.mesh = new THREE.Group();
    this.mesh.rotation.y = yaw;
    this.roller = new THREE.Group();
    const body = mesh(new THREE.CylinderGeometry(0.98, 0.98, 2.2, 18), theme.wood); body.rotation.x = Math.PI / 2;
    this.roller.add(body);
    for (const z of [-0.8, 0, 0.8]) { const hoop = mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.22, 18), theme.gold, null, [0, 0, z]); hoop.rotation.x = Math.PI / 2; this.roller.add(hoop); }
    for (const z of [-1.12, 1.12]) this.roller.add(mesh(BOX, theme.cream, [1.1, 0.28, 0.06], [0, 0, z]));
    this.mesh.add(this.roller);
    root.add(this.mesh);
    this.v = new THREE.Vector3();
    const q = new THREE.Quaternion().setFromAxisAngle(Y, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
    this.body = physics.kinematic(this.pose(0, this.v), q);
    physics.attachHazard(this.body, physics.R.ColliderDesc.cylinder(1, 0.92), this);
  }

  offset(t) { return Math.sin(t * this.speed + this.phase) * this.amplitude; }
  side(t) { return this.x + this.offset(t); }
  pose(t, out) { return out.copy(this.base).addScaledVector(this.right, this.offset(t)); }
  update(t, dt) { this.time = t; this.body.setNextKinematicTranslation(this.pose(t + dt, this.v)); }
  render(t) { this.pose(t, this.mesh.position); this.roller.rotation.z = -this.offset(t) / this.radius; }
  push() {
    const way = Math.sign(Math.cos(this.time * this.speed + this.phase)) || 1;
    return { x: this.right.x * way * 7, y: 6, z: this.right.z * way * 7 };
  }
}
