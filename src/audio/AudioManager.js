const BASE = new URL('./assets/audio/', document.baseURI).href;
const FILES = ['jump', 'land', 'fall', 'break', 'coin', 'walking'];
const CHORDS = [[196, 246.9, 293.7, 392], [164.8, 207.7, 246.9, 329.6], [220, 261.6, 329.6, 440], [146.8, 220, 293.7, 370]];

/** Efek suara Kenney (CC0) dan musik latar yang disintesis langsung. */
export class AudioManager {
  constructor() { this.buffers = {}; this.muted = false; }

  /** Harus dipanggil dari sentuhan atau klik pertama. */
  async unlock() {
    if (this.context) { this.context.resume(); return; }
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    this.context = new Context();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.7;
    this.master.connect(this.context.destination);
    this.nextNote = 0; this.step = 0;
    this.timer = setInterval(() => this.#music(), 200);
    await Promise.all(FILES.map(async (name) => {
      try {
        const data = await (await fetch(globalThis.RUNIVERSE_URLS?.[`${BASE}${name}.mp3`] ?? `${BASE}${name}.mp3`)).arrayBuffer();
        this.buffers[name] = await this.context.decodeAudioData(data);
      } catch (error) { console.warn(`Suara ${name} tidak dimuat`, error); }
    }));
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.7, this.context.currentTime, 0.05);
  }

  play(name, { volume = 0.6, rate = 1 } = {}) {
    if (!this.buffers[name]) return;
    const source = this.context.createBufferSource(), gain = this.context.createGain();
    source.buffer = this.buffers[name];
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    source.connect(gain).connect(this.master);
    source.start();
  }

  steps(active, rate = 1) {
    if (active && !this.walk && this.buffers.walking) {
      this.walk = this.context.createBufferSource();
      const gain = this.context.createGain();
      gain.gain.value = 0.35;
      this.walk.buffer = this.buffers.walking; this.walk.loop = true;
      this.walk.connect(gain).connect(this.master);
      this.walk.start();
    }
    if (this.walk) { if (active) this.walk.playbackRate.value = rate; else { this.walk.stop(); this.walk = null; } }
  }

  chime(frequency, length = 0.6, volume = 0.25) { if (this.context) this.#tone(frequency, this.context.currentTime, length, volume); }

  #tone(frequency, at, length, volume, type = 'sine') {
    const o = this.context.createOscillator(), g = this.context.createGain();
    o.type = type; o.frequency.value = frequency;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(volume, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(g).connect(this.master);
    o.start(at); o.stop(at + length + 0.05);
  }

  #music() {
    if (this.context.state !== 'running' || document.hidden) return;
    const now = this.context.currentTime;
    if (this.nextNote < now) this.nextNote = now + 0.05;
    while (this.nextNote < now + 0.5) {
      const bar = CHORDS[Math.floor(this.step / 16) % CHORDS.length], beat = this.step % 16;
      if (beat === 0) for (const f of bar.slice(0, 3)) this.#tone(f / 2, this.nextNote, 3.4, 0.045, 'triangle');
      if (beat % 4 === 0) this.#tone(bar[0] / 4, this.nextNote, 0.5, 0.12);
      if ([0, 3, 6, 8, 11, 14].includes(beat)) this.#tone(bar[(beat * 7 + this.step) % 4] * 2, this.nextNote, 0.7, 0.05);
      this.step++; this.nextNote += 0.2;
    }
  }
}
