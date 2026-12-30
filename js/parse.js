// Leest de quiz uit de Obsidian-notitie (Markdown).
import { parseNl } from './grade.js';

export const THEMES = {
  gebeurtenis: { label: 'Belangrijke gebeurtenissen', product: 'Jaarknaller' },
  muziek: { label: 'Raad het nummer', product: 'Gillende keukenmeid' },
  film: { label: 'Welke film is het?', product: 'Sterretje' },
  vrienden: { label: 'Ken je vrienden', product: 'Rotje' },
  top2000: { label: 'Top 2000', product: 'Tweeduizend\u00adklapper' },
  record: { label: 'Records', product: 'Vuurpijl' },
  overig: { label: 'Bonusvraag', product: 'Verrassings\u00adpakket' },
};
export function themeOf(h) {
  const s = h.toLowerCase();
  if (/gebeurten/.test(s)) return 'gebeurtenis';
  if (/top\s*2000/.test(s)) return 'top2000';
  if (/film/.test(s)) return 'film';
  if (/vriend/.test(s)) return 'vrienden';
  if (/nummer|muziek/.test(s)) return 'muziek';
  if (/record|schat/.test(s)) return 'record';
  return 'overig';
}
const kaal = s => s.replace(/\*\*/g, '').trim();
function splitNote(s) {
  const m = s.trim().match(/^(.*?)\s*\(([^()]*)\)\s*\.?$/);
  if (m && m[1]) return [m[1].replace(/\.$/, '').trim(), m[2].trim()];
  return [s.trim().replace(/\.$/, ''), ''];
}
export function parseTime(s) {
  const m = String(s || '').trim().match(/^(?:(\d+):)?(\d+(?:[.,]\d+)?)\s*s?/);
  return m ? (+(m[1] || 0)) * 60 + parseFloat(m[2].replace(',', '.')) : 0;
}

export function buildQuestion(id, heading, f) {
  const theme = themeOf(heading);
  const q = {
    id, theme, heading: heading.replace(/\s*\(schatten\)\s*/i, '').trim(), type: 'open', text: f.vraag || f.beschrijving || '',
    source: f.bron || '', note: '', media: { photo: null, answerPhoto: null, audio: null, audioName: '', start: 0, duration: 30 }, seconds: null,
  };
  if (f.titel !== undefined || f.artiest !== undefined) {
    q.type = 'muziek'; q.title = f.titel || ''; q.artist = f.artiest || ''; q.okTitle = []; q.okArtist = [];
    q.text = q.text || 'Raad het nummer: wat is de titel, en wie is de artiest?';
    q.link = f.link || ''; q.media.start = parseTime(f['fragment vanaf']);
    return q;
  }
  const antwoord = f.antwoord || '';
  if (f.opties) {
    const letters = [];
    q.options = f.opties.split('|').map(o => { const m = o.trim().match(/^([A-Z])[.)]\s*(.*)$/); letters.push(m ? m[1] : ''); return m ? m[2].trim() : o.trim(); });
    const idx = L => letters.indexOf(L);
    if (/volgorde/i.test(q.text)) {
      q.type = 'volgorde';
      const delen = [...antwoord.matchAll(/\b([A-Z])\b\.?\s*(?:\(([^)]*)\))?/g)].filter(m => idx(m[1]) >= 0);
      q.order = delen.map(m => idx(m[1])); q.orderNotes = delen.map(m => m[2] || '');
    } else {
      q.type = 'keuze';
      const m = antwoord.match(/^([A-Z])\b/);
      q.correct = m ? idx(m[1]) : 0; q.note = splitNote(antwoord)[1];
    }
    return q;
  }
  if (theme === 'record' || /schat/i.test(heading)) {
    const [t, note] = splitNote(antwoord);
    const m = t.match(/([€$£])?\s*([\d][\d.,]*)\s*(.*)$/);
    if (m) {
      const dec = /^\d+,\d+$/.test(m[2]);
      q.type = 'schatting'; q.value = parseNl(m[2], dec); q.unit = { prefix: m[1] || '', suffix: m[3].trim(), dec };
      q.approx = t.slice(0, m.index).trim(); q.note = note;
      return q;
    }
  }
  const [t, note] = splitNote(antwoord);
  q.answer = t; q.note = note; q.ok = [];
  return q;
}

export function parseNote(md) {
  const quiz = { title: 'Oudejaarsquiz', rounds: [], reserve: [] };
  let mode = null, cur = null;
  const klaar = () => { if (cur) { (mode === 'reserve' ? quiz.reserve : quiz.rounds.at(-1).questions).push(buildQuestion(cur.id, cur.h, cur.f)); cur = null; } };
  for (const line of md.replace(/\r/g, '').split('\n')) {
    let m;
    if ((m = line.match(/^#\s+(.+)/))) { quiz.title = kaal(m[1]); continue; }
    if ((m = line.match(/^##\s+(.+)/))) {
      klaar();
      if (/^ronde/i.test(m[1])) { mode = 'ronde'; quiz.rounds.push({ title: kaal(m[1]), questions: [] }); }
      else mode = /^reserve/i.test(m[1]) ? 'reserve' : null;
      continue;
    }
    if (!mode) continue;
    if ((m = line.match(/^###\s+(?:(\d+\.\d+)\s+)?(.+)/))) {
      klaar();
      const n = mode === 'reserve' ? 'R' + (quiz.reserve.length + 1) : `${quiz.rounds.length}.${quiz.rounds.at(-1).questions.length + 1}`;
      cur = { id: m[1] || n, h: kaal(m[2]), f: {} }; continue;
    }
    if (cur && (m = line.match(/^\s*[-*]\s+\*\*([^*:]+):?\*\*:?\s*(.*)$/))) { cur.f[m[1].trim().toLowerCase()] = m[2].trim(); continue; }
    if (mode === 'reserve' && !cur && (m = line.match(/^\s*[-*]\s+(.+?)\s*\*\*Antwoord:?\*\*:?\s*(.+)$/i))) {
      quiz.reserve.push(buildQuestion('R' + (quiz.reserve.length + 1), 'Reservevraag', { vraag: m[1].trim(), antwoord: m[2].trim() }));
    }
  }
  klaar();
  quiz.rounds = quiz.rounds.filter(r => r.questions.length);
  return quiz;
}

export const allQuestions = quiz => [...quiz.rounds.flatMap(r => r.questions), ...(quiz.reserve || [])];

// Nieuwe tekst uit de notitie, maar eerder gekoppelde mp3's, foto's en goedgekeurde antwoorden blijven staan.
export function mergeQuiz(old, fresh) {
  if (!old) return fresh;
  const prev = new Map(allQuestions(old).map(q => [q.id, q]));
  for (const q of allQuestions(fresh)) {
    const o = prev.get(q.id);
    if (!o || o.theme !== q.theme) continue;
    const start = q.media.start || o.media.start;
    q.media = { ...o.media, start }; q.seconds = o.seconds;
    if (o.type === q.type) {
      if (q.type === 'open' && o.answer === q.answer) q.ok = o.ok;
      if (q.type === 'muziek') { if (o.title === q.title) q.okTitle = o.okTitle; if (o.artist === q.artist) q.okArtist = o.okArtist; }
    }
  }
  return fresh;
}
