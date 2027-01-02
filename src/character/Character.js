import * as THREE from 'three';
import { Avatar } from './Avatar.js';
import { PLAIN } from './growth.js';
import { GROUP } from '../physics/Physics.js';

export const TUNING = {
  speed: 11.5, groundAccel: 70, airAccel: 36, gravity: 28,
  jump: 10.6, doubleJump: 9.8, coyote: 0.12, buffer: 0.14,
  slideTime: 0.72, slideBoost: 1.45, radius: 0.42,
  dash: 1.26, dashDrain: 30, dashRefill: 15, landBoost: 1.34, glide: 1.5, climb: 3, climbTap: 0.62,
  standHalf: 0.5, slideHalf: 0.04,
};
const UP = { x: 0, y: 1, z: 0 }, DOWN = { x: 0, y: -1, z: 0 };

/** Pelari: kapsul Rapier dengan character controller, ditambah model beranimasi. */
export class Character {
  constructor(physics, assets, scene, look) {
    this.physics = physics;
    const { R, world } = physics;
    this.look = look;
    this.body = look.traits ?? PLAIN; // pengali dari statistik, upgrade, dan skill pasif
    this.avatar = new Avatar(assets, scene, look);
    this.root = this.avatar.root;
    this.tilt = this.avatar.tilt;
    this.animator = this.avatar.animator;
    this.power = 1;
    this.cheat = null; // hanya diisi lewat panel cheat admin

    // Collider tanpa rigid body: posisinya kita atur sendiri, jadi perubahan tinggi berlaku seketika.
    this.half = TUNING.standHalf;
    this.collider = world.createCollider(R.ColliderDesc.capsule(this.half, TUNING.radius).setCollisionGroups(GROUP.player));
    this.controller = world.createCharacterController(0.03);
    this.controller.enableAutostep(0.35, 0.2, false);
    this.controller.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(50));
    this.controller.setMinSlopeSlideAngle(THREE.MathUtils.degToRad(55));

