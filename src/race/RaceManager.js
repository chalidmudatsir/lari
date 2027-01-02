import * as THREE from 'three';
import { Tracker } from '../maps/World.js';
import { BotDriver } from '../ai/BotDriver.js';

const local = new THREE.Vector3();
const CLOSING_TIME = 30;
const remoteTick = (r, time) => { if (r.remote) r.character.clock = time; return r.remote; };

/** Aturan balapan untuk semua pelari: start, peringkat, checkpoint, jatuh, kotak, dan finis. */
export class RaceManager {
  constructor({ events }) {
    Object.assign(this, { world: null, events, state: 'idle', runners: [], time: 0 });
  }

  /** characters[0] adalah pemain. */
  setup(characters, skillRange) {
    const { course, start } = this.world;
    const [low, high] = skillRange;
    this.runners = characters.map((character, i) => {
      const remote = Boolean(character.remote), bot = i > 0 && !remote;
      const skill = bot ? low + ((i - 1) / Math.max(1, characters.length - 2)) * (high - low) : 1;
      const r = { character, name: character.look.name, color: character.look.color, id: character.look.id, mine: i === 0, remote, bot, skill, tracker: new Tracker(course), checkpoint: -1, falls: 0, splits: [], time: null, retired: false };
      if (bot) { r.driver = new BotDriver(character, course, skill); r.pace = 0.86 + skill * 0.13; }
      const lane = character.look.lane ?? i; // sama dengan tempatnya di ruang pertandingan
      r.slot = new THREE.Vector3((lane - 3.5) * 2, 0, start.p.z);
      r.safe = { p: r.slot, yaw: start.yaw };
      character.reset(r.slot, start.yaw);
      return r;
    });
    this.player = this.runners[0]; this.frozen = false; this.apart = false;
    this.time = 0; this.closing = null; this.lastHint = -9; this.placed = [];
    this.world.reset();
    for (const c of course.checkpoints) for (const f of c.flags) f.scale.setScalar(1);
    this.#rank();
    this.state = 'ready';
  }

  begin(count = 3.99) { this.state = 'countdown'; this.count = count; this.shown = 4; }
  stop() { this.state = 'idle'; }

  update(dt, playerCommand) {
    const live = this.state === 'racing' || this.state === 'finished';
    const still = { x: 0, z: 0, jump: false, jumpHeld: true, slide: false, dash: false, dashTap: false };
    for (const r of this.runners) {
      let command = still;
      if (r.bot && this.frozen && r.time === null) command = still;
      else if (live && r.time === null && !r.retired) command = r.bot || r.driver ? r.driver.update(dt, this.world.time) : playerCommand;
      else if (live && r.time !== null && this.time - r.time < r.coast) command = { ...still, x: Math.sin(this.world.course.finish.yaw), z: Math.cos(this.world.course.finish.yaw) };
      if (remoteTick(r, this.time)) { r.character.update(dt); continue; }
      if (r.bot) r.character.power = r.pace * (1 + THREE.MathUtils.clamp((this.player.tracker.progress - r.tracker.progress) * 0.9, -0.07, 0.07));
      r.character.update(dt, command);
    }
    if (live) this.#separate();

    if (this.state === 'countdown') {
      this.count -= dt;
      const n = Math.floor(this.count);
      if (n !== this.shown) {
        this.shown = n;
        if (n > 0) this.events.count(n); else { this.state = 'racing'; this.events.go(); }
      }
    }
    if (!live) return;
    this.time += dt;
    for (const r of this.runners) if (r.time === null && !r.retired) { if (r.remote) this.#follow(r); else this.#referee(r, dt); }
    this.#rank();
    if (this.closing !== null && this.runners.some((r) => r.time === null && !r.retired)) {
      this.closing = Math.max(0, this.closing - dt);
      if (this.closing === 0) for (const r of this.runners) if (r.time === null) { r.retired = true; if (r === this.player) { this.state = 'finished'; this.events.finish(r, this.order); } }
    }
  }

  /** Tandai pelari yang memakai cheat. Saat online ia ditaruh di luar peringkat dan tidak memulai hitungan mundur. */
  flag(r) {
    if (r.cheat) return;
    r.cheat = true; r.character.cheating = true;
    if (this.apart && this.closing !== null && this.placed.every((x) => x.cheat)) this.closing = null;
    this.events.cheat?.(r); this.#rank();
  }

  /** Pindahkan pelari `ahead` meter dari sebuah garis. */
  teleport(r, { p, yaw }, ahead) {
    const at = p.clone().add({ x: Math.sin(yaw) * ahead, y: 0.6, z: Math.cos(yaw) * ahead });
    r.character.spawn(at, yaw); r.tracker.locate(at); r.tracker.update(at);
    return at;
  }

  #follow(r) {
    const c = r.character;
    if (c.cheating) this.flag(r);
    if (c.position.distanceToSquared(r.at ?? c.position) > 100) r.tracker.locate(c.position);
    (r.at ??= new THREE.Vector3()).copy(c.position);
    r.tracker.update(c.position);
  }

