// Spelverloop. Pure functies: toestand + commando + tijd -> nieuwe toestand. Draait alleen bij de quizmaster.
import { gradeQuestion, hasAnswer, maxPoints, fieldsOf } from './grade.js';
import { THEMES } from './parse.js';

export const COLORS = [
  { id: 'rood', name: 'Strontium\u00adrood', hex: '#FF4B3A' }, { id: 'groen', name: 'Barium\u00adgroen', hex: '#35D07F' },
  { id: 'blauw', name: 'Koper\u00adblauw', hex: '#3FA9FF' }, { id: 'geel', name: 'Natrium\u00adgeel', hex: '#FFD23F' },
  { id: 'paars', name: 'Kalium\u00adpaars', hex: '#B07CFF' }, { id: 'oranje', name: 'Calcium\u00adoranje', hex: '#FF8A2B' },
  { id: 'roze', name: 'Lithium\u00adroze', hex: '#FF6FAE' }, { id: 'wit', name: 'Magnesium\u00adwit', hex: '#EAF2FF' },
];
export const EFFECTS = ['pioen', 'ring', 'treurwilg', 'hart', 'ster', 'palm'];
export const DEFAULT_SECONDS = { open: 45, muziek: 60, keuze: 30, volgorde: 45, schatting: 45 };
const GRACE = 3500;
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function newCode(rnd = n => crypto.getRandomValues(new Uint8Array(n))) {
  return [...rnd(6)].map(b => ABC[b % ABC.length]).join('');
}

export function newGame(code) {
  return {
    v: 1, code, teams: {}, order: [], phase: 'lobby', r: 0, q: 0, step: 0, hist: [], back: null, overlay: null,
    timer: null, closedAt: 0, answers: {}, marks: {}, done: {}, duel: {}, seenCmds: [],
    settings: { seconds: { ...DEFAULT_SECONDS }, joker: false, hideLast: true, sfx: true, sfxVol: 0.7, musicVol: 0.9 },
  };
}

export function questionAt(quiz, r, q) { return r === 'R' ? quiz.reserve?.[q] : quiz.rounds[r]?.questions[q]; }
export const current = (S, quiz) => (['vraag', 'dicht', 'antwoord'].includes(S.phase) ? questionAt(quiz, S.r, S.q) : null);
export const stepKey = S => [S.phase, S.r, S.q, S.step, S.timer?.used ? 1 : 0].join(':');
// Bij een beslissingsvraag doen alleen de teams mee die gelijk op plek 1 staan.
export const duelOf = (S, q) => { const d = (S.duel?.[q?.id] || []).filter(id => S.teams[id]); return d.length > 1 ? d : null; };
const spelers = (S, q) => duelOf(S, q) || S.order;
const isLast = (S, quiz) => S.r === quiz.rounds.length - 1;

export function timeLeft(S, now) {
  const t = S.timer; if (!t) return 0;
  return Math.max(0, t.endsAt ? t.endsAt - now : t.left);
}

function pointsPer(S, quiz) {
  const per = {}; // teamId -> [{r, qid, points}]
  for (const id of S.order) per[id] = [];
  const doe = (q, r) => {
    if (!q || !S.done[q.id]) return;
    const wie = spelers(S, q), g = gradeQuestion(q, S.answers[q.id], S.marks[q.id], wie);
    for (const id of wie) per[id].push({ r, qid: q.id, points: g[id].points * (S.settings.joker && S.teams[id].joker === r && r !== 'R' ? 2 : 1) });
  };
  quiz.rounds.forEach((rd, r) => rd.questions.forEach(q => doe(q, r)));
  (quiz.reserve || []).forEach(q => doe(q, 'R'));
  return per;
}
export function scores(S, quiz) {
  const per = pointsPer(S, quiz), out = {};
  for (const id of S.order) {
    const total = per[id].reduce((a, p) => a + p.points, 0) + (S.teams[id].adjust || 0);
    out[id] = { total, round: per[id].filter(p => p.r === S.r).reduce((a, p) => a + p.points, 0), per: per[id] };
  }
  return out;
}
export function ranking(S, quiz) {
  const sc = scores(S, quiz);
  const ids = [...S.order].sort((a, b) => sc[b].total - sc[a].total || S.teams[a].name.localeCompare(S.teams[b].name, 'nl'));
  const groups = [];
  for (const id of ids) {
    const g = groups.at(-1);
    if (g && g.score === sc[id].total) g.ids.push(id); else groups.push({ score: sc[id].total, ids: [id], place: groups.reduce((a, x) => a + x.ids.length, 0) + 1 });
  }
  return groups;
}