    this.position = new THREE.Vector3();
    this.previous = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.facing = 0;
    this.events = [];
    this.reset({ x: 0, y: 0, z: 0 }, 0);
  }

  /** Laju puncak saat ini, termasuk kemampuan bot dan Fury. */
  get topSpeed() { return TUNING.speed * (this.cheat?.speed ?? 1) * this.power * this.body.speed * (this.quick ? 1.045 : 1) * (this.sonic > 0 && this.grounded ? 1.07 : 1) * Math.max(this.fury > 0 ? 1.32 : 1, this.boost > 0 ? TUNING.landBoost : 1, this.dashing ? TUNING.dash : 1, this.gliding ? TUNING.glide : 1); }

  /** Quick Start: tiga detik pertama berlari sejak start atau bangkit. */
  get quick() { return this.body.passive === 'quick' && this.fresh > 0; }

  /** Kosongkan meteran untuk ngebut dan kebal rintangan. */
  useFury() {
    if (this.gauge < 100 || this.stun > 0) return false;
    this.gauge = 0; this.fury = 4;
    this.events.push('fury');
    return true;
  }

  charge(amount) {
    const before = this.gauge;
    this.gauge = Math.min(100, this.gauge + amount);
    if (before < 100 && this.gauge === 100) this.events.push('ready');
  }

  /** Dorongan ringan antar pelari, tetap tertahan tembok. */
  nudge(x, z) {
    const moved = this.#sweep({ x, y: 0, z });
    this.position.x += moved.x; this.position.z += moved.z;
    this.#place();
  }

  /** Mulai balapan baru dengan meteran kosong. */
  reset(point, yaw) { this.gauge = 0; this.fury = 0; this.energy = 100; this.sonic = 0; this.sonicWait = 0; this.spawn(point, yaw); }

  dispose() {
    this.avatar.dispose();
    this.physics.world.removeCharacterController(this.controller);
    this.physics.world.removeCollider(this.collider, false);
  }

  spawn(point, yaw) {
    this.position.copy(point);
    this.previous.copy(point);
    this.velocity.set(0, 0, 0);
    this.facing = yaw;
    Object.assign(this, { grounded: true, air: 0, jumps: 0, jumpBuffer: 0, slideBuffer: 0, sliding: 0, stun: 0, safe: 1.2, flip: 0, landing: 0, ground: null, climbing: null, gliding: false, boost: 0, dashing: false, tired: false, dashPress: 9, celebrating: false, blink: false, fresh: 3 });
    this.#height(false);
    this.root.rotation.y = yaw;
    this.animator.play('idle', 0);
  }

  /** command: { x, z, jump, jumpHeld, slide } dengan x/z arah dunia sepanjang 0..1 */
  update(dt, command) {
    const v = this.velocity;
    this.previous.copy(this.position);
    this.stun = Math.max(0, this.stun - dt);
    this.safe = Math.max(0, this.safe - dt);
    this.landing = Math.max(0, this.landing - dt);
    this.fury = Math.max(0, this.fury - dt);
    this.flip = Math.max(0, this.flip - dt * 2.6);
    this.jumpBuffer = command.jump ? TUNING.buffer : Math.max(0, this.jumpBuffer - dt);
    this.slideBuffer = command.slide ? 0.22 : Math.max(0, this.slideBuffer - dt);
    this.air = this.grounded ? 0 : this.air + dt;
    const active = this.stun <= 0;
    if (active && Math.hypot(command.x, command.z) > 0.2) this.fresh = Math.max(0, this.fresh - dt);
    this.sonic = Math.max(0, this.sonic - dt); this.sonicWait = Math.max(0, this.sonicWait - dt);
    if (this.cheat?.power) { this.energy = 100; this.tired = false; this.charge(100); }
    this.#dash(dt, command, active);
    if (this.climbing) { this.#climb(dt, command); return; }

    if (this.sliding > 0) {
      this.sliding -= dt;
      const pace = THREE.MathUtils.lerp(this.topSpeed * 0.9, this.topSpeed * TUNING.slideBoost, Math.max(0, this.sliding / TUNING.slideTime));
      const steer = Math.atan2(command.x, command.z);
      if (Math.hypot(command.x, command.z) > 0.2) this.facing = turn(this.facing, steer, dt * 2.2);
      v.x = Math.sin(this.facing) * pace; v.z = Math.cos(this.facing) * pace;
      if (this.sliding <= 0 && !this.#headroom()) this.sliding = 0.05; // masih di bawah palang
      if (this.sliding <= 0) this.#height(false);
    } else {
      const wish = active ? 1 : 0;
      const accel = (this.grounded ? TUNING.groundAccel * (this.cheat?.speed ?? 1) * this.body.accel * (this.quick ? 1.6 : 1) : TUNING.airAccel * this.body.air * (this.body.passive === 'smooth' ? 1.03 : 1)) * (active ? 1 : 0.25) * dt;
      const dx = command.x * this.topSpeed * wish - v.x, dz = command.z * this.topSpeed * wish - v.z;
      const gap = Math.hypot(dx, dz);
      if (gap > 0) { const k = Math.min(1, accel / gap); v.x += dx * k; v.z += dz * k; }
      if (active && Math.hypot(command.x, command.z) > 0.15) this.facing = turn(this.facing, Math.atan2(command.x, command.z), dt * 13);
      if (active && !this.cheat?.fly && this.slideBuffer > 0 && this.grounded && Math.hypot(v.x, v.z) > 2) {
        this.slideBuffer = 0; this.sliding = TUNING.slideTime;
        this.#height(true);
        this.events.push('slide');
      }
    }

    const fly = this.cheat?.fly;
    if (fly) this.#hover(dt, command);
    else if (active && this.jumpBuffer > 0) {
      const first = this.jumps === 0 && (this.grounded || this.air < TUNING.coyote);
      const canStand = this.sliding <= 0 || this.#headroom();
      if (canStand && (first || this.jumps < 2)) {
        if (this.sliding > 0) { this.sliding = 0; this.#height(false); }
        v.y = (first ? TUNING.jump : TUNING.doubleJump) * this.body.jump * (this.body.passive === 'leap' ? 1.02 : 1) * (this.cheat?.jump ? 1.7 : 1);
        this.jumps = first ? 1 : 2;
        if (!first) this.flip = 1;
        this.jumpBuffer = 0; this.grounded = false; this.air = TUNING.coyote;
        if (first) { this.animator.play('jump', 0.06); }
        this.events.push(first ? 'jump' : 'double');
      }
    }
    if (!fly && !command.jumpHeld && v.y > 5 && this.jumps === 1 && active) v.y -= 40 * dt; // ketuk pendek = lompat pendek
    if (!fly) v.y = Math.max(-32, v.y - TUNING.gravity * dt);

    // Ikut bergerak bersama pijakan
    const carry = this.grounded && this.ground?.carry ? this.ground.carry(dt) : null;
    const wanted = { x: v.x * dt + (carry?.x ?? 0), y: v.y * dt + (carry ? Math.max(carry.y, 0) : 0), z: v.z * dt + (carry?.z ?? 0) };
    if (v.y > 0) this.controller.disableSnapToGround(); else this.controller.enableSnapToGround(0.35);
    let moved = this.#sweep(wanted);
    if (this.grounded && this.#stuckOnFloor(wanted, moved)) {
      // Kapsul sedikit tenggelam di lantai: angkat tipis lalu coba lagi, supaya lari tidak tersendat.
      this.position.y += 0.06;
      this.#place();
      moved = this.#sweep(wanted);
    }
    this.position.add(moved);
    this.#place();

    const was = this.grounded, fallSpeed = v.y;
    this.grounded = v.y <= 0 && this.controller.computedGrounded();
    if (v.y > 0 && moved.y < wanted.y * 0.4) v.y = 0; // kepala terbentur
    if (this.grounded) {
      v.y = -0.5; this.jumps = 0;
      const probe = this.physics.ray({ x: this.position.x, y: this.position.y + 0.4, z: this.position.z }, DOWN, 1.1);
      this.ground = probe?.owner ?? null;
      this.ground?.touch?.();
      this.gliding = Boolean(this.ground?.glide);
      if (!was && fallSpeed < -5) {
        this.landing = 0.16;
        // Dash yang ditekan tepat sebelum kaki menyentuh tanah memberi dorongan
        if (active && this.dashPress < (this.body.passive === 'smooth' ? 0.32 : 0.28)) { this.boost = 0.75; this.energy = Math.min(100, this.energy + 18); this.dashPress = 9; this.events.push('landing-dash'); }
        else this.events.push('land');
      }
    } else this.ground = null;
    if (!this.grounded && was && this.jumps === 0) this.air = 0;
    if (active && !fly && this.sliding <= 0) this.#grabWall(wanted, moved);
    // Menabrak tembok menghentikan laju ke arah tembok
    if (!carry) {
      const ratio = Math.hypot(moved.x, moved.z) / Math.max(1e-4, Math.hypot(wanted.x, wanted.z));
      if (ratio < 0.5 && this.sliding <= 0) { v.x *= 0.8; v.z *= 0.8; }
    }

    if (this.safe <= 0 && this.fury <= 0 && !this.cheat?.god) {
      const hazard = this.physics.hazardAt(this.collider.translation(), this.collider.shape);
      if (hazard) this.#knock(hazard.push(this.position));
    }
    this.#animate();
  }

  render(alpha, dt) {
    this.root.position.lerpVectors(this.previous, this.position, alpha);
    this.root.rotation.y = turn(this.root.rotation.y, this.facing, dt * 16);
    this.tilt.rotation.x = this.flip > 0 ? (1 - this.flip) * Math.PI * 2 : THREE.MathUtils.lerp(this.tilt.rotation.x % (Math.PI * 2), 0, Math.min(1, dt * 14));
    this.root.visible = !(this.safe > 0 && this.stun <= 0 && this.blink && Math.floor(this.safe * 14) % 2);
    this.avatar.flap((this.flapTime = (this.flapTime ?? 0) + dt), !this.grounded);
    this.animator.update(dt, Math.hypot(this.velocity.x, this.velocity.z));
  }

  takeEvents() { const e = this.events; this.events = []; return e; }

  /** Terbang: tahan Lompat untuk naik, ketuk Luncur untuk turun, lepas untuk melayang. */
  #hover(dt, command) {
    this.sink = command.slide ? 0.5 : Math.max(0, (this.sink ?? 0) - dt);
    this.velocity.y = command.jumpHeld ? 10 : this.sink > 0 ? -11 : 0;
    this.jumpBuffer = 0; this.jumps = 2;
  }

  #knock(push) {
    this.velocity.set(push.x, push.y, push.z);
    this.stun = 0.55; this.safe = 1.4; this.blink = true;
    this.grounded = false; this.jumps = 1; this.air = 1;
    if (this.sliding > 0 && this.#headroom()) { this.sliding = 0; this.#height(false); }
    this.animator.play('hit', 0.05);
    this.charge(25);
    this.events.push('hit');
  }

  /** Dash memakai tenaga di tanah; melompat saat dash mempertahankan laju tanpa memakai tenaga. */
  #dash(dt, command, active) {
    this.dashPress = command.dashTap ? 0 : this.dashPress + dt;
    this.boost = Math.max(0, this.boost - dt);
    if (this.energy <= 0) this.tired = true;
    if (this.body.passive === 'balanced') this.tired &&= this.energy < 8;
    else if (!command.dash || this.energy > 30) this.tired &&= this.energy < 12;
    const moving = Math.hypot(command.x, command.z) > 0.2;
    const before = this.dashing;
    if (this.grounded) this.dashing = Boolean(command.dash && active && moving && !this.tired && this.energy > 0);
    if (this.body.passive === 'sonic' && this.dashing && !before && this.sonicWait <= 0) { this.sonic = 0.8; this.sonicWait = 7; this.events.push('sonic'); }
    if (this.dashing && this.grounded && this.fury <= 0) this.energy = Math.max(0, this.energy - TUNING.dashDrain * this.body.drain * (this.body.passive === 'endurance' ? 0.92 : 1) * dt);
    else if (!this.dashing) this.energy = Math.min(100, this.energy + TUNING.dashRefill * dt);
  }

  /** Berlari atau melompat ke tembok bertanda panjat membuat pelari menempel. */
  #grabWall(wanted, moved) {
    const length = Math.hypot(wanted.x, wanted.z);
    if (length < 0.02 || Math.hypot(moved.x, moved.z) > length * 0.6) return;
    const hit = this.physics.ray({ x: this.position.x, y: this.position.y + 0.5, z: this.position.z }, { x: wanted.x / length, y: 0, z: wanted.z / length }, 1.1);
    if (!hit?.owner?.climb) return;
    this.climbing = hit.owner; this.facing = hit.owner.yaw; this.velocity.set(0, 0, 0);
    this.grounded = false; this.dashing = false; this.flip = 0; this.jumpBuffer = 0;
    this.events.push('grab');
  }

  #climb(dt, command) {
    const wall = this.climbing;
    this.position.y += TUNING.climb * this.power * dt;
    if (command.jump) { this.position.y += TUNING.climbTap; this.events.push('tap'); }
    this.jumpBuffer = 0;
    this.animator.play('climb', 0.1);
    if (this.position.y >= wall.top + 0.05) {
      this.climbing = null; this.jumps = 1; this.air = 1;
      this.velocity.set(Math.sin(wall.yaw) * 8, 5.5, Math.cos(wall.yaw) * 8);
      this.events.push('double');
    }
    this.#place();
  }

  #sweep(wanted) {
    this.controller.computeColliderMovement(this.collider, wanted, this.physics.R.QueryFilterFlags.EXCLUDE_SENSORS, GROUP.querySolid);
    return this.controller.computedMovement();
  }

  #stuckOnFloor(wanted, moved) {
    const length = Math.hypot(wanted.x, wanted.z);
    if (length < 0.01 || Math.hypot(moved.x, moved.z) > length * 0.3) return false;
    for (let i = 0; i < this.controller.numComputedCollisions(); i++) {
      if (this.controller.computedCollision(i).normal1.y < 0.7) return false; // memang menabrak tembok
    }
    return true;
  }

  #headroom() {
    return !this.physics.ray({ x: this.position.x, y: this.position.y + 0.5, z: this.position.z }, UP, 1.45);
  }

  #height(low) {
    this.half = low ? TUNING.slideHalf : TUNING.standHalf;
    this.collider.setShape(new this.physics.R.Capsule(this.half, TUNING.radius));
    this.#place();
  }

  /** Posisi pelari adalah telapak kaki; collider berpusat di tengah kapsul. */
  #place() {
    this.collider.setTranslation({ x: this.position.x, y: this.position.y + this.half + TUNING.radius, z: this.position.z });
  }

  #animate() {
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.celebrating && this.grounded) this.animator.play('cheer', 0.25);
    else if (this.stun > 0) return;
    else if (this.sliding > 0 || (this.gliding && this.grounded)) this.animator.play('slide', 0.09);
    else if (!this.grounded) { if (this.air > 0.3 || this.jumps === 0 || this.jumps === 2) this.animator.play('air', 0.15); }
    else if (speed > 0.9) this.animator.play('run', 0.1);
    else if (this.landing > 0) this.animator.play('land', 0.06);
    else this.animator.play('idle', 0.2);
  }
}

/** Putar sudut a menuju b paling jauh sebesar step. */
export function turn(a, b, step) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return Math.abs(d) <= step ? b : a + Math.sign(d) * step;
}
