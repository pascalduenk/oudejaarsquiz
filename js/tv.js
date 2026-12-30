// Het grote scherm. Toont alleen; bediening zit bij de quizmaster.
import { Hub, roomKeys, unb64 } from './net.js';
import { ls, media } from './store.js';
import { Fireworks } from './fireworks.js';
import { COLORS } from './engine.js';
import { THEMES } from './parse.js';
import { formatNl, hasAnswer } from './grade.js';
import { esc, icon, star, rocket, bottle, skyline, untilMidnight, hms, cijfers, LETTERS } from './art.js';
import { qrSvg } from './qr.js';
const $ = s => document.querySelector(s), stage = $('#stage'), rij = $('#rij'), hexOf = id => COLORS.find(c => c.id === id)?.hex || '#FFB71B', meer = (n, a, b) => `${n} ${n === 1 ? a : b}`;
$('#hemel').innerHTML = ''; $('#huizen').innerHTML = skyline(11);
const fw = new Fireworks($('#vuur')), voor = new Fireworks($('#voor'), { max: 500 });
let st = null, at = 0, tEnd = 0, sleutel = '', code = '', ch = null, foto = new Map(), wil = new Set(), hoogte = {}, timers = [];
const hub = new Hub(), url = () => new URL('./', location.href).href + '#' + code;

async function verbind() {
  const c = (location.hash.slice(1) || ls.get('spel')?.code || '').toUpperCase(); if (!c || c === code) return; code = c; ch?.close(); st = null; sleutel = '';
  ch = hub.open(await roomKeys(c), (k, d) => { if (k === 'state') ontvang(d); else if (k === 'fft') balken(d); else if (k === 'media') { foto.set(d.id, URL.createObjectURL(new Blob([unb64(d.b)], { type: d.t }))); zetFoto(); } }, () => ch?.send('tv', {})); ch.send('tv', {}); ch.send('hello', {});
}
addEventListener('hashchange', verbind); addEventListener('storage', e => { if (e.key === 'oq:spel') { const c = ls.get('spel')?.code; if (c && c !== code) location.hash = c; } });
setInterval(() => { ch?.send('tv', {}); for (const id of wil) if (!foto.has(id)) ch?.send('needmedia', { id }); }, 3000);
setInterval(() => { $('#weg').hidden = !!st && Date.now() - at < 9000; if (st && Date.now() - at > 9000) hub.poke(); }, 1500);
async function haalFoto(id) { if (!id || foto.has(id)) return; const m = await media.get(id).catch(() => null); if (m) { foto.set(id, URL.createObjectURL(m.blob)); zetFoto(); } else { wil.add(id); ch.send('needmedia', { id }); } }
const zetFoto = () => stage.querySelectorAll('[data-foto]').forEach(i => { const u = foto.get(i.dataset.foto); if (u && !i.src) { i.onload = pas; i.src = u; } });
const fotoTag = id => (id ? `<img class="foto" data-foto="${id}" alt="" ${foto.has(id) ? `src="${foto.get(id)}"` : ''}>` : '');

