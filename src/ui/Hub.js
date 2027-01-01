import { $, element, formatTime } from './dom.js';
import { icon, logo } from './icons.js';

const TITLES = { shop: 'Toko', bag: 'Tas', heroes: 'Karakter', quests: 'Misi', records: 'Peringkat', account: 'Akun', match: 'Room Sendiri', friends: 'Teman', gems: 'Permata', event: 'Event', calendar: 'Hadiah Harian', mail: 'Pesan', news: 'Pemberitahuan' };
const SLOTS = { head: 'Kepala', back: 'Punggung', trail: 'Jejak lari' };
const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
const symbol = (name) => { const t = document.createElement('template'); t.innerHTML = icon(name); return t.content.firstChild; };
const price = (i) => (i.gems ? `${i.gems} permata` : `${i.price} koin`);
const button = (text, act, arg, className = '') => { const b = element('button', { className }, ...(Array.isArray(text) ? text : [text])); b.dataset.do = act; if (arg !== undefined) b.dataset.arg = arg; return b; };
const image = (src, alt = '') => { const i = element('img'); i.src = src; i.alt = alt; i.draggable = false; return i; };
const choice = (act, options, current) => element('div', { className: 'chips' }, ...options.map(([value, text]) => { const b = button(text, act, value); b.setAttribute('aria-pressed', String(value) === String(current)); return b; }));
const meter = (have, goal) => { const bar = element('i'); bar.style.width = `${Math.min(100, (have / goal) * 100)}%`; return element('div', { className: 'meter' }, bar); };

