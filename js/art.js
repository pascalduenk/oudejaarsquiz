// Tekeningen in de stijl van oude vuurwerketiketten, als SVG.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function star(n = 16, r = 0.72, cls = '') { let p = ''; for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI, R = i % 2 ? 50 * r : 50; p += `${(50 + Math.cos(a) * R).toFixed(1)},${(50 + Math.sin(a) * R).toFixed(1)} `; } return `<svg class="star ${cls}" viewBox="0 0 100 100" aria-hidden="true"><polygon points="${p}"/></svg>`; }
const spark = (x, y, r = 7) => { let s = ''; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, R = i % 2 ? r * 0.6 : r; s += `M${x} ${y}L${(x + Math.cos(a) * R).toFixed(1)} ${(y + Math.sin(a) * R).toFixed(1)}`; } return `<path d="${s}" stroke="#FFB71B" stroke-width="2.4" stroke-linecap="round"/>`; };
const I = {
  gebeurtenis: `<g transform="rotate(28 32 34)"><rect x="22" y="18" width="20" height="40" rx="3" fill="#E5321F"/><rect x="22" y="26" width="20" height="6" fill="#FFF1D0"/><rect x="22" y="44" width="20" height="6" fill="#FFF1D0"/><path d="M32 18c0-7 7-5 7-11" fill="none" stroke="#1B1330" stroke-width="3" stroke-linecap="round"/></g>${spark(47, 9)}`,
  muziek: `<g transform="rotate(-32 32 32)"><rect x="25" y="8" width="14" height="32" rx="2" fill="#D81E6E"/><path d="M25 14h14M25 21h14M25 28h14" stroke="#FFF1D0" stroke-width="3"/><path d="M27 40h10l-2 5h-6z" fill="#1B1330"/><path d="M32 46c-6 3 6 5 0 8s5 4 1 7" fill="none" stroke="#FFB71B" stroke-width="3" stroke-linecap="round"/></g><path d="M43 14c5 4 7 9 6 15M49 8c7 6 10 14 8 23M10 42c1 6 4 10 9 13" fill="none" stroke="#1B1330" stroke-width="3" stroke-linecap="round"/>`,
  film: `<path d="M12 60L33 30" stroke="#1B1330" stroke-width="3.4" stroke-linecap="round"/><g stroke="#F0A500" stroke-width="3" stroke-linecap="round">${Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2, R = i % 2 ? 15 : 23; return `<path d="M${(37 + Math.cos(a) * 5).toFixed(1)} ${(25 + Math.sin(a) * 5).toFixed(1)}L${(37 + Math.cos(a) * R).toFixed(1)} ${(25 + Math.sin(a) * R).toFixed(1)}"/>`; }).join('')}</g><circle cx="37" cy="25" r="5" fill="#E5321F"/>`,
  vrienden: `<g transform="rotate(-14 22 40)"><rect x="14" y="26" width="15" height="32" rx="3" fill="#0E9C8F"/><rect x="14" y="36" width="15" height="6" fill="#FFF1D0"/></g><g transform="rotate(14 42 40)"><rect x="35" y="26" width="15" height="32" rx="3" fill="#E5321F"/><rect x="35" y="36" width="15" height="6" fill="#FFF1D0"/></g><path d="M18 26c0-8 12-4 14-14M46 26c0-8-12-4-14-14" fill="none" stroke="#1B1330" stroke-width="3" stroke-linecap="round"/>${spark(32, 9)}`,
  top2000: `<path d="M32 4v56" stroke="#1B1330" stroke-width="3" stroke-linecap="round"/>${[10, 22, 34, 46].map((y, i) => `<g><rect x="8" y="${y}" width="21" height="9" rx="2.5" fill="${i % 2 ? '#2C4BD8' : '#E5321F'}" transform="rotate(16 29 ${y + 4})"/><rect x="35" y="${y}" width="21" height="9" rx="2.5" fill="${i % 2 ? '#E5321F' : '#2C4BD8'}" transform="rotate(-16 35 ${y + 4})"/></g>`).join('')}${spark(32, 60, 6)}`,
  record: `<g transform="rotate(24 32 32)"><path d="M32 40v23" stroke="#1B1330" stroke-width="3" stroke-linecap="round"/><path d="M23 18L32 3l9 15z" fill="#FFB71B"/><rect x="23" y="18" width="18" height="24" fill="#6A35C9"/><path d="M23 24h18M23 34h18" stroke="#FFF1D0" stroke-width="4"/><path d="M23 36l-6 9h6zM41 36l6 9h-6z" fill="#E5321F"/></g>`,
  overig: `<rect x="10" y="22" width="44" height="34" rx="3" fill="#E5321F"/><path d="M10 34h44M32 22v34" stroke="#FFF1D0" stroke-width="5"/>${spark(32, 12, 9)}`,
};
export const icon = t => `<svg class="icon" viewBox="0 0 64 64" aria-hidden="true" fill="none">${I[t] || I.overig}</svg>`;
export const rocket = hex => `<svg class="rocket" viewBox="0 0 60 150" aria-hidden="true"><path d="M30 80v68" stroke="#C99B5A" stroke-width="5" stroke-linecap="round"/><path d="M12 32L30 2l18 30z" fill="#FFF1D0"/><path d="M30 2l18 30H30z" fill="#E9D3A2"/><rect x="12" y="32" width="36" height="54" fill="${hex}"/><path d="M30 32h18v54H30z" fill="#000" opacity=".14"/><path d="M12 46h36M12 72h36" stroke="#FFF1D0" stroke-width="6"/><path d="M12 70L2 92h10zM48 70l10 22H48z" fill="${hex}"/><path d="M22 86h16l-3 8H25z" fill="#1B1330"/></svg>`;
export const bottle = `<svg class="bottle" viewBox="0 0 60 120" aria-hidden="true"><path d="M23 4h14v30c0 10 13 14 13 32v46a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6V66c0-18 13-22 13-32z" fill="#0F6B4F"/><path d="M23 4h14v22H23z" fill="#FFB71B"/><path d="M14 68h32v30H14z" fill="#FFF1D0"/><path d="M18 76h24M18 83h24M18 90h15" stroke="#1B1330" stroke-width="3"/><path d="M41 60c4 5 5 9 5 14v34" stroke="#fff" stroke-width="3" opacity=".25" fill="none"/></svg>`;

