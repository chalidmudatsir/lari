import { element } from './dom.js';
import { icon } from './icons.js';

/** Potongan tampilan yang dipakai bersama oleh panel-panel lobi dan panel admin. */
export const symbol = (name) => { const t = document.createElement('template'); t.innerHTML = icon(name); return t.content.firstChild; };
export const button = (text, act, arg, className = '') => { const b = element('button', { className }, ...(Array.isArray(text) ? text : [text])); b.dataset.do = act; if (arg !== undefined) b.dataset.arg = arg; return b; };
export const image = (src, alt = '') => { const i = element('img'); i.src = src; i.alt = alt; i.draggable = false; return i; };
export const choice = (act, options, current) => element('div', { className: 'chips' }, ...options.map(([value, text]) => { const b = button(text, act, value); b.setAttribute('aria-pressed', String(value) === String(current)); return b; }));
export const count = (n) => Number(n).toLocaleString('id-ID');
/** Harga sebuah barang atau karakter dalam kata-kata. */
export const priceText = ({ coins, gems }) => [coins && `${count(coins)} koin`, gems && `${count(gems)} permata`].filter(Boolean).join(' / ');
/** Tanda jabatan di samping nama: GM untuk admin, MOD untuk pemain yang ditunjuk. */
export const badge = (kind) => (kind ? [element('em', { className: `badge ${kind}`, text: kind.toUpperCase() })] : []);
/** Label promosi di pojok barang dan karakter. */
export const sticker = (label) => (label ? [element('em', { className: `sticker s-${label.toLowerCase().replace(/[^a-z]/g, '')}`, text: label })] : []);
