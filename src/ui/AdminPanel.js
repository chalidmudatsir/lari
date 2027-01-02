import { FIREBASE } from '../backend/firebase-config.js';
import { LABELS, LOCKED_FREE, MAX_BOTS, MIN_BOTS } from '../backend/Content.js';
import { $, element } from './dom.js';
import { badge, button, choice, count, image, priceText, sticker, symbol } from './parts.js';

const TABS = [['orang', 'Pemain'], ['toko', 'Toko'], ['karakter', 'Karakter'], ['arena', 'Arena'], ['bot', 'Bot'], ['info', 'Umum'], ['ruang', 'Room'], ['aku', 'Akunku']];
export const TONES = ['#ff4f5e', '#ff8a3d', '#ffcf3a', '#7ddc4f', '#2fc48d', '#3fc8f0', '#3f7be0', '#8a5cf0', '#ff6fb5', '#ffffff', '#8b95a8', '#2b3350'];

const input = (id, label, props) => {
  const f = element(props.rows ? 'textarea' : 'input'); Object.assign(f, { id, autocomplete: 'off', ...props, value: $(id)?.value ?? props.value ?? '' });
  f.setAttribute('aria-label', label); f.addEventListener('keydown', (e) => e.stopPropagation()); return f;
};
const field = (id, label, props) => { const l = element('label', { className: 'field', text: label }); l.append(input(id, label, props)); return l; };
const rows = (...list) => element('ul', { className: 'rows' }, ...list);
const row = (mark, title, sub, ...side) => element('li', {}, mark, element('div', {}, Array.isArray(title) ? element('span', {}, ...title) : element('span', { text: title }), element('small', { text: sub })), ...side);
const press = (b, on) => { b.setAttribute('aria-pressed', on); return b; };

/** Panel admin. `state` selain 'in' berarti server belum bisa dipakai, jadi hanya tab Akunku yang aktif. */
export function adminPanel(hub, s) {
  const show = (...body) => hub.open('admin', { tabs: TABS, tab: s.tab, body: [element('p', { className: 'note', text: s.note }), ...body] });
  if (s.tab === 'aku') return show(...self());
  if (s.state === 'nodb' || (s.state === 'in' && s.stale)) return show(...setup(s));
  if (s.state !== 'in') return show(element('p', { text: { packed: 'Bagian ini hanya ada di situs RUNIVERSE, karena gim di dalam aplikasi Claude tidak boleh terhubung ke server.', off: 'Bagian ini aktif setelah Firebase dipasang dan kamu masuk dengan Gmail admin.', failed: 'Server belum bisa dihubungi. Periksa internet lalu muat ulang.', out: 'Masuk dengan Gmail admin dulu.' }[s.state] }));
  if (s.edit) return show(...(s.edit.type === 'new' ? create(s) : editor(s)));
  return show(...{ orang: s.person ? person : people, toko: shop, karakter: heroes, arena: maps, bot: bots, info: general, ruang: rooms }[s.tab](s));
}

const self = () => [rows(
  row(symbol('coin'), '10.000 koin', 'Untuk mencoba toko', button('Tambah', 'cheat', 'coins', 'primary')), row(symbol('gem'), '500 permata', 'Untuk barang permata', button('Tambah', 'cheat', 'gems', 'primary')),
  row(symbol('star'), 'Naik satu level', 'Level pemainmu', button('Naik', 'cheat', 'level', 'primary')), row(symbol('heroes'), 'Karakter naik 10 level', 'Karakter yang sedang dipakai', button('Naik', 'cheat', 'hero', 'primary')),
  row(symbol('bag'), 'Semua barang', 'Topi, sayap, jejak, dan hadiah event', button('Buka', 'cheat', 'items', 'primary')), row(symbol('people'), 'Mode pemain', 'Lihat gim seperti pemain biasa', button('Ganti', 'switchRole', 'player')))];

