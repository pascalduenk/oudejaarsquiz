import test from 'node:test';
import assert from 'node:assert/strict';
import { matchText, parseNl, formatNl, gradeQuestion } from '../js/grade.js';
import { parseNote, mergeQuiz, allQuestions } from '../js/parse.js';
import { newGame, apply, publicView, hostView, primary, scores, stepKey, ranking, newCode } from '../js/engine.js';

const NOTE = `# Testquiz
## Puntentelling
- Gewone vraag: 1 punt
## Ronde 1
### 1.1 Belangrijke gebeurtenissen
- **Vraag:** Welk land won?
- **Antwoord:** Zwitserland (na verlenging)
### 1.2 Raad het nummer
- **Titel:** Zomerlied
- **Artiest:** Jan Bas & Piet Klaas (met De Band)
- **Link:** 
- **Fragment vanaf:** 0:45
### 1.5 Top 2000
- **Vraag:** Hoogste binnenkomer?
- **Opties:** A. Een | B. Twee | C. Drie
- **Antwoord:** B. Twee (plek 12)
## Ronde 2
### 2.5 Top 2000
- **Vraag:** Zet op volgorde
- **Opties:** A. a | B. b | C. c | D. d
- **Antwoord:** C (11), A (22), D (33), B (44)
### 2.6 Records in 2026 (schatten)
- **Vraag:** Hoeveel?
- **Antwoord:** ongeveer $ 45.600 (3 mei)
- **Bron:** https://example.org/geheim
## Reservevragen
- Welk land? **Antwoord:** Noorwegen
`;
const quiz = () => parseNote(NOTE);
const speel = () => { const S = newGame('ABCDEF'); for (const [id, name] of [['a', 'Alfa'], ['b', 'Beta'], ['c', 'Gamma']]) apply(S, quiz(), { t: 'join', id, name, color: 'rood' }, 0); return S; };