function toQuestion(S, quiz, r, q) {
  S.r = r; S.q = q; S.phase = 'vraag'; S.step = 0; S.overlay = null;
  const vr = questionAt(quiz, r, q);
  const total = (vr.seconds || S.settings.seconds[vr.type] || 45) * 1000;
  S.timer = { total, left: total, endsAt: null, used: false };
}
const snap = S => ({ phase: S.phase, r: S.r, q: S.q, step: S.step });
const push = S => { S.hist.push(snap(S)); if (S.hist.length > 200) S.hist.shift(); };
function close(S, now) { S.phase = 'dicht'; S.closedAt = now; if (S.timer) { S.timer.left = timeLeft(S, now); S.timer.endsAt = null; } }

export function allIn(S, quiz) {
  const q = current(S, quiz);
  return !!q && S.order.length > 0 && spelers(S, q).every(id => hasAnswer(q, S.answers[q.id]?.[id]?.value));
}

// Gelijke stand op plek 1? Dan is q de reservevraag die het kan beslissen, liefst een schatting (-1: niets meer over).
export function tieOf(S, quiz) {
  const ids = ranking(S, quiz)[0]?.ids || []; if (ids.length < 2) return null;
  const R = quiz.reserve || [], vrij = f => R.findIndex(q => !S.done[q.id] && f(q)), s = vrij(q => q.type === 'schatting');
  return { ids, q: s >= 0 ? s : vrij(() => true) };
}

// Wat doet de grote knop nu?
export function primary(S, quiz) {
  const nl = quiz.rounds.length;
  switch (S.phase) {
    case 'lobby': return { label: 'Start de quiz', hint: S.order.length ? '' : 'Nog geen teams aangemeld' };
    case 'ronde': return { label: `Toon vraag ${questionAt(quiz, S.r, 0).id}` };
    case 'vraag':
      if (!S.timer.used && !allIn(S, quiz)) return { label: 'Steek de lont aan', hint: `${Math.round(S.timer.total / 1000)} seconden` };
      return { label: 'Sluit antwoorden', hint: allIn(S, quiz) ? 'Alle teams zijn binnen' : '' };
    case 'dicht': return { label: 'Toon het antwoord' };
    case 'antwoord':
      if (S.r === 'R') return { label: S.back?.phase === 'finale' ? 'Terug naar de finale' : 'Terug naar de quiz' };
      if (S.q + 1 < quiz.rounds[S.r].questions.length) return { label: `Naar vraag ${questionAt(quiz, S.r, S.q + 1).id}` };
      return { label: isLast(S, quiz) ? 'Naar de finale' : 'Toon de tussenstand' };
    case 'stand': return { label: `Naar ronde ${S.r + 2}`, hint: `${nl - S.r - 1} te gaan` };
    case 'finale': {
      const g = ranking(S, quiz), over = g.length - S.step, tie = tieOf(S, quiz), hint = tie?.q >= 0 ? 'Gelijke stand op plek 1, zie hieronder' : '';
      if (over > 1) return { label: `Onthul plek ${g[over - 1].place}`, hint };
      if (over === 1) return { label: g[0].ids.length > 1 ? 'Onthul de gedeelde winnaars' : 'Onthul de winnaar', hint };
      return { label: 'Toon de aftelklok', hint: 'Op naar middernacht' };
    }
  }
  return null;
}

