/** Menyatukan keyboard, mouse, dan layar sentuh menjadi satu keadaan. */
export class Input {
  constructor(canvas, touch) {
    this.canvas = canvas;
    this.keys = new Set();
    this.stick = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.jumpQueued = false;
    this.slideQueued = false;
    this.furyQueued = false;
    this.dashHeld = false; this.dashQueued = false;
    this.jumpHeld = false;
    this.enabled = false;
    this.onPause = () => {};
    this.#keyboard();
    this.#mouse();
    this.#touch(touch);
  }

  /** Arah gerak relatif kamera: x kanan, y maju. */
  get move() {
    const on = (...codes) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    let x = this.stick.x + on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
    let y = this.stick.y + on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown');
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    return { x, y };
  }

  takeJump() { const q = this.jumpQueued; this.jumpQueued = false; return q; }
  takeSlide() { const q = this.slideQueued; this.slideQueued = false; return q; }
  takeDash() { const q = this.dashQueued; this.dashQueued = false; return q; }
  takeFury() { const q = this.furyQueued; this.furyQueued = false; return q; }
  takeLook() { const l = this.look; this.look = { x: 0, y: 0 }; return l; }

  reset() {
    this.keys.clear();
    this.stick = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.jumpQueued = this.slideQueued = this.furyQueued = this.dashHeld = this.dashQueued = this.jumpHeld = false;
  }

  lockPointer() {
    if (matchMedia('(pointer: fine)').matches && this.canvas.requestPointerLock) {
      try { Promise.resolve(this.canvas.requestPointerLock()).catch(() => {}); } catch { /* sebagian browser menolak; tarik mouse tetap jalan */ }
    }
  }

  releasePointer() { if (document.pointerLockElement) document.exitPointerLock(); }

  #keyboard() {
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) this.onPause(); return; }
      if (!this.enabled) return;
      if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') { this.jumpQueued = true; this.jumpHeld = true; }
      if (e.code.startsWith('Shift')) this.slideQueued = true;
      if (e.code === 'KeyQ') { this.dashHeld = this.dashQueued = true; }
      if (e.code === 'KeyE') this.furyQueued = true;
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space') this.jumpHeld = false;
      if (e.code === 'KeyQ') this.dashHeld = false;
    });
    addEventListener('blur', () => this.reset());
  }

  #mouse() {
    let dragging = false;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled || e.pointerType !== 'mouse') return;
      dragging = true;
      if (document.pointerLockElement === this.canvas) { this.dashHeld = this.dashQueued = true; }
      this.lockPointer();
    });
    addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') { dragging = false; this.dashHeld = this.keys.has('KeyQ'); } });
    addEventListener('mousemove', (e) => {
      if (!this.enabled || !(dragging || document.pointerLockElement === this.canvas)) return;
      this.look.x += e.movementX;
      this.look.y += e.movementY;
    });
  }

  #touch({ stickZone, stickBase, stickKnob, lookZone, jump, slide, fury, dash }) {
    const RADIUS = 46;
    let id = null, ox = 0, oy = 0;
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      this.stick = { x: 0, y: 0 };
      stickKnob.style.transform = '';
      stickBase.classList.remove('active');
    };
    stickZone.addEventListener('pointerdown', (e) => {
      if (id !== null) return;
      e.preventDefault();
      id = e.pointerId; ox = e.clientX; oy = e.clientY;
      stickZone.setPointerCapture(id);
      stickBase.style.left = `${ox}px`; stickBase.style.top = `${oy}px`;
      stickBase.classList.add('active');
    });
    stickZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const length = Math.hypot(dx, dy);
      if (length > RADIUS) { dx *= RADIUS / length; dy *= RADIUS / length; }
      stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      const dead = length < 7;
      this.stick = { x: dead ? 0 : dx / RADIUS, y: dead ? 0 : -dy / RADIUS };
    });
    stickZone.addEventListener('pointerup', end);
    stickZone.addEventListener('pointercancel', end);

    let lookId = null, lx = 0, ly = 0;
    lookZone.addEventListener('pointerdown', (e) => {
      if (lookId !== null) return;
      lookId = e.pointerId; lx = e.clientX; ly = e.clientY;
      lookZone.setPointerCapture(lookId);
    });
    lookZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookId) return;
      this.look.x += (e.clientX - lx) * 2.2; this.look.y += (e.clientY - ly) * 2.2;
      lx = e.clientX; ly = e.clientY;
    });
    for (const type of ['pointerup', 'pointercancel']) {
      lookZone.addEventListener(type, (e) => { if (e.pointerId === lookId) lookId = null; });
    }

    jump.addEventListener('pointerdown', (e) => { e.preventDefault(); this.jumpQueued = true; this.jumpHeld = true; });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) jump.addEventListener(type, () => { this.jumpHeld = false; });
    slide.addEventListener('pointerdown', (e) => { e.preventDefault(); this.slideQueued = true; });
    dash.addEventListener('pointerdown', (e) => { e.preventDefault(); dash.setPointerCapture(e.pointerId); this.dashHeld = this.dashQueued = true; });
    for (const type of ['pointerup', 'pointercancel']) dash.addEventListener(type, () => { this.dashHeld = false; });
    fury.addEventListener('pointerdown', (e) => { e.preventDefault(); this.furyQueued = true; });
  }
}
