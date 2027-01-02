import * as THREE from 'three';
import { CourseBuilder } from './CourseBuilder.js';
import { Environment } from './Environment.js';
import { clearFloors } from '../engine/Reflection.js';

/** Peta siap main: lintasan + rintangan + lingkungan. */
export class World {
  constructor({ scene, physics, assets, map, emit }) {
    Object.assign(this, { map, physics, time: 0 });
    clearFloors();
    this.root = new THREE.Group(); // arena
    this.always = new THREE.Group(); // langit dan cahaya
    scene.add(this.root, this.always);
    this.environment = new Environment(scene, this.always, this.root, map);
    const course = new CourseBuilder({ root: this.root, physics, assets, emit, glow: (p, s) => this.environment.addGlow(p, s) }, map.theme);
    map.course(course);
    this.course = course.build();
    this.environment.populate(assets, this.course);
    this.start = { p: new THREE.Vector3(0, 0, 9), yaw: 0 };
    physics.step();
  }

  set visible(on) { this.root.visible = on; }

  dispose() {
    for (const group of [this.root, this.always]) {
      group.removeFromParent();
      group.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.isLight) o.dispose?.(); });
    }
    this.environment.dispose();
    this.physics.free();
  }

  update(dt) {
    for (const o of this.course.obstacles) o.update(this.time, dt);
    this.time += dt;
  }

  render(alpha, dt, focus) {
    const t = this.time - (1 - alpha) / 60;
    for (const o of this.course.obstacles) {
      const at = o.base ?? o.home ?? o.centre ?? o.pivot;
      o.mesh.visible = (at.x - focus.x) ** 2 + (at.z - focus.z) ** 2 < 120 ** 2; // yang jauh tidak perlu digambar
      if (o.mesh.visible) o.render(t);
    }
    for (const { bar, p, yaw } of this.course.covers) {
      const along = (focus.x - p.x) * Math.sin(yaw) + (focus.z - p.z) * Math.cos(yaw);
      bar.visible = along < 0.4 || along > 14;
    }
    this.environment.update(this.time, focus);
  }

  reset() {
    for (const o of this.course.obstacles) o.reset?.();
    for (const h of this.course.hints) h.shown = false;
  }
}

/** Mengikuti kemajuan satu pelari; hanya mencari di sekitar titik terakhirnya. */
export class Tracker {
  constructor(course) { this.course = course; this.index = 0; this.progress = 0; this.yaw = 0; this.ground = 0; }
  reset() { this.index = 0; this.progress = 0; }
  /** Cari ulang di seluruh lintasan, setelah pelari dipindahkan jauh. */
  locate(position) { let best = Infinity; this.course.path.forEach(({ p }, i) => { const d = p.distanceToSquared(position); if (d < best) { best = d; this.index = i; } }); }

  update(position) {
    const { path, length } = this.course;
    let best = Infinity, index = this.index;
    for (let i = Math.max(0, this.index - 12); i < Math.min(path.length, this.index + 14); i++) {
      const d = path[i].p.distanceToSquared(position);
      if (d < best) { best = d; index = i; }
    }
    this.index = index;
    this.ground = path[index].p.y;
    const node = path[index], along = (position.x - node.p.x) * Math.sin(node.yaw) + (position.z - node.p.z) * Math.cos(node.yaw);
    this.progress = Math.max(0, Math.min(1, (node.s + Math.max(-2, Math.min(2, along))) / length));
    const ahead = path[Math.min(path.length - 1, index + 3)];
    const dx = ahead.p.x - position.x, dz = ahead.p.z - position.z;
    this.yaw = Math.hypot(dx, dz) > 3 && index < path.length - 4 ? Math.atan2(dx, dz) : ahead.yaw;
  }
}
