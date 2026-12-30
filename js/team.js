// Teamtelefoon: aanmelden, antwoorden, uitslag.
import { Hub, roomKeys, unb64 } from './net.js';
import { ls } from './store.js';
import { Fireworks } from './fireworks.js';
import { COLORS, EFFECTS } from './engine.js';
import { THEMES } from './parse.js';
import { parseNl, formatNl, hasAnswer } from './grade.js';
import { esc, icon, star, rocket, skyline, untilMidnight, hms, cijfers, LETTERS } from './art.js';

const $ = s => document.querySelector(s), app = $('#app');
const ns = new URLSearchParams(location.search).get('speler') || ''; // alleen voor testen met meerdere tabbladen
const K = 'team' + ns;
const me = ls.get(K) || {}; me.dev ||= Math.random().toString(36).slice(2, 10); me.id ||= Math.random().toString(36).slice(2, 12);
const bewaar = () => ls.set(K, me); bewaar();
$('#hemel').innerHTML = skyline(5);
const fw = new Fireworks($('#vuur'), { max: 900 });
const hub = new Hub();
let ch = null, st = null, stAt = 0, tEnd = 0, scherm = '', draft = {}, n = Date.now() % 1e9, wachtrij = null, joining = null, foto = new Map(), bekend = false, fout = '';
const code = () => (location.hash.slice(1).toUpperCase().replace(/[^A-Z0-9]/g, '') || '');
const hexOf = id => COLORS.find(c => c.id === id)?.hex || '#FFB71B';
const mijn = () => st?.teams.find(t => t.id === me.id);

async function verbind() {
  ch?.close(); ch = null; st = null; scherm = '';
  const c = code(); if (c.length !== 6) return teken();
  me.code = c; bewaar(); teken();
  const keys = await roomKeys(c); if (code() !== c) return;
  ch = hub.open(keys, ontvang, () => hallo()); hallo();
}
const hallo = () => ch?.send('hello', { id: me.id });
function ontvang(k, d) {
  if (k === 'state') {
    if (st && d.rev <= st.rev) return;
    const oud = st; st = d; stAt = Date.now();
    if (d.timer) { const e = performance.now() + d.timer.left; const zelfde = oud?.question?.id === d.question.id && oud.timer?.run === d.timer.run; if (!zelfde || Math.abs(e - tEnd) > 450 || e < tEnd) tEnd = e; }
    if (joining && mijn()) { joining = null; bekend = true; }
    if (!mijn() && bekend) { bekend = false; fout = 'Jullie team is uit de quiz gehaald. Meld je opnieuw aan om verder te spelen.'; }
    if (mijn()) bekend = true;
    verstuurLaatste(oud); ackCheck(); teken(oud);
  } else if (k === 'media') { if (!foto.has(d.id)) { foto.set(d.id, URL.createObjectURL(new Blob([unb64(d.b)], { type: d.t }))); zetFoto(); } }
}
function ackCheck() { const a = st?.ack?.[me.id]; if (wachtrij && (st.question?.id !== wachtrij.qid || (a && a[0] === me.dev && a[1] >= wachtrij.n))) wachtrij = null; }
const bevestigd = qid => { const a = st?.ack?.[me.id]; return !!draft.sent && draft.qid === qid && !!a && a[0] === me.dev && a[1] >= draft.sent; };
function stuur() { const q = st.question; draft.sent = ++n; draft.dirty = false; wachtrij = { id: me.id, qid: q.id, value: draft.v, n, dev: me.dev }; ch.send('answer', wachtrij); }
// Loopt de tijd af terwijl er nog iets staat ingevuld? Dan gaat dat alsnog mee.
function verstuurLaatste(oud) { if (st.phase === 'dicht' && oud?.phase === 'vraag' && oud.question.id === st.question.id && draft.qid === st.question.id && draft.dirty && hasAnswer(st.question, draft.v)) stuur(); }

