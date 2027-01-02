import * as THREE from 'three';
import { Engine } from './engine/Engine.js';
import { Input } from './engine/Input.js';
import { ParticlePool } from './engine/ParticlePool.js';
import { Physics } from './physics/Physics.js';
import { AssetManager } from './assets/AssetManager.js';
import { World } from './maps/World.js';
import { MAPS, mapById } from './maps/index.js';
import { Character } from './character/Character.js';
import { BASIC_HEROES, BOTS, HEROES, heroById, pickBot, shopHeroes } from './character/roster.js';
import { COSTUMES, physique } from './character/growth.js';
import { ITEMS, itemById, NAME_CARD } from './character/Wardrobe.js';
import { FollowCamera } from './camera/FollowCamera.js';
import { Lobby } from './lobby/Lobby.js';
import { Plaza, PLAZA_HEIGHT, PLAZA_LOOK } from './lobby/Plaza.js';
import { Snapshots } from './lobby/Snapshots.js';
import { RaceManager } from './race/RaceManager.js';
import { SKILL } from './ai/BotDriver.js';
import { AudioManager } from './audio/AudioManager.js';
import { Storage } from './backend/Storage.js';
import { Cheats } from './race/Cheats.js';
import { Content, MAX_BOTS, MIN_BOTS } from './backend/Content.js';
import { Online } from './net/Online.js';
import { Room } from './net/Room.js';
import { RemoteCharacter, encode } from './net/RemoteCharacter.js';
import { UI } from './ui/UI.js';
import { Hub } from './ui/Hub.js';
import { formatTime } from './ui/dom.js';
import { levelOf } from './progress/Quests.js';
import { CALENDAR, EVENT, EXCHANGE, board, featured, reward, seasonName, tier, TIERS } from './progress/Live.js';

const canvas = document.getElementById('view'), sheet = document.getElementById('sheet');
const LANES = [3, 4, 2, 5, 1, 6, 0, 7]; // pemain di tengah, bot mengisi ke samping
const picture = (path) => { const url = new URL(`assets/${path}`, document.baseURI).href; return globalThis.RUNIVERSE_URLS?.[url] ?? url; };
const DRAFT = 'x-draft'; // barang contoh di panel admin, tidak pernah disimpan
const COLORS = ['#58b7ff', '#ff6fa5', '#7ddc6f', '#b98cff', '#ff9a4d', '#4fe0d0', '#f4e45c', '#ff7a7a'];
/** Kode room dari tautan undangan (?room=ABCD). */
let invite = new URLSearchParams(location.search).get('room')?.toUpperCase().match(/^[A-Z]{4}$/)?.[0] ?? null;
const mapPhoto = (map) => picture(`maps/${map.id}.jpg`);

