// Nakijken: tekst vergelijken, Nederlandse getallen lezen en punten bepalen.
export function norm(s) {
  return String(s ?? '').toLowerCase()
    .replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' en ').replace(/['’`´]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
    .split(' ').map(w => (w === 'and' ? 'en' : /^0\d$/.test(w) ? w[1] : w)).join(' ');
}
const LID = new Set(['the', 'de', 'het', 'een', 'a', 'an']);
const zonderLid = s => { const w = s.split(' '); return w.length > 1 && LID.has(w[0]) ? w.slice(1).join(' ') : s; };

function lev(a, b) {
  if (a === b) return 0;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return p[b.length];
}
const sim = (a, b) => 1 - lev(a, b) / Math.max(a.length, b.length, 1);
const getallen = s => (s.match(/\d+/g) || []);
const bevat = (zin, deel) => (' ' + zin + ' ').includes(' ' + deel + ' ');

// Geeft {ok, sure}. sure=false betekent: quizmaster, kijk even mee.
export function matchText(given, accepted) {
  const g0 = norm(given);
  if (!g0) return { ok: false, sure: true };
  const g = zonderLid(g0);
  let best = { ok: false, sure: true }, rank = 0;
  const zet = (ok, sure, r) => { if (r > rank) { best = { ok, sure }; rank = r; } };
  for (const raw of accepted) {
    if (!raw) continue;
    if (String(raw).includes('+') && !/^\s*\+/.test(raw)) {
      const delen = String(raw).split('+').map(norm).filter(Boolean);
      const woorden = g0.split(' ');
      const raak = delen.filter(d => bevat(g0, d) || woorden.some(w => d.length > 4 && sim(w, d) >= 0.75)).length;
      if (raak === delen.length) zet(true, true, 9); else if (raak) zet(false, false, 4);
      continue;
    }
    const a = zonderLid(norm(raw));
    if (!a) continue;
    if (g === a || g0 === norm(raw)) { zet(true, true, 10); continue; }
    const ga = getallen(a), gg = getallen(g);
    if (gg.some(n => !ga.includes(n))) {
      if (bevat(g, a) && !ga.length) zet(true, false, 5);
      continue;
    }
    const mistGetal = ga.some(n => !gg.includes(n));
    if (/^[\d ]+$/.test(a)) continue;
    const s = sim(g, a);
    if (mistGetal) { if (s >= 0.7 || (g.length > 3 && bevat(a, g))) zet(false, false, 4); continue; }
    if (s >= 0.85) zet(true, true, 8);
    else if (a.length >= 3 && bevat(g, a)) zet(true, a.length >= 8, 7);
    else if (g.length >= 4 && bevat(a, g) && g.length / a.length >= 0.5) zet(true, false, 6);
    else if (s >= 0.72) zet(true, false, 5);
    else if (s >= 0.55 || (g.length >= 4 && bevat(a, g))) zet(false, false, 3);
  }
  return best;
}

export function artistParts(a) {
  return String(a || '').split(/\s*(?:&|,|\(met |\(|\)| feat\.? | ft\.? | en | and )\s*/i).map(s => s.trim()).filter(s => s.length > 2);
}
function matchArtist(given, q) {
  const vol = matchText(given, [q.artist, ...(q.okArtist || [])]);
  if (vol.ok) return vol;
  const delen = artistParts(q.artist);
  if (delen.length > 1) {
    const r = matchText(given, delen);
    if (r.ok) return { ok: true, sure: false };
  }
  return vol;
}

// Leest "1,23", "€ 1.234", "12.345.000", "12,5 miljoen", "45,600".
export function parseNl(input, dec = false) {
  let s = String(input ?? '').toLowerCase().trim();
  if (!s) return null;
  let mul = 1;
  if (/miljard|mrd/.test(s)) mul = 1e9;
  else if (/miljoen|mln|mio/.test(s)) mul = 1e6;
  else if (/duizend|\dk\b|\d k\b/.test(s)) mul = 1e3;
  s = s.replace(/[^\d.,-]/g, '').replace(/^[.,]+(?=\d*[.,])|[.,]+$/g, '');
  if (!/\d/.test(s)) return null;
  const kommaN = (s.match(/,/g) || []).length, puntN = (s.match(/\./g) || []).length;
  const alsDecimaal = teken => { const i = s.lastIndexOf(teken); s = s.slice(0, i).replace(/[.,]/g, '') + '.' + s.slice(i + 1); };
  const weg = () => { s = s.replace(/[.,]/g, ''); };
  if (kommaN && puntN) alsDecimaal(s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.');
  else if (kommaN + puntN > 1) weg();
  else if (kommaN + puntN === 1) {
    const t = kommaN ? ',' : '.';
    const na = s.length - s.indexOf(t) - 1, voor = s.indexOf(t);
    if (na === 3 && voor > 0 && !dec && mul === 1) weg(); else alsDecimaal(t);
  }
  const v = parseFloat(s) * mul;
  return Number.isFinite(v) ? v : null;
}
export function formatNl(v, unit = {}) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '';
  const d = unit.dec ? Math.min(3, Math.max(2, (String(+v.toFixed(3)).split('.')[1] || '').length)) : (Number.isInteger(v) ? 0 : 2);
  const n = v.toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d });
  return [unit.prefix, n, unit.suffix].filter(Boolean).join(' ');
}

export const fieldsOf = q => (q.type === 'muziek' ? ['titel', 'artiest'] : q.type === 'volgorde' ? q.options.map((_, i) => 'p' + (i + 1)) : ['antwoord']);
export const maxPoints = q => fieldsOf(q).length;

export function hasAnswer(q, v) {
  if (v === null || v === undefined) return false;
  if (q.type === 'muziek') return !!(v.titel?.trim() || v.artiest?.trim());
  if (q.type === 'keuze') return Number.isInteger(v);
  if (q.type === 'volgorde') return Array.isArray(v) && v.length === q.options.length;
  if (q.type === 'schatting') return Number.isFinite(v);
  return !!String(v).trim();
}

export function gradeQuestion(q, answers = {}, marks = {}, teamIds = []) {
  const out = {};
  let bestDiff = Infinity;
  if (q.type === 'schatting') for (const id of teamIds) {
    const v = answers[id]?.value;
    if (Number.isFinite(v)) bestDiff = Math.min(bestDiff, Math.abs(v - q.value));
  }
  for (const id of teamIds) {
    const v = answers[id]?.value, gaf = hasAnswer(q, v), f = {};
    const leeg = { ok: false, sure: true };
    if (q.type === 'muziek') {
      f.titel = gaf ? matchText(v.titel, [q.title, ...(q.okTitle || [])]) : leeg;
      f.artiest = gaf ? matchArtist(v.artiest, q) : leeg;
    } else if (q.type === 'keuze') f.antwoord = { ok: gaf && v === q.correct, sure: true };
    else if (q.type === 'volgorde') fieldsOf(q).forEach((k, i) => { f[k] = { ok: gaf && v[i] === q.order[i], sure: true }; }); // elke goede plek is een punt
    else if (q.type === 'schatting') f.antwoord = { ok: gaf && Math.abs(Math.abs(v - q.value) - bestDiff) < 1e-9, sure: true };
    else f.antwoord = gaf ? matchText(v, [q.answer, ...(q.ok || [])]) : leeg;
    let points = 0;
    for (const k of Object.keys(f)) {
      const m = marks[id]?.[k];
      if (m === true || m === false) f[k] = { ok: m, sure: true, manual: true };
      if (f[k].ok) points++;
    }
    out[id] = { fields: f, points, given: gaf, value: gaf ? v : null };
  }
  return out;
}