setInterval(() => { // herhaal tot de quizmaster het heeft ontvangen
  if (!ch) return;
  if (wachtrij) ch.send('answer', wachtrij);
  if (joining) ch.send('join', joining);
  const id = st?.question?.photo, a = st?.reveal?.photo;
  for (const x of [id, a]) if (x && !foto.has(x)) ch.send('needmedia', { id: x });
}, 1300);
setInterval(hallo, 7000);
setInterval(() => { const weg = !!ch && !!st && Date.now() - stAt > 9000; $('#weg').hidden = !weg; if (weg) hub.poke(); }, 2000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { hub.poke(); hallo(); wakker(); } });
addEventListener('online', () => { hub.poke(); hallo(); });
addEventListener('hashchange', verbind);
async function wakker() { try { if (me.name && !document.hidden) await navigator.wakeLock?.request('screen'); } catch {} }
const tril = p => { try { navigator.vibrate?.(p); } catch {} };

const stand = t => (t.score === null ? (st.phase === 'finale' ? '' : 'Stand geheim') : t.score + (t.score === 1 ? ' punt' : ' punten'));
const kop = () => { const t = mijn(); return `<div class="balk" style="--k:${hexOf(t.color)}"><span class="vlag"></span><b>${esc(t.name)}</b><span class="score">${stand(t)}</span></div>`; };
const band = q => `<div class="band">${icon(q.theme)}<div><b>${esc(q.heading)}</b><small>${THEMES[q.theme].product} · ${q.max} ${q.max === 1 ? 'punt' : 'punten'}</small></div><span class="nr">${esc(q.id)}</span></div>`;
const fotoTag = id => (id ? `<img class="foto" data-foto="${id}" alt="Foto bij de vraag" ${foto.has(id) ? `src="${foto.get(id)}"` : 'hidden'}>` : '');
const zetFoto = () => document.querySelectorAll('[data-foto]').forEach(i => { const u = foto.get(i.dataset.foto); if (u && !i.src) { i.src = u; i.hidden = false; } });