function ontvang(d) {
  if (st && d.rev <= st.rev) return; const oud = st; st = d; at = Date.now();
  if (d.timer) { const e = performance.now() + d.timer.left; if (oud?.question?.id !== d.question.id || oud.timer?.run !== d.timer.run || Math.abs(e - tEnd) > 400 || e < tEnd) tEnd = e; }
  teken(oud);
}
const sceneKey = () => { const p = st.phase; if (st.overlay) return 'o' + st.overlay; if (p === 'vraag' || p === 'dicht') return 'v' + st.question.id; return [p, st.r, st.q, p === 'finale' ? st.finale.step : ''].join(':'); };
function teken(oud) {
  $('#s-titel').textContent = st.phase === 'lobby' ? '' : st.title; const q = st.question;
  $('#s-voort').textContent = st.overlay ? '' : q ? (st.r === 'R' ? st.round.title : `${st.round.title}, vraag ${st.q + 1} van ${st.round.n}`) : '';
  const k = sceneKey(), nieuw = k !== sleutel; if (nieuw) { const eerste = !sleutel; sleutel = k; timers.forEach(clearTimeout); timers = []; scene(eerste); }
  document.body.classList.toggle('dicht', st.phase === 'dicht'); teams(nieuw, oud); if (st.phase === 'antwoord' && !nieuw) antwoordLijf(); ruimte();
}
// Met een foto erbij mag het antwoordvak doorlopen tot vlak boven de hoogste kaart van de teams.
function ruimte() {
  const K = !st.overlay && st.phase === 'antwoord' && st.reveal.photo ? [...rij.querySelectorAll('.kaartje')] : [], u = K.length && parseFloat(getComputedStyle(K[0]).bottom) / 4.9;
  const b = u ? `calc(var(--u) * ${Math.min(20.6, 6 + Math.max(...K.map(k => k.offsetHeight)) / u).toFixed(2)})` : ''; if (stage.style.bottom !== b) { stage.style.bottom = b; pas(); }
}
const na = (ms, f) => timers.push(setTimeout(f, ms));
const band = q => `<div class="band">${icon(q.theme)}<div><h2>${THEMES[q.theme].product}</h2><span>${esc(st.only ? st.only.map(id => st.teams.find(t => t.id === id)?.name).join(' tegen ') : q.heading)}${q.type === 'volgorde' ? ', 1 punt per goede plek' : ''}</span></div></div><div class="punten">${star(14, 0.76)}<div><b>${q.max}</b>${q.max === 1 ? 'punt' : 'punten'}</div></div>`;
function scene(eerste) {
  const p = st.phase, q = st.question; document.body.className = document.body.classList.contains('stil') ? 'stil' : ''; fw.finale(false); wil.clear();
  if (st.overlay === 'aftellen') { stage.innerHTML = '<div class="aftel" id="aftel"><h2></h2><b></b></div>'; document.body.classList.add('vol', 'aftellen'); klok.nu = false; return; }
  if (st.overlay === 'qr' || p === 'lobby') { stage.innerHTML = `<div class="lobby"><div><h1>Oudejaars<em>quiz</em></h1><p>${st.overlay ? 'Later aangeschoven? Scan de code en doe alsnog mee.' : 'Vuurwerkverbod? Niet op deze bank. Maak teams, pak één telefoon per team en scan de code.'}</p></div><div class="etiket scan">${qrSvg(url())}<b>${esc(code)}</b><span>${esc(url().replace(/^https?:\/\//, '').replace(/\/?#.*/, ''))}</span></div></div>`; return; }
  if (p === 'ronde') { stage.innerHTML = `<div class="ronde"><div class="kn">${star(20, 0.8)}<h1>${esc(st.round.title)}</h1></div><ul>${st.round.themes.map((t, i) => `<li class="etiket" data-theme="${t}" style="--i:${i}">${icon(t)}<b>${THEMES[t].product}</b><span>${THEMES[t].label}</span></li>`).join('')}</ul></div>`; if (!eerste) COLORS.slice(0, 6).forEach((c, i) => fw.launch({ x: [0.08, 0.92, 0.16, 0.84, 0.05, 0.95][i], color: c.hex, effect: ['pioen', 'ring', 'palm', 'pioen', 'treurwilg', 'ster'][i], delay: i * 260 })); return; }
  if (p === 'vraag' || p === 'dicht') {
    stage.innerHTML = `<div class="vr" data-theme="${q.theme}"><div class="etiket">${band(q)}<div class="lijf ${q.photo ? 'metfoto' : ''}"><div><p class="tekst">${esc(q.text)}</p>${q.options ? `<div class="opt">${q.options.map((o, i) => `<div><i>${LETTERS[i]}</i>${esc(o)}</div>`).join('')}</div>` : ''}${q.type === 'muziek' ? `<div class="balken">${'<i></i>'.repeat(24)}</div>` : ''}</div>${fotoTag(q.photo)}</div><div class="stempel">Gesloten</div></div><div id="lont"><i></i><b></b></div></div>`; haalFoto(q.photo); pas(); return;
  }
  if (p === 'antwoord') { document.body.classList.add('lang'); stage.innerHTML = `<div class="vr" data-theme="${q.theme}"><div class="etiket">${band(q)}<div class="lijf antw ${st.reveal.photo ? 'metfoto' : ''}"></div></div></div>`; antwoordLijf(); if (!eerste) st.teams.forEach((t, i) => { const pt = st.reveal.results[t.id]?.points; for (let n = 0; n < Math.min(4, pt); n++) { const r = kolom(t.id); fw.launch({ fromX: r, x: r + (0.5 - r) * -0.12 + (Math.random() - 0.5) * 0.12, y: 0.1 + Math.random() * 0.25, from: 0.8, color: hexOf(t.color), effect: t.effect, size: 0.95, delay: 500 + i * 170 + n * 420 }); } }); return; }
  document.body.classList.add('vol');
  if (p === 'stand') { stage.innerHTML = `<h1 class="kopstand">Tussenstand<small>na ${esc(st.round.title.toLowerCase())}</small></h1>`; return; }
  if (p === 'finale') {
    const f = st.finale; if (f.step < f.n) { stage.innerHTML = `<h1 class="kopstand">${f.step ? 'De uitslag' : 'Trommelgeroffel…'}<small>${f.step ? (f.n - f.step === 1 ? 'Wie wint de quiz?' : `Nog ${f.n - f.step} plekken te onthullen`) : 'Alle antwoorden zijn geteld'}</small></h1>`; if (f.step && !eerste) f.shown.find(Boolean).ids.forEach((id, i) => { const t = st.teams.find(x => x.id === id); na(1500, () => fw.launch({ fromX: kolom(id), x: kolom(id), y: 0.18, from: 0.6, color: hexOf(t.color), effect: t.effect, delay: i * 200 })); }); return; }
    const g = f.shown[0], T = g.ids.map(id => st.teams.find(t => t.id === id)); stage.innerHTML = `<div class="etiket winnaar"><span>${T.length > 1 ? 'Gedeelde winnaars van' : 'Winnaar van'} de ${esc(st.title)}</span><h1 style="font-size:calc(var(--u) * ${[5.8, 4.4, 3.2, 2.3][[26, 48, 80].filter(n => T.map(t => t.name).join(' & ').length > n).length]})">${T.map(t => esc(t.name)).join(', ').replace(/, (?=[^,]*$)/, ' en ')}</h1><p>${meer(g.score, 'punt', 'punten')}${T.length === 1 && T[0].members.length ? `. Gefeliciteerd ${esc(T[0].members.join(', ').replace(/, ([^,]*)$/, ' en $1'))}!` : ''}</p></div>`; na(eerste ? 0 : 900, () => fw.finale(true, [...T.map(t => hexOf(t.color)), ...T.map(t => hexOf(t.color)), '#FFB71B', '#FFF1D0', '#FF4B3A']));
  }
}
const kolom = id => { const e = rij.querySelector(`[data-id="${CSS.escape(id)}"]`); if (!e) return 0.5; const b = e.getBoundingClientRect(); return (b.left + b.width / 2) / innerWidth; };
let lijfH = '';
function antwoordLijf() {
  const q = st.question, r = st.reveal, L = stage.querySelector('.lijf'); if (!L) return; let h = `<p class="vraagje">${esc(q.text)}</p>`;
  if (q.type === 'muziek') h += `<h1>${esc(r.title)}</h1><h3>${esc(r.artist)}</h3>`;
  else if (q.type === 'keuze') h += `<div class="opt">${q.options.map((o, i) => `<div class="${i === r.correct ? 'goed' : 'dof'}"><i>${LETTERS[i]}</i>${esc(o)}</div>`).join('')}</div>`;
  else if (q.type === 'volgorde') h += `<div class="opt een">${r.order.map((o, i) => `<div><i>${i + 1}</i><span>${LETTERS[o]}. ${esc(q.options[o])}</span><small>${r.orderNotes?.[i] ? (/^\d+$/.test(r.orderNotes[i]) ? 'plek ' : '') + esc(r.orderNotes[i]) : ''}</small></div>`).join('')}</div>`;
  else if (q.type === 'schatting') h += `<h1 style="font-size:calc(var(--u) * 4.4 * var(--f))">${esc(r.approx || '')} ${formatNl(r.value, q.unit)}</h1>${r.note ? `<p class="noot" style="font-size:calc(var(--u) * 1.7 * var(--f));margin-top:0">${esc(r.note)}</p>` : ''}${liniaal(q, r)}`;
  else h += `<h1>${esc(r.answer)}</h1>`;
  if (r.note && q.type !== 'schatting') h += `<p class="noot">${esc(r.note)}</p>`;
  const sig = sleutel + h + r.photo; if (sig === lijfH && L.innerHTML) return; lijfH = sig; L.innerHTML = `<div>${h}</div>${fotoTag(r.photo)}`; haalFoto(r.photo); pas();
}
function liniaal(q, r) {
  const P = st.teams.map(t => ({ t, v: r.results[t.id]?.value, w: r.results[t.id]?.ok.antwoord })).filter(x => Number.isFinite(x.v)); if (!P.length) return '';
  const all = [r.value, ...P.map(x => x.v)], pos = all.every(v => v > 0), log = pos && Math.max(...all) / Math.min(...all) > 12, f = v => (log ? Math.log(v) : v); let a = Math.min(...all.map(f)), b = Math.max(...all.map(f)); if (a === b) { a -= 1; b += 1; }
  const X = v => 9 + 82 * (f(v) - a) / (b - a), br = r.photo ? 35 : 72; P.sort((m, n) => m.v - n.v); const vol = []; P.forEach((p, i) => { p.x = X(p.v); const w = ((formatNl(p.v, q.unit).length + p.t.name.length + 2) * 0.62 + 2.45) * 100 / br, m = Math.max(w / 2 - 8, Math.min(108 - w / 2, p.x)); p.s = (m - p.x) * br / 100; let l = 0; while (vol[l] !== undefined && vol[l] > m - w / 2) l++; vol[l] = m + w / 2; p.l = l; p.i = i; });
  const top = Math.max(...P.map(p => p.l)); P.sort((m, n) => n.l - m.l);
  return `<div class="liniaal" style="--rijen:${top}">${P.map(p => `<div class="pin ${p.w ? 'wint' : ''}" style="left:${p.x}%;--l:${p.l};--i:${p.i};--k:${hexOf(p.t.color)}"><span style="margin-left:calc(var(--u) * ${p.s.toFixed(2)})">${esc(p.t.name)}  ${formatNl(p.v, q.unit)}</span></div>`).join('')}<div class="doel" style="left:${X(r.value)}%">${star(12, 0.6)}</div></div>`;
}
// Tekst verkleinen tot alles in het etiket past.
function pas() { const L = stage.querySelector('.lijf'); if (!L) return; L.classList.add('meet'); let f = L.querySelector('.tekst') && !L.querySelector('.opt') && !L.querySelector('.balken') ? 1.25 : 1.05; do { L.style.setProperty('--f', f); f -= 0.05; } while (f > 0.4 && (L.scrollHeight > L.clientHeight + 1 || [...L.children].some(c => c.scrollHeight > L.clientHeight || c.scrollWidth > c.clientWidth + 1) || [...L.querySelectorAll('h1, h3')].some(c => c.scrollWidth > c.clientWidth + 1))); L.classList.remove('meet'); }
addEventListener('resize', pas); document.fonts?.ready.then(pas);

