import { $, element, formatTime } from './dom.js';
import { SPEEDS } from '../race/Cheats.js';

/** Layar balapan, cerita, pengaturan, dan pergantian layar. Lobi dan ruang pertandingan ada di Hub.js. */
export class UI {
  constructor(actions, settings) {
    this.screens = ['loading', 'menu', 'home', 'panel', 'room', 'story', 'hud', 'pause', 'cheat', 'result'];
    this.touch = { stickZone: $('stickZone'), stickBase: $('stickBase'), stickKnob: $('stickKnob'), lookZone: $('lookZone'), jump: $('jump'), slide: $('slide'), fury: $('fury'), dash: $('dash') };
    for (const [id, action] of Object.entries({
      enter: 'enter', asAdmin: 'enterAsAdmin', skipStory: 'skip', resume: 'resume', restart: 'race', toRoom: 'leaveRace', again: 'again', resultRoom: 'leaveRace', pauseButton: 'pause', cheatButton: 'cheats', closeCheat: 'resume', google: 'signIn',
    })) $(id).addEventListener('click', () => actions[action]());
    $('cheat').addEventListener('click', (e) => { const key = e.target.closest('[data-cheat]')?.dataset.cheat; if (key) actions.useCheat(key); });
    for (const id of ['install', 'installToo']) $(id).addEventListener('click', actions.install);
    $('openSettings').addEventListener('click', () => this.settings(true));
    $('closeSettings').addEventListener('click', () => this.settings(false));
    this.fill(settings);
    $('quality').addEventListener('change', (e) => actions.setting('quality', e.target.value));
    $('sound').addEventListener('change', (e) => actions.setting('muted', !e.target.checked));
    $('sensitivity').addEventListener('input', (e) => actions.setting('sensitivity', Number(e.target.value)));
  }

  fill(settings) { $('quality').value = settings.quality; $('sound').checked = !settings.muted; $('sensitivity').value = settings.sensitivity; }
  /** Tombol pasang aplikasi dan petunjuknya. */
  installable(on) { $('install').hidden = $('installToo').hidden = !on; }
  installHelp(text) { this.settings(true); $('installNote').hidden = false; $('installNote').textContent = text; }
  settings(open) { if (!open) $('installNote').hidden = true; $('settings').hidden = !open; if (open) $('closeSettings').focus({ preventScroll: true }); }

  show(name) {
    for (const s of this.screens) $(s).hidden = s !== name && !(s === 'hud' && name === 'pause');
    if (name !== 'menu' && name !== 'home') this.settings(false);
    const title = name === 'loading' || name === 'menu';
    $('splash').classList.toggle('off', !title);
    this.paint(title ? '#3d1b8a' : ['home', 'panel', 'room'].includes(name) ? '#4aa8f2' : this.sky);
  }

  /** Warna di luar gambar: bilah peramban dan sisa layar saat HP diputar ikut warna langit. */
  paint(color) {
    document.body.style.backgroundColor = color;
    document.querySelector('meta[name=theme-color]').content = color;
  }

  /** Tombol Google di layar judul. */
  google({ show, name, busy, owner = false, error = '' }) {
    $('asAdmin').hidden = !owner || !name;
    $('google').hidden = !show || Boolean(name); $('google').disabled = busy; $('hello').hidden = !name && !error; $('hello').textContent = error || (name ? `Halo, ${name}!` : '');
    $('enter').textContent = show && !name ? 'Main sebagai tamu' : owner && name ? 'Masuk sebagai pemain' : 'Masuk lobi'; $('enter').classList.toggle('primary', !show || (Boolean(name) && !owner));
  }

  progress(value) { $('loadBar').style.width = `${Math.round(value * 100)}%`; }

  /** Cerita pembuka diketik huruf demi huruf; selesai atau dilewati, pintunya terbuka. */
  story(map) {
    clearInterval(this.typing);
    $('story').classList.remove('open');
    $('storyTitle').textContent = map.name;
    const text = map.story.join('\n');
    let n = 0;
    $('storyText').textContent = '';
    return new Promise((resolve) => {
      this.endStory = () => { clearInterval(this.typing); this.endStory = null; resolve(); };
      this.typing = setInterval(() => {
        $('storyText').textContent = text.slice(0, (n += 2));
        if (n > text.length + 30) this.endStory();
      }, 40);
    });
  }

  openDoors() { $('hud').hidden = false; $('story').classList.add('open'); setTimeout(() => { if ($('story').classList.contains('open')) $('story').hidden = true; }, 950); }

