import * as THREE from 'three';
import { Avatar } from '../character/Avatar.js';
import { turn } from '../character/Character.js';

const MOVES = ['idle', 'run', 'jump', 'air', 'slide', 'climb', 'hit', 'cheer', 'land'];
const DELAY = 0.24; // tampil sedikit di belakang supaya gerakannya mulus walau kiriman tidak rata

/** Posisi pelari sebagai teks pendek: waktu, x, y, z, arah, gerakan, tanda. */
export function encode(c, time) {
  const flags = (c.dashing ? 1 : 0) | (c.fury > 0 ? 2 : 0) | (c.grounded ? 4 : 0) | (c.safe > 0 && c.blink ? 8 : 0) | (c.cheating ? 16 : 0);
  return [time * 1000, c.position.x * 100, c.position.y * 100, c.position.z * 100, c.facing * 100, Math.max(0, MOVES.indexOf(c.animator.state ?? c.animator.name ?? 'idle')), flags].map(Math.round).join(',');
}

/** Pelari yang dikendalikan HP lain: tanpa fisika, hanya mengikuti kiriman posisinya. */
export class RemoteCharacter {
  constructor(assets, scene, look) {
    this.look = look; this.remote = true;
    this.avatar = new Avatar(assets, scene, look);
    this.root = this.avatar.root; this.animator = this.avatar.animator;
    this.position = new THREE.Vector3(); this.previous = new THREE.Vector3(); this.velocity = new THREE.Vector3();
    this.events = []; this.samples = []; this.clock = -9; this.facing = 0;
    Object.assign(this, { grounded: true, dashing: false, fury: 0, sliding: 0, stun: 0, gauge: 0, energy: 100, power: 1, celebrating: false, last: 0 });
  }

  receive(text) {
    const [t, x, y, z, yaw, move, flags] = String(text).split(',').map(Number), list = this.samples;
    if (![t, x, y, z, yaw, move, flags].every(Number.isFinite)) return;
    if (flags & 16) this.cheating = true;
    const s = { t: t / 1000, p: new THREE.Vector3(x / 100, y / 100, z / 100), yaw: yaw / 100, move: MOVES[move] ?? 'run', flags };
    if (list.length && s.t <= list.at(-1).t) return;
    list.push(s); if (list.length > 12) list.shift();
    this.last = performance.now();
  }

  reset(point, yaw) { this.position.copy(point); this.previous.copy(point); this.velocity.set(0, 0, 0); this.facing = yaw; this.samples = []; this.root.rotation.y = yaw; this.animator.play('idle', 0); this.last = performance.now(); }
  spawn(point, yaw) { this.reset(point, yaw); }
  nudge() {} charge() {} useFury() { return false; }

  update(dt) {
    this.previous.copy(this.position);
    const list = this.samples, at = this.clock - DELAY;
    if (!list.length) return;
    let i = list.findIndex((s) => s.t > at);
    const b = i < 0 ? list.at(-1) : list[i], a = i > 0 ? list[i - 1] : i < 0 ? list.at(-2) ?? b : b;
    const span = b.t - a.t, k = span > 0 ? Math.min((at - a.t) / span, 1 + 0.25 / span) : 1; // boleh menebak maju paling lama 0,25 detik
    if (a.p.distanceToSquared(b.p) > 100) { this.position.copy(k < 1 ? a.p : b.p); this.previous.copy(this.position); } // dikembalikan ke checkpoint
    else this.position.lerpVectors(a.p, b.p, Math.max(0, k));
    if (span > 0) this.velocity.subVectors(b.p, a.p).divideScalar(span);
    this.facing = turn(a.yaw, b.yaw, Math.abs(Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))) * Math.min(1, Math.max(0, k)));
    const now = k > 0.5 ? b : a;
    this.grounded = Boolean(now.flags & 4); this.dashing = Boolean(now.flags & 1); this.blink = Boolean(now.flags & 8); this.sliding = now.move === 'slide' ? 1 : 0;
    const fury = now.flags & 2 ? 1 : 0;
    if (fury && !this.fury) this.events.push('fury');
    if (now.move !== this.move) { if (now.move === 'jump') this.events.push('jump'); if (now.move === 'hit') this.events.push('hit'); this.move = now.move; this.animator.play(now.move, 0.1); }
    this.fury = fury;
  }

  render(alpha, dt) {
    this.root.position.lerpVectors(this.previous, this.position, alpha);
    this.root.rotation.y = turn(this.root.rotation.y, this.facing, dt * 16);
    this.root.visible = !(this.blink && Math.floor(performance.now() / 70) % 2);
    this.avatar.flap((this.flapTime = (this.flapTime ?? 0) + dt), !this.grounded);
    this.animator.update(dt, Math.hypot(this.velocity.x, this.velocity.z));
  }

  takeEvents() { const e = this.events; this.events = []; return e; }
  dispose() { this.avatar.dispose(); }
}
