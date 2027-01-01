const TAU = Math.PI * 2;
const PLATFORM = new Set(['mover', 'faller', 'exit']);
export const SKILL = { santai: [0.15, 0.5], biasa: [0.45, 0.8], jago: [0.75, 1] };

/** Otak bot: membaca jalur acuan peta lalu mengirim perintah yang sama seperti pemain. */
export class BotDriver {
  constructor(character, course, skill) {
    Object.assign(this, { character, path: course.path, skill });
    this.lane = (Math.random() - 0.5) * (course.width - 4.5);
    this.delay = Math.random() * (1 - skill) * 0.5;
    this.restart(2);
  }

  restart(index) { this.index = index; this.double = 0; this.stuck = 0; this.lost = false; this.careless = null; }

  /** Setelah jatuh: lanjut dari titik terdekat. */
  relocate() {
    let best = Infinity, index = 0;
    this.path.forEach((n, i) => { const d = n.p.distanceToSquared(this.character.position); if (d < best) { best = d; index = i; } });
    this.restart(Math.min(this.path.length - 1, index + 1));
  }

  update(dt, t) {
    const c = this.character, path = this.path;
    const command = { x: 0, z: 0, jump: false, jumpHeld: true, slide: false, dash: this.sprint, dashTap: false };
    if (c.climbing) { command.jump = Math.random() < dt * (2.5 + this.skill * 4); return command; }
    if (c.energy > 75) this.sprint = true; else if (c.energy < 12) this.sprint = false;
    if (!c.grounded && c.velocity.y < -6) command.dashTap = Math.random() < dt * this.skill * 2;
    if (this.delay > 0) { this.delay -= dt; return command; }
    this.stuck += dt;
    this.lost = this.stuck > 8; // wasit akan memulangkannya ke checkpoint
    this.hopWait = Math.max(0, (this.hopWait ?? 0) - dt);
    if (this.stuck > 4 && c.grounded && !PLATFORM.has(path[this.index].act)) { command.jump = true; if (this.stuck > 6) this.relocate(); }
    if (this.double > 0) { this.double -= dt; if (this.double <= 0) command.jump = true; }

    let node = path[this.index];
    if (!PLATFORM.has(node.act) && this.#reached(node)) {
      if (!this.#safe(node, t)) return command;
      if (node.act === 'jump' || node.act === 'double') command.jump = true;
      if (node.act === 'double') this.double = 0.36;
      if (node.act === 'slide') command.slide = true;
      this.#next();
      node = path[this.index];
    }

    const goal = this.#pick(node);
    const target = node.act === 'mover' ? goal.pose(t + 0.4, node.p.clone()) : goal ? goal.home : this.#offset(node);
    const distance = Math.hypot(target.x - c.position.x, target.z - c.position.z);
    if (PLATFORM.has(node.act)) {
      const here = path[this.index - 1], under = this.#pick(here);
      if (c.grounded) {
        if (distance < 1.5 && Math.abs(c.position.y - target.y) < 1.2) { this.#next(); return command; }
        const reach = c.topSpeed * (node.act === 'exit' ? 0.98 : 0.84);
        const gone = node.act === 'faller' && goal.state === 'fall' && here.act !== 'faller';
        if (distance > reach || gone) {
          if (here.act === 'mover') { const p = under.pose(t, here.p.clone()); if (Math.hypot(p.x - c.position.x, p.z - c.position.z) > 0.5) this.#aim(command, p); }
          else if (!gone) this.#aim(command, target);
          return command;
        }
        command.jump = true;
      } else if (c.velocity.y < 1 && c.jumps < 2 && distance > 2.6) command.jump = true;
    }
    if (node.act === 'spinner' && c.grounded && this.hopWait <= 0) {
      const o = node.ref, x = c.position.x - o.centre.x, z = c.position.z - o.centre.z, angle = Math.atan2(-z, x);
      for (let k = 0; k < o.arms; k++) {
        const arm = (t + 0.26) * o.speed + o.phase + (k / o.arms) * TAU;
        const gap = Math.atan2(Math.sin(arm - angle), Math.cos(arm - angle));
        if (Math.abs(gap) * Math.hypot(x, z) < 1.25) {
          if (Math.random() < this.skill + 0.25) command.jump = true;
          this.hopWait = 0.35;
        }
      }
    }
    if (distance > 0.35) this.#aim(command, target);
    if (c.gauge >= 100 && node.act === 'run' && Math.random() < dt * 0.8) c.useFury();
    return command;
  }

  #next() { this.index = Math.min(this.path.length - 1, this.index + 1); this.stuck = 0; this.careless = null; }

  /** Meja atau ubin yang paling dekat dengan jalur pribadi bot ini. */
  #pick(node) {
    if (node.act !== 'mover' && node.act !== 'faller') return null;
    return node.ref.reduce((a, b) => (Math.abs(b.x - this.lane) < Math.abs(a.x - this.lane) ? b : a));
  }

  /** Geser titik jalan ke jalur pribadi supaya bot tidak bertumpuk. */
  #offset(node) {
    const p = node.p.clone();
    if (PLATFORM.has(node.act) || node.act === 'spinner') return p;
    const side = Math.abs(this.lane) * Math.sign(this.lane);
    p.x += Math.cos(node.yaw) * side; p.z -= Math.sin(node.yaw) * side;
    return p;
  }

  #reached(node) {
    const c = this.character.position, goal = this.#offset(node);
    const dx = c.x - goal.x, dz = c.z - goal.z;
    if (Math.abs(c.y - node.p.y) > 3.5) return false;
    if (Math.hypot(dx, dz) < 1) return true;
    if (node.act === 'spinner') return false;
    const along = dx * Math.sin(node.yaw) + dz * Math.cos(node.yaw), side = Math.abs(dx * Math.cos(node.yaw) - dz * Math.sin(node.yaw));
    return along > -0.9 && along < 6 && side < 3;
  }

  #safe(node, t) {
    if (node.act !== 'pendulum' && node.act !== 'barrel') return true;
    this.careless ??= Math.random() > this.skill + 0.35;
    if (this.careless || this.character.fury > 0.6) return true;
    const space = node.act === 'pendulum' ? 2.1 : 1.8;
    return node.ref.every((o) => Math.abs(o.side(t + 0.25) - this.lane) > space) || this.stuck > 3;
  }

  #aim(command, p) {
    const c = this.character.position, dx = p.x - c.x, dz = p.z - c.z, length = Math.hypot(dx, dz) || 1, pace = Math.min(1, length / 0.8);
    command.x = (dx / length) * pace; command.z = (dz / length) * pace;
  }
}