function next(S, quiz, now) {
  switch (S.phase) {
    case 'lobby': push(S); S.phase = 'ronde'; S.r = 0; S.q = 0; break;
    case 'ronde': push(S); toQuestion(S, quiz, S.r, 0); break;
    case 'vraag':
      if (!S.timer.used && !allIn(S, quiz)) { S.timer.used = true; S.timer.endsAt = now + S.timer.left; } else { push(S); close(S, now); }
      break;
    case 'dicht': push(S); S.phase = 'antwoord'; S.done[questionAt(quiz, S.r, S.q).id] = true; break;
    case 'antwoord':
      push(S);
      if (S.r === 'R') { const b = S.back || { phase: 'stand', r: 0, q: 0, step: 0 }; S.back = null; restore(S, quiz, b); }
      else if (S.q + 1 < quiz.rounds[S.r].questions.length) toQuestion(S, quiz, S.r, S.q + 1);
      else if (isLast(S, quiz)) { S.phase = 'finale'; S.step = 0; } else S.phase = 'stand';
      break;
    case 'stand': push(S); S.r++; S.q = 0; S.phase = 'ronde'; break;
    case 'finale': if (S.step < ranking(S, quiz).length) { push(S); S.step++; } else S.overlay = 'aftellen'; break;
  }
}
function restore(S, quiz, h) {
  if (h.phase === 'vraag') { toQuestion(S, quiz, h.r, h.q); return; }
  Object.assign(S, h); S.timer = S.timer && h.phase === 'dicht' ? S.timer : null;
  if (h.phase === 'dicht') { delete S.done[questionAt(quiz, h.r, h.q).id]; S.closedAt = 0; }
}

const schoon = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
export function cleanValue(q, v) {
  if (v === null || v === undefined) return null;
  if (q.type === 'muziek') return { titel: schoon(v?.titel, 120), artiest: schoon(v?.artiest, 120) };
  if (q.type === 'keuze') return Number.isInteger(v) && v >= 0 && v < q.options.length ? v : null;
  if (q.type === 'volgorde') return Array.isArray(v) && v.length === q.options.length && new Set(v).size === v.length && v.every(x => Number.isInteger(x) && x >= 0 && x < v.length) ? [...v] : null;
  if (q.type === 'schatting') return typeof v === 'number' && Number.isFinite(v) ? v : null;
  return schoon(v, 200);
}

export const PLAYER_CMDS = new Set(['join', 'answer', 'joker']);

