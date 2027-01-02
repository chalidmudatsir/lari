import { FIREBASE } from '../backend/firebase-config.js';
import { $, element, formatTime } from './dom.js';
import { GOOGLE } from './google.js';
import { icon, logo } from './icons.js';
import { ATTRIBUTES, COSTUMES, MASTERY, MAX_LEVEL, PASSIVES, PASSIVE_LEVEL, UPGRADE_CAP, UPGRADE_COST, UPGRADE_EVERY, masteryOf, rankOf, upgradePoints } from '../character/growth.js';

const TITLES = { shop: 'Toko', bag: 'Tas', heroes: 'Karakter', quests: 'Misi', records: 'Peringkat', account: 'Akun', match: 'Main Bareng', choose: 'Pilih Data', friends: 'Teman', gems: 'Permata', event: 'Event', calendar: 'Hadiah Harian', mail: 'Pesan', news: 'Pemberitahuan', admin: 'Panel Admin' };
const SHOP_TABS = [['char', 'Karakter'], ['head', 'Kepala'], ['back', 'Punggung'], ['trail', 'Jejak'], ['item', 'Item']];
const SLOTS = { head: 'Kepala', back: 'Punggung', trail: 'Jejak lari' };
const googleButton = () => { const t = document.createElement('template'); t.innerHTML = GOOGLE; const b = button([t.content.firstChild, 'Masuk dengan Google'], 'signIn', undefined, 'google'); return b; };
const ADMIN_TABS = [['aku', 'Akunku'], ['orang', 'Pemain'], ['info', 'Umum'], ['ruang', 'Room']];
const ROOM_TABS = [['online', 'Online'], ['bot', 'Lawan bot']];
const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
const symbol = (name) => { const t = document.createElement('template'); t.innerHTML = icon(name); return t.content.firstChild; };
const price = (i) => (i.gems ? `${i.gems} permata` : `${i.price} koin`);
const button = (text, act, arg, className = '') => { const b = element('button', { className }, ...(Array.isArray(text) ? text : [text])); b.dataset.do = act; if (arg !== undefined) b.dataset.arg = arg; return b; };
const image = (src, alt = '') => { const i = element('img'); i.src = src; i.alt = alt; i.draggable = false; return i; };
const choice = (act, options, current) => element('div', { className: 'chips' }, ...options.map(([value, text]) => { const b = button(text, act, value); b.setAttribute('aria-pressed', String(value) === String(current)); return b; }));
/** Keterangan papan peringkat selama belum ada isinya. */
const boardText = ({ state }) => ({ packed: 'Peringkat global hanya ada di situs RUNIVERSE.', out: 'Masuk dengan Google untuk ikut peringkat.', nodb: 'Peringkat belum bisa dimuat.', loading: 'Memuat peringkat…', in: 'Belum ada yang balapan peringkat musim ini. Jadilah yang pertama!' })[state];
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

  home({ admin, name, photo, level, purse, badges, quests, board, ranked, heroPhoto }) {
    $('adminButton').hidden = !admin;
    $('meName').textContent = name; $('mePhoto').src = photo;
    $('meLevel').textContent = `Lv. ${level.level}`; $('meXp').textContent = `EXP ${level.xp} / ${level.need}`;
    $('meBar').replaceChildren(...meter(level.xp, level.need).childNodes);
    this.purse(purse);
    for (const e of document.querySelectorAll('[data-badge]')) { const n = badges[e.dataset.badge]; e.hidden = !n; e.textContent = n; }
    $('rankedInfo').textContent = `${ranked.tier}, ${ranked.points} poin`;
    $('questCount').textContent = `${quests.filter((q) => q.done).length} dari ${quests.length} selesai`;
    $('questList').replaceChildren(...quests.map((q) => element('span', {}, symbol({ boxes: 'star', races: 'shoe', clean: 'shoe' }[q.metric] ?? 'crown'), element('span', { className: 'text' }, element('span', { text: q.text }), element('span', { className: 'meter' }, ...meter(q.have, q.goal).childNodes)), q.done ? Object.assign(symbol('tick'), {}) : element('small', { text: `${q.have}/${q.goal}` }))));
    const { rows } = board, me = rows.find((x) => x.me), top = rows.slice(0, 3).filter((x) => !x.me);
    $('boardList').replaceChildren(...(rows.length ? [] : [element('span', { className: 'none', text: boardText(board) })]), ...[...rows.slice(0, 3), ...(me && !rows.slice(0, 3).includes(me) ? [me] : [])].map((x) => element('span', { className: `${x.me ? 'mine' : ''} ${x.place === 3 && top.length === 3 ? 'third' : ''}` }, element('span', { className: `place p${x.place}`, text: x.place }), image(heroPhoto(x.hero)), element('b', { text: x.name }), element('small', { text: x.me ? 'kamu' : '' }), element('b', { text: x.points.toLocaleString('id-ID') }))));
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
    const slid = $('panelBody').querySelector('.strip')?.scrollLeft ?? 0;
    $('panelBody').replaceChildren(...body);
    const strip = $('panelBody').querySelector('.strip');
    if (strip) { strip.scrollLeft = slid; const on = strip.querySelector('[aria-pressed=true]'); if (on && (on.offsetLeft < strip.scrollLeft || on.offsetLeft + on.offsetWidth > strip.scrollLeft + strip.clientWidth)) strip.scrollLeft = on.offsetLeft - 20; }
    $('panelBody').scrollTop = same ? scroll : 0;
    $('panelFoot').replaceChildren(...foot);
    $('panelFoot').hidden = !foot.length;
  }

  shop({ items, tab, picked, owned, worn, coins, gems, photo }) {
    const list = items.filter((i) => i.slot === tab), item = items.find((i) => i.id === picked), has = item && owned.includes(item.id), short = item ? (item.gems ? item.gems - gems : item.price - coins) : 0;
    this.open('shop', {
      tabs: SHOP_TABS, tab,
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

  /** Barang sekali pakai. */
  itemShop({ card, have, coins, gems }) {
    const pay = (purse, icon, off) => Object.assign(button([symbol(icon), String(card[purse])], 'buyCard', purse, 'primary pay'), { disabled: off });
    this.open('shop', { tabs: SHOP_TABS, tab: 'item',
      body: [element('ul', { className: 'rows' }, element('li', {}, symbol('quests'), element('div', {}, element('span', { text: card.name }), element('small', { text: 'Sekali pakai, untuk satu kali ganti nama pelari.' })), element('b', { text: `x${have.cards}` }))),
        element('p', { text: have.free ? 'Ganti nama pertamamu masih gratis, jadi kartu ini belum kamu perlukan.' : 'Pakai kartunya di menu Akun.' }), button('Ganti nama di Akun', 'open', 'account')],
      foot: [pay('coins', 'coin', coins < card.coins), element('p', { text: coins < card.coins && gems < card.gems ? 'Saldo belum cukup' : 'atau' }), pay('gems', 'gem', gems < card.gems)] });
  }

  bag({ cards, items, owned, worn, photo }) {
    const mine = items.filter((i) => owned.includes(i.id));
    this.open('bag', {
      body: [...(cards ? [element('ul', { className: 'rows' }, element('li', {}, symbol('quests'), element('div', {}, element('span', { text: 'Kartu Ganti Nama' }), element('small', { text: `${cards} kartu` })), button('Pakai', 'open', 'account', 'primary')))] : []), ...(mine.length ? Object.entries(SLOTS).filter(([slot]) => mine.some((i) => i.slot === slot)).flatMap(([slot, title]) => [element('h3', { text: title }), element('div', { className: 'goods' }, ...mine.filter((i) => i.slot === slot).map((i) => {
        const on = worn[slot] === i.id, b = button([image(photo(i)), element('span', { text: i.name }), element('small', { text: on ? 'Dipakai' : 'Pakai' })], 'wear', i.id);
        b.setAttribute('aria-pressed', on);
        return b;
      }))]) : [element('p', { className: 'empty', text: 'Tasmu masih kosong. Beli topi, sayap, atau jejak lari pertamamu di toko.' })])],
      foot: [element('p', { text: mine.length ? `${mine.length} dari ${items.length} barang` : '' }), button('Ke toko', 'open', 'shop')],
    });
  }

  /** Deretan foto karakter yang bisa digeser. */
  #strip(heroes, { act, focus, photo, owns, note }) {
    return element('div', { className: 'strip' }, ...heroes.map((h) => {
      const has = owns(h.id), b = button([image(photo(h)), element('span', { text: h.name }), element('small', { text: note(h, has) })], act, h.id, has ? '' : 'locked');
      if (h.icon) { const mark = symbol(h.icon); mark.classList.add('mark'); b.append(mark); }
      b.setAttribute('aria-pressed', h.id === focus);
      return b;
    }));
  }

  /** Lima statistik; tambahan dari upgrade digambar dengan warna berbeda. */
  #stats(hero, growth, side) {
    return element('ul', { className: 'stats' }, ...ATTRIBUTES.map(([key, name]) => {
      const base = hero.stats[key], extra = (growth?.up[key] ?? 0) * 0.5, bar = element('i'), plus = element('u'), track = element('div', { className: 'meter' }, bar, plus);
      bar.style.width = `${(base / 11) * 100}%`; plus.style.width = `${(extra / 11) * 100}%`;
      return element('li', {}, element('span', { text: name }), track, element('b', { text: String(base + extra).replace('.', ',') }), ...(side ? [side(key)] : []));
    }));
  }
  #passive(hero, level) {
    if (!hero.passive) return element('p', { text: 'Serba rata dan tanpa skill pasif. Jumlah statistiknya sama dengan karakter premium.' });
    const { name, text } = PASSIVES[hero.passive], open = level >= PASSIVE_LEVEL;
    return element('div', { className: 'passive' }, symbol(open ? hero.icon : 'lock'), element('div', {}, element('b', { text: name }), element('small', { text: open ? text : `${text} Terbuka di Lv. ${PASSIVE_LEVEL}.` })));
  }

  /** Toko karakter: bayar dengan koin atau permata. */
  heroShop({ heroes, focus, photo, owns, coins, gems, busy }) {
    const hero = heroes.find((h) => h.id === focus), has = hero && owns(hero.id);
    this.open('shop', {
      tabs: SHOP_TABS, tab: 'char',
      body: [this.#strip(heroes, { act: 'pickHero', focus, photo, owns, note: (h, mine) => (mine ? 'Punyamu' : h.premium ? 'Premium' : `${h.price.coins} koin`) }),
        ...(hero ? [element('div', { className: 'who' }, element('h3', { text: hero.name }), element('small', { text: busy ? 'Memuat…' : hero.about })), this.#passive(hero, PASSIVE_LEVEL), this.#stats(hero)]
          : [element('p', { text: 'Jumlah statistik semua karakter sama, 40. Premium beda gaya main, bukan lebih kuat.' })])],
      foot: !hero ? [element('p', { text: 'Ketuk karakter untuk mencobanya di panggung.' })]
        : has ? [element('p', { text: `${hero.name} sudah kamu miliki.` }), button('Lihat', 'showHero', hero.id, 'primary')]
          : [Object.assign(button([symbol('coin'), hero.price.coins.toLocaleString('id-ID')], 'buyHero', `${hero.id}|coins`, 'primary pay'), { disabled: coins < hero.price.coins }), element('p', { text: coins < hero.price.coins && gems < hero.price.gems ? 'Saldo belum cukup' : 'atau' }), Object.assign(button([symbol('gem'), String(hero.price.gems)], 'buyHero', `${hero.id}|gems`, 'primary pay'), { disabled: gems < hero.price.gems })],
    });
  }

  /** Koleksi karakter dan perkembangannya. */
  heroes({ tab, heroes, focus, current, photo, owns, growth, costume, coins, admin }) {
    const hero = heroes.find((h) => h.id === focus), g = growth(focus), rank = rankOf(g.xp), mastery = masteryOf(g.mastery), points = upgradePoints(g);
    const head = element('div', { className: 'who' }, element('h3', { text: hero.name }), element('b', { text: `Lv. ${rank.level}` }), meter(rank.xp, rank.need), element('small', { text: rank.level === MAX_LEVEL ? 'Maksimal' : `${rank.xp}/${rank.need}` }));
    const views = {
      skill: () => [this.#passive(hero, rank.level), this.#stats(hero, g)],
      up: () => [element('p', { text: `${points} poin upgrade. Kamu dapat 1 poin tiap ${UPGRADE_EVERY} level, biayanya ${UPGRADE_COST} koin, dan batasnya ${UPGRADE_CAP} per atribut. Tidak dihitung di Balap Peringkat.` }), this.#stats(hero, g, (key) => {
        const n = g.up[key] ?? 0, b = button(n >= UPGRADE_CAP ? 'Penuh' : '+0,5', 'upgrade', key, points && n < UPGRADE_CAP ? 'primary' : ''); b.disabled = !points || n >= UPGRADE_CAP || coins < UPGRADE_COST; b.setAttribute('aria-label', `Upgrade ${key}`); return b;
      })],
      look: () => [element('p', { text: 'Kostum hanya mengganti tampilan, tidak menambah statistik.' }), element('div', { className: 'goods' }, ...COSTUMES.map((c, n) => {
        const state = costume(focus, n), b = button([element('i', { className: `dye d${n}` }), element('span', { text: c.name }), element('small', { text: g.costume === n ? 'Dipakai' : { on: 'Pakai', buy: `${c.price} koin`, level: `Lv. ${c.level}`, mastery: `Mastery ${MASTERY[c.mastery]?.name}` }[state] })], 'costume', n);
        b.setAttribute('aria-pressed', g.costume === n); b.disabled = state === 'level' || state === 'mastery' || (state === 'buy' && coins < c.price); return b;
      })), element('div', { className: 'row' }, button('Buka Tas', 'open', 'bag'), button('Aksesori di toko', 'open', 'shop'))],
      mastery: () => [element('p', { text: `Mastery ${mastery.name}, ${g.mastery} poin. Juara memberi 5 poin, tanpa jatuh menambah 1.` }), element('ul', { className: 'rows' }, ...MASTERY.slice(1).map((m, i) => element('li', { className: mastery.rank > i ? 'mine' : '' }, symbol(mastery.rank > i ? 'tick' : 'crown'), element('div', {}, element('span', { text: m.name }), meter(Math.min(g.mastery, m.at), m.at), element('small', { text: `${Math.min(g.mastery, m.at)}/${m.at}. Hadiah ${m.coins} koin${m.gems ? ` + ${m.gems} permata` : ''}${COSTUMES.some((c) => c.mastery === i + 1) ? ' + kostum Emas' : ''}` })))))],
    };
    this.open('heroes', {
      tabs: [['skill', 'Skill'], ['up', 'Upgrade'], ['look', 'Kostum'], ['mastery', 'Mastery']], tab,
      body: [this.#strip(heroes, { act: 'focusHero', focus, photo, owns, note: (h, mine) => (!mine ? 'Di toko' : h.id === current ? 'Dipakai' : `Lv. ${rankOf(growth(h.id).xp).level}`) }), head, ...views[tab]()],
      foot: [element('p', { text: admin ? 'Akses admin: semua karakter terbuka.' : hero.premium ? 'Karakter premium' : hero.price ? 'Karakter toko' : 'Karakter gratis' }), Object.assign(button(focus === current ? 'Dipakai' : 'Pakai', 'hero', focus, 'primary'), { disabled: focus === current })],
    });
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

  records({ tab, tierOf, maps, photo, board, heroPhoto, season, ranked }) {
    const tabs = [['season', 'Musim ini'], ['times', 'Rekor arena']];
    if (tab === 'times') {
      this.open('records', { tabs, tab, body: [element('ul', { className: 'rows maps' }, ...maps.map(({ map, times }) => element('li', {}, image(photo(map)),
        element('div', {}, element('span', { text: map.name }), times.length ? element('ol', {}, ...times.map((t) => element('li', { text: formatTime(t) }))) : element('small', { text: 'Belum pernah finis di sini' })))))] });
      return;
    }
    this.open('records', { tabs, tab,
      body: [element('p', { text: `Musim ${season}. ${ranked.next ? `${ranked.next - ranked.points} poin lagi ke ${ranked.nextName}.` : 'Kamu di tingkat tertinggi.'}` }), element('ul', { className: 'rows' }, ...board.rows.map((x) => element('li', { className: x.me ? 'mine' : '' }, element('b', { text: x.place }), image(heroPhoto(x.hero)), element('div', {}, element('span', { text: x.name }), element('small', { text: x.me ? `${tierOf(x.points)}, kamu` : tierOf(x.points) })), element('b', { text: x.points.toLocaleString('id-ID') }))))],
      foot: [element('p', { text: board.played ? 'Semua pemain yang balapan peringkat musim ini.' : 'Selesaikan satu Balap Peringkat supaya namamu masuk.' }), button('Balapan', 'queue', 'ranked', 'primary')],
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
      element('p', { text: 'Ajak teman balapan langsung lewat Main Bareng, atau tukar kode kartu lalu adu waktu terbaik di tiap arena.' }), button('Main Bareng', 'open', 'match', 'primary'),
      area, element('div', { className: 'row' }, button('Salin kartuku', 'copyCard'), button('Tambah teman', 'addFriend')), element('p', { className: 'note', text: note }),
      ...friends.flatMap((f) => [element('ul', { className: 'rows' }, element('li', {}, image(heroPhoto(f.hero)), element('div', {}, element('span', { text: f.name }), element('small', { text: `Level ${f.level}, ${f.points} poin` })), button(asking === f.name ? 'Yakin?' : 'Hapus', 'dropFriend', f.name)),
        ...maps.filter((m) => f.best[m.id]).map((m) => { const me = mine(m.id), ahead = me !== null && me < f.best[m.id]; return element('li', {}, element('div', {}, element('span', { text: `${m.name}: ${formatTime(f.best[m.id])}` }), element('small', { text: me === null ? 'Kamu belum punya waktu' : `${ahead ? 'Kamu unggul' : 'Kamu tertinggal'}, ${formatTime(me)}` })), button('Kejar', 'chase', `${m.id}|${f.best[m.id]}|${f.name}`, 'primary')); }))]),
    ] });
  }
  get friendCode() { return $('friendCode').value; }

  account({ renaming, naming, nameNote, name, level, stats, since, note = '', code = '', sure, admin, login }) {
    const field = element('input'), area = element('textarea');
    Object.assign(field, { id: 'accountName', value: naming ?? name, maxLength: 12, autocomplete: 'off' });
    Object.assign(area, { id: 'saveCode', value: code, rows: 2, placeholder: 'Tempel kode simpanan di sini', spellcheck: false });
    area.setAttribute('aria-label', 'Kode simpanan');
    for (const e of [field, area]) e.addEventListener('keydown', (k) => { k.stopPropagation(); if (k.key === 'Enter' && e === field) e.blur(); });
    const rate = stats.races ? `${Math.round((stats.wins / stats.races) * 100)}%` : '–', minutes = Math.round(stats.seconds / 60);
    const figures = [['Balapan', stats.races], ['Menang', stats.wins], ['Persentase menang', rate], ['Tiga besar', stats.podium], ['Tanpa jatuh', stats.clean], ['Jatuh', stats.falls], ['Kotak bintang', stats.boxes], ['Lari sendiri', stats.solo], ['Waktu di lintasan', `${minutes} mnt`]];
    const label = element('label', { className: 'field', text: 'Nama pelari' }); label.append(field);
    const mine = Boolean(login.email);
    this.open('account', { body: [
      ...(mine ? [element('ul', { className: 'rows' }, element('li', {}, symbol('friends'), element('div', {}, element('span', { text: login.email }), element('small', { text: admin ? 'Admin. Semua karakter terbuka.' : login.cloud ? 'Kemajuan tersimpan di akun Google ini' : 'Sudah masuk. Kemajuan tersimpan di perangkat ini' })), button('Keluar', 'signOut')))] : login.shown ? [element('p', { text: 'Masuk supaya kemajuanmu aman di akun dan bisa main online.' }), googleButton()] : []),
      label,
      element('div', { className: 'between' }, element('p', { text: renaming.free ? 'Ganti nama pertama gratis, hanya satu kali.' : renaming.cards ? `Kartu Ganti Nama: ${renaming.cards}` : 'Ganti nama berikutnya butuh Kartu Ganti Nama.' }), renaming.ready ? button(naming ? 'Ya, ganti' : 'Ganti nama', 'rename', undefined, 'primary') : button('Beli kartu', 'cardShop', undefined, 'primary')),
      element('p', { className: 'note', text: nameNote }),
      element('div', { className: 'level' }, element('b', { text: `Level ${level.level}` }), meter(level.xp, level.need), element('small', { text: `${level.xp}/${level.need} XP` })),
      element('dl', { className: 'figures' }, ...figures.map(([k, v]) => element('div', {}, element('dd', { text: v }), element('dt', { text: k })))),
      element('h3', { text: 'Simpanan' }),
      element('p', { text: `${mine ? 'Bermain' : 'Tersimpan di peramban ini'} sejak ${new Date(`${since}T12:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}. Untuk pindah perangkat, salin kodenya lalu pulihkan di sana.` }),
      area, element('div', { className: 'row' }, button('Salin kode', 'copyCode'), button('Pulihkan', 'restore')),
      element('p', { className: 'note', text: note }),
      ...(mine || login.shown ? [] : [element('h3', { text: 'Admin' })]),
      ...(mine || login.shown ? [] : admin ? [element('p', { text: 'Akses admin aktif. Semua karakter premium ada di koleksimu.' }), button('Buka panel admin', 'open', 'admin', 'primary')] : [this.#adminField(), button('Buka akses admin', 'enterAdmin')]),
      button(sure ? 'Ketuk lagi untuk menghapus semuanya' : 'Hapus data pemain', 'wipe', undefined, 'danger'),
    ] });
  }
  /** Panel admin. `state` bukan 'in' berarti database belum tersambung, jadi hanya tab Akunku yang bisa dipakai. */
  admin({ tab, state, locked, rules, note, people, loading, person, minus, sure, config, rooms, heroes, photo, mapName, mapPhoto }) {
    const text = (id, label, props) => { const f = element(props.rows ? 'textarea' : 'input'); Object.assign(f, { id, autocomplete: 'off', ...props }); f.setAttribute('aria-label', label); f.addEventListener('keydown', (e) => e.stopPropagation()); return f; };
    const rows = (...list) => element('ul', { className: 'rows' }, ...list), count = (n) => Number(n).toLocaleString('id-ID');
    const row = (mark, title, sub, ...side) => element('li', {}, mark, element('div', {}, element('span', { text: title }), element('small', { text: sub })), ...side);
    const show = (...body) => this.open('admin', { tabs: ADMIN_TABS, tab, body: [element('p', { className: 'note', text: note }), ...body] });
    if (tab === 'aku') return show(rows(
      row(symbol('coin'), '10.000 koin', 'Untuk mencoba toko', button('Tambah', 'cheat', 'coins', 'primary')), row(symbol('gem'), '500 permata', 'Untuk barang permata', button('Tambah', 'cheat', 'gems', 'primary')),
      row(symbol('star'), 'Naik satu level', 'Level pemainmu', button('Naik', 'cheat', 'level', 'primary')), row(symbol('heroes'), 'Karakter naik 10 level', 'Karakter yang sedang dipakai', button('Naik', 'cheat', 'hero', 'primary')),
      row(symbol('bag'), 'Semua barang', 'Topi, sayap, jejak, dan hadiah event', button('Buka', 'cheat', 'items', 'primary'))));
    if (state === 'nodb') {
      const go = Object.assign(element('a', { className: 'primary', text: 'Buka Firebase' }), { href: `https://console.firebase.google.com/project/${FIREBASE.projectId}/database`, target: '_blank', rel: 'noopener' }), box = rules && text('rulesText', 'Aturan database', { rows: 4, readOnly: true, value: rules });
      return show(element('h3', { text: locked ? 'Tinggal pasang aturannya' : 'Nyalakan main online' }), element('p', { text: locked ? 'Database sudah dibuat, tapi aturannya belum terpasang.' : 'Login sudah jalan. Database untuk main online belum bisa dihubungi. Kalau sudah pernah dibuat, periksa internet lalu ketuk Cek lagi.' }),
        element('ol', { className: 'steps' }, ...[...(locked ? [] : ['Buka Firebase, pilih Create Database.', 'Lokasi Singapore, lalu pilih locked mode.']), 'Buka tab Rules dan hapus isinya.', 'Tempel aturan dari tombol Salin aturan, lalu tekan Publish.', 'Kembali ke sini dan ketuk Cek lagi.'].map((t) => element('li', { text: t }))),
        element('div', { className: 'row' }, go, button('Salin aturan', 'copyRules', undefined, 'primary')), button('Cek lagi', 'recheck'), ...(box ? [box] : []));
    }
    if (state !== 'in') return show(element('p', { text: { packed: 'Bagian ini hanya ada di situs RUNIVERSE, karena gim di dalam aplikasi Claude tidak boleh terhubung ke server.', off: 'Bagian ini aktif setelah Firebase dipasang dan kamu masuk dengan Gmail admin.', failed: 'Server belum bisa dihubungi. Periksa internet lalu muat ulang.', out: 'Masuk dengan Gmail admin dulu.' }[state] }), ...(state === 'out' ? [googleButton()] : []));
    if (tab === 'orang' && person) {
      const has = (person.gift.h ?? '').split(','), amount = text('giftAmount', 'Jumlah', { inputMode: 'numeric', maxLength: 7, placeholder: 'Jumlah', value: $('giftAmount')?.value ?? '1000' });
      return show(rows(row(image(photo(person.hero)), person.name, `Level ${person.level}, ${count(person.points)} poin, ${count(person.coins)} koin, ${count(person.gems)} permata`, button('Tutup', 'person', ''))),
        choice('giftSign', [['plus', 'Beri'], ['minus', 'Kurangi']], minus ? 'minus' : 'plus'), element('div', { className: 'row gift' }, amount, button('Koin', 'gift', 'coins', 'primary'), button('Permata', 'gift', 'gems', 'primary')),
        element('h3', { text: 'Beri karakter' }), element('div', { className: 'goods' }, ...heroes.map((h) => { const b = button([image(photo(h.id)), element('span', { text: h.name }), element('small', { text: has.includes(h.id) ? 'Sudah diberi' : 'Beri' })], 'gift', h.id); b.disabled = has.includes(h.id); return b; })),
        ...(person.mine ? [] : [element('h3', { text: 'Tindakan' }), element('div', { className: 'row' }, button(person.gift.b ? 'Buka blokir' : sure === 'block' ? 'Ketuk lagi untuk memblokir' : 'Blokir main online', 'block'), button(sure === 'unrank' ? 'Ketuk lagi untuk menghapus' : 'Hapus dari peringkat', 'unrank'))]));
    }
    if (tab === 'orang') {
      const find = text('findPerson', 'Cari pemain', { type: 'search', placeholder: 'Cari nama pelari', value: $('findPerson')?.value ?? '' });
      const list = rows(...people.map((x) => row(image(photo(x.hero)), x.name, `Level ${x.level}, ${count(x.points)} poin${x.gift.b ? ', diblokir' : ''}`, button('Kelola', 'person', x.id, 'primary'))));
      const sift = () => { const q = find.value.trim().toLowerCase(); people.forEach((x, i) => { list.children[i].hidden = !x.name.toLowerCase().includes(q); }); };
      find.addEventListener('input', sift); sift();
      return show(find, ...(people.length ? [list] : [element('p', { text: loading ? 'Memuat daftar pemain…' : 'Belum ada pemain yang masuk dengan Google.' })]), element('p', { text: 'Maksimal 200 pemain yang terakhir aktif.' }));
    }
    if (tab === 'info') return show(element('h3', { text: 'Pengumuman di lobi' }), text('infoText', 'Pengumuman', { rows: 2, maxLength: 140, placeholder: 'Contoh: Turnamen malam ini jam 8!', value: $('infoText')?.value ?? config.info ?? '' }),
      element('div', { className: 'row' }, button('Tayangkan', 'announce', 'on', 'primary'), button('Hapus', 'announce', 'off')),
      rows(row(symbol('coin'), 'Koin dobel di semua arena', config.double ? 'Sedang menyala' : 'Mati', button(config.double ? 'Matikan' : 'Nyalakan', 'configure', 'double', config.double ? '' : 'primary')),
        row(symbol('lock'), 'Tutup main online', config.closed ? 'Sedang ditutup, hanya admin yang bisa masuk' : 'Terbuka untuk semua', button(config.closed ? 'Buka' : 'Tutup', 'configure', 'closed'))));
    return show(element('div', { className: 'row code' }, text('endCode', 'Kode room', { maxLength: 4, autocapitalize: 'characters', spellcheck: false, placeholder: 'KODE', value: $('endCode')?.value ?? '' }), button('Bubarkan', 'dissolve')),
      element('div', { className: 'between' }, element('h3', { text: 'Room terbuka' }), button('Muat ulang', 'adminLoad')),
      ...(rooms.length ? [element('ul', { className: 'rows maps' }, ...rooms.map((x) => row(image(mapPhoto(x.map)), `Room ${x.name}`, `${x.code}, ${mapName(x.map)}, ${x.count}/8`, button(sure === x.code ? 'Yakin?' : 'Bubarkan', 'dissolve', x.code))))] : [element('p', { text: loading ? 'Memuat room…' : 'Tidak ada room terbuka sekarang.' })]));
  }
  field(id) { return $(id)?.value ?? ''; }

  #adminField() { const f = element('input'); Object.assign(f, { id: 'adminCode', type: 'password', autocomplete: 'off', placeholder: 'Kode admin', maxLength: 40 }); f.setAttribute('aria-label', 'Kode admin'); f.addEventListener('keydown', (e) => e.stopPropagation()); return f; }
  get adminCode() { return $('adminCode').value; }
  get code() { return $('saveCode').value; }

  /** Main bareng: login, buat room, masuk dengan kode, atau pilih room terbuka. */
  online({ state, rooms, note, secret, mapName, mapPhoto }) {
    const field = element('input'); Object.assign(field, { id: 'roomInput', maxLength: 4, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, placeholder: 'KODE', value: $('roomInput')?.value ?? '' });
    field.setAttribute('aria-label', 'Kode room'); field.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') $('joinButton').click(); });
    const say = { packed: 'Main online tersedia di situs RUNIVERSE. Di dalam aplikasi Claude, gim tidak boleh terhubung ke server.', off: 'Login Google dan main online belum diaktifkan di situs ini.', nodb: 'Kamu sudah masuk. Main online sedang disiapkan, sementara ini kamu bisa balapan lawan bot.', failed: 'Layanan login belum bisa dimuat. Periksa internet atau pemblokir iklan, lalu muat ulang.', out: 'Masuk dulu supaya temanmu tahu siapa yang balapan. Kemajuanmu juga ikut tersimpan di akun.' }[state];
    const warn = element('p', { className: 'note', text: note ?? '' });
    if (say) { this.open('match', { tabs: ROOM_TABS, tab: 'online', body: [element('p', { text: say }), ...(state === 'out' ? [googleButton()] : []), warn] }); return; }
    const join = button('Gabung', 'joinRoom', undefined, 'primary'); join.id = 'joinButton';
    this.open('match', { tabs: ROOM_TABS, tab: 'online', body: [
      warn, element('h3', { text: 'Punya kode dari teman?' }), element('div', { className: 'row code' }, field, join),
      element('h3', { text: 'Buat room baru' }), choice('privacy', [['open', 'Siapa saja boleh masuk'], ['secret', 'Hanya lewat kode']], secret ? 'secret' : 'open'),
      button('Buat room', 'hostRoom', undefined, 'primary'),
      element('div', { className: 'between' }, element('h3', { text: 'Room terbuka' }), button('Muat ulang', 'refreshRooms')),
      ...(rooms.length ? [element('ul', { className: 'rows maps' }, ...rooms.map((x) => element('li', {}, image(mapPhoto(x.map)), element('div', {}, element('span', { text: `Room ${x.name}` }), element('small', { text: `${mapName(x.map)}, ${x.count}/8 pemain` })), button('Masuk', 'joinRoom', x.code, 'primary'))))] : [element('p', { text: 'Belum ada room terbuka. Buat satu dan ajak temanmu.' })]),
    ] });
  }
  get roomInput() { return $('roomInput').value; }
  shared() { const b = $('roomCode'), text = b.textContent; b.textContent = 'Tautan tersalin'; setTimeout(() => { b.textContent = text; }, 1600); }

  match({ maps, photo, best, draft, editing, tabs }) {
    this.open('match', { ...(tabs ? { tabs: ROOM_TABS, tab: 'bot' } : {}),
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
  room({ map, best, roster, ready, photo, host, purse, asking, net }) {
    this.purse(purse);
    $('roomHost').textContent = `Room ${host}`;
    $('mapName').textContent = map.name;
    $('mapInfo').textContent = `${stars(map.stars)}  ${best === null ? 'Belum ada rekor' : formatTime(best)}`;
    const locked = net ? net.racing || net.ready : ready.size > 0;
    $('roomCode').hidden = !net; if (net) $('roomCode').textContent = `Kode ${net.code} · Ajak`;
    $('seats').replaceChildren(...Array.from({ length: 8 }, (_, lane) => {
      const r = roster.find((x) => x.lane === lane);
      if (!r && net && !net.host) { const b = button([element('b', { text: '–' }), element('span', { text: 'Kosong' })], 'seat', lane, 'free'); b.disabled = true; return b; }
      if (!r) { const b = button([element('b', { text: '+' }), element('span', { text: 'Bot' })], 'seat', lane, 'free'); b.disabled = locked; b.setAttribute('aria-label', `Tambah bot di jalur ${lane + 1}`); return b; }
      const on = ready.has(lane), leaving = asking === lane;
      const b = button([image(photo(r)), element('span', { text: r.name }), element('small', { text: leaving ? 'Keluarkan?' : net ? (r.admin ? 'Admin' : r.host ? 'Tuan room' : r.bot ? 'Bot' : on ? 'Siap' : 'Belum siap') : on ? 'Siap' : r.bot ? 'Bot' : 'Kamu' })], 'seat', lane, `${on && !(net && r.host) ? 'on' : ''} ${net ? (r.remote || r.bot ? '' : 'me') : r.bot ? '' : 'me'} ${leaving ? 'leaving' : ''}`);
      b.disabled = net ? !net.host || net.racing || r.host : locked || !r.bot;
      b.setAttribute('aria-label', r.bot ? `${r.name}, bot. Ketuk untuk mengeluarkan` : `${r.name}, kamu`);
      return b;
    }));
    if (net) {
      const text = net.racing ? 'Balapan berjalan' : net.host ? (roster.length < 2 ? 'Ajak teman' : net.waiting ? `Menunggu ${net.waiting}` : 'Mulai!') : net.ready ? 'Batal' : 'Siap!';
      $('ready').replaceChildren(element('span', { text })); $('ready').disabled = net.racing || (net.host && (roster.length < 2 || net.waiting > 0)); $('ready').classList.toggle('on', net.ready);
      for (const b of $('room').querySelectorAll('[data-lock]')) b.disabled = (net.racing || net.ready) && b.dataset.do !== 'home';
      for (const b of $('room').querySelectorAll('[data-do=map]')) b.hidden = !net.host;
      $('room').querySelector('[data-arg=match]').hidden = true;
      return;
    }
    $('ready').disabled = false; for (const b of $('room').querySelectorAll('[data-do=map], [data-arg=match]')) b.hidden = false;
    $('ready').replaceChildren(element('span', { text: locked ? 'Batal' : roster.length > 1 ? 'Siap!' : 'Mulai!' }), ...(locked ? [element('small', { text: `${ready.size}/${roster.length} siap` })] : []));
    $('ready').classList.toggle('on', locked);
    for (const b of $('room').querySelectorAll('[data-lock]')) b.disabled = locked;
  }

  mapLoading(map) { $('mapName').textContent = map.name; $('mapInfo').textContent = 'Menyiapkan arena…'; }
}