const waarde = (q, r) => { const v = r.value; if (!hasAnswer(q, v)) return '<div>Geen antwoord</div>'; if (q.type === 'muziek') return ['titel', 'artiest'].map(k => { const t = esc(v[k]) || '–'; return `<div>${r.ok[k] ? t : `<s>${t}</s>`}</div>`; }).join(''); if (q.type === 'volgorde') return `<div class="plek">${v.map((o, i) => (r.ok['p' + (i + 1)] ? `<em>${LETTERS[o]}</em>` : `<s>${LETTERS[o]}</s>`)).join('')}</div>`; const t = q.type === 'keuze' ? `${LETTERS[v]}. ${esc(q.options[v])}` : q.type === 'schatting' ? formatNl(v, q.unit) : esc(v); return `<div>${r.points || q.type === 'schatting' ? t : `<s>${t}</s>`}</div>`; };
function teams(nieuw) {
  const p = st.phase, T = st.teams, sig = T.map(t => t.id).join();
  if (rij.dataset.sig !== sig) { const had = new Set([...rij.children].map(e => e.dataset.id)); rij.innerHTML = T.map((t, i) => `<div class="tm ${had.has(t.id) ? '' : 'nieuw'}" data-id="${esc(t.id)}" style="--i:${i}"><div class="rook"></div><div class="rk"></div>${bottle}<div class="bin">Binnen</div><div class="sc"></div><div class="kh"></div><div class="nm"></div></div>`).join(''); if (rij.dataset.sig !== undefined) T.filter(t => !had.has(t.id)).forEach(t => fw.launch({ fromX: kolom(t.id), x: kolom(t.id), y: 0.25, from: 0.8, color: hexOf(t.color), effect: t.effect, size: 0.9 })); rij.dataset.sig = sig; rij.classList.toggle('veel', T.length > 6); }
  const stand = !st.overlay && (p === 'stand' || p === 'finale'), max = Math.max(6, ...T.map(t => t.score || 0), ...(st.finale?.shown.filter(Boolean).map(g => g.score) || []));
  T.forEach((t, i) => {
    const e = rij.children[i], k = hexOf(t.color), z = (s, h) => { const x = e.querySelector(s); if (x.dataset.h !== h) { x.innerHTML = h; x.dataset.h = h; } }; e.style.setProperty('--k', k); z('.rk', rocket(k)); z('.nm', `<span>${esc(t.name)}</span>`);
    e.classList.toggle('weg', !t.on && p === 'lobby'); e.classList.toggle('kijkt', !st.overlay && !!st.only && !st.only.includes(t.id)); e.classList.toggle('in', !st.overlay && ['vraag', 'dicht'].includes(p) && st.in.includes(t.id));
    const r = !st.overlay && p === 'antwoord' ? st.reveal.results[t.id] : null; e.classList.toggle('sis', !!r && !r.points); if (nieuw && !r) { e.classList.add('klaar'); na(60, () => e.classList.remove('klaar')); if (p === 'finale') e.classList.remove('klaar'); } if (!r?.points && p !== 'finale') e.classList.remove('los'); else if (r?.points && !e.classList.contains('los')) na(nieuw ? 500 + i * 170 : 0, () => e.classList.add('los')); if (p === 'finale' && nieuw) e.classList.remove('los');
    z('.kh', r ? `<div class="kaartje ${r.points ? '' : 'nul'}"><b>${r.points ? '+' + r.points : 0}</b>${waarde(st.question, r)}</div>` : '');
    let y = 0, sc = '', vlieg = false; if (stand) {
      const H = v => (3 + 17 * Math.max(0, v) / max); if (p === 'stand') { y = H(t.score); sc = `<small>${t.place}e plek</small>${t.score}`; if (nieuw) { e.style.setProperty('--y', `calc(var(--u) * ${H(t.before)})`); e.getBoundingClientRect(); } } else { const g = st.finale.shown.find(x => x?.ids.includes(t.id)); if (g) { const eind = st.finale.step === st.finale.n; vlieg = eind && g.place === 1; y = (eind ? 3 : 17) * Math.max(0, g.score) / max; sc = `<small>${g.place}e plek</small>${g.score}`; } else sc = '?'; }
    }
    if (vlieg) na(700, () => e.classList.add('los')); z('.sc', sc); if (stand && p === 'stand' && nieuw) na(500, () => e.style.setProperty('--y', `calc(var(--u) * ${y})`)); else if (!(stand && p === 'stand')) e.style.setProperty('--y', stand ? `calc(var(--u) * ${y})` : '0px');
    if (stand && p === 'stand' && !nieuw) e.style.setProperty('--y', `calc(var(--u) * ${y})`);
  });
}
let laatst = 0; function balken(l) { if (!l) return; laatst = Date.now(); stage.querySelectorAll('.balken i').forEach((b, i) => { b.style.transform = `scaleY(${Math.max(0.06, (l[i < 12 ? 11 - i : i - 12] || 0) / 255)})`; }); }
function klok() {
  const u = untilMidnight(), k = $('#s-klok'), t = st?.overlay === 'aftellen' ? '' : u.ms > 0 ? `Nog ${hms(u.ms)} tot ${u.year}` : `Welkom in ${u.year}`; if (k.textContent !== t) k.textContent = t;
  const l = $('#lont'); if (l && st?.timer) { const T = st.timer, left = T.run ? Math.max(0, tEnd - performance.now()) : T.left, aan = T.used && st.phase === 'vraag'; l.classList.toggle('aan', aan); l.classList.toggle('kort', left < 10000); l.firstChild.style.width = 100 * left / T.total + '%'; const s = String(Math.ceil(left / 1000)); if (l.lastChild.textContent !== s) l.lastChild.textContent = s; if (aan && T.run && left > 0) { const b = l.firstChild.getBoundingClientRect(); voor.sparks(b.right, b.top + b.height / 2, left < 10000 ? 7 : 4); } }
  const a = $('#aftel'); if (a) { const s = Math.ceil(u.ms / 1000); a.classList.toggle('tien', s > 0 && s <= 10); a.classList.toggle('nu', s <= 0); a.firstChild.textContent = s <= 0 ? 'Gelukkig nieuwjaar!' : s <= 10 ? '' : `Nog even tot ${u.year}`; const x = s <= 0 ? String(u.year) : s <= 10 ? String(s) : hms(u.ms); if (a.dataset.x !== x) { a.dataset.x = x; a.lastChild.innerHTML = cijfers(x); a.style.setProperty('--n', x.length); if (s > 0 && s <= 10) fw.launch({ color: COLORS[s % 8].hex, effect: 'ring' }); } if (s <= 0 && !klok.nu) { klok.nu = true; fw.finale(true, COLORS.map(c => c.hex)); } }
  if (Date.now() - laatst > 400) stage.querySelectorAll('.balken i').forEach((b, i) => { b.style.transform = `scaleY(${0.07 + 0.05 * Math.sin(Date.now() / 420 + i * 0.6)})`; });
  requestAnimationFrame(klok);
}
let stil; const beweeg = () => { document.body.classList.remove('stil'); clearTimeout(stil); stil = setTimeout(() => document.body.classList.add('stil'), 3500); }; addEventListener('mousemove', beweeg); beweeg();
addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }); navigator.wakeLock?.request('screen').catch(() => {}); document.addEventListener('visibilitychange', () => { if (!document.hidden) { navigator.wakeLock?.request('screen').catch(() => {}); hub.poke(); } });
// Af en toe een pijl boven de stad zolang iedereen zich aanmeldt.
setInterval(() => { if (st && !document.hidden && st.phase === 'lobby' && !st.overlay && Math.random() < 0.6) { const c = COLORS[Math.floor(Math.random() * 8)]; fw.launch({ color: c.hex, effect: ['pioen', 'ring', 'treurwilg', 'palm'][Math.floor(Math.random() * 4)], size: 0.7 }); } }, 2600);
klok(); verbind();