const kijkt = () => !!st.only && !st.only.includes(me.id);
const duel = () => st.only.map(id => st.teams.find(t => t.id === id)?.name).filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' en $1');
function sleutel() {
  if (code().length !== 6) return 'code';
  if (!st) return 'zoeken';
  if (!mijn()) return 'join' + (st.teams.length ? 'x' : '');
  if (st.overlay === 'aftellen') return 'aftel';
  const p = st.phase; if (p === 'vraag' || p === 'dicht') return (kijkt() ? 'mee' : 'q') + st.question.id;
  return [p, st.r, st.q, p === 'finale' ? st.finale.step : ''].join(':');
}
function teken() {
  const s = sleutel(); if (s !== scherm) { const eerste = !scherm; scherm = s; bouw(s, eerste); } bij();
}
function bouw(s, eerste) {
  window.scrollTo(0, 0); delete app.dataset.theme;
  const T = `<div class="titel"><h1>Oudejaars<em>quiz</em></h1><p>Het vuurwerk dat dit jaar nog wél mag.</p></div>`;
  if (s === 'code') {
    app.innerHTML = `${T}<form class="kaart"><div class="in"><label for="c">Quizcode</label><input id="c" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="6 tekens, zie het grote scherm" value="${esc(me.code || '')}"><button class="groot">Doe mee</button></div></form><p class="onder"><a class="link" href="quizmaster.html">Ik ben de quizmaster</a></p>`;
    app.querySelector('form').onsubmit = e => { e.preventDefault(); const c = $('#c').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length === 6) location.hash = c; else $('#c').focus(); };
  } else if (s === 'zoeken') {
    app.innerHTML = `${T}<div class="kaart"><div class="wacht">${icon('film')}<h2>Quiz zoeken…</h2><p id="zoekt">Code ${esc(code())}</p></div></div><p class="onder"><button class="link" id="ander">Andere code invullen</button></p>`;
    $('#ander').onclick = () => { me.code = ''; bewaar(); location.hash = ''; };
    setTimeout(() => { const z = $('#zoekt'); if (z) z.textContent = `Nog geen quiz gevonden met code ${code()}. Klopt de code, en staat het quizmasterscherm open? Ik blijf zoeken.`; }, 8000);
  } else if (s.startsWith('join')) { tekenJoin(); } else if (s[0] === 'q') tekenVraag();
  else if (s.startsWith('mee')) app.innerHTML = `${kop()}<div class="kaart"><div class="wacht">${icon('record')}<h2>Beslissingsvraag</h2><p>${esc(duel())} staan gelijk op plek 1. Zij spelen nu om de winst. Kijk mee op het grote scherm.</p></div></div>`;
  else if (s === 'aftel') app.innerHTML = `<div class="aftel"><h2 id="afk">Nog even…</h2><b id="af"></b></div>`;
  else {
    const t = mijn(), p = st.phase, k = hexOf(t.color);
    if (p === 'lobby') { app.innerHTML = `${kop()}<div class="kaart"><div class="wacht">${rocket(k)}<h2>${esc(t.name)} staat klaar</h2><p>${t.members.length ? esc(t.members.join(', ')) + '. ' : ''}Zodra de quizmaster begint, verschijnen de vragen hier.</p></div></div><p class="onder"><button class="link" id="wijzig">Naam of kleur aanpassen</button></p>`; $('#wijzig').onclick = () => tekenJoin(true); }
    else if (p === 'ronde') { app.innerHTML = `${kop()}<div class="kaart"><div class="wacht">${icon(st.round.themes[0])}<h2>${esc(st.round.title)}</h2><p>${st.round.n} vragen. Leg de telefoon klaar en kijk naar het grote scherm.</p><div id="jok"></div></div></div>`; tril(60); }
    else if (p === 'antwoord') { tekenUitslag(eerste); }
    else if (p === 'stand') app.innerHTML = `${kop()}<div class="kaart"><div class="in"><h2 style="margin-bottom:10px">Tussenstand</h2><ol class="lijst" id="lijst"></ol></div></div>`;
    else if (p === 'finale') tekenFinale(eerste);
  }
}
function tekenJoin(wijzig) {
  const t = mijn(), bezet = new Set((st?.teams || []).filter(x => x.id !== me.id).map(x => x.color));
  let kleur = t?.color || me.color, eff = t?.effect || me.effect || 'pioen'; if (!kleur || bezet.has(kleur)) kleur = COLORS.find(c => !bezet.has(c.id))?.id;
  const vol = st.teams.length >= COLORS.length && !t;
  app.innerHTML = `<div class="titel" style="padding-top:2vh"><h1>Oudejaars<em>quiz</em></h1></div><form class="kaart" autocomplete="off"><div class="in">${fout ? `<p class="fout" style="margin:0 0 16px">${esc(fout)}</p>` : ''}
  <label for="nm">Teamnaam</label><input id="nm" type="text" maxlength="24" required value="${esc(t?.name || me.name || '')}">
  <span class="lab">Wie zitten er in het team? <span class="uitleg">mag je ook leeg laten</span></span><div class="leden">${[0, 1, 2, 3].map(i => `<input type="text" maxlength="20" aria-label="Speler ${i + 1}" placeholder="Speler ${i + 1}" value="${esc((t?.members || me.members || [])[i] || '')}">`).join('')}</div>
  <span class="lab">Kleur van jullie vuurpijl</span><div class="kleuren">${COLORS.map(c => `<button type="button" class="kleur" style="--k:${c.hex}" data-k="${c.id}" aria-pressed="${c.id === kleur}" ${bezet.has(c.id) ? 'disabled' : ''}>${c.name}</button>`).join('')}</div>
  <span class="lab">Vorm van de knal</span><div class="effecten">${EFFECTS.map(e => `<button type="button" class="effect" data-e="${e}" aria-pressed="${e === eff}"><canvas></canvas>${e[0].toUpperCase() + e.slice(1)}</button>`).join('')}</div>
  <button class="groot" id="go" ${vol ? 'disabled' : ''}>${vol ? 'De quiz zit vol' : t ? 'Opslaan' : 'Meld ons team aan'}</button></div></form>${!t && st.teams.length ? `<p class="onder">Telefoon gewisseld? <button class="link" id="over">Ga verder als bestaand team</button></p>` : ''}`;
  const demo = () => app.querySelectorAll('.effect').forEach(b => { const c = b.firstChild; b.fw ||= new Fireworks(c, { max: 260 }); b.fw.burst(c.width / 2, c.height * 0.45, hexOf(kleur), b.dataset.e, 1.15); });
  demo(); clearInterval(window._demo); window._demo = setInterval(() => { if (!app.querySelector('.effect')) return clearInterval(window._demo); demo(); }, 2400);
  app.querySelectorAll('.kleur').forEach(b => { b.onclick = () => { kleur = b.dataset.k; app.querySelectorAll('.kleur').forEach(x => x.setAttribute('aria-pressed', x === b)); demo(); }; });
  app.querySelectorAll('.effect').forEach(b => { b.onclick = () => { eff = b.dataset.e; app.querySelectorAll('.effect').forEach(x => x.setAttribute('aria-pressed', x === b)); }; });
  app.querySelector('form').onsubmit = e => {
    e.preventDefault(); const name = $('#nm').value.trim(); if (!name) return $('#nm').focus();
    Object.assign(me, { name, members: [...app.querySelectorAll('.leden input')].map(i => i.value.trim()).filter(Boolean), color: kleur, effect: eff }); bewaar(); fout = '';
    const j = { id: me.id, name, members: me.members, color: kleur, effect: eff }; ch.send('join', j); wakker();
    if (wijzig) { setTimeout(() => { scherm = ''; teken(); }, 350); } else { joining = j; $('#go').disabled = true; $('#go').textContent = 'Aanmelden…'; }
  };
  if ($('#over')) $('#over').onclick = () => { app.innerHTML = `<div class="kaart"><div class="in"><h2 style="font-size:1.4rem">Welk team zijn jullie?</h2><p class="uitleg" style="margin:8px 0 0">Gebruik daarna alleen nog deze telefoon.</p><div class="opties">${st.teams.map(t => `<button class="optie" data-id="${esc(t.id)}"><span class="l" style="background:${hexOf(t.color)}"></span>${esc(t.name)}</button>`).join('')}</div></div></div><p class="onder"><button class="link" id="trug">Terug</button></p>`;
    app.querySelectorAll('.optie').forEach(b => { b.onclick = () => { me.id = b.dataset.id; me.name = st.teams.find(t => t.id === me.id)?.name; bewaar(); wakker(); hallo(); scherm = ''; teken(); }; }); $('#trug').onclick = () => { scherm = ''; teken(); }; };
}
function tekenVraag() {
  const q = st.question; app.dataset.theme = q.theme; if (draft.qid !== q.id) draft = { qid: q.id, v: null, dirty: false, sent: 0 };
  let inv = ''; const v = draft.v;
  if (q.type === 'muziek') inv = `<label for="a1" style="margin-top:16px">Titel</label><input id="a1" type="text" maxlength="120" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="next" value="${esc(v?.titel)}"><label for="a2">Artiest</label><input id="a2" type="text" maxlength="120" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="send" value="${esc(v?.artiest)}">`;
  else if (q.type === 'keuze' || q.type === 'volgorde') inv = `${q.type === 'volgorde' ? '<p class="uitleg" style="margin-top:12px">Tik ze aan in de goede volgorde. Nog een keer tikken haalt weg. Elke goede plek is 1 punt.</p>' : ''}<div class="opties">${q.options.map((o, i) => `<button type="button" class="optie" data-i="${i}"><span class="l"></span>${esc(o)}</button>`).join('')}</div>`;
  else if (q.type === 'schatting') inv = `<label for="a1" style="margin-top:16px">Jullie schatting</label><div class="getal">${q.unit.prefix ? `<span>${esc(q.unit.prefix)}</span>` : ''}<input id="a1" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="send">${q.unit.suffix ? `<span>${esc(q.unit.suffix)}</span>` : ''}</div>${q.unit.dec ? '' : '<div class="maal"><button type="button" data-m="1e3">duizend</button><button type="button" data-m="1e6">miljoen</button></div>'}<p class="lees" id="lees" aria-live="polite"></p>`;
  else inv = `<label for="a1" style="margin-top:16px">Jullie antwoord</label><input id="a1" type="text" maxlength="200" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="send" value="${esc(v)}">`;
  app.innerHTML = `${kop()}<div class="lont" id="lont" hidden><i></i><span></span></div><form class="kaart">${band(q)}<div class="in">${fotoTag(q.photo)}<p class="vraag">${esc(q.text)}</p>${inv}<button class="groot" id="go">Antwoord insturen</button><p class="status" id="stat" role="status"></p></div></form>`;
  tril(80);
  const wijzig = nv => { draft.v = nv; draft.dirty = true; bij(); };
  const a1 = $('#a1'), a2 = $('#a2');
  if (q.type === 'muziek') { a1.oninput = a2.oninput = () => wijzig({ titel: a1.value, artiest: a2.value }); a1.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); a2.focus(); } }; }
  else if (q.type === 'schatting') {
    let mul = draft.mul || 1; if (draft.txt) a1.value = draft.txt;
    const lees = () => { const b = parseNl(a1.value, q.unit.dec || mul > 1); draft.txt = a1.value; draft.mul = mul; app.querySelectorAll('.maal button').forEach(x => x.setAttribute('aria-pressed', +x.dataset.m === mul)); $('#lees').textContent = b === null ? '' : `Wij lezen: ${formatNl(b * mul, q.unit)}`; return b === null ? null : b * mul; };
    a1.oninput = () => wijzig(lees()); app.querySelectorAll('.maal button').forEach(b => { b.onclick = () => { mul = mul === +b.dataset.m ? 1 : +b.dataset.m; wijzig(lees()); }; }); lees();
  } else if (a1) a1.oninput = () => wijzig(a1.value);
  app.querySelectorAll('.optie').forEach(b => { b.onclick = () => { const i = +b.dataset.i; if (q.type === 'keuze') wijzig(i); else { const l = [...(draft.v || [])], p = l.indexOf(i); if (p >= 0) l.splice(p, 1); else l.push(i); wijzig(l); } }; });
  app.querySelector('form').onsubmit = e => { e.preventDefault(); if (st.phase !== 'vraag' || !hasAnswer(q, draft.v)) return; stuur(); document.activeElement?.blur(); tril(40); bij(); };
}
function antwoordTekst(q, r) {
  if (q.type === 'muziek') return `${esc(r.title)}<small>${esc(r.artist)}</small>`;
  if (q.type === 'keuze') return `${LETTERS[r.correct]}. ${esc(q.options[r.correct])}`;
  if (q.type === 'volgorde') return r.order.map(i => LETTERS[i]).join(' · ') + `<small>${r.order.map(i => esc(q.options[i])).join('<br>')}</small>`;
  if (q.type === 'schatting') return `${esc(r.approx || '')} ${formatNl(r.value, q.unit)}`;
  return esc(r.answer);
}
function tekenUitslag(eerste) {
  const q = st.question, r = st.reveal; app.dataset.theme = q.theme;
  app.innerHTML = `${kop()}<div class="kaart">${band(q)}<div class="in uitslag"><div id="res"></div><div class="juist">${fotoTag(r.photo)}${antwoordTekst(q, r)}${r.note ? `<small>${esc(r.note)}</small>` : ''}</div></div></div>`;
  const p = r.results[me.id]?.points || 0;
  if (!eerste) { tril(p ? [60, 60, 160] : 40); if (p) for (let i = 0; i < 1 + p; i++) fw.launch({ x: 0.3 + 0.4 * Math.random(), y: 0.2 + 0.15 * Math.random(), color: hexOf(mijn().color), effect: mijn().effect, size: 0.75, delay: i * 260 }); }
}
function tekenFinale(eerste) {
  const f = st.finale, mij = f.shown.find(g => g?.ids.includes(me.id)), gewonnen = mij && mij.place === 1 && f.step === f.n;
  app.innerHTML = `${kop()}<div class="kaart"><div class="wacht">${gewonnen ? rocket(hexOf(mijn().color)) : icon('record')}<h2>${mij ? (gewonnen ? (mij.ids.length > 1 ? 'Gedeelde eerste plek!' : 'Jullie hebben gewonnen!') : `Jullie zijn ${mij.place}e`) : 'De uitslag komt eraan'}</h2><p>${mij ? `${mij.score} ${mij.score === 1 ? 'punt' : 'punten'}` : 'Kijk naar het grote scherm.'}</p></div>${f.step === f.n ? `<div class="in"><ol class="lijst" id="lijst"></ol></div>` : ''}</div>`;
  if (gewonnen && !eerste) { tril([100, 80, 100, 80, 400]); for (let i = 0; i < 9; i++) fw.launch({ y: 0.15 + 0.3 * Math.random(), color: hexOf(mijn().color), effect: EFFECTS[i % 6], size: 0.9, delay: i * 350 }); }
}
const lijst = rijen => rijen.map(r => `<li class="${r.t.id === me.id ? 'ik' : ''}"><span class="pl">${r.place}</span><span class="dot" style="background:${hexOf(r.t.color)}"></span>${esc(r.t.name)}<span class="pt">${r.score}</span></li>`).join('');
// Kleine wijzigingen binnen een scherm, zonder invoervelden aan te raken.
function bij() {
  if (!st || !mijn()) { if (scherm.startsWith('join') && st) { const b = new Set(st.teams.filter(x => x.id !== me.id).map(x => x.color)); app.querySelectorAll('.kleur').forEach(k => { k.disabled = b.has(k.dataset.k); }); const g = app.querySelector('.kleur[aria-pressed=true]'); if (g?.disabled) app.querySelector('.kleur:not(:disabled)')?.click(); } return; }
  const t = mijn(), sc = app.querySelector('.balk .score'); if (sc) sc.textContent = stand(t);
  if (scherm[0] === 'q') {
    const q = st.question, open = st.phase === 'vraag', ok = bevestigd(q.id) && !draft.dirty, go = $('#go'), stat = $('#stat');
    app.querySelectorAll('.kaart input, .kaart .optie, .maal button').forEach(i => { i.disabled = !open; });
    app.querySelectorAll('.optie').forEach(b => { const i = +b.dataset.i, p = q.type === 'keuze' ? (draft.v === i ? 0 : -1) : (draft.v || []).indexOf(i); b.setAttribute('aria-pressed', p >= 0); b.firstChild.textContent = q.type === 'keuze' ? LETTERS[i] : p >= 0 ? p + 1 : LETTERS[i]; });
    go.hidden = !open || (ok && !draft.dirty) || (!!draft.sent && !draft.dirty); go.disabled = !hasAnswer(q, draft.v); go.textContent = draft.sent ? 'Nieuw antwoord insturen' : 'Antwoord insturen';
    const eerder = st.in.includes(me.id);
    stat.className = 'status' + (ok ? ' ok' : ''); stat.textContent = !open ? (eerder || draft.sent ? 'Gesloten. Jullie antwoord is binnen.' : 'Gesloten. Er is geen antwoord ingestuurd.') : ok ? 'Ingestuurd. Aanpassen kan nog tot de tijd om is.' : draft.sent && !draft.dirty ? 'Versturen…' : draft.sent ? 'Let op: deze wijziging is nog niet ingestuurd.' : eerder ? 'Er is al een antwoord van jullie binnen. Insturen vervangt het.' : '';
  }
  if (st.phase === 'antwoord' && $('#res')) {
    const q = st.question, r = st.reveal.results[me.id]; if (r) { const h = `<div class="knal ${r.points ? '' : 'nul'}">${star(14, 0.74)}<b>+${r.points}</b></div><h2>${r.value === null && !r.points ? 'Geen antwoord' : r.points === 0 ? 'Helaas' : r.points < q.max ? (q.type === 'volgorde' ? `${r.points} van de ${q.max} goed` : 'Half raak') : q.type === 'schatting' ? 'Dichtst bij!' : 'Raak!'}</h2>${q.type === 'muziek' ? `<div class="deel"><span class="${r.ok.titel ? 'g' : 'f'}">Titel</span><span class="${r.ok.artiest ? 'g' : 'f'}">Artiest</span></div>` : q.type === 'volgorde' && r.value ? `<div class="deel">${r.value.map((o, i) => `<span class="${r.ok['p' + (i + 1)] ? 'g' : 'f'}">${i + 1}. ${LETTERS[o]}</span>`).join('')}</div>` : ''}`; if ($('#res').dataset.h !== h) { $('#res').innerHTML = h; $('#res').dataset.h = h; } } else if (kijkt()) $('#res').innerHTML = '<h2>Beslissingsvraag</h2>';
  }
  if (st.phase === 'stand' && $('#lijst')) $('#lijst').innerHTML = lijst([...st.teams].sort((a, b) => a.place - b.place).map(t => ({ t, place: t.place, score: t.score })));
  if (st.phase === 'finale' && $('#lijst')) $('#lijst').innerHTML = lijst(st.finale.shown.filter(Boolean).flatMap(g => g.ids.map(id => ({ t: st.teams.find(x => x.id === id), place: g.place, score: g.score }))));
  const j = $('#jok'); if (j) { const h = !st.joker ? '' : t.joker === null ? '<button class="groot stil" id="jb">Zet de joker in</button><p style="margin-top:10px">Jullie punten in deze ronde tellen dubbel. Eén keer per quiz.</p>' : t.joker === st.r ? '<p class="fout">Joker staat aan: deze ronde telt dubbel. <button class="link" id="jb">Toch niet</button></p>' : ''; if (j.dataset.h !== h) { j.innerHTML = h; j.dataset.h = h; if ($('#jb')) $('#jb').onclick = () => ch.send('joker', { id: me.id, on: t.joker === null }); } }
}
function klok() {
  const l = $('#lont'); if (l && st?.timer) { const T = st.timer, left = T.run ? Math.max(0, tEnd - performance.now()) : T.left; l.hidden = !(T.used && st.phase === 'vraag'); l.querySelector('i').style.width = (100 * left / T.total) + '%'; l.classList.toggle('kort', left < 10000); l.querySelector('span').textContent = Math.ceil(left / 1000) + ' s' + (T.run ? '' : ', pauze'); }
  const a = $('#af'); if (a) { const u = untilMidnight(); const x = u.ms > 0 ? hms(u.ms) : String(u.year); if (a.dataset.x !== x) { a.dataset.x = x; a.innerHTML = cijfers(x); a.style.setProperty('--n', x.length); } $('#afk').textContent = u.ms > 0 ? `Aftellen naar ${u.year}` : 'Gelukkig nieuwjaar!'; if (u.ms <= 0 && !klok.k) { klok.k = true; tril([200, 100, 200, 100, 600]); for (let i = 0; i < 12; i++) fw.launch({ y: 0.15 + 0.35 * Math.random(), color: COLORS[i % 8].hex, effect: EFFECTS[i % 6], size: 0.9, delay: i * 400 }); } }
  setTimeout(() => requestAnimationFrame(klok), 60);
}
klok(); wakker();
if (!code() && me.code) history.replaceState(null, '', location.pathname + location.search + '#' + me.code);
verbind();
