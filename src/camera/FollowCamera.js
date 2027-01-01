import * as THREE from 'three';

const { clamp, damp } = THREE.MathUtils;
const arc = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * Kamera balap: tinggi dan agak jauh di belakang pelari, selalu melihat ke arah lintasan.
 * Posisi, arah, dan ketinggian diredam terpisah supaya lompatan dan belokan tidak menyentak.
 */
export class FollowCamera {
  constructor(camera, physics) {
    this.camera = camera;
    this.physics = physics;
    this.yaw = 0; this.pitch = 0.3; this.rest = 0.3;
    this.idle = 9; this.shake = 0; this.sensitivity = 1;
    this.focus = new THREE.Vector3();
    this.dir = new THREE.Vector3();
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  get portrait() { return this.camera.aspect < 0.8; }
  get distance() { return this.portrait ? 11.5 : 9.2; }

  snap(target, yaw) {
    this.yaw = yaw; this.pitch = this.rest; this.idle = 9; this.turn = 0; this.descent = 0;
    this.focus.copy(target); this.focus.y += 1.35;
    this.reach = this.distance;
  }

  look({ x, y }, dt) {
    this.idle = x || y ? 0 : this.idle + dt;
    this.yaw -= x * 0.0022 * this.sensitivity;
    this.pitch = clamp(this.pitch + y * 0.0018 * this.sensitivity, 0.02, 1);
  }

  follow(target, speed, courseYaw, dt) {
    // Arah lintasan diikuti terus dengan percepatan halus; geseran manual dihormati sebentar
    const grip = clamp((this.idle - 0.9) * 1.6, 0, 1) * clamp(speed / 5, 0.15, 1);
    this.turn = damp(this.turn ?? 0, arc(this.yaw, courseYaw) * 2.6 * grip, 7, dt);
    this.yaw += this.turn * dt;
    this.pitch = damp(this.pitch, this.rest, 1.8 * grip, dt);

    const f = this.focus;
    f.x = damp(f.x, target.x, 14, dt); f.z = damp(f.z, target.z, 14, dt);
    const before = f.y;
    f.y = damp(f.y, target.y + 1.35, target.y + 1.35 < f.y ? 7 : 4.5, dt); // naik pelan, turun lebih cepat
    // Di turunan kamera naik mengikuti kemiringan, supaya rintangan di belakang tidak menutup layar
    const fall = dt > 0 ? clamp((before - f.y) / dt / Math.max(speed, 6), 0, 0.7) : this.descent ?? 0;
    this.descent = damp(this.descent ?? 0, fall > 0.12 ? fall : 0, 1.8, dt);
    const pitch = Math.min(1.1, this.pitch + this.descent * 0.75), flat = Math.cos(pitch);
    this.dir.set(-Math.sin(this.yaw) * flat, Math.sin(pitch), -Math.cos(this.yaw) * flat);
    const want = this.distance, wall = this.physics.ray(f, this.dir, want + 0.5, true);
    const reach = wall ? Math.max(3.2, wall.distance - 0.5) : want;
    this.reach = damp(this.reach, reach, reach < this.reach ? 12 : 2.5, dt);
    this.camera.position.copy(f).addScaledVector(this.dir, this.reach);
    if (this.shake > 0 && !this.reduced) {
      this.shake = Math.max(0, this.shake - dt);
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.4;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.4;
    }
    const ahead = 5;
    this.camera.lookAt(f.x + Math.sin(this.yaw) * ahead, f.y + 0.35, f.z + Math.cos(this.yaw) * ahead);
    this.#fov((this.portrait ? 66 : 56) + (this.reduced ? 0 : clamp(speed - 11.5, 0, 5) * 1.6), dt);
  }

  /** Mengitari pelari setelah finis. */
  orbit(target, yaw, time, dt) {
    const { portrait } = this, angle = yaw + 0.3 + (this.reduced ? 0 : Math.sin(time * 0.35) * 0.25), radius = portrait ? 5.4 : 4.8;
    const goal = new THREE.Vector3(target.x + Math.sin(angle) * radius, target.y + 1.7, target.z + Math.cos(angle) * radius);
    this.camera.position.lerp(goal, 1 - Math.exp(-dt * 3.5));
    const side = portrait ? 0 : 1.25; // geser titik pandang supaya pelari tidak tertutup panel
    this.camera.lookAt(target.x + Math.cos(angle) * side, target.y + (portrait ? 0.1 : 1), target.z - Math.sin(angle) * side);
    this.#fov(portrait ? 60 : 46, dt);
  }

  #fov(goal, dt) {
    this.camera.fov = damp(this.camera.fov, goal, 5, dt);
    this.camera.updateProjectionMatrix();
  }
}