test('tekst vergelijken', () => {
  const ok = (g, ...a) => matchText(g, a);
  assert.deepEqual(ok('zwitserland', 'Zwitserland'), { ok: true, sure: true });
  assert.equal(ok('Zwiterland', 'Zwitserland').ok, true);
  assert.equal(ok('Portugal', 'Zwitserland').ok, false);
  assert.equal(ok('Matrix', 'The Matrix').ok, true);
  assert.equal(ok('17 maart', '7 maart').ok, false);
  assert.equal(ok('7-3', '7 maart', '7-3').ok, true);
  assert.equal(ok('07/03', '7-3').ok, true);
  assert.equal(ok('13', '12').ok, false);
  assert.equal(ok('12 zilveren lepels', '12').ok, false);
  assert.deepEqual(ok('Terug naar de Toekomst', 'Terug naar de Toekomst 2'), { ok: false, sure: false });
  assert.equal(ok('het was veel te druk buiten', 'extreem vol', 'druk').ok, true);
  assert.equal(ok('in de keuke op de verjaardag', 'x', 'keuken + verjaardag').ok, true);
  assert.deepEqual(ok('in de keuken', 'x', 'keuken + verjaardag'), { ok: false, sure: false });
  assert.equal(ok('Rode Vin', 'Røde Vin').ok, true);
  assert.deepEqual(ok('', 'x'), { ok: false, sure: true });
});
test('Nederlandse getallen', () => {
  const g = [['1,23', true, 1.23], ['€ 1.234', true, 1.234], ['2,5', false, 2.5], ['12.345.000', false, 12345000], ['12,5 miljoen', false, 12500000], ['45,600', false, 45600], ['45.600', false, 45600], ['100k', false, 100000], ['2300', false, 2300], ['2.300 km', false, 2300], ['abc', false, null], ['', false, null], ['1.234,56', false, 1234.56], ['12 duizend', false, 12000]];
  for (const [s, d, v] of g) assert.equal(parseNl(s, d), v, s);
  assert.equal(formatNl(12345000, { prefix: '$' }), '$ 12.345.000'); assert.equal(formatNl(1.234, { prefix: '€', dec: true }), '€ 1,234'); assert.equal(formatNl(2.7, { prefix: '€', dec: true }), '€ 2,70');
});
test('notitie lezen', () => {
  const z = quiz(); assert.equal(z.rounds.length, 2); assert.equal(z.reserve.length, 1);
  const [a, m, k] = z.rounds[0].questions; assert.equal(a.answer, 'Zwitserland'); assert.equal(a.note, 'na verlenging'); assert.equal(m.media.start, 45); assert.equal(k.correct, 1); assert.equal(k.note, 'plek 12');
  const [v, s] = z.rounds[1].questions; assert.deepEqual(v.order, [2, 0, 3, 1]); assert.deepEqual(v.orderNotes, ['11', '22', '33', '44']); assert.equal(s.value, 45600); assert.equal(s.unit.prefix, '$'); assert.equal(s.approx, 'ongeveer');
  z.rounds[0].questions[1].media.audio = 'x1'; a.ok = ['Suisse'];
  const n = mergeQuiz(z, quiz()); assert.equal(n.rounds[0].questions[1].media.audio, 'x1'); assert.deepEqual(n.rounds[0].questions[0].ok, ['Suisse']);
});
test('muziek: twee punten, deel van artiesten is twijfel', () => {
  const q = quiz().rounds[0].questions[1];
  const g = gradeQuestion(q, { a: { value: { titel: 'zomerlied', artiest: 'Jan Bas' } }, b: { value: { titel: '', artiest: 'iemand' } } }, {}, ['a', 'b']);
  assert.equal(g.a.points, 2); assert.equal(g.a.fields.artiest.sure, false); assert.equal(g.b.points, 0);
});
test('schatting: dichtstbij wint, gelijk is allebei', () => {
  const q = quiz().rounds[1].questions[1];
  const g = gradeQuestion(q, { a: { value: 45500 }, b: { value: 45700 }, c: { value: 10 } }, {}, ['a', 'b', 'c', 'd']);
  assert.deepEqual([g.a.points, g.b.points, g.c.points, g.d.points], [1, 1, 0, 0]);
});
test('hele quiz via de grote knop, zonder lekken', () => {
  const Q = quiz(), S = speel(); let now = 1000, stappen = 0; const gezien = [];
  while (S.overlay !== 'aftellen' && stappen++ < 100) {
    const q = S.phase === 'vraag' ? Q.rounds[S.r].questions[S.q] : null;
    if (q && S.timer.used) {
      const goed = { open: 'zwitserland', muziek: { titel: 'Zomerlied', artiest: 'Jan Bas & Piet Klaas' }, keuze: 1, volgorde: [2, 0, 3, 1], schatting: 45600 }[q.type];
      apply(S, Q, { t: 'answer', id: 'a', qid: q.id, value: goed, n: 1, dev: 'd' }, now);
    }
    const p = JSON.stringify(publicView(S, Q, now));
    if (['vraag', 'dicht'].includes(S.phase)) for (const g of ['verlenging', 'Zomerlied', 'plek 12', '"correct"', '"order"', '45600', 'example.org']) assert.ok(!p.includes(g), `lek ${g} in ${S.phase}`);
    hostView(S, Q, now); gezien.push(S.phase + S.r + S.q); assert.ok(primary(S, Q).label);
    apply(S, Q, { t: 'next', at: stepKey(S) }, now); now += 1000;
  }
  assert.equal(S.phase, 'finale'); assert.equal(scores(S, Q).a.total, 9); assert.equal(ranking(S, Q)[0].ids[0], 'a'); assert.ok(gezien.includes('stand02')); assert.ok(!gezien.some(x => x.startsWith('stand1')));
  const v = publicView(S, Q, now); assert.equal(v.finale.shown[0].score, 9); assert.equal(v.teams[0].score, null);
});
test('dubbele druk op volgende telt één keer', () => { const Q = quiz(), S = speel(), k = stepKey(S); apply(S, Q, { t: 'next', at: k }, 1); apply(S, Q, { t: 'next', at: k }, 2); assert.equal(S.phase, 'ronde'); });
test('timer sluit, laat antwoord telt alleen binnen de marge', () => {
  const Q = quiz(), S = speel(); apply(S, Q, { t: 'next' }, 0); apply(S, Q, { t: 'next' }, 0); apply(S, Q, { t: 'next' }, 0); assert.ok(S.timer.endsAt);
  apply(S, Q, { t: 'tick' }, 44000); assert.equal(S.phase, 'vraag'); apply(S, Q, { t: 'tick' }, 45000); assert.equal(S.phase, 'dicht');
  apply(S, Q, { t: 'answer', id: 'a', qid: '1.1', value: 'zwitserland', n: 1, dev: 'd' }, 47000); apply(S, Q, { t: 'answer', id: 'b', qid: '1.1', value: 'zwitserland', n: 1, dev: 'e' }, 49000);
  assert.ok(S.answers['1.1'].a); assert.ok(!S.answers['1.1'].b);
  apply(S, Q, { t: 'next' }, 50000); assert.equal(scores(S, Q).a.total, 1); apply(S, Q, { t: 'mark', qid: '1.1', id: 'b', field: 'antwoord', ok: true }, 0); assert.equal(scores(S, Q).b.total, 1);
  apply(S, Q, { t: 'prev' }, 0); assert.equal(S.phase, 'dicht'); assert.equal(scores(S, Q).a.total, 0);
});
test('reservevraag keert terug, joker verdubbelt, team weg', () => {
  const Q = quiz(), S = speel(); S.settings.joker = true; apply(S, Q, { t: 'next' }, 0); apply(S, Q, { t: 'joker', id: 'a', on: true }, 0);
  apply(S, Q, { t: 'goto', r: 'R', q: 0 }, 0); apply(S, Q, { t: 'answer', id: 'a', qid: 'R1', value: 'Noorwegen', n: 1, dev: 'd' }, 0);
  for (let i = 0; i < 4; i++) apply(S, Q, { t: 'next' }, 1); assert.equal(S.phase, 'ronde'); assert.equal(S.r, 0); assert.equal(scores(S, Q).a.total, 1);
  apply(S, Q, { t: 'next' }, 0); apply(S, Q, { t: 'answer', id: 'a', qid: '1.1', value: 'Zwitserland', n: 1, dev: 'd' }, 0); apply(S, Q, { t: 'next' }, 0); apply(S, Q, { t: 'next' }, 0); apply(S, Q, { t: 'next' }, 0); assert.equal(scores(S, Q).a.total, 3);
  apply(S, Q, { t: 'kick', id: 'c' }, 0); assert.equal(S.order.length, 2); publicView(S, Q, 0);
});
test('kleuren en namen blijven uniek', () => { const S = speel(); assert.equal(new Set(S.order.map(i => S.teams[i].color)).size, 3); apply(S, quiz(), { t: 'join', id: 'z', name: 'alfa', color: 'geel' }, 0); assert.equal(S.teams.z.name, 'alfa 2'); assert.match(newCode(), /^[A-Z2-9]{6}$/); });
test('volgorde: een punt per goede plek', () => {
  const q = quiz().rounds[1].questions[0], g = gradeQuestion(q, { a: { value: [2, 0, 3, 1] }, b: { value: [2, 3, 0, 1] }, c: { value: [1, 3, 0, 2] }, d: { value: [2, 0] } }, { c: { p4: true } }, ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map(i => g[i].points), [4, 2, 1, 0, 0]);
});
test('gelijke stand: alleen de koplopers spelen de beslissingsvraag, schatting eerst', () => {
  const Q = parseNote(`# T\n## Ronde 1\n### 1.1 Iets\n- **Vraag:** v\n- **Antwoord:** goed\n## Reservevragen\n- Open vraag? **Antwoord:** ja\n\n### Beslissingsvraag (schatten)\n- **Vraag:** Hoeveel?\n- **Antwoord:** 500 (uitleg)\n- **Bron:** x`), S = speel(), doe = (id, qid, value) => apply(S, Q, { t: 'answer', id, qid, value, n: 1, dev: id }, 1), next = () => apply(S, Q, { t: 'next' }, 1);
  assert.deepEqual(Q.reserve.map(q => [q.id, q.type]), [['R1', 'open'], ['R2', 'schatting']]);
  next(); next(); doe('a', '1.1', 'goed'); doe('b', '1.1', 'goed'); doe('c', '1.1', 'mis'); next(); next(); next(); assert.equal(S.phase, 'finale');
  const tie = hostView(S, Q, 1).tie; assert.deepEqual([[...tie.ids].sort(), tie.q], [['a', 'b'], 1]);
  apply(S, Q, { t: 'goto', r: 'R', q: tie.q }, 1); doe('a', 'R2', 400); doe('b', 'R2', 900); doe('c', 'R2', 500); assert.ok(!S.answers.R2.c); assert.deepEqual([...publicView(S, Q, 1).only].sort(), ['a', 'b']);
  next(); next(); const r = publicView(S, Q, 1).reveal.results; assert.equal(r.a.points, 1); assert.equal(r.b.points, 0); assert.ok(!r.c);
  next(); assert.equal(S.phase, 'finale'); assert.equal(hostView(S, Q, 1).tie, null); assert.deepEqual(ranking(S, Q).map(g => g.ids), [['a'], ['b'], ['c']]);
});