async function boot() {
  const content = new Content(); // dipasang lebih dulu: daftar barang dipakai saat membaca simpanan
  const storage = new Storage(), { settings } = storage;
  const online = new Online();
  let net = null; // room online yang sedang dimasuki
  await storage.verify(!online.configured);
  const audio = new AudioManager();
  audio.setMuted(settings.muted);
  let game = null;
  const call = (name) => (...args) => game?.[name](...args);
  const act = (...names) => Object.fromEntries(names.map((name) => [name, call(name)]));
  const ui = new UI({
    ...act('home', 'enter', 'enterAsAdmin', 'cheats', 'useCheat', 'signIn', 'leaveRace', 'again', 'race', 'pause', 'resume'), skip: () => ui.endStory?.(),
    setting: (name, value) => { storage.setSetting(name, value); game?.apply(name, value); },
  }, settings);
  const hub = new Hub({ ...act('home', 'open', 'back', 'tab', 'pick', 'buy', 'wear', 'hero', 'focusHero', 'pickHero', 'showHero', 'buyHero', 'upgrade', 'costume', 'enterAdmin', 'claim', 'draft', 'enterRoom', 'seat', 'ready', 'emote', 'copyCode', 'restore', 'wipe', 'queue', 'slide', 'turn', 'claimEvent', 'claimCalendar', 'readMail', 'exchange', 'copyCard', 'addFriend', 'dropFriend', 'chase', 'signIn', 'signOut', 'keep', 'hostRoom', 'joinRoom', 'refreshRooms', 'share', 'privacy', 'cheat', 'person', 'giftSign', 'gift', 'block', 'unrank', 'announce', 'configure', 'dissolve', 'adminLoad', 'copyRules', 'recheck', 'rename', 'cardShop', 'buyCard', 'switchRole', 'savePerson', 'setTier', 'setMod', 'banDays', 'ban', 'unban', 'edit', 'setLabel', 'saveEdit', 'resetEdit', 'toggleSale', 'newBase', 'newTone', 'saveNew', 'addBot', 'removeBot', 'botHero'), settings: () => ui.settings(true), map: (step) => game?.map(Number(step)) });
  ui.show('loading');

  const engine = new Engine(canvas);
  const assets = new AssetManager();
  let map = mapById(settings.map), world = null, physics = null;
  await Promise.all([
    Physics.ready(),
    assets.loadAll(['moves', 'dust', 'grass', ...BASIC_HEROES.map((h) => h.id), ...(heroById(settings.hero).premium ? [settings.hero] : []), ...map.assets], (p) => ui.progress(p)),
    Promise.all([document.fonts?.load('italic 800 40px Kanit'), document.fonts?.load('700 20px Kanit')]).catch(() => {}),
  ]);

  const particles = new ParticlePool(assets, engine.scene, 110);
  const ear = new THREE.Vector3();
  const near = (p, reach = 26) => ear.distanceTo(p) < reach;
  const camera = new FollowCamera(engine.camera, null);
  const input = new Input(canvas, ui.touch);
  const lobby = new Lobby(engine.scene, assets);
  const plaza = new Plaza(engine.scene, assets);
  const photos = new Snapshots(engine.renderer, assets);
  plaza.light(engine.renderer);

  /** Setiap arena punya dunia fisika sendiri; arena lama dibuang sebelum yang baru dipasang. */
  const openMap = async (next) => {
    await assets.loadAll(next.assets);
    world?.dispose();
    map = next;
    ui.sky = `#${next.sky.top.toString(16).padStart(6, '0')}`;
    physics = new Physics();
    world = new World({
      scene: engine.scene, physics, assets, map,
      emit: (type, position) => {
        if (!near(position)) return;
        if (type === 'crack') { audio.play('break', { volume: 0.4 }); particles.burst(position, 8, { size: 1.6 }); }
        if (type === 'box') particles.burst(position, 9, { lift: 4, size: 1.3 });
      },
    });
    camera.physics = physics;
    race.world = world;
    engine.setSun(world.environment.sun);
    world.environment.light(engine.renderer);
    engine.fx.look(map);
    const open = plaza.group.visible;
    plaza.group.visible = false;
    lobby.setPreview(engine.renderer, engine.scene, world);
    plaza.group.visible = open;
  };

  const race = new RaceManager({
    events: {
      count: (n) => { ui.flash(String(n), 'gold'); audio.chime(440, 0.35, 0.3); },
      go: () => { input.enabled = true; ui.flash('Mulai!', 'gold'); audio.chime(880, 0.9, 0.35); },
      hint: (text) => ui.hint(text),
      cheat: (r) => { if (r.mine) ui.cheats(true, true); else ui.flash(`${r.character.look.badge === 'gm' ? 'GM ' : ''}${r.name} memakai cheat`, 'small'); },
      box: () => { game.boxes++; audio.play('coin', { volume: 0.6, rate: 1.2 }); },
      closing: (name, seconds) => ui.flash(`${name} finis! Sisa ${seconds} detik`, 'small'),
      done: (r) => { if (game.mode === 'online' && (r.mine || r.bot)) net?.finish(r.id, r.time); },
      fall: (r) => { camera.snap(r.character.position, r.safe.yaw); ui.fade(); ui.flash('Jatuh!', 'small'); audio.play('fall'); },
      checkpoint: (n, of, at) => {
        ui.flash(`Checkpoint ${n}/${of}`, 'small gold'); audio.play('coin', { volume: 0.8 });
        for (const flag of at.flags) { flag.scale.setScalar(1.25); particles.burst(flag.position, 8, { lift: 7, size: 1.4 }); }
      },
      finish: (r, order) => {
        input.enabled = false; input.reset(); input.releasePointer();
        const place = order.indexOf(r) + 1;
        ui.flash(r.retired ? 'Waktu habis!' : place === 1 && order.length > 1 ? 'Juara!' : 'Finis!', 'gold');
        if (!r.retired) {
          [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => audio.chime(f, 0.9, 0.3), i * 130));
          particles.burst(r.character.position, 24, { lift: 9, speed: 6, size: 1.6 });
        }
        // Online: beri waktu sebentar supaya kabar finis pemain lain yang hampir bersamaan ikut dihitung
        if (game.mode === 'online') { const { token } = game; setTimeout(() => { if (game.token === token) game._reward(r); }, 900); } else game._reward(r);
        game.resultAt = clock + 1.9;
      },
    },
  });

  const cheats = new Cheats(race);
  await openMap(map);
  let clock = 0, characters = [], resultTick = 0;
  /** Foto pelari premium sudah disiapkan sebagai gambar, jadi modelnya tidak perlu diunduh hanya untuk daftar. */
  const portrait = (id) => (heroById(id).premium ? picture(`portrait/${id}.webp`) : photos.hero(id));
  const myBadge = () => (storage.account ? online.badge(storage.account) : storage.admin ? 'gm' : '');
  const playerLook = (id = settings.hero) => { const h = heroById(id), growth = storage.growth(h.id); return { costume: growth.costume, traits: physique(h, growth, { upgrades: game?.mode !== 'ranked' }), lane: LANES[0], name: settings.name, badge: myBadge(), hero: h.id, bot: false, color: '#ffc94d', tint: null, worn: h.premium && storage.wardrobe.worn.head === 'goggles' ? { ...storage.wardrobe.worn, head: undefined } : storage.wardrobe.worn }; /* pelari premium punya penutup kepala sendiri */ };
  // ---- online ----
  const parse = (text) => { try { return JSON.parse(text) ?? {}; } catch { return {}; } };
  const wornOf = (worn) => Object.fromEntries(Object.entries(worn ?? {}).filter(([slot, id]) => itemById(id)?.slot === slot));
  /** Penampilan yang dikirim ke room. */
  const netLook = () => { const l = playerLook(); return { n: settings.name, h: l.hero, c: l.costume, v: storage.level.level, w: JSON.stringify(wornOf(l.worn)), a: online.admin }; };
  const netRoster = (only) => {
    const list = [...net.players].filter(([id]) => !only || only.includes(id)), taken = list.map(([, p]) => p.l);
    const players = list.map(([id, p]) => (id === net.me ? { ...playerLook(), id, lane: p.l, host: id === net.meta.host }
      : { id, lane: p.l, name: String(p.n), hero: heroById(p.h).id, costume: COSTUMES[p.c] ? p.c : 0, worn: wornOf(parse(p.w)), color: COLORS[p.l], tint: null, bot: false, remote: true, host: id === net.meta.host, badge: p.a ? 'gm' : online.badge(id) }));
    const bots = net.bots.filter((b) => !taken.includes(b.lane)).map((b) => ({ id: `bot${b.lane}`, lane: b.lane, name: String(b.name).slice(0, 12), hero: BASIC_HEROES.find((h) => h.id === b.hero)?.id ?? 'fumi', color: COLORS[b.lane], tint: b.tint ? '#b9c4ff' : null, worn: wornOf(b.worn), bot: true, remote: !net.host }));
    return [...players.sort((a, b) => (b.id === net.me) - (a.id === net.me)), ...bots];
  };
  const loadHeroes = (roster) => assets.loadAll([...new Set(roster.map((l) => l.hero).filter((id) => heroById(id).premium))]);

  /** Dipanggil tiap kali status login berubah. */
  const onUser = async (user) => {
    const greet = (extra = {}) => ui.google({ show: online.configured && !online.failed, name: storage.account ? settings.name : '', owner: online.owner, ...extra });
    if (!user) { if (storage.account) { await game.quit(); storage.detach(); game._reloaded(); } greet(); game._refresh(); return; }
    if (storage.account === user.uid) { greet(); return; }
    greet({ busy: true });
    let cloud = null;
    try { cloud = await online.load(); } catch (error) { console.warn(error); greet({ error: 'Akun belum bisa dihubungi. Periksa internet lalu coba lagi.' }); return; }
    const saved = storage.newest(user.uid, cloud), guest = storage.guest;
    const enter = (fromGuest) => {
      storage.attach(user.uid, saved, { admin: online.admin, name: user.displayName, fromGuest });
      if (online.gift) game._gift(online.gift); // sebelum poin dikirim, supaya perubahan dari admin tidak tertimpa
      storage.onSave = (data) => { online.save(data); game._postMe(); };
      online.save(storage.data); online.watchGift?.(); game._post(); game._postMe(); game._reloaded(); greet(); game._refresh();
      if (online.owner && game.place !== 'menu') game.askRole();
      online.readBoard().then((fresh) => { if (fresh) game._refresh(); }).catch((e) => console.warn(e));
    };
    if (saved && guest) { game.choice = { enter, account: saved, guest }; game.open('choose'); } else enter(false);
  };

  const clearRace = () => { race.stop(); for (const c of characters) c.dispose(); characters = []; };

  game = {
    place: 'menu', mode: 'custom', slideAt: 0, roster: [], readyLanes: new Set(), timers: [],

    /** Hadiah setelah finis, dihitung dari urutan terakhir. */
    _reward(r) {
      if (r.cheat) { this.scored = true; this.note = 'Cheat dipakai, jadi balapan ini tidak dihitung: tidak ada poin, rekor, koin, atau XP.'; if (this.resultAt && clock > this.resultAt) ui.ranking(race, this.note); return; }
      const order = race.order, place = order.indexOf(r) + 1;
      const won = storage.finishRace({ map: map.id, place, runners: order.filter((x) => !x.gone && !(race.apart && x.cheat)).length, time: r.time, falls: r.falls, boxes: this.boxes, double: featured(MAPS) === map || Boolean(online.config.double), ranked: this.mode === 'ranked' });
      this.scored = true;
      if (won.points !== null) this._post();
      const rival = this.target, beat = rival && !r.retired && r.time < rival.time;
      this.note = [won.points !== null && `${won.points >= 0 ? '+' : ''}${won.points} poin peringkat (${storage.ranked.points}).`, rival && (beat ? `Kamu mengalahkan waktu ${rival.name}!` : `Waktu ${rival.name} ${formatTime(rival.time)} belum terkejar.`), `+${won.coins} koin, +${won.xp} XP.`, won.level && `Naik ke level ${won.level}! Bonus ${won.bonus} koin dan ${won.gems} permata.`, won.record && 'Rekor waktu baru!', ...won.news].filter(Boolean).join(' ');
      if (this.resultAt && clock > this.resultAt) ui.ranking(race, this.note);
    },

    menu() { this._leave(); this.place = 'menu'; this._plaza(); ui.show('menu'); },

    /** Lobi utama pemain. */
    home() {
      audio.unlock();
      if (online.banned && storage.account) { this._banned(); return; }
      this._leave();
      if (net) this.quit();
      this.place = 'home'; this.from = 'home'; if (this.mode === 'online') this.mode = 'custom';
      this._plaza();
      if (storage.account) online.readBoard().then((fresh) => { if (fresh && this.place === 'home') this._refresh(); }).catch((e) => console.warn(e));
      plaza.face(false);
      const hero = heroById(settings.hero), heroPhoto = portrait, points = storage.ranked.points, { daily } = storage.quests;
      hub.home({ admin: storage.admin, rank: myBadge(), name: settings.name, photo: heroPhoto(hero.id), level: storage.level, purse: storage, quests: daily, board: this._board(), ranked: { points, tier: tier(points).name }, heroPhoto, badges: this._badges() });
      this.slides = [
        { tag: 'EVENT', title: EVENT.name, text: `${Math.min(storage.event.count, 80)}/80 kotak bintang`, tone: 'night', go: () => this.open('event') },
        { tag: 'HARI INI', title: featured(MAPS).name, text: 'Koin dobel. Ketuk untuk lari!', tone: 'sun', go: () => this.queue('featured') },
        { tag: 'MUSIM', title: seasonName(), text: `${tier(points).name}, ${points} poin`, tone: 'sea', go: () => this.open('records') },
      ];
      if (online.config.double) this.slides[1] = { tag: 'KOIN DOBEL', title: 'Semua arena', text: 'Selama promo berlangsung', tone: 'sun', go: () => this.queue('casual') };
      if (online.config.info) this.slides.unshift({ tag: 'INFO', title: 'Pengumuman', text: online.config.info, tone: 'sea', go: () => this.open('news') });
      if (this.giftText) this.slides.unshift({ tag: 'ADMIN', title: 'Dari admin', text: this.giftText, tone: 'night', go: () => this.open('news') });
      if (this.slideAt >= this.slides.length) this.slideAt = 0;
      hub.slide(this.slides, this.slideAt); this.slideClock = clock;
      ui.show('home');
      if (invite && online.configured) { if (storage.account) this.joinRoom(invite); else if (!this.invited) { this.invited = true; this.open('match'); this.netNote = `Masuk dengan Google untuk bergabung ke room ${invite}.`; this._panel(); } }
    },

    // ---- akun Google dan main online ----
    async signIn() {
      if (online.user && !storage.account) { onUser(online.user); return; }
      const error = await online.signIn();
      if (!error) return;
      this.netNote = this.accountNote = error;
      ui.google({ show: true, name: '', error });
      if (this.place === 'panel') this._panel();
    },
    /** Dari layar judul. Pemilik gim memilih: sebagai pemain biasa atau sebagai admin. */
    enter() { if (online.owner) this._role('player'); this.home(); this._invited(); },
    enterAsAdmin() { this._role('admin'); this.home(); this._invited(); },
    _invited() { if (invite && storage.account) this._refresh(); },
    _role(role) { online.setRole(role); const last = storage.account ? storage.setAdmin(role === 'admin') : '';
      plaza.dress(playerLook(), false);
      // karakter yang terakhir dipakai sebagai admin dipasang lagi setelah modelnya terunduh
      if (last) assets.loadAll([last]).then(() => { if (!storage.admin || !['home', 'panel'].includes(this.place)) return; storage.setSetting('hero', last); plaza.dress(playerLook(), false); this._refresh(); }).catch((e) => console.warn(e));
    },
    switchRole(role) { if (!online.owner || this.busy) return; this._role(role); this._cheer(); this.home(); },
    askRole() { if (this.busy) return; this.open('role'); },
    async signOut() { await this.quit(); await online.signOut(); },
    /** Data mana yang dipakai setelah login: 'account' atau 'guest'. */
    keep(which) { const { choice } = this, invited = invite; this.choice = null; choice?.enter(which === 'guest'); if (!invited) this.home(); },
    _refresh() {
      if (this.busy) return; // sedang masuk room atau memuat arena: jangan ganti layar
      if (invite && storage.account && (this.place === 'home' || this.place === 'panel')) { this.open('match'); this.joinRoom(invite); return; }
      if (this.place === 'home') this.home(); else if (this.place === 'panel') this._panel();
    },
    _postMe() { if (storage.account) online.postMe({ name: settings.name, hero: heroById(settings.hero).id, level: storage.level.level, points: storage.ranked.points, coins: storage.coins, gems: storage.gems }); },
    /** Pengumuman atau pengaturan dari admin berubah. */
    _config() { document.querySelector('.custom small').textContent = online.packed || !online.configured || ['missing', 'locked'].includes(online.state) ? 'Room lawan bot' : 'Online dengan teman'; if (this.place === 'home' || (this.place === 'panel' && this.kind !== 'admin')) this._refresh(); if (net && !this.busy && online.barred) this._evict(); },
    /** Hadiah atau blokir dari admin. */
    _gift(gift) {
      if (online.banned) { if (this.place !== 'menu') this._banned(); return; }
      if (this.kind === 'banned' && this.place === 'panel') this._panel(); // ban baru saja dibuka
      const text = storage.receive(gift);
      if (text) { this.gifts = [text, ...(this.gifts ?? [])].slice(0, 4); this.giftText = text; this.slideAt = 0; if (this.place === 'home' || this.place === 'panel') { this._cheer(); this._refresh(); } }
      if (net && !this.busy && online.barred) this._evict();
    },
    /** Selama akun ini diban, satu-satunya pilihan adalah keluar dari akun. */
    async _banned() { if (this.kind === 'banned' && this.place === 'panel') return; if (net) await this.quit(); this._leave(); this._outside(); this.place = 'home'; this.busy = false; this.readyLanes.clear(); this._show('banned'); },
    async _evict() { await this.quit(); this.home(); this.open('match'); this.netNote = online.barred; this._panel(); },

    // ---- panel admin ----
    async copyRules() {
      if (!this.rules) { this.adminNote = 'Aturan belum termuat. Ketuk sekali lagi.'; this.adminLoad(); this._panel(); return; }
      try { await navigator.clipboard.writeText(this.rules); this.adminNote = 'Aturan tersalin. Tempel di tab Rules, lalu tekan Publish.'; } catch { this.rulesShown = true; this.adminNote = 'Salin semua teks di kotak paling bawah.'; }
      this._panel();
    },
    recheck() { location.reload(); },
    cheat(kind) { this.adminNote = storage.cheat(kind); this._cheer(); this._panel(); },
    async adminLoad() {
      if (!storage.account || !online.admin) return;
      if (!online.live || online.stale) { // disiapkan lebih dulu, karena Safari hanya mengizinkan menyalin tepat saat tombol diketuk
        try { this.rules ??= await (await fetch(new URL('database.rules.json', document.baseURI))).text(); } catch (error) { console.warn(error); }
        return;
      }
      this.adminBusy = true; this._panel();
      try { if (this.view === 'orang') this.people = await online.readPeople(); if (this.view === 'ruang') this.rooms = await online.openRooms(); } catch (error) { console.warn(error); this.adminNote = 'Belum bisa dimuat. Periksa internet dan aturan database.'; }
      this.adminBusy = false;
      if (this.place === 'panel' && this.kind === 'admin') this._panel();
    },
    /** Jalankan satu perintah admin lalu tampilkan hasilnya. */
    async _command(run, done) {
      if (this.adminBusy) return;
      this.adminBusy = true; this.adminNote = 'Mengirim…'; this._panel();
      try { await run(); this.adminNote = done; } catch (error) { console.warn(error); this.adminNote = 'Gagal dikirim. Periksa internet dan aturan database.'; }
      this.adminBusy = false; this.sure = false;
      if (this.place === 'panel' && this.kind === 'admin') this._panel();
    },
    _adminState() {
      const e = this.editing, known = { hero: HEROES, map: MAPS, item: [NAME_CARD, ...ITEMS] }[e?.type], original = e && e.type !== 'new' ? (e.id.startsWith('x-') ? known.find((x) => x.id === e.id) : content.original(e.type, e.id)) : null;
      return {
        tab: this.view, state: online.packed ? 'packed' : !online.configured ? 'off' : online.failed ? 'failed' : !(online.admin && storage.account) ? 'out' : online.live ? 'in' : 'nodb', stale: online.stale, locked: online.state === 'locked', rules: this.rulesShown && this.rules,
        note: this.adminNote, loading: this.adminBusy, sure: this.sure, config: online.config, rooms: this.rooms ?? [], people: (this.people ?? []).map((x) => this._withBan(x)), person: this._person(), minus: this.minus, days: this.days,
        edit: e, target: known?.find((x) => x.id === e.id), original, card: NAME_CARD, items: ITEMS.filter((i) => i.id !== DRAFT), bases: ITEMS.filter((i) => !i.base), heroes: HEROES, basics: BASIC_HEROES, maps: MAPS, bots: BOTS, botHero: this.botLook,
        badgeOf: (id) => online.badge(id), tierOf: (p) => tier(p).name, tiers: TIERS, photo: (id) => portrait(heroById(id).id), itemPhoto: (i) => photos.item(i), mapName: (id) => mapById(id).name, mapPhoto: (id) => mapPhoto(mapById(id)),
      };
    },
    _withBan(x) { const { b, u, r } = x.gift; return { ...x, ban: b && (!u || u > online.now) ? { until: u ?? 0, reason: r ?? '' } : null }; },
    person(id) { this.chosen = id; this.adminNote = ''; this.sure = false; this.minus = false; this._panel(); },
    _person() { const x = this.people?.find((p) => p.id === this.chosen); return x ? { ...this._withBan(x), mine: x.id === online.user?.uid } : null; },
    _say(text) { this.adminNote = text; this._panel(); },
    setTier(points) { const f = document.getElementById(`p-${this.chosen}-p`); if (f) f.value = points; this._say(`Poin diisi ${points}. Ketuk Simpan perubahan.`); },
    savePerson() {
      const x = this.people.find((p) => p.id === this.chosen), value = (k) => hub.field(`p-${x.id}-${k}`).trim(), n = value('n').replace(/\s+/g, ' ').slice(0, 12), v = Math.floor(Number(value('v'))), p = Math.floor(Number(value('p')));
      if (!n || !(v >= 1 && v <= 999) || !(p >= 0 && p <= 1000000)) { this._say('Periksa isiannya: nama tidak boleh kosong, level 1 sampai 999, poin 0 sampai 1.000.000.'); return; }
      const change = { ...(n !== x.name ? { n } : {}), ...(v !== x.level ? { v } : {}), ...(p !== x.points ? { p } : {}) };
      if (!Object.keys(change).length) { this._say('Belum ada yang diubah.'); return; }
      this._command(async () => { x.gift = await online.edit(x, change); Object.assign(x, { name: n, level: v, points: p }); }, `Perubahan ${n} tersimpan.`);
    },
    setMod() { const x = this.people.find((p) => p.id === this.chosen), on = online.badge(x.id) !== 'mod'; this._command(async () => { await online.setMod(x.id, on); online.staff = { ...online.staff, [x.id]: on ? 'mod' : undefined }; }, on ? `${x.name} sekarang MOD.` : `Badge MOD ${x.name} dicabut.`); },
    banDays(days) { this.days = Number(days); this.sure = false; this._panel(); },
    ban() {
      const x = this.people.find((p) => p.id === this.chosen), { days } = this, reason = hub.field(`p-${x.id}-r`).trim().slice(0, 80);
      if (x.id === online.user.uid) return;
      if (this.sure !== 'ban') { this.sure = 'ban'; this._panel(); return; }
      this._command(async () => { x.gift = await online.give(x.id, { ban: { days, reason } }); }, `${x.name} diban ${days ? `${days} hari` : 'permanen'}.`);
    },
    unban() { const x = this.people.find((p) => p.id === this.chosen); this._command(async () => { x.gift = await online.give(x.id, { ban: null }); }, `Ban ${x.name} dibuka.`); },

    // ---- isi gim: karakter, arena, barang, bot ----
    /** Kirim isi gim yang sudah diubah; semua pemain langsung menerimanya. */
    _publish(edit, done) { const next = content.with(edit); return this._command(async () => { await online.saveContent(next); content.save(next); this.editing = null; this._undraft(); }, done); },
    /** Isi gim berubah di server. */
    _content(data) {
      content.save(data);
      if (!storage.owns(settings.hero)) storage.setSetting('hero', 'fumi');
      if (this.editing?.type === 'new') this._draft();
      if (this.place === 'home' || (this.place === 'panel' && this.kind !== 'admin')) this._refresh(); else if (this.place === 'room' && !this.readyLanes.size) this._room();
    },
    edit(key) {
      const [type, id] = key.split(':'); this.adminNote = ''; this._undraft();
      if (!key) this.editing = null;
      else if (type === 'new') { this.editing = { type, base: 'crown', color: '#ff6fb5', label: 'Baru' }; this._draft(); } else { const x = { hero: HEROES, map: MAPS, item: [NAME_CARD, ...ITEMS] }[type].find((o) => o.id === id); this.editing = { type, id, label: x.label ?? '' }; }
      this._panel(); sheet.querySelector('#panelBody').scrollTop = 0;
    },
    setLabel(label) { const e = this.editing, f = document.getElementById(`e-${e.type === 'new' ? 'new' : `${e.type}-${e.id}`}-l`); if (f) f.value = ''; e.label = label; this._panel(); },
    /** Baca isian penyunting. Mengembalikan null kalau ada yang belum benar. */
    _form(key, max) {
      const get = (k) => hub.field(`e-${key}-${k}`).trim(), n = get('n').replace(/\s+/g, ' ').slice(0, max), c = Number(get('c') || 0), g = Number(get('g') || 0);
      if (!n) { this._say('Namanya belum diisi.'); return null; }
      if (![c, g].every((v) => Number.isInteger(v) && v >= 0)) { this._say('Harga harus angka bulat.'); return null; }
      return { n, c, g, label: (get('l') || this.editing.label || '').slice(0, 12) };
    },
    saveEdit() {
      const { type, id } = this.editing, form = this._form(`${type}-${id}`, type === 'hero' ? 12 : 24); if (!form) return;
      const { n, c, g, label } = form, x = (type === 'item' ? [NAME_CARD, ...ITEMS] : type === 'hero' ? HEROES : MAPS).find((o) => o.id === id), old = type === 'hero' ? x.price ?? {} : { coins: x.coins ?? x.price, gems: x.gems };
      if (type === 'item' && !x.event && !x.starter && !c && !g) { this._say('Isi harga koin atau permata. Untuk berhenti menjual, pakai tombol Sembunyikan.'); return; }
      this._publish((d) => {
        const list = type === 'hero' ? d.heroes : type === 'map' ? d.maps : d.items, added = d.added.find((a) => a.id === id), o = added ?? (list[id] ??= {});
        o.n = n; if (type === 'map') return;
        o.label = label; if (added || c !== (old.coins ?? 0) || g !== (old.gems ?? 0)) { o.c = c; o.g = g; }
      }, `${n} tersimpan dan berlaku untuk semua pemain.`);
    },
    resetEdit() {
      const { type, id } = this.editing;
      this._publish((d) => { if (id.startsWith('x-')) { const a = d.added.find((o) => o.id === id); a.label = ''; a.off = false; } else delete (type === 'hero' ? d.heroes : type === 'map' ? d.maps : d.items)[id]; }, 'Kembali ke bawaan.');
    },
    toggleSale() { const { id } = this.editing, on = !itemById(id).off; this._publish((d) => { (d.added.find((a) => a.id === id) ?? (d.items[id] ??= {})).off = on; }, on ? 'Barang disembunyikan dari toko. Yang sudah membeli tetap memilikinya.' : 'Barang dijual lagi.'); },
    /** Barang contoh di panggung selama admin merancang barang baru. */
    _draft() { const { base, color } = this.editing, like = itemById(base), old = ITEMS.findIndex((i) => i.id === DRAFT); if (old >= 0) ITEMS.splice(old, 1); const n = parseInt(color.slice(1), 16); ITEMS.push({ id: DRAFT, slot: like.slot, base, tone: color, name: 'Contoh', off: true, colors: [n, 0xffffff] }); const look = playerLook(); this.picked = DRAFT; plaza.dress({ ...look, worn: { ...look.worn, [like.slot]: DRAFT } }, false); plaza.face(like.slot === 'back'); },
    _undraft() { const i = ITEMS.findIndex((x) => x.id === DRAFT); if (i < 0) return; ITEMS.splice(i, 1); this.picked = null; plaza.dress(playerLook(), false); plaza.face(false); },
    newBase(id) { this.editing.base = id; this._draft(); this._panel(); },
    newTone(color) { this.editing.color = color; this._draft(); this._panel(); },
    saveNew() {
      const form = this._form('new', 24), { base, color } = this.editing; if (!form) return;
      if (!form.c && !form.g) { this._say('Isi harga koin atau permata.'); return; }
      this._publish((d) => { d.added.push({ id: `x-${Date.now().toString(36)}`, base, color, ...form }); }, `${form.n} sekarang dijual di toko.`);
    },
    botHero(id) { this.botLook = id; this._panel(); },
    addBot() {
      const name = hub.field('botName').trim().replace(/\s+/g, ' ').slice(0, 12), hero = this.botLook;
      if (!name || BOTS.some((b) => b.name.toLowerCase() === name.toLowerCase())) { this._say(name ? 'Nama bot itu sudah ada.' : 'Tulis nama botnya dulu.'); return; }
      if (BOTS.length >= MAX_BOTS) { this._say(`Maksimal ${MAX_BOTS} bot.`); return; }
      document.getElementById('botName').value = '';
      this._publish((d) => { d.bots.unshift({ name, ...(hero ? { hero } : {}) }); }, `${name} ditambahkan.`);
    },
    removeBot(name) {
      if (BOTS.length <= MIN_BOTS) return;
      if (this.sure !== `bot:${name}`) { this.sure = `bot:${name}`; this._panel(); return; }
      this._publish((d) => { d.bots = d.bots.filter((b) => b.name !== name); }, `${name} dihapus.`);
    },
    giftSign(value) { this.minus = value === 'minus'; this._panel(); },
    gift(what) {
      const x = this.people.find((p) => p.id === this.chosen), hero = HEROES.find((h) => h.id === what), n = Math.floor(Number(hub.field('giftAmount').replace(/\D/g, '')));
      if (!hero && !n) { this.adminNote = 'Isi jumlahnya dulu.'; this._panel(); return; }
      const amount = this.minus ? -n : n, unit = what === 'coins' ? 'koin' : 'permata';
      this._command(async () => { x.gift = await online.give(x.id, hero ? { hero: hero.id } : { [what]: amount }); if (!hero) x[what] = Math.max(0, x[what] + amount); }, hero ? `${hero.name} dikirim ke ${x.name}.` : `${n.toLocaleString('id-ID')} ${unit} ${this.minus ? 'dikurangi dari' : 'dikirim ke'} ${x.name}.`);
    },
    unrank() {
      if (this.sure !== 'unrank') { this.sure = 'unrank'; this._panel(); return; }
      const x = this.people.find((p) => p.id === this.chosen);
      this._command(() => online.unrank(x.id), `${x.name} dihapus dari peringkat musim ini. Namanya muncul lagi kalau ia balapan peringkat.`);
    },
    announce(state) {
      const info = state === 'on' ? hub.field('infoText').trim().slice(0, 140) : '';
      if (state === 'on' && !info) { this.adminNote = 'Tulis pengumumannya dulu.'; this._panel(); return; }
      if (!info) document.getElementById('infoText').value = '';
      this._command(() => online.setConfig({ info }), info ? 'Pengumuman tayang di lobi semua pemain.' : 'Pengumuman dihapus.');
    },
    configure(key) { const on = !online.config[key]; this._command(() => online.setConfig({ [key]: on }), key === 'double' ? `Koin dobel ${on ? 'menyala' : 'mati'} untuk semua pemain.` : on ? 'Main online ditutup. Pemain yang sedang di room dikeluarkan.' : 'Main online dibuka lagi.'); },
    dissolve(code) {
      const text = (code ?? hub.field('endCode')).trim().toUpperCase();
      if (!/^[A-Z]{4}$/.test(text)) { this.adminNote = 'Kode room terdiri dari 4 huruf.'; this._panel(); return; }
      if (this.sure !== text) { this.sure = text; this.adminNote = `Ketuk Bubarkan sekali lagi untuk membubarkan room ${text}.`; this._panel(); return; }
      this._command(async () => { await online.dissolve(text); this.rooms = (this.rooms ?? []).filter((r) => r.code !== text); }, `Room ${text} dibubarkan.`);
    },

    _post() { if (storage.account && storage.ranked.races) online.postRank({ name: settings.name, hero: heroById(settings.hero).id, points: storage.ranked.points }); },

    async refreshRooms() {
      if (!storage.account || !online.live) return;
      try { this.rooms = await online.openRooms(); } catch (error) { console.warn(error); this.rooms = []; this.netNote = 'Daftar room belum bisa dimuat. Periksa internetmu.'; }
      if (this.place === 'panel' && this.kind === 'match') this._panel();
    },
    privacy(value) { this.secret = value === 'secret'; this._panel(); },
    async hostRoom() { await this._connect((room) => room.create({ map: settings.map, skill: settings.skill, open: !this.secret, look: netLook() })); },
    async joinRoom(code) {
      const text = (code || hub.roomInput).trim().toUpperCase();
      if (!/^[A-Z]{4}$/.test(text)) { this.netNote = 'Kode room terdiri dari 4 huruf.'; this._panel(); return; }
      await this._connect((room) => room.join(text, netLook()));
    },
    async _connect(run) {
      if (this.busy || net || !storage.account) return;
      if (online.barred) { if (invite) { invite = null; history.replaceState(null, '', location.pathname); } this.netNote = online.barred; if (this.place !== 'panel') this.open('match'); this.netNote = online.barred; this._panel(); return; }
      this.busy = true; this.netNote = 'Menyambungkan…'; if (this.place === 'panel') this._panel();
      if (invite) { invite = null; history.replaceState(null, '', location.pathname); }
      const room = new Room(online, {
        changed: () => this._netChanged(room), race: (meta) => this._netRace(meta),
        moved: (id, text) => race.runners.find((x) => x.id === id && x.remote)?.character.receive(text),
        finished: (id, ms) => { this.finishes.set(id, online.now); if (this.mode === 'online' && id !== room.me) race.finishRemote(id, ms / 1000); },
        kicked: () => { net = null; this.home(); this.open('match'); this.netNote = 'Kamu keluar dari room. Sambungan terputus atau tuan room mengeluarkanmu.'; this._panel(); },
      });
      try { net = room; this.finishes = new Map(); this.line = ''; await run(room); this.netNote = ''; this.busy = false; if (net !== room) { room.leave(); return; } if (online.barred) { await this._evict(); return; } await this.netRoom(); }
      catch (error) {
        console.warn(error); net = null; this.busy = false; room.leave();
        this.netNote = { 'tidak ada': 'Room itu tidak ada atau sudah bubar.', penuh: 'Room sudah penuh.' }[error.message] ?? 'Belum tersambung. Periksa internet, lalu coba lagi.';
        if (this.place !== 'panel' || this.kind !== 'match') this.open('match');
        this._panel();
      }
    },
    async quit() { const room = net; net = null; if (room) await room.leave(); },

    /** Tampilan ruang online. */
    async netRoom() {
      audio.unlock(); this._leave();
      this.place = 'room'; this.from = 'room'; this.mode = 'online'; this.target = null; this.asking = null; this.line = ''; this.temp = true;
      this._outside(); world.visible = false;
      lobby.show([]); ui.show('room');
      net.dress(netLook());
      await this._netChanged(net);
    },
    async _netChanged(room) {
      if (room !== net || !net.meta || !net.ready || this.place !== 'room') return;
      if (net.host) { const lanes = [...net.players.values()].map((p) => p.l), bots = net.bots, left = bots.filter((b) => !lanes.includes(b.lane)); if (left.length < bots.length) { net.setBots(left); return; } }
      const next = mapById(net.meta.map);
      if (next !== map && !this.busy) { await this._map(next, false); if (room !== net || this.place !== 'room') return; }
      this.roster = netRoster();
      const line = JSON.stringify(this.roster.map(({ id, lane, name, hero, costume, worn, badge }) => [id, lane, name, hero, costume, worn, badge]));
      if (line !== this.line) {
        this.line = this.waiting = line;
        await loadHeroes(this.roster).catch((e) => console.warn(e));
        if (this.waiting === line) this.waiting = null;
        if (room !== net || this.place !== 'room' || this.line !== line) return;
        lobby.show(this.roster); this.shownReady = new Set(); this.seen ??= new Map();
      } else if (this.waiting === line) return; // model pelari masih diunduh oleh panggilan sebelumnya
      this.roster.forEach((l, i) => {
        const p = net.players.get(l.id), on = l.bot || Boolean(p?.r) || l.host;
        if (on !== this.shownReady.has(l.id)) { lobby.ready(i, on); this.shownReady[on ? 'add' : 'delete'](l.id); }
        if (p?.e && this.seen.get(l.id) !== p.e) { this.seen.set(l.id, p.e); const state = p.e.split(':')[0]; if (['cheer', 'wave', 'sit'].includes(state)) lobby.emote(i, state); }
      });
      this._room();
    },
    async share() {
      const url = `${location.origin}${location.pathname}?room=${net.code}`, text = `Balapan di RUNIVERSE, yuk! Kode room: ${net.code}`;
      try { if (navigator.share) await navigator.share({ title: 'RUNIVERSE', text, url }); else { await navigator.clipboard.writeText(`${text}\n${url}`); hub.shared(); } } catch { /* dibatalkan: kodenya tetap terlihat */ }
    },

    async _netRace(meta) {
      const room = net;
      audio.unlock(); this._leave(); this.place = 'queue'; this.mode = 'online'; this.netAt = meta.at; this.finishes = new Map(); this.sent = 0;
      const token = (this.token = {}); this.busy = true;
      ui.storyWait('Balapan dimulai…');
      try {
        await new Promise((done) => setTimeout(done, 60));
        this._outside(); lobby.hide();
        const next = mapById(meta.map); if (next !== map) await openMap(next);
        this.roster = netRoster(meta.grid.split(','));
        await loadHeroes(this.roster);
      } finally { this.busy = false; }
      if (room !== net || this.token !== token) return;
      await this.race(true);
    },
    /** Samakan waktu dengan server dan kirim posisi. */
    _netTick(dt) {
      if (!net) return;
      const t = (online.now - this.netAt) / 1000, pull = (have, want) => { const gap = want - have; return Math.abs(gap) > 0.5 ? want : have + Math.max(-0.1 * dt, Math.min(0.1 * dt, gap)); };
      world.time = pull(world.time, 20 + t);
      if (race.state === 'countdown') { if (Math.abs(race.count + t) > 0.1) race.count = Math.min(3.99, Math.max(0, -t)); return; }
      if (race.state !== 'racing' && race.state !== 'finished') return;
      race.time = pull(race.time, t);
      if ((this.sent -= dt) <= 0) {
        this.sent = 0.1; this.beat = (this.beat ?? 0) + 1;
        const moves = {};
        for (const x of race.runners) if (!x.remote && (x.mine ? x.time === null || t - x.time < 3 : this.beat % 2 && (x.time === null || t - x.time < 3))) moves[x.id] = encode(x.character, t);
        if (Object.keys(moves).length) net.publish(moves);
      }
      for (const x of race.runners) {
        if (!x.remote || x.time !== null || t < 4) continue;
        const lost = (!x.id.startsWith('bot') && !net.players.has(x.id)) || performance.now() - x.character.last > 9000;
        if (lost && !x.retired) race.dropRemote(x.id); else if (!lost && x.gone) race.returnRemote(x.id);
      }
    },
    /** Tuan room membuka kembali ruang setelah semua selesai. */
    _netWatch() {
      if (!net?.ready || !net.meta) return;
      const mine = net.players.get(net.me);
      if (net.meta.state === 'race' && mine?.r) net.setReady(false);
      if (!net.host || net.meta.state !== 'race') return;
      const t = online.now - net.meta.at, left = net.meta.grid.split(',').filter((id) => net.players.has(id) && !this.finishes.has(id)), outside = new Set(race.runners.filter((r) => r.cheat).map((r) => r.id)), first = Math.min(...[...this.finishes].filter(([id]) => !outside.has(id)).map(([, at]) => at)); // finis GM yang memakai cheat tidak menutup balapan
      if (t > 12000 && (!left.length || t > 300000 || online.now - first > 36000)) net.reopen();
    },


    turn(step) { this.slideAt = (this.slideAt + Number(step) + this.slides.length) % this.slides.length; this.slideClock = clock; hub.slide(this.slides, this.slideAt); },
    slide() { this.slides[this.slideAt].go(); },
    /** Papan global. `state`: in, loading, out (belum login), nodb, atau packed. */
    _board() {
      const { points, races } = storage.ranked, me = races ? { name: settings.name, hero: heroById(settings.hero).id, points, badge: myBadge() } : null, rows = board({ me, others: storage.account ? online.board.map((x) => ({ ...x, badge: online.badge(x.id) })) : [] });
      const last = rows.at(-1); if (last?.me && online.board.length >= 99) last.place = '100+';
      return { rows, played: Boolean(me), state: online.packed || !online.configured ? 'packed' : !storage.account ? 'out' : !online.live ? 'nodb' : online.boardReady ? 'in' : 'loading' };
    },
    _badges() {
      const event = storage.event.prizes.filter((p) => p.done && !p.claimed).length, mail = storage.mails.filter((m) => !m.read).length, calendar = storage.calendar.ready ? 1 : 0, quests = storage.claimable;
      return { quests, mail, calendar, event, news: (quests ? 1 : 0) + (mail ? 1 : 0) + calendar + (event ? 1 : 0) };
    },

    /** Buka panel dari lobi atau dari ruang pertandingan; tombol kembali pulang ke asalnya. */
    open(kind) { if (online.banned && storage.account) { this._banned(); return; } this._show(kind); },
    _show(kind) {
      if (this.busy || this.readyLanes.size || (kind === 'admin' && !storage.admin)) return;
      if (this.place !== 'panel') this.from = this.place === 'room' ? 'room' : 'home';
      this.place = 'panel';
      Object.assign(this, { kind, view: { shop: 'char', heroes: 'skill', match: this.from === 'room' || online.packed || !online.configured || online.failed || ['missing', 'locked'].includes(online.state) ? 'bot' : 'online', quests: 'daily', records: 'season', admin: storage.account ? 'orang' : 'aku' }[kind], editing: null, botLook: '', days: 7, picked: null, sure: false, naming: null, nameNote: '', accountNote: '', code: '', friendNote: '', dropping: null, focus: kind === 'heroes' ? heroById(settings.hero).id : null, loading: false });
      if (kind === 'match') this.plan = { map: settings.map, rivals: this.from === 'room' ? this._rivals() : settings.rivals, skill: settings.skill };
      this.netNote = ''; this.adminNote = ''; this.chosen = null;
      this._undraft(); this._plaza();
      plaza.dress(playerLook(), false); plaza.face(false);
      this._panel();
      ui.show('panel');
      if (kind === 'match') this.refreshRooms();
      if (kind === 'admin') this.adminLoad();
      if (kind === 'records' && storage.account) online.readBoard().then((fresh) => { if (fresh && this.kind === 'records') this._refresh(); }).catch((e) => console.warn(e));
    },
    back() { if (this.choice) { this.keep('account'); return; } if (this.from === 'room') { if (net) this.netRoom(); else this.room(); } else this.home(); },
    tab(name) { this.view = name; if (this.kind === 'admin') { this.editing = null; this.picked = null; plaza.dress(playerLook(), false); this.adminNote = ''; this.chosen = null; this.sure = false; this.adminLoad(); } if (this.kind === 'shop' && this.focus) { this.focus = null; plaza.dress(playerLook(), false); } if (this.picked) { this.picked = null; plaza.dress(playerLook(), false); } plaza.face(name === 'back'); this._panel(); },

    _panel() {
      const { owned, worn, coins } = storage.wardrobe, photo = (i) => photos.item(i), heroPhoto = portrait, text = (p) => reward(p, (id) => itemById(id).name);
      hub.purse(storage);
      const owns = (id) => storage.owns(id), photoOf = (h) => portrait(h.id);
      if (this.kind === 'shop' && this.view === 'char') hub.heroShop({ heroes: shopHeroes(), focus: this.focus, photo: photoOf, owns, coins, gems: storage.gems, busy: this.loading });
      else if (this.kind === 'shop' && this.view === 'item') hub.itemShop({ card: NAME_CARD, have: storage.renaming, coins, gems: storage.gems });
      else if (this.kind === 'shop') hub.shop({ items: ITEMS, tab: this.view, picked: this.picked, owned, worn, coins, gems: storage.gems, photo });
      if (this.kind === 'bag') hub.bag({ cards: storage.renaming.cards, items: ITEMS, owned, worn, photo });
      if (this.kind === 'heroes') hub.heroes({ tab: this.view, heroes: HEROES, focus: this.focus, current: heroById(settings.hero).id, photo: photoOf, owns, growth: (id) => storage.growth(id), costume: (id, n) => storage.costumeState(id, n), coins, admin: storage.admin });
      if (this.kind === 'quests') hub.quests({ tab: this.view, list: storage.quests[this.view] });
      if (this.kind === 'records') { const points = storage.ranked.points, t = tier(points); hub.records({ tab: this.view, maps: MAPS.map((m) => ({ map: m, times: storage.times(m.id) })), photo: mapPhoto, board: this._board(), heroPhoto, season: seasonName(), tierOf: (p) => tier(p).name, ranked: { ...t, tier: t.name, points } }); }
      if (this.kind === 'event') hub.list('event', { intro: `${EVENT.name}. ${EVENT.text}`, rows: storage.event.prizes.map((p) => ({ icon: p.item ? 'heroes' : p.gems ? 'gem' : 'coin', title: text(p), text: `${p.have}/${p.goal} kotak bintang`, have: p.have, goal: p.goal, dim: p.claimed, acts: [[p.claimed ? 'Diambil' : 'Ambil', 'claimEvent', p.id, p.done && !p.claimed ? 'primary' : '', !p.done || p.claimed]] })), foot: ['Setiap kotak di lintasan ikut dihitung.', ['Balapan', 'queue', 'casual', 'primary']] });
      if (this.kind === 'calendar') { const { day, ready } = storage.calendar; hub.calendar({ days: CALENDAR, day, ready, text }); }
      if (this.kind === 'mail') hub.list('mail', { rows: storage.mails.map((m) => ({ icon: 'mail', title: m.title, text: m.text, dim: m.read, acts: [[m.read ? 'Dibaca' : text(m) || 'Tandai dibaca', 'readMail', m.id, !m.read && text(m) ? 'primary' : '', m.read]] })) });
      if (this.kind === 'news') {
        const b = this._badges(), go = (icon, title, sub, kind) => ({ icon, title, text: sub, acts: [['Buka', 'open', kind]] });
        const rows = [b.calendar && go('calendar', 'Hadiah harian siap diambil', `Hari ke-${storage.calendar.day + 1}`, 'calendar'), b.quests && go('quests', `${b.quests} hadiah misi menunggu`, 'Ambil koinmu', 'quests'), b.event && go('star', `${b.event} hadiah ${EVENT.name}`, 'Sebelum minggu ini berakhir', 'event'), b.mail && go('mail', `${b.mail} pesan belum dibaca`, '', 'mail')].filter(Boolean);
        if (online.config.info) rows.unshift({ icon: 'bell', title: 'Pengumuman', text: online.config.info });
        if (this.gifts) rows.unshift(...this.gifts.map((text) => ({ icon: 'gem', title: 'Dari admin', text })));
        hub.list('news', { intro: rows.length ? '' : 'Tidak ada yang baru. Balapan dulu, yuk!', rows });
      }
      if (this.kind === 'gems') hub.list('gems', { intro: 'Permata didapat dari kenaikan level, prestasi, event, dan hadiah harian. Tidak dijual dengan uang.', rows: [{ icon: 'coin', title: `Tukar ${EXCHANGE.gems} permata`, text: `Dapat ${EXCHANGE.coins} koin`, acts: [['Tukar', 'exchange', undefined, 'primary', storage.gems < EXCHANGE.gems]] }, { icon: 'shop', title: 'Barang permata', text: 'Syal bintang dan lainnya di toko', acts: [['Toko', 'open', 'shop']] }, { icon: 'quests', title: 'Cari permata', text: 'Tiap prestasi memberi 5 permata', acts: [['Misi', 'open', 'quests']] }] });
      if (this.kind === 'friends') hub.friends({ friends: storage.friends, heroPhoto, maps: MAPS, mine: (id) => storage.best(id), code: this.code, note: this.friendNote, asking: this.dropping });
      if (this.kind === 'account') hub.account({ rank: myBadge(), owner: online.owner && Boolean(storage.account), name: settings.name, renaming: storage.renaming, naming: this.naming, nameNote: this.nameNote, level: storage.level, stats: storage.data.stats, since: storage.data.since, note: this.accountNote, code: this.code, sure: this.sure, admin: storage.admin, login: { shown: online.configured, cloud: online.live, packed: online.packed, email: storage.account ? online.user?.email : null } });
      if (this.kind === 'role') hub.list('role', { intro: 'Akun ini pemilik gim. Mau masuk sebagai apa?', rows: [{ icon: 'shield', title: 'Admin', text: 'Panel admin, semua karakter, dan badge GM', acts: [['Pilih', 'switchRole', 'admin', 'primary']] }, { icon: 'shoe', title: 'Pemain biasa', text: 'Persis seperti yang dilihat pemain lain', acts: [['Pilih', 'switchRole', 'player', 'primary']] }] });
      if (this.kind === 'banned') {
        if (!online.banned || !storage.account) { this.kind = ''; this.home(); return; }
        const { until, reason } = online.banned;
        hub.list('banned', { intro: `Akun ini diblokir admin ${until ? `sampai ${new Date(until).toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' })}` : 'secara permanen'}.${reason ? ` Alasan: ${reason}` : ''}`, rows: [], foot: ['Kamu masih bisa bermain sebagai tamu.', ['Keluar akun', 'signOut', undefined, 'primary']] });
      }
      if (this.kind === 'admin') hub.admin(this._adminState());
      if (this.kind === 'choose' && this.choice) { const row = (d, title, icon, which) => ({ icon, title, text: `Level ${levelOf(d.xp ?? 0).level}, ${(d.coins ?? 0).toLocaleString('id-ID')} koin, ${d.stats?.races ?? 0} balapan`, acts: [['Pakai', 'keep', which, 'primary']] }); hub.list('choose', { intro: 'Akunmu sudah punya data, dan di perangkat ini ada data tamu. Pilih satu untuk dilanjutkan di akunmu.', rows: [row(this.choice.account, 'Data akun Google', 'friends', 'account'), row(this.choice.guest, 'Data tamu di perangkat ini', 'heroes', 'guest')], foot: ['Kalau memilih data tamu, data akun yang lama diganti.'] }); }
      if (this.kind === 'match' && this.view === 'online') hub.online({ state: online.packed ? 'packed' : !online.configured ? 'off' : online.failed ? 'failed' : !storage.account ? 'out' : online.live ? 'in' : 'nodb', rooms: this.rooms ?? [], note: this.netNote, secret: this.secret, mapName: (id) => mapById(id).name, mapPhoto: (id) => mapPhoto(mapById(id)) });
      else if (this.kind === 'match') hub.match({ tabs: this.from !== 'room', maps: MAPS, photo: mapPhoto, best: (id) => storage.best(id), draft: this.plan, editing: this.from === 'room' });
    },

    /** Coba barang di badan pelari sebelum membeli. */
    pick(id) {
      const item = itemById(id), look = playerLook();
      this.picked = id;
      plaza.dress({ ...look, worn: { ...look.worn, [item.slot]: id } }, false);
      plaza.face(item.slot === 'back');
      audio.chime(600, 0.2, 0.15);
      this._panel();
    },
    buy(pair) {
      const [id, purse] = pair.split('|');
      if (!storage.buy(itemById(id), purse)) return;
      storage.wear(itemById(id));
      audio.chime(880, 0.5, 0.25); particles.burst(plaza.focus, 16, { lift: 7, speed: 4 });
      plaza.dress(playerLook()); this._panel();
    },
    wear(id) {
      const on = storage.wear(itemById(id));
      audio.chime(on ? 660 : 440, 0.3, 0.2);
      plaza.dress(playerLook(), on); plaza.face(on && itemById(id).slot === 'back'); this._panel();
    },
    /** Tampilkan karakter di panggung; model premium diunduh saat pertama kali dilihat. */
    async _stage(id, hop = true) {
      const token = (this.stageToken = {});
      if (heroById(id).premium) { this.loading = true; this._panel(); try { await assets.loadAll([id]); } catch (error) { console.warn(error); this.loading = false; return; } if (this.stageToken !== token) return; }
      this.loading = false;
      if (this.place !== 'panel' || this.focus !== id) return;
      plaza.dress(playerLook(id), hop); plaza.face(false); this._panel();
    },
    focusHero(id) { if (!storage.owns(id)) { this.open('shop'); this.pickHero(id); return; } this.focus = id; audio.chime(600, 0.2, 0.15); this._panel(); this._stage(id, false); },
    pickHero(id) { this.focus = id; audio.chime(600, 0.2, 0.15); this._panel(); this._stage(id); },
    showHero(id) { this.open('heroes'); this.focusHero(id); },
    buyHero(pair) {
      const [id, purse] = pair.split('|');
      if (this.loading || !storage.buyHero(id, purse)) return;
      [660, 880, 1100].forEach((f, i) => setTimeout(() => audio.chime(f, 0.5, 0.25), i * 110)); particles.burst(plaza.focus, 26, { lift: 9, speed: 5, size: 1.5, color: 0xffd23e });
      storage.setSetting('hero', id); plaza.dress(playerLook()); this._panel();
    },
    hero(id) { if (!storage.owns(id) || this.loading) return; storage.setSetting('hero', id); audio.play('jump', { volume: 0.4 }); plaza.dress(playerLook()); this._panel(); },
    upgrade(key) { if (storage.upgrade(this.focus, key)) this._cheer(); this._panel(); },
    costume(n) { if (this.loading || !storage.wearCostume(this.focus, Number(n))) return; audio.chime(760, 0.4, 0.2); plaza.dress(playerLook(this.focus)); this._panel(); },
    async enterAdmin() {
      const ok = await storage.enterAdmin(hub.adminCode);
      this.accountNote = ok ? 'Akses admin terbuka. Panel admin ada di tombol perisai di lobi.' : 'Kode admin tidak cocok.';
      if (ok) this._cheer();
      if (this.place === 'panel' && this.kind === 'account') this._panel();
    },
    claim(id) { if (storage.claim(id)) { audio.play('coin', { volume: 0.8 }); particles.burst(plaza.focus, 14, { lift: 7, speed: 4, color: 0xffd23e }); } this._panel(); },
    _cheer() { audio.play('coin', { volume: 0.8 }); particles.burst(plaza.focus, 14, { lift: 7, speed: 4, color: 0xffd23e }); },
    claimEvent(id) { if (storage.claimEvent(id)) this._cheer(); this._panel(); },
    claimCalendar() { if (storage.claimCalendar()) this._cheer(); this._panel(); },
    readMail(id) { const m = storage.openMail(id); if (m?.coins || m?.gems) this._cheer(); this._panel(); },
    exchange() { if (storage.exchange()) this._cheer(); this._panel(); },
    async _copy(code, done) { let note = 'Kode siap. Salin teks di kotak itu.'; try { await navigator.clipboard.writeText(code); note = done; } catch { /* papan klip diblokir: kode tetap tampil untuk disalin sendiri */ } return note; },
    async copyCard() { this.code = storage.myCard; this.friendNote = await this._copy(this.code, 'Kartumu tersalin. Kirim ke temanmu.'); if (this.place === 'panel' && this.kind === 'friends') this._panel(); },
    addFriend() {
      this.code = hub.friendCode;
      const friend = this.code.trim() === storage.myCard ? null : storage.addFriend(this.code);
      this.friendNote = friend ? `${friend.name} ditambahkan.` : this.code.trim() === storage.myCard ? 'Itu kartumu sendiri. Kirim ke temanmu, ya.' : 'Kode tidak cocok. Minta temanmu menyalin ulang kartunya.';
      if (friend) this.code = '';
      this._panel();
    },
    dropFriend(name) { if (this.dropping === name) { storage.removeFriend(name); this.dropping = null; } else this.dropping = name; this._panel(); },
    chase(pair) { const [id, time, ...name] = pair.split('|'); this.queue('chase', mapById(id), { time: Number(time), name: name.join('|') }); },

    /** Langsung balapan dari lobi: santai, peringkat, arena hari ini, atau mengejar waktu teman. */
    async queue(kind, next = null, target = null) {
      if (this.busy) return;
      this.busy = true; audio.unlock(); this._leave(); this.place = 'queue';
      const choice = next ?? (kind === 'featured' ? featured(MAPS) : MAPS[Math.floor(Math.random() * MAPS.length)]);
      ui.storyWait('Menyiapkan arena…');
      try {
        await new Promise((done) => setTimeout(done, 60));
        this._outside(); lobby.hide();
        if (choice !== map) await openMap(choice);
        this.mode = kind; this.roster = [playerLook()];
        while (kind !== 'chase' && this.roster.length < 8) this._addBot();
      } finally { this.busy = false; }
      Object.assign(this, { mode: kind, target, temp: true });
      await this.race(true);
    },
    again() { if (this.mode === 'custom') this.race(); else if (this.mode === 'chase') this.queue('chase', map, this.target); else this.queue(this.mode); },
    leaveRace() {
      if (this.mode === 'online') { if (net) this.netRoom(); else this.home(); return; }
      if (this.mode === 'ranked' && !this.scored && !cheats.used) { storage.rank(8); this._post(); }
      if (this.mode === 'custom') this.room(); else this.home();
    },

    /** Simpan nama baru. Diminta dua kali, karena jatahnya terbatas. */
    rename() {
      const name = hub.field('accountName').trim().replace(/\s+/g, ' ').slice(0, 12), { free, ready } = storage.renaming;
      if (!name || name === settings.name) { this.naming = null; this.nameNote = name ? 'Itu sudah namamu.' : 'Tulis nama barunya dulu.'; this._panel(); return; }
      if (!ready) { this.nameNote = 'Jatah gratismu sudah terpakai. Beli Kartu Ganti Nama di toko.'; this._panel(); return; }
      if (this.naming !== name) { this.naming = name; this.nameNote = free ? `Ganti nama menjadi ${name}? Ini satu-satunya yang gratis. Ketuk sekali lagi.` : `Ganti nama menjadi ${name}? Satu kartu akan terpakai. Ketuk sekali lagi.`; this._panel(); return; }
      this.naming = null;
      if (storage.rename(name)) { this.nameNote = `Namamu sekarang ${name}.`; this._cheer(); this._post(); online.meAt = 0; this._postMe(); ui.google({ show: online.configured && !online.failed, name: storage.account ? name : '' }); }
      this._panel();
    },
    cardShop() { this.open('shop'); this.tab('item'); },
    buyCard(pair) { const purse = pair.split('|')[1]; if (storage.buyCard(purse)) this._cheer(); this._panel(); },
    async copyCode() {
      this.code = storage.exportCode(); this.accountNote = await this._copy(this.code, 'Kode tersalin. Simpan di tempat aman.');
      if (this.place === 'panel' && this.kind === 'account') this._panel();
    },
    restore() {
      this.code = hub.code;
      const done = storage.importCode(this.code);
      this.accountNote = done ? 'Data berhasil dipulihkan.' : 'Kode tidak cocok. Pastikan seluruh kodenya tersalin.';
      if (done) { this.code = ''; this._reloaded(); }
      this._panel();
    },
    wipe() {
      if (!this.sure) { this.sure = true; this._panel(); return; }
      storage.wipe(); online.forget(); this.sure = false; this.accountNote = 'Data pemain sudah dihapus.'; this._reloaded(); this._panel();
    },
    _reloaded() { if (!plaza.group.visible) { for (const [name, value] of Object.entries(settings)) this.apply(name, value); ui.fill(settings); return; } for (const [name, value] of Object.entries(settings)) this.apply(name, value); ui.fill(settings); this.roster = []; this.from = 'home'; const id = settings.hero; if (heroById(id).premium) assets.loadAll([id]).then(() => { if (plaza.group.visible) plaza.dress(playerLook(), false); }); else plaza.dress(playerLook(), false); },

    draft(pair) { const [key, value] = pair.split(':'); this.plan[key] = key === 'rivals' ? Number(value) : value; this._panel(); },

    /** Terapkan susunan pertandingan lalu masuk ruang; "quick" memakai susunan terakhir. */
    async enterRoom(mode) {
      if (this.busy) return;
      if (mode !== 'quick') for (const [key, value] of Object.entries(this.plan)) storage.setSetting(key, value);
      const want = settings.rivals;
      if (this.temp) { this.roster = []; this.temp = false; }
      if (this._rivals() > want) this.roster.length = want + 1;
      while (this.roster.length && this._rivals() < want) this._addBot();
      await this.room();
    },

    async room() {
      if (net) await this.quit();
      audio.unlock();
      this._leave();
      this.place = 'room'; this.from = 'room'; this.mode = 'custom'; this.target = null; this.asking = null;
      if (this.temp) { this.roster = []; this.temp = false; }
      if (!this.roster.length) { this.roster = [playerLook()]; while (this._rivals() < settings.rivals) this._addBot(); }
      this.roster[0] = playerLook();
      this._outside(); world.visible = false;
      lobby.show(this.roster);
      this._room(); ui.show('room');
      const next = mapById(settings.map);
      if (next !== map) await this._map(next);
    },
    _room() {
      if (this.place !== 'room') return;
      if (net) {
        const me = net.players.get(net.me), waiting = [...net.players].filter(([id, p]) => id !== net.meta.host && !p.r).length, racing = net.meta.state === 'race', on = new Set(this.roster.filter((l) => l.bot || l.host || net.players.get(l.id)?.r).map((l) => l.lane));
        hub.room({ map, best: storage.best(map.id), roster: this.roster, ready: on, photo: (r) => portrait(r.hero), host: net.players.get(net.meta.host)?.n ?? '', purse: storage, asking: this.asking, net: { code: net.code, host: net.host, ready: Boolean(me?.r), waiting, racing } });
        return;
      }
      hub.room({ map, best: storage.best(map.id), roster: this.roster, ready: this.readyLanes, photo: (r) => portrait(r.hero), host: settings.name, purse: storage, asking: this.asking });
    },
    _rivals() { return Math.max(0, this.roster.length - 1); },
    _addBot(lane = LANES.find((n) => !this.roster.some((r) => r.lane === n))) { const bot = { ...pickBot(this.roster), lane }; this.roster.push(bot); return bot; },

    /** Tempat kosong diisi bot; bot yang diketuk dua kali dikeluarkan. */
    seat(text) {
      const lane = Number(text), i = this.roster.findIndex((r) => r.lane === lane);
      if (net) {
        if (!net.host || i === 0 || net.meta.state !== 'lobby') return;
        const look = this.roster[i];
        if (!look) { const b = pickBot(this.roster); net.setBots([...net.bots, { lane, name: b.name, hero: b.hero, tint: Boolean(b.tint), worn: b.worn }]); audio.chime(620, 0.25, 0.18); }
        else if (this.asking !== lane) { this.asking = lane; this._room(); return; }
        else if (look.bot) net.setBots(net.bots.filter((b) => b.lane !== lane)); else net.kick(look.id);
        this.asking = null; return;
      }
      if (this.readyLanes.size || i === 0) return;
      if (i < 0) { lobby.join(this._addBot(lane)); this.asking = null; audio.chime(620, 0.25, 0.18); }
      else if (this.asking !== lane) this.asking = lane;
      else { this.roster.splice(i, 1); lobby.leave(i); this.asking = null; audio.chime(320, 0.25, 0.18); }
      this._room();
    },

    /** Pemain siap, bot menyusul satu per satu, lalu balapan dimulai. */
    ready() {
      if (this.busy) return;
      if (net) { if (net.meta.state !== 'lobby') return; audio.chime(660, 0.3, 0.25); if (net.host) { if (this.roster.length > 1 && [...net.players].every(([id, p]) => id === net.me || p.r)) net.start(); } else net.setReady(!net.players.get(net.me)?.r); return; }
      this._cancel(); this.asking = null;
      if (this.readyLanes.size) { this._unready(); this._room(); return; }
      const mark = (i) => {
        lobby.ready(i, true); this.readyLanes.add(this.roster[i].lane); audio.chime(i ? 520 + this.readyLanes.size * 40 : 660, 0.3, i ? 0.14 : 0.25); this._room();
        if (this.readyLanes.size === this.roster.length) this._later(900, () => this.race(true));
      };
      mark(0);
      this.roster.map((_, i) => i).slice(1).sort(() => Math.random() - 0.5).forEach((i, k) => this._later(350 + k * 230 + Math.random() * 120, () => mark(i)));
    },
    _unready() { this.readyLanes.clear(); this.roster.forEach((_, i) => lobby.avatars[i] && lobby.ready(i, false)); },

    async race(withStory = false) {
      audio.unlock();
      this._leave();
      this.place = 'race';
      const token = (this.token = {});
      const live = this.mode === 'online', until = () => this.netAt - online.now;
      if (withStory) { ui.show('story'); await Promise.race([ui.story(map), ...(live ? [new Promise((done) => setTimeout(done, Math.max(0, until() - 4700)))] : [])]); if (this.token !== token) return; }
      lobby.hide(); this._outside(); world.visible = true;
      this.roster[0] = { ...playerLook(), lane: this.roster[0].lane, id: this.roster[0].id };
      characters = this.roster.map((look) => (look.remote ? new RemoteCharacter(assets, engine.scene, look) : new Character(physics, assets, engine.scene, look)));
      race.setup(characters, SKILL[live ? net.meta.skill : settings.skill] ?? SKILL.biasa);
      race.apart = live; ui.cheats(storage.admin, false);
      characters[0].avatar.tag.visible = false;
      this.boxes = 0; this.scored = false; ui.raceKind(this.mode);
      input.reset(); input.enabled = false;
      ui.clearMessages(); ui.raceStart(race.runners);
      camera.snap(characters[0].position, world.start.yaw);
      if (withStory) ui.openDoors(); else ui.show('hud');
      input.lockPointer();
      if (live) this._later(Math.max(0, until() - 3990), () => race.begin(Math.min(3.99, Math.max(0.02, until() / 1000))));
      else this._later(withStory ? 700 : 100, () => race.begin());
    },

    pause() {
      if (this.mode === 'online' && this.place === 'race') { if (!['racing', 'countdown'].includes(race.state)) return; this.held = true; input.enabled = false; input.reset(); input.releasePointer(); ui.show('pause'); return; }
      if (engine.paused || this.place !== 'race' || !['ready', 'racing', 'countdown'].includes(race.state)) return;
      engine.paused = true; input.enabled = false; input.reset(); input.releasePointer(); audio.steps(false);
      ui.show('pause');
      if (cheats.used) document.getElementById('pauseNote').textContent = 'Cheat dipakai, jadi balapan ini tidak dihitung.';
    },
    // ---- cheat admin ----
    cheats() {
      if (!storage.admin || this.place !== 'race' || race.state !== 'racing') return;
      this.pause(); this.cheatNote = this.mode === 'online' && !net?.host ? 'Di room online, cheat hanya bisa dipakai tuan room.' : this.mode === 'online' ? 'Semua pemain diberi tahu, dan kamu finis di luar peringkat.' : cheats.used ? 'Balapan ini tidak dihitung.' : 'Begitu dipakai, balapan ini tidak dihitung.';
      ui.cheatPanel(cheats.state, this.cheatNote); ui.show('cheat');
    },
    useCheat(key) {
      if (!storage.admin || this.place !== 'race' || race.state !== 'racing') return;
      const live = this.mode === 'online';
      if (live && !net?.host) { ui.cheatPanel(cheats.state, 'Di room online, cheat hanya bisa dipakai tuan room.'); return; }
      if (!key.startsWith('go:')) { const text = cheats.toggle(key); this.sent = 0; ui.cheatPanel(cheats.state, `${text}. Balapan ini tidak dihitung.${key === 'fly' && cheats.state.fly ? ' Tahan Lompat untuk naik, ketuk Luncur untuk turun.' : ''}`); return; }
      if (live && race.time < 21 && key === 'go:win') { ui.cheatPanel(cheats.state, 'Saat online, finis baru diterima server setelah 20 detik.'); return; }
      race.flag(race.player); this.sent = 0; this.resume();
      // online: tanda cheat dikirim lebih dulu, supaya finisnya tidak memulai hitungan mundur pemain lain
      this._later(live ? 400 : 0, () => { if (race.state !== 'racing') return; camera.snap(cheats.jump(key.slice(3)), race.player.character.facing); ui.fade(); });
    },
    resume() {
      if (this.held) { this.held = false; if (race.state !== 'racing' && race.state !== 'countdown') return; input.enabled = race.state === 'racing'; input.lockPointer(); ui.show('hud'); return; }
      if (!engine.paused) return;
      engine.paused = false; input.enabled = race.state === 'racing'; input.lockPointer();
      ui.show('hud');
    },

    /** Gerakan sapaan; kadang bot di ruangan membalas. */
    emote(state) {
      if (net) { net.emote(state); audio.play('jump', { volume: 0.3, rate: 1.2 }); return; }
      lobby.emote(0, state); audio.play('jump', { volume: 0.3, rate: 1.2 });
      if (state !== 'sit') this.roster.forEach((_, i) => { if (i && Math.random() < 0.4) this._later(400 + Math.random() * 700, () => { if (lobby.avatars[i] && !this.readyLanes.size) lobby.emote(i, state); }); });
    },
    apply(name, value) {
      if (name === 'quality') engine.setQuality(value);
      if (name === 'muted') audio.setMuted(value);
      if (name === 'sensitivity') camera.sensitivity = value;
    },

    /** Ganti arena dari ruang pertandingan. */
    async map(step) {
      if (this.busy || this.readyLanes.size) return;
      if (net) { if (net.host && net.meta.state === 'lobby') net.setMap(MAPS[(MAPS.indexOf(map) + step + MAPS.length) % MAPS.length].id); return; }
      await this._map(MAPS[(MAPS.indexOf(map) + step + MAPS.length) % MAPS.length]);
    },
    async _map(next, keep = true) {
      this.busy = true;
      hub.mapLoading(next);
      try { await new Promise((done) => setTimeout(done, 40)); await openMap(next); if (keep) storage.setSetting('map', next.id); } finally { this.busy = false; }
      this._room();
    },

    _plaza() { if (plaza.group.visible) return; lobby.hide(); world.visible = false; const guests = []; while (guests.length < 3) guests.push(pickBot([playerLook(), ...guests])); plaza.show(playerLook(), guests, world.environment); engine.fx.look(PLAZA_LOOK); },
    _outside() { if (!plaza.group.visible) return; plaza.hide(); engine.fx.look(map); },
    _later(ms, action) { this.timers.push(setTimeout(action, ms)); },
    _cancel() { this.timers.forEach(clearTimeout); this.timers = []; },
    _leave() {
      this._cancel(); this.token = null; this.resultAt = null; this.held = false;
      engine.paused = false;
      input.enabled = false; input.reset(); input.releasePointer();
      audio.steps(false);
      clearRace();
      if (this.readyLanes.size) this._unready();
    },
  };
  input.onPause = () => (engine.paused || game.held ? game.resume() : game.pause());
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (game.mode !== 'online') game.pause(); online.flush(); } });
  addEventListener('pagehide', () => online.flush());
  setInterval(() => game._netWatch(), 1000);
  for (const [name, value] of Object.entries(settings)) game.apply(name, value);

  const command = () => {
    if (!input.enabled) return { x: 0, z: 0, jump: false, jumpHeld: true, slide: false, dash: false, dashTap: false };
    const { x, y } = input.move, sin = Math.sin(camera.yaw), cos = Math.cos(camera.yaw);
    if (input.takeFury()) race.player.character.useFury();
    return { x: sin * y - cos * x, z: cos * y + sin * x, jump: input.takeJump(), jumpHeld: input.jumpHeld, slide: input.takeSlide(), dash: input.dashHeld, dashTap: input.takeDash() };
  };

  const react = (r) => {
    const c = r.character, mine = r === race.player, heard = mine || near(c.position, 16), volume = mine ? 1 : 0.3;
    for (const event of c.takeEvents()) {
      if (mine && event === 'ready') { ui.flash('Fury siap!', 'small gold'); audio.chime(990, 0.5, 0.25); }
      if (!heard) continue;
      if (event === 'jump') { audio.play('jump', { volume: 0.45 * volume }); particles.burst(c.position, 4); }
      if (event === 'double') { audio.play('jump', { volume: 0.45 * volume, rate: 1.3 }); particles.burst(c.position, 6); }
      if (event === 'land') { audio.play('land', { volume: 0.5 * volume }); particles.burst(c.position, 5); }
      if (event === 'slide') { audio.play('land', { volume: 0.4 * volume, rate: 0.7 }); particles.burst(c.position, 8); }
      if (event === 'fury') { audio.chime(330, 0.8, 0.3 * volume); particles.burst(c.position, 14, { lift: 6, speed: 5 }); if (mine) ui.flash('FURY!', 'gold'); }
      if (event === 'sonic') { audio.chime(520, 0.4, 0.25 * volume); particles.burst(c.position, 14, { speed: 7, lift: 2, color: 0xff7a3a }); if (mine) ui.flash('Sonic Dash!', 'small gold'); }
      if (event === 'landing-dash') { audio.chime(740, 0.35, 0.22 * volume); particles.burst(c.position, 12, { speed: 6, lift: 2, color: 0x9ff0ff }); if (mine) ui.flash('Mendarat kilat!', 'small gold'); }
      if (event === 'grab' && mine) ui.flash('Lompat! Lompat! Lompat!', 'small gold');
      if (event === 'tap') audio.play('land', { volume: 0.3 * volume, rate: 1.6 });
      if (event === 'hit') { audio.play('break', { volume: 0.6 * volume, rate: 0.8 }); particles.burst(c.position, 10, { lift: 5 }); if (mine) { camera.shake = 0.5; navigator.vibrate?.(60); } }
    }
    const trail = itemById(c.look.worn?.trail), pace = Math.hypot(c.velocity.x, c.velocity.z);
    if (trail && near(c.position, 32) && pace > 7 && Math.random() < 0.35) particles.burst(c.position, 1, { size: 1.1, lift: 1.5, color: (trail.colors ?? [0xffffff])[Math.floor(clock * 7) % (trail.colors?.length ?? 1)] });
    if (heard && c.dashing && Math.random() < 0.4) particles.burst(c.position, 1, { color: 0x9ff0ff });
    if (heard && (c.fury > 0 || c.sliding > 0) && Math.random() < 0.3) particles.burst(c.position, 1);
  };

  engine.onUpdate = (dt) => {
    clock += dt;
    if (game.place !== 'race' || !characters.length) return;
    world.update(dt);
    race.update(dt, command());
    if (game.mode === 'online') game._netTick(dt);
    physics.step();
    for (const r of race.runners) react(r);
  };

  engine.onRender = (alpha, dt) => {
    if (plaza.group.visible) {
      engine.ground = PLAZA_HEIGHT;
      plaza.update(dt);
      plaza.frame(engine.camera, dt, camera.reduced, game.place === 'panel' ? Math.min(0.66, (sheet.offsetWidth + 20) / innerWidth) : 0);
      if (game.place === 'home' && !camera.reduced && clock - game.slideClock > 6) game.turn(1);
      world.environment.update(clock, plaza.focus);
      const trail = game.place === 'panel' && (game.kind === 'bag' ? itemById(storage.wardrobe.worn.trail) : itemById(game.picked));
      if (trail?.slot === 'trail' && Math.random() < dt * 14) particles.burst(plaza.focus, 1, { size: 1.2, lift: 2.5, speed: 2.5, color: (trail.colors ?? [0xffffff])[Math.floor(clock * 7) % (trail.colors?.length ?? 1)] });
      particles.update(dt);
      return;
    }
    if (lobby.group.visible) {
      engine.ground = null;
      lobby.update(dt);
      lobby.frame(engine.camera, clock, dt, camera.reduced);
      world.environment.update(clock, lobby.focus);
      particles.update(dt);
      return;
    }
    if (!characters.length) return;
    const player = race.player, me = player.character, speed = Math.hypot(me.velocity.x, me.velocity.z);
    for (const c of characters) c.render(alpha, dt);
    ear.copy(me.position);
    if (race.state === 'finished') camera.orbit(me.root.position, me.facing, clock, dt);
    else { camera.look(input.takeLook(), dt); camera.follow(me.root.position, speed, race.time > 0 ? player.tracker.yaw : world.start.yaw, dt); }
    // Pelari lain yang tepat di depan lensa disembunyikan sejenak
    for (const c of characters) {
      if (c === me) continue;
      const d = c.root.position.distanceTo(engine.camera.position);
      if (d < 2.6) c.root.visible = false;
      c.avatar.detail(d < 20, d < 34);
    }
    engine.ground = player.tracker.ground;
    world.render(alpha, dt, me.root.position);
    particles.update(dt);
    audio.steps(!engine.paused && race.state === 'racing' && me.grounded && me.sliding <= 0 && !me.gliding && speed > 2, 0.75 + speed / 18);
    ui.race(race);
    if (game.resultAt && clock > game.resultAt && clock - resultTick > 0.4) {
      const first = resultTick < game.resultAt;
      resultTick = clock;
      ui.ranking(race, game.note);
      if (first && !game.scored) { resultTick = 0; return; } // hadiah online dihitung sebentar lagi
      if (first) ui.show('result');
    }
  };

  // Seret di lobi untuk memutar pelari
  let grip = null;
  canvas.addEventListener('pointerdown', (e) => { if (plaza.group.visible) grip = e.clientX; });
  addEventListener('pointermove', (e) => { if (grip !== null && plaza.group.visible) { plaza.spin(e.clientX - grip); grip = e.clientX; } });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { grip = null; });

  game.menu();
  plaza.frame(engine.camera, 10, true, false);
  engine.advance(0.016); // siapkan lobi selagi tertutup, supaya masuknya mulus
  // iOS kadang menyisakan halaman tergeser setelah HP diputar
  addEventListener('orientationchange', () => setTimeout(() => { scrollTo(0, 0); engine.resize(); }, 350));
  engine.covered = () => game.place === 'menu';
  engine.start();
  ui.google({ show: online.configured, name: '', busy: true });
  online.start(onUser, { config: () => game._config(), gift: (gift) => game._gift(gift), content: (data) => game._content(data) });
  game._config();
  window.RUNIVERSE = { engine, get world() { return world; }, get physics() { return physics; }, camera, race, input, game, lobby, plaza, storage, ui, assets, photos, online, get net() { return net; } };
}

boot().catch((error) => {
  console.error(error);
  document.getElementById('loadText').textContent = 'Arena gagal dimuat. Periksa koneksi lalu muat ulang halaman. (' + error.message + ')';
  document.getElementById('loading').classList.add('failed');
});