// Grachtenpanden als horizon.
export function skyline(seed = 7) {
  let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; let x = -10, d = '', win = '', back = '';
  for (let bx = -20; bx < 1620;) { const w = 60 + R() * 70, h = 90 + R() * 70; back += `M${bx} 220V${220 - h}h${w * 0.3}l${w * 0.2}-${18 + R() * 22} ${w * 0.2} ${18 + R() * 22}h${w * 0.3}V220z`; bx += w; }
  while (x < 1610) {
    const w = 58 + Math.floor(R() * 34), h = 62 + Math.floor(R() * 62), y = 220 - h, k = Math.floor(R() * 4), m = x + w / 2;
    if (k === 0) d += `M${x} 220V${y}h8v-10h10v-10h10v-10h${w - 56}v10h10v10h10v10h8V220z`;
    else if (k === 1) d += `M${x} 220V${y}L${m} ${y - 34}L${x + w} ${y}V220z`;
    else if (k === 2) d += `M${x} 220V${y}c${w * 0.2} 0 ${w * 0.25}-10 ${w * 0.27}-26h${w * 0.46}c0 16 ${w * 0.07} 26 ${w * 0.27} 26V220z`;
    else d += `M${x} 220V${y - 6}h${w}V220zM${x - 3} ${y - 12}h${w + 6}v7h-${w + 6}zM${x + w * 0.68} ${y - 12}v-18h11v18z`;
    const cols = w > 74 ? 3 : 2, gap = w / (cols + 1); for (let r = 0; r < 4; r++) for (let c = 1; c <= cols; c++) { const wy = y + 12 + r * 24; if (wy < 205 && R() < 0.42) win += `M${(x + gap * c - 5).toFixed(0)} ${wy}h10v13h-10z`; }
    x += w;
  }
  return `<svg class="skyline" viewBox="0 0 1600 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path class="back" d="${back}"/><path class="front" d="${d}"/><path class="win" d="${win}"/></svg>`;
}
export function untilMidnight(now = new Date()) { const y = now.getMonth() === 0 && now.getDate() === 1 && now.getHours() < 6 ? now.getFullYear() : now.getFullYear() + 1; return { ms: new Date(y, 0, 1) - now, year: y }; }
export const hms = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), p = n => String(n).padStart(2, '0'); return `${h > 0 ? h + ':' : ''}${h > 0 ? p(Math.floor(s / 60) % 60) : Math.floor(s / 60)}:${p(s % 60)}`; };
// Cijfers op vaste breedte, zodat een klok niet verspringt.
export const cijfers = s => [...s].map(c => `<span style="display:inline-block;text-align:center;width:${c === ':' ? 0.42 : 0.94}em">${c}</span>`).join('');
export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