/** Lobi utama, panel-panelnya, dan ruang pertandingan. Hanya tampilan; aturannya ada di main.js. */
export class Hub {
  constructor(actions) {
    for (const slot of document.querySelectorAll('[data-logo]')) slot.innerHTML = logo();
    for (const slot of document.querySelectorAll('[data-icon]')) slot.insertAdjacentHTML('afterbegin', icon(slot.dataset.icon));
    for (const id of ['home', 'panel', 'room']) $(id).addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) actions[b.dataset.do](b.dataset.arg); });
  }

  purse({ coins, gems }) {
    for (const e of document.querySelectorAll('.coins')) e.textContent = coins.toLocaleString('id-ID');
    for (const e of document.querySelectorAll('.gems')) e.textContent = gems.toLocaleString('id-ID');
  }

  home({ name, photo, level, purse, badges, quests, board, ranked, heroPhoto }) {
    $('meName').textContent = name; $('mePhoto').src = photo;
    $('meLevel').textContent = `Lv. ${level.level}`; $('meXp').textContent = `EXP ${level.xp} / ${level.need}`;
    $('meBar').replaceChildren(...meter(level.xp, level.need).childNodes);
    this.purse(purse);
    for (const e of document.querySelectorAll('[data-badge]')) { const n = badges[e.dataset.badge]; e.hidden = !n; e.textContent = n; }
    $('rankedInfo').textContent = `${ranked.tier}, ${ranked.points} poin`;
    $('questCount').textContent = `${quests.filter((q) => q.done).length} dari ${quests.length} selesai`;
    $('questList').replaceChildren(...quests.map((q) => element('span', {}, symbol({ boxes: 'star', races: 'shoe', clean: 'shoe' }[q.metric] ?? 'crown'), element('span', { className: 'text' }, element('span', { text: q.text }), element('span', { className: 'meter' }, ...meter(q.have, q.goal).childNodes)), q.done ? Object.assign(symbol('tick'), {}) : element('small', { text: `${q.have}/${q.goal}` }))));
    const me = board.find((x) => x.me), top = board.slice(0, 3).filter((x) => !x.me);
    $('boardList').replaceChildren(...[...board.slice(0, 3), ...(me.place > 3 ? [me] : [])].map((x) => element('span', { className: `${x.me ? 'mine' : ''} ${x.place === 3 && top.length === 3 ? 'third' : ''}` }, element('span', { className: `place p${x.place}`, text: x.place }), image(heroPhoto(x.hero)), element('b', { text: x.name }), element('small', { text: x.me ? 'kamu' : 'BOT' }), element('b', { text: x.points.toLocaleString('id-ID') }))));
  }

  /** Satu lembar banner event. */
  slide(list, at) {
    const { tag, title, text, tone } = list[at];
    $('eventCard').dataset.tone = tone;
    $('eventCard').replaceChildren(element('em', { text: tag }), element('b', { text: title }), element('small', { text }));
    $('eventDots').replaceChildren(...list.map((_, i) => element('i', { className: i === at ? 'on' : '' })));
  }

  /** Kerangka panel: judul, tab, isi, dan baris bawah. */
  open(kind, { tabs = [], tab, body, foot = [] }) {
    const same = this.kind === `${kind}:${tab}`, scroll = $('panelBody').scrollTop;
    this.kind = `${kind}:${tab}`;
    $('sheet').dataset.kind = kind;
    $('panelTitle').textContent = TITLES[kind];
    $('panelTabs').hidden = !tabs.length;
    if (tabs.length) $('panelTabs').replaceChildren(...choice('tab', tabs, tab).children);
    $('panelBody').replaceChildren(...body);
    $('panelBody').scrollTop = same ? scroll : 0;
    $('panelFoot').replaceChildren(...foot);
    $('panelFoot').hidden = !foot.length;
  }

  shop({ items, tab, picked, owned, worn, coins, gems, photo }) {
    const list = items.filter((i) => i.slot === tab), item = items.find((i) => i.id === picked), has = item && owned.includes(item.id), short = item ? (item.gems ? item.gems - gems : item.price - coins) : 0;
    this.open('shop', {
      tabs: Object.entries(SLOTS), tab,
      body: [element('div', { className: 'goods' }, ...list.map((i) => {
        const b = button([image(photo(i)), element('span', { text: i.name }), element('small', { text: owned.includes(i.id) ? 'Punyamu' : i.event ? 'Hadiah event' : price(i) })], 'pick', i.id);
        b.setAttribute('aria-pressed', i.id === picked);
        return b;
      }))],
      foot: !item ? [element('p', { text: 'Ketuk barang untuk mencobanya.' })]
        : has ? [element('p', { text: `${item.name} sudah kamu miliki.` }), button(worn[item.slot] === item.id ? 'Lepas' : 'Pakai', 'wear', item.id, 'primary')]
          : item.event ? [element('p', { text: `${item.name} hanya didapat dari event.` }), button('Event', 'open', 'event')]
          : short > 0 ? [element('p', { text: item.gems ? `Kurang ${short} permata.` : `Kurang ${short} koin. Ambil hadiah misi atau balapan lagi.` }), item.gems ? button('Permata', 'open', 'gems') : button('Misi', 'open', 'quests')]
            : [element('p', { text: `${item.name}, ${price(item)}` }), button('Beli', 'buy', item.id, 'primary')],
    });
  }

  bag({ items, owned, worn, photo }) {
    const mine = items.filter((i) => owned.includes(i.id));
    this.open('bag', {
      body: mine.length ? Object.entries(SLOTS).filter(([slot]) => mine.some((i) => i.slot === slot)).flatMap(([slot, title]) => [element('h3', { text: title }), element('div', { className: 'goods' }, ...mine.filter((i) => i.slot === slot).map((i) => {
        const on = worn[slot] === i.id, b = button([image(photo(i)), element('span', { text: i.name }), element('small', { text: on ? 'Dipakai' : 'Pakai' })], 'wear', i.id);
        b.setAttribute('aria-pressed', on);
        return b;
      }))]) : [element('p', { className: 'empty', text: 'Tasmu masih kosong. Beli topi, sayap, atau jejak lari pertamamu di toko.' })],
      foot: [element('p', { text: mine.length ? `${mine.length} dari ${items.length} barang` : '' }), button('Ke toko', 'open', 'shop')],
    });
  }

  heroes({ heroes, current, photo }) {
    this.open('heroes', { body: [element('div', { className: 'goods' }, ...heroes.map((h) => {
      const b = button([image(photo(h)), element('span', { text: h.name }), element('small', { text: h.about })], 'hero', h.id);
      b.setAttribute('aria-pressed', h.id === current);
      return b;
    }))] });
  }

  quests({ tab, list }) {
    this.open('quests', {
      tabs: [['daily', 'Harian'], ['feats', 'Prestasi']], tab,
      body: [element('ul', { className: 'rows' }, ...list.map((q) => {
        const b = button(q.claimed ? 'Diambil' : q.gems ? `${q.coins} koin + ${q.gems} permata` : `${q.coins} koin`, 'claim', q.id, q.done && !q.claimed ? 'primary' : '');
        b.disabled = !q.done || q.claimed;
        return element('li', { className: q.claimed ? 'over' : '' }, element('div', {}, element('span', { text: q.text }), meter(q.have, q.goal), element('small', { text: `${q.have}/${q.goal}` })), b);
      }))],
      foot: [element('p', { text: tab === 'daily' ? 'Misi harian berganti setiap tengah malam.' : 'Prestasi cukup diraih sekali.' })],
    });
  }

  records({ tab, maps, photo, board, heroPhoto, season, ranked }) {
    const tabs = [['season', 'Musim ini'], ['times', 'Rekor arena']];
    if (tab === 'times') {
      this.open('records', { tabs, tab, body: [element('ul', { className: 'rows maps' }, ...maps.map(({ map, times }) => element('li', {}, image(photo(map)),
        element('div', {}, element('span', { text: map.name }), times.length ? element('ol', {}, ...times.map((t) => element('li', { text: formatTime(t) }))) : element('small', { text: 'Belum pernah finis di sini' })))))] });
      return;
    }
    this.open('records', { tabs, tab,
      body: [element('p', { text: `Musim ${season}. ${ranked.next ? `${ranked.next - ranked.points} poin lagi ke ${ranked.nextName}.` : 'Kamu di tingkat tertinggi.'}` }), element('ul', { className: 'rows' }, ...board.map((x) => element('li', { className: x.me ? 'mine' : '' }, element('b', { text: x.place }), image(heroPhoto(x.hero)), element('div', {}, element('span', { text: x.name }), element('small', { text: x.me ? `Kamu, ${ranked.tier}` : 'Bot' })), element('b', { text: x.points.toLocaleString('id-ID') }))))],
      foot: [element('p', { text: 'Lawan di papan ini adalah bot.' }), button('Balapan', 'queue', 'ranked', 'primary')],
    });
  }

  /** Daftar umum: judul, keterangan, kemajuan, dan tombol di tiap baris. */
  list(kind, { intro, rows, foot }) {
    this.open(kind, { body: [...(intro ? [element('p', { text: intro })] : []), ...(rows.length ? [element('ul', { className: 'rows' }, ...rows.map((x) => {
      const side = (x.acts ?? []).map(([text, act, arg, tone = '', off]) => { const b = button(text, act, arg, tone); b.disabled = Boolean(off); return b; });
      return element('li', { className: x.dim ? 'over' : '' }, ...(x.img ? [image(x.img)] : x.icon ? [symbol(x.icon)] : []), element('div', {}, element('span', { text: x.title }), ...(x.goal ? [meter(x.have, x.goal)] : []), ...(x.text ? [element('small', { text: x.text })] : [])), ...(side.length > 1 ? [element('div', { className: 'pair' }, ...side)] : side));
    }))] : [])], foot: foot ? [element('p', { text: foot[0] }), ...(foot[1] ? [button(...foot[1])] : [])] : [] });
  }

  calendar({ days, day, ready, text }) {
    this.open('calendar', {
      body: [element('div', { className: 'days' }, ...days.map((d, i) => element('div', { className: i === day && ready ? 'now' : i < day ? 'past' : '' }, element('b', { text: `Hari ${i + 1}` }), symbol(i < day ? 'tick' : d.gems ? 'gem' : 'coin'), element('span', { text: text(d) }))))],
      foot: [element('p', { text: ready ? 'Hadiah hari ini siap diambil.' : 'Sudah diambil. Kembali lagi besok.' }), ...(ready ? [button('Ambil', 'claimCalendar', undefined, 'primary')] : [])],
    });
  }

  friends({ friends, heroPhoto, maps, mine, code, note, asking }) {
    const area = element('textarea');
    Object.assign(area, { id: 'friendCode', value: code, rows: 2, placeholder: 'Tempel kode kartu temanmu di sini', spellcheck: false }); area.setAttribute('aria-label', 'Kode kartu teman'); area.addEventListener('keydown', (e) => e.stopPropagation());
    this.open('friends', { body: [
      element('p', { text: 'Main bareng secara langsung belum ada. Untuk sekarang, tukar kode kartu lalu adu waktu terbaik di tiap arena.' }),
      area, element('div', { className: 'row' }, button('Salin kartuku', 'copyCard'), button('Tambah teman', 'addFriend')), element('p', { className: 'note', text: note }),
      ...friends.flatMap((f) => [element('ul', { className: 'rows' }, element('li', {}, image(heroPhoto(f.hero)), element('div', {}, element('span', { text: f.name }), element('small', { text: `Level ${f.level}, ${f.points} poin` })), button(asking === f.name ? 'Yakin?' : 'Hapus', 'dropFriend', f.name)),
        ...maps.filter((m) => f.best[m.id]).map((m) => { const me = mine(m.id), ahead = me !== null && me < f.best[m.id]; return element('li', {}, element('div', {}, element('span', { text: `${m.name}: ${formatTime(f.best[m.id])}` }), element('small', { text: me === null ? 'Kamu belum punya waktu' : `${ahead ? 'Kamu unggul' : 'Kamu tertinggal'}, ${formatTime(me)}` })), button('Kejar', 'chase', `${m.id}|${f.best[m.id]}|${f.name}`, 'primary')); }))]),
    ] });
  }
  get friendCode() { return $('friendCode').value; }

  account({ name, level, stats, since, note = '', code = '', sure }) {
    const field = element('input'), area = element('textarea');
    Object.assign(field, { id: 'accountName', value: name, maxLength: 12, autocomplete: 'off' });
    Object.assign(area, { id: 'saveCode', value: code, rows: 2, placeholder: 'Tempel kode simpanan di sini', spellcheck: false });
    area.setAttribute('aria-label', 'Kode simpanan');
    for (const e of [field, area]) e.addEventListener('keydown', (k) => { k.stopPropagation(); if (k.key === 'Enter' && e === field) e.blur(); });
    field.addEventListener('change', () => this.onName(field.value));
    const rate = stats.races ? `${Math.round((stats.wins / stats.races) * 100)}%` : '–', minutes = Math.round(stats.seconds / 60);
    const figures = [['Balapan', stats.races], ['Menang', stats.wins], ['Persentase menang', rate], ['Tiga besar', stats.podium], ['Tanpa jatuh', stats.clean], ['Jatuh', stats.falls], ['Kotak bintang', stats.boxes], ['Lari sendiri', stats.solo], ['Waktu di lintasan', `${minutes} mnt`]];
    const label = element('label', { className: 'field', text: 'Nama pelari' }); label.append(field);
    this.open('account', { body: [
      label,
      element('div', { className: 'level' }, element('b', { text: `Level ${level.level}` }), meter(level.xp, level.need), element('small', { text: `${level.xp}/${level.need} XP` })),
      element('dl', { className: 'figures' }, ...figures.map(([k, v]) => element('div', {}, element('dd', { text: v }), element('dt', { text: k })))),
      element('h3', { text: 'Simpanan' }),
      element('p', { text: `Tersimpan di peramban ini sejak ${new Date(`${since}T12:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}. Untuk pindah perangkat, salin kodenya lalu pulihkan di sana.` }),
      area, element('div', { className: 'row' }, button('Salin kode', 'copyCode'), button('Pulihkan', 'restore')),
      element('p', { className: 'note', text: note }),
      button(sure ? 'Ketuk lagi untuk menghapus semuanya' : 'Hapus data pemain', 'wipe', undefined, 'danger'),
    ] });
  }
  get code() { return $('saveCode').value; }

  match({ maps, photo, best, draft, editing }) {
    this.open('match', {
      body: [element('h3', { text: 'Arena' }), element('div', { className: 'goods arenas' }, ...maps.map((m) => {
        const b = button([image(photo(m)), element('span', { text: m.name }), element('small', { text: best(m.id) === null ? stars(m.stars) : `${stars(m.stars)} ${formatTime(best(m.id))}` })], 'draft', `map:${m.id}`);
        b.setAttribute('aria-pressed', m.id === draft.map);
        return b;
      })),
      element('h3', { text: 'Jumlah pelari' }), choice('draft', [['rivals:0', 'Sendiri'], ['rivals:3', '4'], ['rivals:5', '6'], ['rivals:7', '8']], `rivals:${draft.rivals}`),
      ...(draft.rivals ? [element('h3', { text: 'Kemampuan lawan' }), choice('draft', [['skill:santai', 'Santai'], ['skill:biasa', 'Biasa'], ['skill:jago', 'Jago']], `skill:${draft.skill}`)] : [])],
      foot: [element('p', { text: draft.rivals ? 'Lawanmu adalah bot.' : 'Kejar rekormu sendiri tanpa lawan.' }), button(editing ? 'Simpan' : 'Buat room', 'enterRoom', undefined, 'primary')],
    });
  }

  /** Ruang pertandingan: delapan tempat sesuai jalur di lantai. */
  room({ map, best, roster, ready, photo, host, purse, asking }) {
    this.purse(purse);
    $('roomHost').textContent = `Room ${host}`;
    $('mapName').textContent = map.name;
    $('mapInfo').textContent = `${stars(map.stars)}  ${best === null ? 'Belum ada rekor' : formatTime(best)}`;
    const locked = ready.size > 0;
    $('seats').replaceChildren(...Array.from({ length: 8 }, (_, lane) => {
      const r = roster.find((x) => x.lane === lane);
      if (!r) { const b = button([element('b', { text: '+' }), element('span', { text: 'Bot' })], 'seat', lane, 'free'); b.disabled = locked; b.setAttribute('aria-label', `Tambah bot di jalur ${lane + 1}`); return b; }
      const on = ready.has(lane), leaving = asking === lane;
      const b = button([image(photo(r)), element('span', { text: r.name }), element('small', { text: leaving ? 'Keluarkan?' : on ? 'Siap' : r.bot ? 'Bot' : 'Kamu' })], 'seat', lane, `${on ? 'on' : ''} ${r.bot ? '' : 'me'} ${leaving ? 'leaving' : ''}`);
      b.disabled = locked || !r.bot;
      b.setAttribute('aria-label', r.bot ? `${r.name}, bot. Ketuk untuk mengeluarkan` : `${r.name}, kamu`);
      return b;
    }));
    $('ready').replaceChildren(element('span', { text: locked ? 'Batal' : roster.length > 1 ? 'Siap!' : 'Mulai!' }), ...(locked ? [element('small', { text: `${ready.size}/${roster.length} siap` })] : []));
    $('ready').classList.toggle('on', locked);
    for (const b of $('room').querySelectorAll('[data-lock]')) b.disabled = locked;
  }

  mapLoading(map) { $('mapName').textContent = map.name; $('mapInfo').textContent = 'Menyiapkan arena…'; }
}