// Verandert S. Geeft een lijst gebeurtenissen terug (voor geluid en vuurwerk).
export function apply(S, quiz, c, now) {
  const ev = [];
  const q = current(S, quiz);
  if (S.overlay && ['next', 'prev', 'goto'].includes(c.t)) { S.overlay = null; if (c.t !== 'goto') return ev; }
  switch (c.t) {
    case 'join': {
      const id = schoon(c.id, 40), name = schoon(c.name, 24);
      if (!id || !name) break;
      const oud = S.teams[id];
      if (!oud && S.order.length >= COLORS.length) break;
      const bezet = new Set(S.order.filter(x => x !== id).map(x => S.teams[x].color));
      const color = COLORS.some(k => k.id === c.color) && !bezet.has(c.color) ? c.color : (oud?.color || COLORS.find(k => !bezet.has(k.id)).id);
      let naam = name, n = 2;
      while (S.order.some(x => x !== id && S.teams[x].name.toLowerCase() === naam.toLowerCase())) naam = `${name} ${n++}`;
      S.teams[id] = { id, joker: null, adjust: 0, ...oud, name: naam, color, effect: EFFECTS.includes(c.effect) ? c.effect : 'pioen', members: (Array.isArray(c.members) ? c.members : []).map(m => schoon(m, 20)).filter(Boolean).slice(0, 6) };
      if (!oud) { S.order.push(id); ev.push({ e: 'join', id }); }
      break;
    }
    case 'answer': {
      if (!q || c.qid !== q.id || !S.teams[c.id] || !spelers(S, q).includes(c.id)) break;
      const open = S.phase === 'vraag' || (S.phase === 'dicht' && now - S.closedAt < GRACE);
      if (!open) break;
      const was = S.answers[q.id]?.[c.id];
      if (was && was.n >= c.n && was.dev === c.dev) break;
      const v = cleanValue(q, c.value);
      (S.answers[q.id] ||= {})[c.id] = { value: v, n: c.n, dev: c.dev, at: now };
      if (!hasAnswer(q, was?.value) && hasAnswer(q, v)) { ev.push({ e: 'in', id: c.id }); if (S.phase === 'vraag' && allIn(S, quiz)) ev.push({ e: 'allin' }); }
      break;
    }
    case 'joker': {
      const t = S.teams[c.id];
      if (!S.settings.joker || !t || S.phase !== 'ronde') break;
      if (c.on && t.joker === null) { t.joker = S.r; ev.push({ e: 'joker', id: c.id }); } else if (!c.on && t.joker === S.r) t.joker = null;
      break;
    }
    case 'next': if (c.at && c.at !== stepKey(S)) break; { const p = S.phase, u = S.timer?.used; next(S, quiz, now); ev.push({ e: 'phase', from: p, to: S.phase, fuse: !u && !!S.timer?.used && S.phase === 'vraag' }); } break;
    case 'prev': { const h = S.hist.pop(); if (h) { restore(S, quiz, h); ev.push({ e: 'phase', from: null, to: S.phase, back: true }); } break; }
    case 'goto': {
      const g = questionAt(quiz, c.r, c.q);
      if (!g) break;
      if (c.r === 'R' && S.r !== 'R') S.back = snap(S);
      if (c.r === 'R' && !S.done[g.id]) { const b = S.back || {}, tie = b.phase === 'finale' || (b.phase === 'antwoord' && b.r === quiz.rounds.length - 1 && b.q === quiz.rounds.at(-1).questions.length - 1) ? tieOf(S, quiz) : null; S.duel ||= {}; if (tie) S.duel[g.id] = tie.ids; else delete S.duel[g.id]; }
      push(S);
      if (S.done[g.id]) { S.r = c.r; S.q = c.q; S.phase = 'antwoord'; S.timer = null; } else toQuestion(S, quiz, c.r, c.q);
      ev.push({ e: 'phase', from: null, to: S.phase });
      break;
    }
    case 'showround': if (quiz.rounds[c.r]) { push(S); S.r = c.r; S.q = 0; S.phase = 'ronde'; S.timer = null; ev.push({ e: 'phase', to: 'ronde' }); } break;
    case 'finale': push(S); S.phase = 'finale'; S.step = 0; S.r = quiz.rounds.length - 1; S.timer = null; ev.push({ e: 'phase', to: 'finale' }); break;
    case 'pause': if (S.phase === 'vraag' && S.timer?.endsAt) { S.timer.left = timeLeft(S, now); S.timer.endsAt = null; ev.push({ e: 'pause' }); } break;
    case 'resume': if (S.phase === 'vraag' && S.timer && !S.timer.endsAt) { S.timer.used = true; S.timer.endsAt = now + S.timer.left; ev.push({ e: 'phase', to: 'vraag', fuse: true }); } break;
    case 'addtime':
      if (S.phase === 'vraag' && S.timer) {
        const ms = c.s * 1000;
        if (S.timer.endsAt) S.timer.endsAt = Math.max(now, S.timer.endsAt + ms); else S.timer.left = Math.max(1000, S.timer.left + ms);
        S.timer.total = Math.max(S.timer.total, timeLeft(S, now));
      }
      break;
    case 'reopen': if (S.phase === 'dicht') { S.phase = 'vraag'; S.timer = { total: 20000, left: 20000, endsAt: null, used: false }; } break;
    case 'mark': {
      const vq = [...quiz.rounds.flatMap(r => r.questions), ...(quiz.reserve || [])].find(x => x.id === c.qid);
      if (!vq || !S.teams[c.id] || !fieldsOf(vq).includes(c.field)) break;
      const m = ((S.marks[c.qid] ||= {})[c.id] ||= {});
      if (c.ok === null) delete m[c.field]; else m[c.field] = !!c.ok;
      break;
    }
    case 'adjust': if (S.teams[c.id]) S.teams[c.id].adjust = (S.teams[c.id].adjust || 0) + (c.d | 0); break;
    case 'rename': if (S.teams[c.id] && schoon(c.name, 24)) S.teams[c.id].name = schoon(c.name, 24); break;
    case 'kick': if (S.teams[c.id]) { delete S.teams[c.id]; S.order = S.order.filter(x => x !== c.id); for (const k of Object.keys(S.answers)) delete S.answers[k][c.id]; } break;
    case 'overlay': S.overlay = S.overlay === c.v ? null : c.v; ev.push({ e: 'overlay', v: S.overlay }); break;
    case 'setting': if (c.k in S.settings) S.settings[c.k] = c.v; break;
    case 'tick': if (S.phase === 'vraag' && S.timer?.endsAt && now >= S.timer.endsAt) { push(S); S.timer.left = 0; S.timer.endsAt = null; S.phase = 'dicht'; S.closedAt = now; ev.push({ e: 'timeup' }, { e: 'phase', from: 'vraag', to: 'dicht' }); } break;
  }
  return ev;
}

