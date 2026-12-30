// Vragen bewerken en mp3's, foto's, notitie en quizpakket koppelen. Alleen op de laptop.
import { esc, icon, LETTERS } from './art.js';
import { parseNote, mergeQuiz, allQuestions, parseTime } from './parse.js';
import { parseNl, formatNl, norm } from './grade.js';
import { media, photoFrom, audioFrom } from './store.js';
import { b64, unb64 } from './net.js';
const isAudio = f => /^audio\//.test(f.type) || /\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(f.name), isImg = f => /^image\//.test(f.type);
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class Editor {
  constructor(root, host, onClose) {
    this.root = root; this.host = host; this.onClose = onClose; this.urls = new Map(); this.msg = '';
    root.onclick = e => this.click(e); root.onchange = e => this.change(e);
    root.ondragover = e => { e.preventDefault(); root.querySelectorAll('.sleep').forEach(x => x.classList.remove('sleep')); e.target.closest?.('[data-q]')?.classList.add('sleep'); };
    root.ondrop = e => { e.preventDefault(); root.querySelectorAll('.sleep').forEach(x => x.classList.remove('sleep')); this.files([...e.dataTransfer.files], e.target.closest?.('[data-q]')?.dataset.q, e.target.closest?.('[data-slot]')?.dataset.slot); };
    this.draw();
  }
  get quiz() { return this.host.quiz; }
  q(id) { return allQuestions(this.quiz).find(x => x.id === id); }
  say(m, fout) { this.msg = `<p class="${fout ? 'warn' : 'melding'}" role="status">${esc(m)}</p>`; const b = this.root.querySelector('#e-msg'); if (b) b.innerHTML = this.msg; }
  save() { this.host.saveQuiz(); }
  async files(list, qid, slot) {
    let waar = ''; const los = [], foto = [], veel = list.filter(isImg).length > 1;
    for (const f of list) {
      try {
        if (/\.(md|markdown|txt)$/i.test(f.name)) { const n = parseNote(await f.text()); if (!n.rounds.length) { this.say(`In ${f.name} staan geen rondes. Verwacht: kopjes als "## Ronde 1" en "### 1.1 …".`, true); continue; } this.host.quiz = mergeQuiz(this.quiz.rounds.length ? this.quiz : null, n); this.save(); this.say(`${allQuestions(n).length} vragen ingelezen uit ${f.name}.`); }
        else if (/\.(json|quizpakket)$/i.test(f.name)) await this.openPak(f);
        else if (isAudio(f)) { const q = (qid && this.q(qid)?.type === 'muziek' && this.q(qid)) || this.match(f.name); if (!q) { los.push(f.name); continue; } await this.koppelAudio(q, f); this.say(`${f.name} hoort nu bij ${q.id} ${q.title}.`); }
        // Losse foto op een vak: dat vak. Anders telt het nummer vooraan de bestandsnaam: "1.4 feest.jpg" komt bij het antwoord, "1.4 vraag.jpg" bij de vraag. Zonder aanwijzing kiest hij het antwoord, zodat een foto nooit per ongeluk iets verklapt.
        else if (isImg(f)) { const nr = this.fotoNr(f.name), id = (veel || !qid ? nr?.id : null) || (veel ? null : qid); if (!id) { los.push(f.name); continue; } const m = await photoFrom(f), q = this.q(id), k = (!veel && id === qid && slot) || (nr?.id === id ? nr.k : 'answerPhoto'); if (q.media[k]) await media.del(q.media[k]); q.media[k] = m.id; this.save(); foto.push(id); waar = k === 'photo' ? 'de vraag' : 'het antwoord'; } else this.say(`${f.name} is geen notitie, quizpakket, mp3 of foto.`, true);
      } catch (e) { this.say(`${f.name} kon niet worden gelezen (${e.message}).`, true); }
    }
    if (foto.length) this.say(foto.length === 1 ? `Foto toegevoegd bij ${waar} van ${foto[0]}.` : `${foto.length} foto's toegevoegd, bij ${foto.sort().join(', ')}.`);
    if (los.length) this.say(`${foto.length ? `${foto.length} foto's toegevoegd. ` : ''}Niet herkend: ${los.join(', ')}. Zet het vraagnummer voor de naam van een foto, zoals "1.4 feest.jpg", of kies het bestand bij de juiste vraag.`, true);
    this.draw();
  }
  fotoNr(name) { const m = name.match(/^\s*(\d+\.\d+|R\d+)(?!\d)/i), id = m?.[1].toUpperCase(); return id && this.q(id) ? { id, k: /\bvraag\b/i.test(name) ? 'photo' : 'answerPhoto' } : null; }
  match(name) {
    const w = new Set(norm(name.replace(/\.[^.]+$/, '')).split(' ')), sc = allQuestions(this.quiz).filter(q => q.type === 'muziek').map(q => { const s = t => { const a = norm(t).split(' ').filter(x => x.length > 1); return a.length ? a.filter(x => w.has(x)).length / a.length : 0; }; return { q, s: s(q.title) * 2 + s(q.artist) }; }).sort((a, b) => b.s - a.s);
    return sc[0]?.s >= 0.9 && !(sc[1]?.s === sc[0].s) ? sc[0].q : null;
  }
  async koppelAudio(q, f) { const m = await audioFrom(f); if (q.media.audio) { this.host.snd.drop(q.media.audio); await media.del(q.media.audio); } q.media.audio = m.id; q.media.audioName = f.name; this.save(); }
  async openPak(f) {
    const p = JSON.parse(await f.text());
    // Een los pakketje voegt alleen reservevragen toe; al het andere blijft zoals het is.
    if (p.reserve && !p.quiz) { if (!this.quiz.rounds.length) throw new Error('open eerst je eigen quizpakket'); const R = (this.quiz.reserve ||= []); for (const n of p.reserve) { const i = R.findIndex(x => x.id === n.id); if (i >= 0) R[i] = { ...n, media: R[i].media }; else R.push(n); } this.save(); return this.say(`Toegevoegd bij Reserve: ${p.reserve.map(q => q.text).join(' ')}`); }
    if (!p.quiz?.rounds) throw new Error('geen quizpakket');
    for (const m of p.media || []) await media.put({ id: m.id, kind: m.kind, name: m.name, type: m.type, blob: new Blob([unb64(m.b)], { type: m.type }), small: m.s ? new Blob([unb64(m.s)], { type: m.type }) : undefined });
    // Heeft het pakket zelf geen mp3's of foto's? Dan blijven de al gekoppelde staan.
    const oud = new Map(allQuestions(this.quiz).map(q => [q.id, q])); for (const q of allQuestions(p.quiz)) { const o = oud.get(q.id)?.media; if (o) for (const k of ['audio', 'photo', 'answerPhoto']) if (!q.media[k] && o[k]) { q.media[k] = o[k]; if (k === 'audio') Object.assign(q.media, { audioName: o.audioName, start: q.media.start || o.start, duration: o.duration }); } }
    this.host.quiz = p.quiz; this.save(); this.say(`Quizpakket geopend: ${allQuestions(p.quiz).length} vragen.`);
  }
  async savePak() {
    const ids = new Set(allQuestions(this.quiz).flatMap(q => [q.media.audio, q.media.photo, q.media.answerPhoto]).filter(Boolean)), out = [];
    const enc = async b => b64(new Uint8Array(await b.arrayBuffer()));
    for (const id of ids) { const m = await media.get(id); if (m) out.push({ id, kind: m.kind, name: m.name, type: m.type, b: await enc(m.blob), s: m.small ? await enc(m.small) : undefined }); }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ v: 1, quiz: this.quiz, media: out })], { type: 'application/json' })); a.download = `${this.quiz.title}.quizpakket`; a.click(); this.say('Quizpakket bewaard in je downloads. Dit is meteen je reservekopie.');
  }
  pick(accept, multiple, cb) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; i.onchange = () => cb([...i.files]); i.click(); }
  async click(e) {
    const b = e.target.closest('[data-e]'); if (!b) return; const a = b.dataset.e, id = b.closest('[data-q]')?.dataset.q, q = id && this.q(id); this.host.snd.unlock();
    if (a === 'dicht') { this.host.snd.stop(0.2); this.root.querySelectorAll('audio').forEach(x => x.pause()); return this.onClose(); }
    if (a === 'md') this.pick('.md,.markdown,.txt', false, f => this.files(f)); if (a === 'pak') this.pick('.quizpakket,.json', false, f => this.files(f)); if (a === 'bewaar') this.savePak(); if (a === 'mp3s') this.pick('audio/*,.mp3,.m4a', true, f => this.files(f)); if (a === 'fotos') this.pick('image/*', true, f => this.files(f));
    if (a === 'mp3') this.pick('audio/*,.mp3,.m4a', false, f => this.files(f, id)); if (a === 'foto') this.pick('image/*', false, f => this.files(f, id, b.dataset.slot));
    if (a === 'fotoweg') { const k = b.dataset.slot; await media.del(q.media[k]); q.media[k] = null; this.save(); this.draw(); }
    if (a === 'hier') { const p = this.root.querySelector(`[data-q="${id}"] audio`); q.media.start = Math.round(p.currentTime * 10) / 10; this.save(); this.root.querySelector(`[data-q="${id}"] [data-f=start]`).value = mmss(q.media.start); this.say(`Fragment van ${q.title} begint nu op ${mmss(q.media.start)}.`); }
    if (a === 'test') { this.root.querySelectorAll('audio').forEach(x => x.pause()); this.host.dispatch({ t: 'music', a: this.host.snd.now ? 'stop' : 'play', qid: id }); }
  }
  change(e) {
    const f = e.target.dataset.f, id = e.target.closest('[data-q]')?.dataset.q; if (!f || !id) return; const q = this.q(id), v = e.target.value.trim(), L = () => v.split('\n').map(s => s.trim()).filter(Boolean);
    if (f === 'opt') { const i = +e.target.dataset.i; if (v) q.options[i] = v; } else if (f === 'ok') q.ok = L(); else if (f === 'okTitle') q.okTitle = L(); else if (f === 'okArtist') q.okArtist = L();
    else if (f === 'correct') q.correct = +v; else if (f === 'order') { const o = [...v.toUpperCase()].map(c => LETTERS.indexOf(c)).filter(i => i >= 0 && i < q.options.length); if (new Set(o).size === q.options.length) { if (o.join() !== q.order.join()) q.orderNotes = []; q.order = o; } else return this.say('Noem elke letter precies één keer, bijvoorbeeld C A D B.', true); }
    else if (f === 'value') { const n = parseNl(v, q.unit.dec); if (n === null) return this.say('Dat is geen getal.', true); q.value = n; e.target.value = formatNl(n, { dec: q.unit.dec }); }
    else if (f === 'start') { q.media.start = parseTime(v); e.target.value = mmss(q.media.start); } else if (f === 'duration') q.media.duration = Math.max(3, +v || 30); else if (f === 'seconds') q.seconds = +v >= 5 ? +v : null; else q[f] = v;
    this.save(); this.say('Opgeslagen.');
  }
  async draw() {
    const all = allQuestions(this.quiz), m = all.filter(q => q.type === 'muziek'), foto = new Map();
    for (const q of all) for (const k of ['audio', 'photo', 'answerPhoto']) { const id = q.media[k]; if (id && !this.urls.has(id)) { const r = await media.get(id); if (r) this.urls.set(id, URL.createObjectURL(r.small || r.blob)); } }
    const F = (l, f, v, x = '') => `<label>${l}<input type="text" data-f="${f}" value="${esc(v ?? '')}" ${x}></label>`, TA = (l, f, v) => `<label>${l}<textarea data-f="${f}" rows="3">${esc((v || []).join('\n'))}</textarea></label>`;
    const P = (q, k, l) => `<div class="fslot" data-slot="${k}"><span>${l}</span>${q.media[k] ? `<img src="${this.urls.get(q.media[k]) || ''}" alt=""><button class="mini" data-e="foto" data-slot="${k}">Vervang</button><button class="mini" data-e="fotoweg" data-slot="${k}">Verwijder</button>` : `<button class="k" data-e="foto" data-slot="${k}">Kies foto of sleep hierheen</button>`}</div>`;
    const kaart = q => `<details class="eq" data-q="${q.id}" ${this.root.querySelector(`[data-q="${q.id}"][open]`) || (q.type === 'muziek') ? 'open' : ''}><summary>${icon(q.theme)}<b>${q.id}</b><span>${esc(q.type === 'muziek' ? `${q.title} – ${q.artist}` : q.text)}</span>${q.media.photo || q.media.answerPhoto ? '<em>foto</em>' : ''}${q.type === 'muziek' ? `<em class="${q.media.audio ? '' : 'mist'}">${q.media.audio ? 'mp3' : 'mp3 ontbreekt'}</em>` : ''}</summary><div class="velden">
      <label class="breed">Vraag<textarea data-f="text" rows="2">${esc(q.text)}</textarea></label>
      ${q.type === 'muziek' ? `${F('Titel', 'title', q.title)}${F('Artiest', 'artist', q.artist)}${TA('Titel, ook goed (één per regel)', 'okTitle', q.okTitle)}${TA('Artiest, ook goed (één per regel)', 'okArtist', q.okArtist)}<div class="mp3 breed">${q.media.audio ? `<b>${esc(q.media.audioName)}</b><audio controls preload="metadata" src="${this.urls.get(q.media.audio) || ''}"></audio><div class="rij"><button class="k" data-e="hier">Fragment begint hier</button>${F('Begin', 'start', mmss(q.media.start || 0), 'size="5"')}${F('Seconden', 'duration', q.media.duration, 'size="4" inputmode="numeric"')}<button class="k accent" data-e="test">Test fragment</button><button class="k" data-e="mp3">Andere mp3</button></div>` : '<button class="k accent" data-e="mp3">Kies een mp3 of sleep hem hierheen</button>'}</div>` : ''}
      ${q.options ? q.options.map((o, i) => `<label>Optie ${LETTERS[i]}<input type="text" data-f="opt" data-i="${i}" value="${esc(o)}"></label>`).join('') : ''}
      ${q.type === 'keuze' ? `<label>Goede antwoord<select data-f="correct">${q.options.map((o, i) => `<option value="${i}" ${i === q.correct ? 'selected' : ''}>${LETTERS[i]}</option>`).join('')}</select></label>` : ''}${q.type === 'volgorde' ? F('Goede volgorde', 'order', q.order.map(i => LETTERS[i]).join(' ')) : ''}${q.type === 'schatting' ? F(`Antwoord ${q.unit.prefix || q.unit.suffix}`, 'value', formatNl(q.value, { dec: q.unit.dec })) : ''}
      ${q.type === 'open' ? `${F('Antwoord', 'answer', q.answer)}${TA('Ook goed (één per regel)', 'ok', q.ok)}` : ''}${q.type !== 'muziek' && q.type !== 'volgorde' ? F('Toelichting bij het antwoord', 'note', q.note) : ''}${F('Eigen tijd in seconden', 'seconds', q.seconds || '', 'inputmode="numeric" placeholder="standaard"')}
      <div class="fotos breed">${P(q, 'photo', 'Foto bij de vraag')}${P(q, 'answerPhoto', 'Foto bij het antwoord')}</div></div></details>`;
    this.root.innerHTML = `<header class="h-top"><div class="merk"><b>Vragen, mp3's en foto's</b><span>${all.length} vragen, ${m.filter(q => q.media.audio).length} van ${m.length} mp3's, ${all.filter(q => q.media.photo || q.media.answerPhoto).length} met foto</span></div><nav><button class="k accent" data-e="dicht">Klaar, terug naar de quiz</button></nav></header><div class="e-act"><button class="k" data-e="md">Notitie inlezen (.md)</button><button class="k" data-e="mp3s">Mp3's toevoegen</button><button class="k" data-e="fotos">Foto's toevoegen</button><button class="k" data-e="pak">Quizpakket openen</button><button class="k" data-e="bewaar" ${all.length ? '' : 'disabled'}>Quizpakket bewaren</button><p>Je kunt bestanden ook hierheen slepen. Alles blijft op deze laptop. Tip bij Ook goed: <b>keuken + verjaardag</b> betekent dat beide woorden erin moeten staan.</p></div><div id="e-msg">${this.msg}</div>${this.quiz.rounds.map(r => `<h2>${esc(r.title)}</h2>${r.questions.map(kaart).join('')}`).join('') || '<div class="blok leeg"><h2>Nog geen vragen</h2><p>Sleep je notitie of quizpakket op dit scherm om te beginnen.</p></div>'}${this.quiz.reserve?.length ? `<h2>Reserve</h2>${this.quiz.reserve.map(kaart).join('')}` : ''}`;
  }
}