  /** Tombol jeda dan hasil menyesuaikan jenis balapan. */
  raceKind(kind) {
    const online = kind === 'online', room = kind === 'custom' || online, ranked = kind === 'ranked';
    $('restart').hidden = ranked || online; $('again').hidden = online; $('resultRoom').classList.toggle('primary', online); $('toRoom').textContent = $('resultRoom').textContent = room ? 'Ke room' : 'Ke lobi';
    $('pauseNote').textContent = ranked ? 'Keluar sekarang dihitung finis terakhir dan mengurangi poin.' : online ? 'Balapan online tetap berjalan selama menu ini terbuka.' : ''; $('pauseNote').hidden = !ranked && !online;
  }

  /** Pintu cerita menutup layar selagi arena dipasang. */
  storyWait(text) { clearInterval(this.typing); $('story').classList.remove('open'); $('storyTitle').textContent = text; $('storyText').textContent = ''; this.show('story'); }

  raceStart(runners) {
    $('place').lastElementChild.textContent = `/${runners.length}`;
    $('rail').replaceChildren(...runners.map((r) => element('i', { className: r.mine ? 'me' : '', color: r.color, text: r.name[0] })));
    this.rows = new Map(runners.map((r) => [r, element('li', { className: r.mine ? 'me' : '' }, element('i', { color: r.color }), element('span', { text: r.name }))]));
    $('order').replaceChildren(...this.rows.values());
    this.lastOrder = '';
  }

  race(race) {
    const now = performance.now();
    $('timer').textContent = formatTime(race.time);
    const c = race.player.character;
    $('fury').style.setProperty('--g', `${c.fury > 0 ? c.fury * 25 : c.gauge}%`);
    $('dash').style.setProperty('--g', `${c.energy}%`);
    $('dash').classList.toggle('tired', c.tired);
    $('energy').firstElementChild.style.width = `${c.energy}%`;
    $('fury').classList.toggle('full', c.gauge >= 100);
    $('speed').classList.toggle('on', c.fury > 0);
    if (now - (this.slowTick ?? 0) < 120) return;
    this.slowTick = now;
    $('place').firstElementChild.textContent = race.order.indexOf(race.player) + 1;
    [...$('rail').children].forEach((dot, i) => { dot.style.left = `${race.runners[i].tracker.progress * 100}%`; });
    const key = race.order.map((r) => race.runners.indexOf(r)).join();
    if (key !== this.lastOrder) { this.lastOrder = key; $('order').append(...race.order.map((r) => this.rows.get(r))); }
    $('closing').hidden = race.closing === null;
    if (race.closing !== null) $('closing').textContent = Math.ceil(race.closing);
  }

  /** Panel cheat admin. `state` kosong berarti tombolnya disembunyikan. */
  cheats(on, used) { $('cheatButton').hidden = !on; $('cheatButton').classList.toggle('used', used); }
  cheatPanel(state, note) {
    const item = (key, text, on) => { const b = element('button', { text }); b.dataset.cheat = key; if (on !== undefined) b.setAttribute('aria-pressed', Boolean(on)); return b; };
    $('cheatSpeed').replaceChildren(...SPEEDS.map((n) => item(`speed:${n}`, `${String(n).replace('.', ',')}x`, state.speed === n)));
    $('cheatSwitch').replaceChildren(item('fly', 'Terbang', state.fly), item('jump', 'Lompat tinggi', state.jump), item('god', 'Kebal', state.god), item('power', 'Fury penuh', state.power), item('freeze', 'Bekukan bot', state.freeze));
    $('cheatJump').replaceChildren(item('go:next', 'Checkpoint berikutnya'), item('go:near', 'Dekat finis'), item('go:win', 'Finis sekarang'));
    $('cheatNote').textContent = note;
  }

  flash(text, tone = '') {
    const el = $('flash');
    el.textContent = text;
    el.className = tone;
    void el.offsetWidth; // mulai ulang animasi
    el.classList.add('pop');
  }

  hint(text) {
    $('hint').textContent = text;
    $('hint').classList.add('on');
    clearTimeout(this.hintTimer);
    this.hintTimer = setTimeout(() => $('hint').classList.remove('on'), 3200);
  }

  clearMessages() { $('flash').className = ''; $('flash').textContent = ''; $('hint').classList.remove('on'); $('speed').classList.remove('on'); }

  fade() { const el = $('fade'); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }

  /** Dipanggil berulang selama pelari lain masih di lintasan. */
  ranking(race, note) {
    const mine = race.order.indexOf(race.player) + 1;
    $('resultTitle').textContent = race.player.retired ? 'Waktu habis' : race.runners.length === 1 ? 'Selesai!' : mine === 1 ? 'Juara satu!' : `Peringkat ${mine}`;
    $('ranking').replaceChildren(...race.order.map((r, i) => element('li', { className: r.mine ? 'me' : '' },
      element('span', { text: i + 1 }), element('i', { color: r.color }), element('span', { text: r.name }),
      element('span', { text: r.time !== null ? formatTime(r.time) : r.retired ? 'Tidak finis' : `Berlari ${Math.round(r.tracker.progress * 100)}%` }))));
    $('resultNote').textContent = note;
  }
}