/** Langkah memasang atau memperbarui aturan di Firebase. */
function setup({ stale, locked, rules }) {
  const go = Object.assign(element('a', { className: 'primary', text: 'Buka Firebase' }), { href: `https://console.firebase.google.com/project/${FIREBASE.projectId}/database`, target: '_blank', rel: 'noopener' });
  const [title, text] = stale ? ['Perbarui aturan Firebase', 'Panel ini punya kemampuan baru, tapi aturan di Firebase masih versi lama. Cukup dilakukan sekali.'] : locked ? ['Tinggal pasang aturannya', 'Database sudah dibuat, tapi aturannya belum terpasang.'] : ['Nyalakan main online', 'Database untuk main online belum bisa dihubungi. Kalau sudah pernah dibuat, periksa internet lalu ketuk Cek lagi.'];
  return [element('h3', { text: title }), element('p', { text }),
    element('ol', { className: 'steps' }, ...[...(stale || locked ? [] : ['Buka Firebase, pilih Create Database.', 'Lokasi Singapore, lalu pilih locked mode.']), 'Ketuk Salin aturan.', 'Buka Firebase, tab Rules, lalu hapus isinya.', 'Tempel aturannya, lalu tekan Publish.', 'Kembali ke sini dan ketuk Cek lagi.'].map((t) => element('li', { text: t }))),
    element('div', { className: 'row' }, button('Salin aturan', 'copyRules', undefined, 'primary'), go), button('Cek lagi', 'recheck'), ...(rules ? [input('rulesText', 'Aturan database', { rows: 4, readOnly: true, value: rules })] : [])];
}

// ---- pemain ----
function people({ people: list, loading, photo, badgeOf, tierOf }) {
  const find = input('findPerson', 'Cari pemain', { type: 'search', placeholder: 'Cari nama pelari' });
  const all = rows(...list.map((x) => row(image(photo(x.hero)), [x.name, ...badge(badgeOf(x.id))], `Lv. ${x.level}, ${tierOf(x.points)} ${count(x.points)}${x.ban ? ', diban' : ''}`, button('Kelola', 'person', x.id, 'primary'))));
  const sift = () => { const q = find.value.trim().toLowerCase(); list.forEach((x, i) => { all.children[i].hidden = !x.name.toLowerCase().includes(q); }); };
  find.addEventListener('input', sift); sift();
  return [find, ...(list.length ? [all] : [element('p', { text: loading ? 'Memuat daftar pemain…' : 'Belum ada pemain yang masuk dengan Google.' })]), element('p', { text: 'Maksimal 200 pemain yang terakhir aktif.' })];
}

function person({ person: x, photo, badgeOf, tierOf, tiers, heroes: cast, minus, sure, days }) {
  const has = (x.gift.h ?? '').split(','), id = (k) => `p-${x.id}-${k}`, kind = badgeOf(x.id);
  return [rows(row(image(photo(x.hero)), [x.name, ...badge(kind)], `Lv. ${x.level}, ${tierOf(x.points)}, ${count(x.coins)} koin, ${count(x.gems)} permata`, button('Tutup', 'person', ''))),
    element('h3', { text: 'Edit pemain' }), field(id('n'), 'Nama', { value: x.name, maxLength: 12 }), field(id('v'), 'Level', { value: x.level, inputMode: 'numeric', maxLength: 3 }), field(id('p'), 'Poin peringkat', { value: x.points, inputMode: 'numeric', maxLength: 6 }),
    element('div', { className: 'chips wrap' }, ...tiers.map(([from, name]) => press(button(name, 'setTier', from), tierOf(Number($(id('p'))?.value ?? x.points)) === name))),
    button('Simpan perubahan', 'savePerson', undefined, 'primary'),
    element('h3', { text: 'Koin dan permata' }), choice('giftSign', [['plus', 'Beri'], ['minus', 'Kurangi']], minus ? 'minus' : 'plus'),
    element('div', { className: 'row gift' }, input('giftAmount', 'Jumlah', { inputMode: 'numeric', maxLength: 7, placeholder: 'Jumlah', value: '1000' }), button('Koin', 'gift', 'coins', 'primary'), button('Permata', 'gift', 'gems', 'primary')),
    element('h3', { text: 'Beri karakter' }), element('div', { className: 'goods' }, ...cast.filter((h) => h.price).map((h) => { const b = button([image(photo(h.id)), element('span', { text: h.name }), element('small', { text: has.includes(h.id) ? 'Sudah diberi' : 'Beri' })], 'gift', h.id); b.disabled = has.includes(h.id); return b; })),
    ...(x.mine ? [element('p', { text: 'Ini akunmu sendiri, jadi jabatan dan ban tidak tersedia.' })] : [
      element('h3', { text: 'Jabatan' }), rows(row(symbol('shield'), ['Badge MOD', ...badge('mod')], kind === 'mod' ? 'Tampil di samping namanya' : 'Hanya tanda, tanpa akses panel admin', button(kind === 'mod' ? 'Cabut' : 'Berikan', 'setMod', undefined, kind === 'mod' ? '' : 'primary'))),
      element('h3', { text: x.ban ? 'Sedang diban' : 'Ban pemain' }),
      ...(x.ban ? [element('p', { text: `${x.ban.until ? `Sampai ${new Date(x.ban.until).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}` : 'Permanen'}${x.ban.reason ? `. Alasan: ${x.ban.reason}` : ''}` }), button('Buka ban', 'unban', undefined, 'primary')]
        : [choice('banDays', [[1, '1 hari'], [7, '7 hari'], [30, '30 hari'], [0, 'Permanen']], days), input(id('r'), 'Alasan ban', { maxLength: 80, placeholder: 'Alasan, akan terlihat oleh pemain' }), button(sure === 'ban' ? 'Ketuk lagi untuk ban' : 'Ban pemain', 'ban', undefined, 'danger')]),
      button(sure === 'unrank' ? 'Ketuk lagi untuk menghapus' : 'Hapus dari peringkat musim ini', 'unrank')])];
}

