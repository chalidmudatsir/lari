/** Ikon bergaris tepi biru tua, digambar di kanvas 48 x 48. */
const star = (x, y, r, fill = '#ffcf3f') => `<path fill="${fill}" d="M${Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 - Math.PI / 2, k = i % 2 ? r * 0.5 : r; return `${(x + Math.cos(a) * k).toFixed(1)} ${(y + Math.sin(a) * k).toFixed(1)}`; }).join('L')}Z"/>`;
const person = (x, y, s, fill) => `<g fill="${fill}"><circle cx="${x}" cy="${y}" r="${6.5 * s}"/><path d="M${x - 11 * s} ${y + 21 * s}c0-${9 * s} ${5 * s}-${12.5 * s} ${11 * s}-${12.5 * s}s${11 * s} ${3.5 * s} ${11 * s} ${12.5 * s}z"/></g>`;
const ICONS = {
  play: '<path fill="#fff" d="M13 7.5 39 22a2.3 2.3 0 0 1 0 4L13 40.5a2.3 2.3 0 0 1-3.5-2V9.5a2.3 2.3 0 0 1 3.5-2z"/>',
  flag: '<path fill="#dfe9f7" d="M9 7l5-1.5 7 37-4.5 1z"/><path fill="#fff" d="M14 7c9-4 15 4 28-1l3 20c-12 5-18-3-28 1z"/><path fill="#173a6b" stroke="none" d="M15 8l6-1.3 1 6-6 1zm13-1 7 1 1 6.5-7-1zM17.5 20l6-1 1 6.3-6 1.2zm13-.5 7 .8 1 6-7-.5zM22.5 13l6.5.5 1 6-6.5-.6zm13 2 6.5-.6 1 6-6.5.5z"/>',
  crown: '<path fill="#9fe08a" d="M7 12C1 22 4 37 14 42c-4-8-7-18-7-30zm34 0c6 10 3 25-7 30 4-8 7-18 7-30z"/><path fill="#ffcf3f" d="M10 17l7.5 6L24 11l6.5 12 7.5-6-3 18H13z"/><circle fill="#ff7d9c" cx="24" cy="29" r="2.8"/>',
  people: person(12, 17, 0.85, '#bfe6ff') + person(36, 17, 0.85, '#bfe6ff') + person(24, 14, 1.15, '#fff'),
  calendar: '<rect fill="#fff" x="6" y="9" width="36" height="33" rx="5"/><path fill="#ffcf3f" d="M11 9h26a5 5 0 0 1 5 5v5H6v-5a5 5 0 0 1 5-5z"/><path d="M15 5v8M33 5v8" stroke-width="4"/><path stroke="none" fill="#2f7fd0" d="M12 23h6v5h-6zm9 0h6v5h-6zm9 0h6v5h-6zM12 31h6v5h-6zm9 0h6v5h-6z"/>',
  shoe: '<path fill="#5fd0ff" d="M5 16l9-5c3 6 7 8 11 9l12 5c6 2 7 6 6 10H8c-3-5-4-12-3-19z"/><path fill="#fff" d="M7 34h37c0 5-2 6-5 6H12c-3 0-4-2-5-6z"/><path d="M20 23l4-5M26 26l4-5" stroke="#fff"/>',
  star: star(24, 25, 19),
  shield: '<path fill="#ff6b6b" d="M24 5l16 5v12c0 11-7 18-16 22C15 40 8 33 8 22V10z"/>' + star(24, 23, 11),
  bell: '<path fill="#fff" d="M24 6c8 0 12 6 12 13 0 9 3 11 5 15H7c2-4 5-6 5-15 0-7 4-13 12-13z"/><path fill="#ffcf3f" d="M18 37h12a6 6 0 0 1-12 0z"/>',
  mail: '<rect fill="#fff" x="4" y="10" width="40" height="29" rx="5"/><path fill="none" d="M6 13l18 15 18-15"/>',
  heroes: '<path fill="#dff1ff" d="M24 4c10 0 16 7 15 16-1 7-5 9-7 12 7 1 10 5 10 11H6c0-6 3-10 10-11-2-3-6-5-7-12C8 11 14 4 24 4z"/><path fill="none" d="M13 20c5 0 9-3 10-7 3 5 7 7 12 7"/>',
  shop: '<path fill="#fff" d="M8 20h32v22H8z"/><path fill="#ff6b6b" d="M6 7h36l3 13c0 3-3 5-5.5 5S34 23 34 20c0 3-2 5-5 5s-5-2-5-5c0 3-2 5-5 5s-5-2-5-5c0 3-3 5-5.5 5S3 23 3 20z"/><path fill="#fff" stroke="none" d="M15 8.5h6L19.5 20c0 2.5-4 2.5-4 0zm12 0h6L33 20c0 2.5-4 2.5-4 0z"/><path fill="#9a6a3c" d="M27 29h8v13h-8z"/><path fill="#8fdcff" d="M12 29h10v7H12z"/>',
  bag: '<path fill="none" d="M17 10c0-7 14-7 14 0" stroke-width="4"/><path fill="#ffbd3a" d="M9 24C9 13 15 8 24 8s15 5 15 16v14a5 5 0 0 1-5 5H14a5 5 0 0 1-5-5z"/><path fill="#e8902a" d="M14 29h20v9a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3z"/><path fill="none" d="M16 20h16M24 29v5"/>',
  quests: '<path fill="#fff3d0" d="M10 6h25c4 0 5 3 5 6H34v25c0 4-2 6-5 6H9c4-1 4-4 4-7V11c0-3-1-4-3-5z"/><path fill="none" d="M19 15h9M19 21h6"/><path fill="none" stroke="#36b566" stroke-width="4.5" d="M19 31l5 5 15-18"/>',
  records: '<path fill="none" d="M13 11H5c0 9 4 13 10 14M35 11h8c0 9-4 13-10 14" stroke-width="4"/><path fill="#ffcf3f" d="M12 6h24v12c0 9-5 14-12 14s-12-5-12-14z"/><path fill="#e8a52a" d="M21 32h6v5h-6zM14 37h20v6H14z"/>' + star(24, 17, 6, '#fff6cf'),
  friends: person(15, 15, 1, '#fff') + person(34, 17, 0.9, '#bfe6ff'),
  settings: `<path fill="#e6f0fb" d="M${Array.from({ length: 32 }, (_, i) => { const a = (i / 32) * Math.PI * 2, r = i % 4 < 2 ? 20 : 15; return `${(24 + Math.cos(a) * r).toFixed(1)} ${(24 + Math.sin(a) * r).toFixed(1)}`; }).join('L')}Z"/><circle fill="#4a8fd0" cx="24" cy="24" r="6.5"/>`,
  coin: `<circle fill="#ffb92e" cx="24" cy="24" r="20"/><circle fill="#ffd95e" cx="24" cy="24" r="14.5" stroke="#e8902a" stroke-width="2"/>${star(24, 24.5, 9, '#fff3b8')}`,
  gem: '<path fill="#c77bff" d="M13 8h22l10 12-21 23L3 20z"/><path fill="#e8c4ff" stroke="none" d="M14.5 10.5H24l-7 9H7z"/><path fill="#9b4fe8" stroke="none" d="M31 20h11L26 37.5z"/><path fill="none" stroke-width="1.8" d="M4 20h40M17 20l7 21 7-21-7-11z"/>',
  heart: '<path fill="#ff6fa8" d="M24 42C8 31 4 22 6 15c3-9 14-9 18-1 4-8 15-8 18 1 2 7-2 16-18 27z"/>',
  flame: '<path fill="#ff4a32" d="M25 4c2 8 13 13 13 25a14 14 0 0 1-28 0c0-7 4-10 6-16 3 2 4 4 4 7 4-4 6-9 5-16z"/><path fill="#ffc23a" stroke="none" d="M24 24c1 4 6 6 6 11a6 6 0 0 1-12 0c0-4 4-6 6-11z"/>',
  moon: '<path fill="#b48cff" d="M30 5A19 19 0 1 0 43 32 16 16 0 0 1 30 5z"/>',
  bolt: '<path fill="#ffc92e" d="M28 3L9 27h12l-4 18 22-27H26z"/>',
  snow: '<path fill="none" stroke="#12376a" stroke-width="9" d="M24 6v36M8.5 15l31 18M39.5 15l-31 18"/><path fill="none" stroke="#9fe6ff" stroke-width="4.5" d="M24 6v36M8.5 15l31 18M39.5 15l-31 18"/>',
  lock: '<path fill="none" stroke-width="5" d="M15 22v-6a9 9 0 0 1 18 0v6"/><rect fill="#ffcf3f" x="9" y="21" width="30" height="22" rx="5"/><path d="M24 29v6" stroke-width="5"/>',
  next: '<path fill="none" stroke="#fff" stroke-width="6" d="M18 9l15 15-15 15"/>', prev: '<path fill="none" stroke="#fff" stroke-width="6" d="M30 9L15 24l15 15"/>',
  plus: '<path fill="none" stroke="#fff" stroke-width="7" d="M24 11v26M11 24h26"/>',
  tick: '<circle fill="#35c45f" stroke="#fff" cx="24" cy="24" r="20"/><path fill="none" stroke="#fff" stroke-width="6" d="M14 25l7 7 13-15"/>',
};
export const icon = (name) => `<svg class="ico" viewBox="0 0 48 48" stroke="#12376a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICONS[name]}</svg>`;