// Alleen wat iedereen mag zien. Antwoorden komen er pas in bij de onthulling.
export function publicView(S, quiz, now, online = {}) {
  const sc = scores(S, quiz), q = current(S, quiz);
  const last = isLast(S, quiz), geheim = S.settings.hideLast && ((last && ['ronde', 'vraag', 'dicht', 'antwoord'].includes(S.phase)) || S.phase === 'finale' || (S.r === 'R' && S.back?.phase === 'finale') || (S.r === 'R' && S.back?.r === quiz.rounds.length - 1));
  const groups = ranking(S, quiz), plek = {};
  groups.forEach(g => g.ids.forEach(id => { plek[id] = g.place; }));
  const v = {
    code: S.code, title: quiz.title, phase: S.phase, overlay: S.overlay, key: stepKey(S), nRounds: quiz.rounds.length, r: S.r, q: S.q,
    geheim, joker: S.settings.joker,
    teams: S.order.map(id => {
      const t = S.teams[id];
      return { id, name: t.name, members: t.members, color: t.color, effect: t.effect, joker: t.joker, on: online[id] !== false, score: geheim ? null : sc[id].total, before: geheim ? null : sc[id].total - (S.phase === 'stand' ? sc[id].round : 0), place: geheim ? null : plek[id] };
    }),
  };
  if (S.phase === 'ronde' || S.phase === 'stand' || q) {
    const rd = S.r === 'R' ? { title: duelOf(S, q) ? 'Beslissingsvraag' : 'Reservevraag', questions: [q] } : quiz.rounds[S.r];
    v.round = { title: rd.title, n: rd.questions.length, themes: rd.questions.map(x => x.theme) };
  }
  if (q) {
    v.question = { id: q.id, theme: q.theme, heading: q.heading || THEMES[q.theme].label, type: q.type, text: q.text, options: q.options, unit: q.unit, max: maxPoints(q), photo: q.media.photo || null, audio: !!q.media.audio };
    v.timer = S.timer ? { total: S.timer.total, left: timeLeft(S, now), run: !!S.timer.endsAt, used: S.timer.used } : null;
    v.only = duelOf(S, q);
    v.in = spelers(S, q).filter(id => hasAnswer(q, S.answers[q.id]?.[id]?.value));
    v.ack = Object.fromEntries(S.order.map(id => { const a = S.answers[q.id]?.[id]; return [id, a ? [a.dev, a.n] : null]; }));
  }
  if (S.phase === 'antwoord') {
    const wie = spelers(S, q), g = gradeQuestion(q, S.answers[q.id], S.marks[q.id], wie);
    v.reveal = {
      photo: q.media.answerPhoto || null, note: q.note || '', answer: q.answer, title: q.title, artist: q.artist, correct: q.correct, order: q.order, orderNotes: q.orderNotes, value: q.value, approx: q.approx,
      results: Object.fromEntries(wie.map(id => [id, { value: g[id].value, points: g[id].points * (S.settings.joker && S.teams[id].joker === S.r && S.r !== 'R' ? 2 : 1), ok: Object.fromEntries(Object.entries(g[id].fields).map(([k, f]) => [k, f.ok])) }])),
    };
  }
  if (S.phase === 'finale') {
    const n = groups.length;
    v.finale = { step: S.step, n, shown: groups.map((g, i) => (i >= n - S.step ? { place: g.place, score: g.score, ids: g.ids } : null)) };
  }
  return v;
}

export function hostView(S, quiz, now, online = {}) {
  const q = current(S, quiz);
  return {
    pub: publicView(S, quiz, now, online), quiz, key: stepKey(S), primary: primary(S, quiz), done: S.done, settings: S.settings, canPrev: S.hist.length > 0,
    scores: Object.fromEntries(Object.entries(scores(S, quiz)).map(([k, s]) => [k, s.total])), adjust: Object.fromEntries(S.order.map(id => [id, S.teams[id].adjust || 0])),
    grade: q ? gradeQuestion(q, S.answers[q.id], S.marks[q.id], spelers(S, q)) : null, tie: tieOf(S, quiz), acks: S.seenCmds.slice(-30),
  };
}