  /** Hitungan mundur dimulai pelari pertama yang finis, kecuali ia di luar peringkat. */
  #startClosing(r) { if (this.closing !== null || (this.apart && r.cheat)) return false; this.closing = CLOSING_TIME; return true; }

  /** Kabar finis dari HP lain. */
  finishRemote(id, seconds) {
    const r = this.runners.find((x) => x.id === id && x.remote);
    if (!r || r.time !== null || !['racing', 'finished'].includes(this.state)) return;
    r.time = seconds; r.retired = false; r.gone = false; r.character.root.visible = true; r.tracker.progress = 1; r.coast = 0; r.character.celebrating = true;
    this.placed.push(r); this.placed.sort((a, b) => a.time - b.time);
    if (r.character.cheating) this.flag(r);
    if (this.#startClosing(r)) this.events.closing(r.name, CLOSING_TIME);
    this.#rank();
  }
  /** Pelari lain keluar dari room di tengah balapan. */
  dropRemote(id) { const r = this.runners.find((x) => x.id === id && x.remote); if (r && r.time === null) { r.retired = true; r.character.root.visible = false; r.gone = true; } }
  /** Sambungannya pulih sebelum balapan selesai. */
  returnRemote(id) { const r = this.runners.find((x) => x.id === id && x.remote); if (r?.gone && r.time === null && this.state === 'racing') { r.retired = false; r.character.root.visible = true; r.gone = false; } }

  #referee(r, dt) {
    const c = r.character, course = this.world.course, mine = r === this.player;
    r.tracker.update(c.position);
    c.charge(dt * 2.2);
    if (c.position.y < r.tracker.ground - 10 || r.driver?.lost) { this.#respawn(r); return; }
    for (const box of course.boxes) if (box.tryTake(c.position)) { c.charge(35); if (mine) this.events.box(); }
    const next = course.checkpoints[r.checkpoint + 1];
    if (next && this.#inside(next, c)) {
      r.checkpoint++;
      const side = (this.runners.indexOf(r) - 3.5) * 1.9;
      r.safe = { p: next.p.clone().add({ x: Math.cos(next.yaw) * side, y: 0, z: -Math.sin(next.yaw) * side }), yaw: next.yaw };
      r.splits.push(this.time);
      if (mine) this.events.checkpoint(r.checkpoint + 1, course.checkpoints.length, next);
    }
    if (mine) for (const hint of course.hints) {
      if (!hint.shown && this.time - this.lastHint > 2.2 && hint.p.distanceToSquared(c.position) < 13 ** 2) {
        hint.shown = true; this.lastHint = this.time; this.events.hint(hint.text); break;
      }
    }
    if (r.checkpoint === course.checkpoints.length - 1 && this.#inside(course.finish, c)) {
      r.time = this.time; r.coast = 0.72 - this.placed.length * 0.06; r.tracker.progress = 1;
      this.placed.push(r); this.placed.sort((a, b) => a.time - b.time);
      c.celebrating = true;
      this.events.done?.(r);
      if (this.#startClosing(r) && !mine) this.events.closing(r.name, CLOSING_TIME);
      if (mine) { this.state = 'finished'; this.#rank(); this.events.finish(r, this.order); }
    }
  }

  #respawn(r) {
    r.falls++;
    const p = r.safe.p.clone(); p.y += 0.6;
    r.character.spawn(p, r.safe.yaw);
    r.character.blink = true;
    r.driver?.relocate();
    if (r === this.player) this.events.fall(r);
  }

  #rank() {
    const open = this.runners.filter((r) => r.time === null).sort((a, b) => a.retired - b.retired || b.tracker.progress - a.tracker.progress);
    const all = [...this.placed, ...open];
    this.order = this.apart ? [...all.filter((r) => !r.cheat), ...all.filter((r) => r.cheat)] : all;
  }

  /** Pelari saling dorong ringan, tidak bisa saling tembus. */
  #separate() {
    for (let i = 0; i < this.runners.length; i++) for (let j = i + 1; j < this.runners.length; j++) {
      const a = this.runners[i].character, b = this.runners[j].character;
      const dx = b.position.x - a.position.x, dz = b.position.z - a.position.z, d = Math.hypot(dx, dz);
      if (d >= 0.84 || Math.abs(a.position.y - b.position.y) > 1.4) continue;
      const push = Math.min(0.06, (0.84 - d) * 0.3), x = d > 0.01 ? dx / d : 1, z = d > 0.01 ? dz / d : 0;
      a.nudge(-x * push, -z * push); b.nudge(x * push, z * push);
    }
  }

  /** Sudah melewati garis di titik ini? (selebar jalan, paling jauh 9 m setelahnya) */
  #inside({ p, yaw }, c) {
    local.subVectors(c.position, p).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -yaw);
    return local.z > 0 && local.z < 12 && Math.abs(local.x) < this.world.course.half + 1.5 && Math.abs(local.y) < (c.cheat?.fly ? 90 : 6);
  }
}