/** Lambang RUNIVERSE: huruf miring, menara kastel, dan bintang. */
export const logo = () => `<svg class="logo" viewBox="0 0 660 270" role="img" aria-label="RUNIVERSE">
  <g stroke="#173f86" stroke-width="7" stroke-linejoin="round"><path fill="#9fdcff" d="M180 128c8-40 60-70 150-70s146 32 152 74z"/><path fill="#5ea3f2" d="M250 112V78l16-26 16 26v-20l22-38 22 38v14l14-24 14 24v40z"/><path fill="#fff" stroke-width="5" d="M196 130c-4-22 26-32 40-16 12-18 44-14 46 6 14-16 44-12 50 2 16-14 46-8 46 8 20-10 46 0 40 18H190z"/></g>
  <g font-family="Kanit, Nunito, sans-serif" font-weight="800" font-style="italic" text-anchor="middle" transform="rotate(-5 330 190)"><text id="logoText" x="326" y="214" font-size="122" textLength="590" lengthAdjust="spacingAndGlyphs" stroke="#0f2f6b" stroke-width="34" stroke-linejoin="round" fill="#0f2f6b">RUNIVERSE</text><text x="326" y="214" font-size="122" textLength="590" lengthAdjust="spacingAndGlyphs" stroke="#3f9cf5" stroke-width="16" stroke-linejoin="round" fill="#3f9cf5">RUNIVERSE</text><text x="326" y="211" font-size="122" textLength="590" lengthAdjust="spacingAndGlyphs" fill="#fff">RUNIVERSE</text></g>
  <g stroke="#0f2f6b" stroke-width="8" stroke-linejoin="round" transform="rotate(-12 500 218)">${star(500, 216, 46)}</g></svg>`;