// ---- isi gim ----
const label = (x) => (x.label ? sticker(x.label) : []);
const cost = (x) => priceText(x.price && typeof x.price === 'object' ? x.price : { coins: x.coins ?? x.price, gems: x.gems });
const heroes = ({ heroes: list, photo }) => [element('p', { text: 'Nama, harga, dan label berubah untuk semua pemain.' }), rows(...list.map((h) => row(image(photo(h.id)), [h.name, ...label(h)], h.price ? cost(h) : 'Gratis untuk semua', button('Ubah', 'edit', `hero:${h.id}`, 'primary'))))];
const maps = ({ maps: list, mapPhoto }) => { const ul = rows(...list.map((m) => row(image(mapPhoto(m.id)), m.name, 'Arena', button('Ubah', 'edit', `map:${m.id}`, 'primary')))); ul.classList.add('maps'); return [ul]; };
const shop = ({ items, card, itemPhoto }) => [button('Tambah barang baru', 'edit', 'new:', 'primary'), rows(
  row(symbol('quests'), [card.name, ...label(card)], cost(card), button('Ubah', 'edit', `item:${card.id}`, 'primary')),
  ...items.map((i) => row(image(itemPhoto(i)), [i.name, ...label(i)], `${i.off ? 'Disembunyikan' : i.event ? 'Hadiah event' : cost(i) || 'Gratis'}${i.base ? ', tambahanmu' : ''}`, button('Ubah', 'edit', `item:${i.id}`, 'primary')))), element('p', { text: 'Karakter yang dijual diatur di tab Karakter.' })];

/** Isian harga dan label yang sama untuk karakter, barang, dan barang baru. */
const pricing = (key, { coins = 0, gems = 0 }) => [element('div', { className: 'row' }, field(`e-${key}-c`, 'Koin', { value: coins, inputMode: 'numeric', maxLength: 6 }), field(`e-${key}-g`, 'Permata', { value: gems, inputMode: 'numeric', maxLength: 6 }))];
const labelling = (key, current) => [element('h3', { text: 'Label' }), element('div', { className: 'chips wrap' }, ...['', ...LABELS].map((l) => press(button(l || 'Tanpa', 'setLabel', l), l === current))), field(`e-${key}-l`, 'Label lain', { value: current && !LABELS.includes(current) ? current : '', maxLength: 12, placeholder: 'Tulis sendiri' })];

function editor({ edit, target: x, original, photo, itemPhoto, mapPhoto, card }) {
  const key = `${edit.type}-${edit.id}`, hero = edit.type === 'hero', item = edit.type === 'item', free = hero && x.id === LOCKED_FREE, price = hero ? x.price : { coins: x.coins ?? x.price, gems: x.gems };
  const mark = hero ? image(photo(x.id)) : edit.type === 'map' ? image(mapPhoto(x.id)) : x === card ? symbol('quests') : image(itemPhoto(x));
  return [rows(row(mark, x.name, original.name === x.name ? 'Nama bawaan' : `Nama bawaan: ${original.name}`, button('Batal', 'edit', ''))),
    field(`e-${key}-n`, 'Nama', { value: x.name, maxLength: hero ? 12 : 24 }),
    ...(edit.type === 'map' ? [] : [...(free ? [element('p', { text: 'Fumi selalu gratis, karena dipakai kalau pemain tidak punya karakter lain.' })] : [...pricing(key, price ?? {}), element('p', { text: hero ? 'Isi salah satu atau keduanya. Nol di keduanya berarti gratis untuk semua.' : x.event ? 'Sekarang hadiah event. Isi harga supaya dijual di toko.' : 'Isi salah satu, atau keduanya supaya pemain bisa memilih.' })]), ...labelling(key, edit.label)]),
    button('Simpan', 'saveEdit', undefined, 'primary'),
    ...(item && x !== card && !x.starter ? [button(x.off ? 'Jual lagi' : 'Sembunyikan dari toko', 'toggleSale')] : []), button('Kembalikan ke bawaan', 'resetEdit')];
}

function create({ edit, bases, itemPhoto }) {
  return [element('div', { className: 'between' }, element('h3', { text: 'Barang baru' }), button('Batal', 'edit', '')), element('p', { text: 'Pilih bentuk dan warna. Hasilnya langsung terlihat di panggung.' }),
    element('div', { className: 'strip' }, ...bases.map((i) => press(button([image(itemPhoto(i)), element('span', { text: i.name })], 'newBase', i.id), i.id === edit.base))),
    element('div', { className: 'tones' }, ...TONES.map((c) => { const b = press(button('', 'newTone', c), c === edit.color); b.style.background = c; b.setAttribute('aria-label', `Warna ${c}`); return b; })),
    field('e-new-n', 'Nama', { maxLength: 24, placeholder: 'Nama barang' }), ...pricing('new', { coins: 200 }), ...labelling('new', edit.label), button('Tambahkan ke toko', 'saveNew', undefined, 'primary')];
}

function bots({ bots: list, basics, photo, sure, botHero }) {
  return [element('div', { className: 'row' }, input('botName', 'Nama bot', { maxLength: 12, placeholder: 'Nama bot baru' }), button('Tambah', 'addBot', undefined, 'primary')),
    element('div', { className: 'strip' }, press(button([symbol('people'), element('span', { text: 'Acak' })], 'botHero', ''), !botHero), ...basics.map((h) => press(button([image(photo(h.id)), element('span', { text: h.name })], 'botHero', h.id), h.id === botHero))),
    element('p', { text: `${list.length} bot. Minimal ${MIN_BOTS} supaya Balap Santai dan Peringkat selalu penuh, maksimal ${MAX_BOTS}.` }),
    rows(...list.map((b) => { const del = button(sure === `bot:${b.name}` ? 'Yakin?' : 'Hapus', 'removeBot', b.name); del.disabled = list.length <= MIN_BOTS; return row(b.hero ? image(photo(b.hero)) : symbol('people'), b.name, b.hero ? basics.find((h) => h.id === b.hero)?.name : 'Karakter acak', del); }))];
}

// ---- umum dan room ----
const general = ({ config }) => [element('h3', { text: 'Pengumuman di lobi' }), input('infoText', 'Pengumuman', { rows: 2, maxLength: 140, placeholder: 'Contoh: Turnamen malam ini jam 8!', value: config.info }),
  element('div', { className: 'row' }, button('Tayangkan', 'announce', 'on', 'primary'), button('Hapus', 'announce', 'off')),
  rows(row(symbol('coin'), 'Koin dobel di semua arena', config.double ? 'Sedang menyala' : 'Mati', button(config.double ? 'Matikan' : 'Nyalakan', 'configure', 'double', config.double ? '' : 'primary')),
    row(symbol('lock'), 'Tutup main online', config.closed ? 'Sedang ditutup, hanya admin yang bisa masuk' : 'Terbuka untuk semua', button(config.closed ? 'Buka' : 'Tutup', 'configure', 'closed')))];
function rooms({ rooms: list, loading, sure, mapPhoto, mapName }) {
  const ul = rows(...list.map((x) => row(image(mapPhoto(x.map)), `Room ${x.name}`, `${x.code}, ${mapName(x.map)}, ${x.count}/8`, button(sure === x.code ? 'Yakin?' : 'Bubarkan', 'dissolve', x.code)))); ul.classList.add('maps');
  return [element('div', { className: 'row code' }, input('endCode', 'Kode room', { maxLength: 4, autocapitalize: 'characters', spellcheck: false, placeholder: 'KODE' }), button('Bubarkan', 'dissolve')),
    element('div', { className: 'between' }, element('h3', { text: 'Room terbuka' }), button('Muat ulang', 'adminLoad')), ...(list.length ? [ul] : [element('p', { text: loading ? 'Memuat room…' : 'Tidak ada room terbuka sekarang.' })])];
}
