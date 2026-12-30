// Bediening voor de quizmaster. Zelfde scherm op de laptop en op de telefoon.
import { esc, icon, LETTERS, hms } from './art.js';
import { THEMES, allQuestions } from './parse.js';
import { COLORS } from './engine.js';
import { formatNl, hasAnswer, fieldsOf } from './grade.js';
import { qrSvg } from './qr.js';
const hexOf = id => COLORS.find(c => c.id === id)?.hex, C = o => `data-c="${esc(JSON.stringify(o))}"`;
export const joinUrl = code => new URL('./', location.href).href.replace(/quizmaster\.html.*/, '') + '#' + code;

export function answerText(q) {
  if (q.type === 'muziek') return `<b>${esc(q.title)}</b><span>${esc(q.artist)}</span>`;
  if (q.type === 'keuze') return `<b>${LETTERS[q.correct]}. ${esc(q.options[q.correct])}</b><span>${esc(q.note)}</span>`;
  if (q.type === 'volgorde') return `<b>${q.order.map(i => LETTERS[i]).join(', ')}</b><span>${q.order.map((i, k) => `${esc(q.options[i])}${q.orderNotes[k] ? ` (${esc(q.orderNotes[k])})` : ''}`).join(' → ')}</span>`;
  if (q.type === 'schatting') return `<b>${esc(q.approx || '')} ${formatNl(q.value, q.unit)}</b><span>${esc(q.note)}</span>`;
  return `<b>${esc(q.answer)}</b><span>${esc(q.note)}</span>`;
}
const waarde = (q, v) => (!hasAnswer(q, v) ? '' : q.type === 'muziek' ? `${esc(v.titel) || '–'} / ${esc(v.artiest) || '–'}` : q.type === 'keuze' ? `${LETTERS[v]}. ${esc(q.options[v])}` : q.type === 'volgorde' ? v.map(i => LETTERS[i]).join(' ') : q.type === 'schatting' ? formatNl(v, q.unit) : esc(v));

export class HostUI {
  constructor(root, { send, remote, onEdit, onTv, onLogout, unlock }) {
    this.root = root; this.send = send; this.remote = remote; this.cache = {}; this.tab = 'nu';
    root.innerHTML = `<header class="h-top"><div class="merk"><b id="h-title"></b><span id="h-code"></span></div><div id="h-pills" class="pills"></div><nav>${remote ? '' : '<button data-ui="tv" class="k accent">Tv-scherm openen</button><button data-ui="edit" class="k">Vragen, mp3\'s en foto\'s</button>'}<button data-ui="set" class="k">Instellingen</button><button data-ui="uit" class="k">Uitloggen</button></nav></header>
    <p id="h-warn" class="warn" hidden></p>
    <div class="h-grid" data-tab="nu"><section class="h-run" data-p="lijst"><div id="h-run"></div></section>
    <section class="h-nu" data-p="nu"><div class="h-act"><button class="terug" ${C({ t: 'prev' })} id="h-prev" aria-label="Stap terug">Terug</button><button id="h-go"><b></b><small></small></button></div><div id="h-timer"></div><div id="h-q"></div><div id="h-grade"></div></section>
    <section class="h-zij"><div data-p="muziek"><h2>Muziek</h2><div id="h-music"></div></div><div data-p="teams"><h2>Teams</h2><div id="h-teams"></div></div><div class="extra" data-p="teams"><h2>Extra op het grote scherm</h2><button class="k" ${C({ t: 'overlay', v: 'qr' })} id="o-qr">QR-code</button><button class="k" ${C({ t: 'overlay', v: 'aftellen' })} id="o-af">Aftelklok middernacht</button></div></section></div>
    <div class="h-tabs">${[['nu', 'Nu'], ['lijst', 'Vragen'], ['muziek', 'Muziek'], ['teams', 'Teams']].map(([k, l]) => `<button data-tab="${k}" aria-pressed="${k === 'nu'}">${l}</button>`).join('')}</div><dialog id="h-set"></dialog>`;
    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || !root.contains(b)) return; unlock?.();
      if (b.dataset.tab) { root.querySelector('.h-grid').dataset.tab = b.dataset.tab; root.querySelectorAll('[data-tab][aria-pressed]').forEach(x => x.setAttribute('aria-pressed', x === b)); return; }
      if (b.dataset.zeker !== undefined && !b.dataset.nu) { const t = b.textContent; b.dataset.nu = 1; b.textContent = 'Zeker weten?'; setTimeout(() => { delete b.dataset.nu; b.textContent = t; }, 3000); return; }
      if (b.dataset.c) { send(JSON.parse(b.dataset.c)); if (b.closest('dialog') && b.dataset.zeker !== undefined) b.closest('dialog').close(); return; }
      if (b.id === 'h-go') return this.go();
      const u = b.dataset.ui; if (u === 'tv') onTv(); if (u === 'edit') onEdit(); if (u === 'uit') onLogout(); if (u === 'set') this.settings(); if (u === 'dicht') b.closest('dialog').close();
      if (u === 'naam') { const n = prompt('Nieuwe teamnaam', b.dataset.n); if (n) send({ t: 'rename', id: b.dataset.id, name: n }); }
      if (u === 'link') navigator.clipboard?.writeText(joinUrl(this.v.pub.code)).then(() => { b.textContent = 'Gekopieerd'; });
    });
    root.addEventListener('input', e => { const s = e.target.dataset.s; if (!s) return; const el = e.target; if (s.startsWith('sec.')) { const n = Math.max(5, Math.min(600, +el.value || 0)); if (+el.value >= 5) send({ t: 'setting', k: 'seconds', v: { ...this.v.settings.seconds, [s.slice(4)]: n } }); } else send({ t: 'setting', k: s, v: el.type === 'checkbox' ? el.checked : +el.value }); });
    this.keys = e => {
      if (!this.v || root.hidden || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if ([' ', 'ArrowRight', 'PageDown', 'Enter'].includes(e.key)) { if (e.target.tagName === 'BUTTON' && [' ', 'Enter'].includes(e.key) && e.target.id !== 'h-go') return; e.preventDefault(); unlock?.(); this.go(); }
      else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); send({ t: 'prev' }); }
      else if (e.key.toLowerCase() === 'm' && this.v.pub.question?.type === 'muziek') { unlock?.(); const id = this.v.pub.question.id; send({ t: 'music', a: this.v.music?.key === id ? 'stop' : 'play', qid: id }); }
    };
    addEventListener('keydown', this.keys); this.iv = setInterval(() => this.clock(), 200);
  }
  destroy() { removeEventListener('keydown', this.keys); clearInterval(this.iv); this.root.innerHTML = ''; }
  go() { const t = Date.now(); if (t - (this.lastGo || 0) < 350) return; this.lastGo = t; this.send({ t: 'next', at: this.v.key }); }
  put(id, html) { if (this.cache[id] !== html) { this.cache[id] = html; this.root.querySelector('#' + id).innerHTML = html; } }
  update(v) {
    this.v = v; this.at = performance.now(); const p = v.pub, $ = s => this.root.querySelector(s), q = p.question ? allQuestions(v.quiz).find(x => x.id === p.question.id) : null;
    $('#h-title').textContent = p.title; $('#h-code').textContent = 'Code ' + p.code; $('#h-prev').disabled = !v.canPrev && !p.overlay;
    const w = $('#h-warn'); w.hidden = !v.warn; w.textContent = v.warn || '';
    this.put('h-pills', `<span class="${v.up === v.nUp ? 'ok' : v.up ? 'half' : 'nee'}">Verbinding ${v.up}/${v.nUp}</span><span class="${v.tv ? 'ok' : 'nee'}">Tv ${v.tv ? 'aan' : 'uit'}</span>${this.remote ? '' : `<span class="${v.remote ? 'ok' : 'stil'}">Afstandsbediening ${v.remote ? 'aan' : 'uit'}</span>`}`);
    const go = $('#h-go'); go.children[0].textContent = p.overlay ? 'Terug naar de quiz' : !v.quiz.rounds.length ? 'Nog geen vragen ingelezen' : v.primary.label; go.children[1].textContent = p.overlay ? '' : v.primary.hint || ''; go.disabled = !v.quiz.rounds.length;
    $('#o-qr').setAttribute('aria-pressed', p.overlay === 'qr'); $('#o-af').setAttribute('aria-pressed', p.overlay === 'aftellen');
    this.put('h-run', v.quiz.rounds.map((r, ri) => `<div class="rd"><button class="rk" ${C({ t: 'showround', r: ri })}>${esc(r.title)}</button>${r.questions.map((x, qi) => this.rij(v, x, ri, qi)).join('')}</div>`).join('') + (v.quiz.reserve?.length ? `<div class="rd"><span class="rk">Reserve</span>${v.quiz.reserve.map((x, i) => this.rij(v, x, 'R', i)).join('')}</div>` : '') + `<div class="rd"><button class="rk" ${C({ t: 'finale' })} data-zeker>Direct naar de finale</button></div>`);
    this.put('h-timer', p.phase === 'vraag' ? `<div class="tmr"><b id="h-t"></b>${p.timer.run ? `<button class="k" ${C({ t: 'pause' })}>Pauze</button>` : `<button class="k" ${C({ t: 'resume' })}>${p.timer.used ? 'Verder' : 'Start tijd'}</button>`}<button class="k" ${C({ t: 'addtime', s: -10 })}>−10 s</button><button class="k" ${C({ t: 'addtime', s: 15 })}>+15 s</button><span>${p.in.length} van ${(p.only || p.teams).length} binnen</span></div>` : p.phase === 'dicht' ? `<div class="tmr"><button class="k" ${C({ t: 'reopen' })}>Antwoorden heropenen</button><span>${p.in.length} van ${(p.only || p.teams).length} binnen</span></div>` : '');
    this.put('h-q', q ? this.vraag(v, q) : p.phase === 'lobby' ? this.lobby(v) : p.phase === 'ronde' ? `<div class="blok"><h2>${esc(p.round.title)}</h2><p>Kondig de ronde aan. Dit komt eraan:</p><ol class="straks">${v.quiz.rounds[p.r].questions.map(x => `<li>${icon(x.theme)}${esc(x.heading)}</li>`).join('')}</ol></div>` : `<div class="blok"><h2>${p.phase === 'stand' ? 'Tussenstand' : 'Finale'}</h2>${v.tie && p.phase === 'finale' ? `<div class="warn gelijk"><p>${esc(p.teams.filter(t => v.tie.ids.includes(t.id)).map(t => t.name).join(', ').replace(/, ([^,]*)$/, ' en $1'))} staan gelijk op plek 1.</p>${v.tie.q >= 0 ? `<button class="k accent" ${C({ t: 'goto', r: 'R', q: v.tie.q })}>Speel de beslissingsvraag</button><p>Alleen deze teams doen mee. Daarna kom je hier terug.</p>` : '<p>Er is geen reservevraag meer over.</p>'}</div>` : ''}<ol class="rang">${[...p.teams].sort((a, b) => v.scores[b.id] - v.scores[a.id]).map(t => `<li><i style="background:${hexOf(t.color)}"></i>${esc(t.name)}<b>${v.scores[t.id]}</b></li>`).join('')}</ol>${p.phase === 'finale' ? '<p>Deze uitslag zie alleen jij. Het grote scherm onthult plek voor plek.</p>' : ''}</div>`);
    this.put('h-grade', q ? this.nakijken(v, q) : '');
    this.put('h-music', allQuestions(v.quiz).filter(x => x.type === 'muziek').map(x => { const aan = v.music?.key === x.id, naam = v.lib[x.id]; return `<div class="nr ${aan ? 'aan' : ''} ${naam ? '' : 'leeg'}"><button class="pl" ${C({ t: 'music', a: aan ? 'stop' : 'play', qid: x.id })} ${naam ? '' : 'disabled'} aria-label="${aan ? 'Stop' : 'Speel'} ${esc(x.title)}">${aan ? '<svg viewBox="0 0 20 20"><path d="M4 4h12v12H4z"/></svg>' : '<svg viewBox="0 0 20 20"><path d="M5 3l12 7-12 7z"/></svg>'}</button><div><b>${x.id} ${esc(x.title)}</b><span>${naam ? esc(x.artist) : 'Nog geen mp3 gekoppeld'}</span>${aan ? '<i class="vg"><i id="h-vg"></i></i>' : ''}</div>${aan && v.music.dur ? `<button class="k" ${C({ t: 'music', a: 'door', qid: x.id })}>Speel door</button>` : ''}</div>`; }).join('') || '<p>Geen muziekvragen.</p>');
    this.put('h-teams', p.teams.map(t => `<div class="tm ${t.on ? '' : 'weg'}"><i style="background:${hexOf(t.color)}"></i><div><b>${esc(t.name)}</b><span>${t.on ? esc(t.members.join(', ')) : 'Telefoon niet verbonden'}${v.adjust[t.id] ? ` · correctie ${v.adjust[t.id] > 0 ? '+' : ''}${v.adjust[t.id]}` : ''}</span></div><button class="k r" ${C({ t: 'adjust', id: t.id, d: -1 })} aria-label="Punt eraf">−</button><strong>${v.scores[t.id]}</strong><button class="k r" ${C({ t: 'adjust', id: t.id, d: 1 })} aria-label="Punt erbij">+</button><div class="meer"><button class="mini" data-ui="naam" data-id="${esc(t.id)}" data-n="${esc(t.name)}">Naam</button><button class="mini" ${C({ t: 'kick', id: t.id })} data-zeker>Verwijder</button></div></div>`).join('') || '<p>Nog geen teams aangemeld.</p>');
    this.clock();
  }
  rij(v, x, r, q) { const nu = v.pub.question?.id === x.id, mist = x.type === 'muziek' && !v.lib[x.id]; return `<button class="vr ${nu ? 'nu' : ''} ${v.done[x.id] ? 'af' : ''}" ${C({ t: 'goto', r, q })} ${nu ? 'aria-current="true"' : ''}>${icon(x.theme)}<span><b>${x.id}</b> ${esc(x.type === 'muziek' ? x.title : x.heading)}</span>${mist ? '<em>mp3?</em>' : v.done[x.id] ? '<em>klaar</em>' : ''}</button>`; }
  lobby(v) {
    const m = allQuestions(v.quiz).filter(x => x.type === 'muziek'), mp3 = m.filter(x => v.lib[x.id]).length, n = allQuestions(v.quiz).length, url = joinUrl(v.pub.code), lokaal = /^(localhost|127\.)/.test(location.hostname);
    const L = (ok, t, u) => `<li class="${ok ? 'ok' : ''}"><i></i><div><b>${t}</b><span>${u}</span></div></li>`;
    return `<div class="blok lob"><div><h2>Klaar voor de start?</h2><ul class="check">${L(n > 0, `${n} vragen ingelezen`, n ? 'Pas ze aan via Vragen, mp3\'s en foto\'s.' : 'Ga naar Vragen, mp3\'s en foto\'s en kies je notitie of quizpakket.')}${L(mp3 === m.length && m.length > 0, `${mp3} van ${m.length} mp3's gekoppeld`, mp3 === m.length ? 'Test ze hiernaast bij Muziek.' : 'Voeg de mp3\'s toe via Vragen, mp3\'s en foto\'s.')}${L(v.tv, 'Tv-scherm open', v.tv ? 'Sleep het venster naar de tv en klik erop voor volledig scherm.' : 'Klik bovenaan op Tv-scherm openen.')}${L(v.up > 0, 'Verbinding met de telefoons', v.up === v.nUp ? 'Beide verbindingen werken.' : v.up ? 'Eén van de twee werkt; dat is genoeg.' : 'Geen verbinding. Controleer de wifi.')}${L(v.pub.teams.length > 1, `${v.pub.teams.length} ${v.pub.teams.length === 1 ? 'team' : 'teams'} aangemeld`, 'Laat elk team de QR-code scannen.')}</ul><button class="k" ${C({ t: 'sfx', n: 'winnaar' })}>Test het geluid</button></div><div class="qrv">${qrSvg(url)}<b>${esc(v.pub.code)}</b><span>${esc(url)}</span><button class="k" data-ui="link">Kopieer link</button>${lokaal ? '<p class="warn">Dit adres werkt alleen op deze laptop.</p>' : ''}</div></div>`;
  }
  vraag(v, q) {
    const aan = v.music?.key === q.id, naam = v.lib[q.id];
    return `<div class="blok vraagblok" data-theme="${q.theme}"><div class="kopje">${icon(q.theme)}<b>${q.id}</b><span>${esc(q.heading)} · ${THEMES[q.theme].product}</span></div><p class="tekst">${esc(q.text)}</p>${q.options ? `<ol class="opt" type="A">${q.options.map(o => `<li>${esc(o)}</li>`).join('')}</ol>` : ''}${q.type === 'muziek' ? `<div class="speel">${naam ? `<button class="grootspeel ${aan ? 'aan' : ''}" ${C({ t: 'music', a: aan ? 'stop' : 'play', qid: q.id })}>${aan ? 'Stop de muziek' : 'Speel het fragment'}</button><button class="k" ${C({ t: 'music', a: 'door', qid: q.id })}>Speel door zonder te stoppen</button>` : '<p class="warn">Nog geen mp3 gekoppeld aan deze vraag.</p>'}${q.link ? `<a href="${esc(/^https?:/.test(q.link) ? q.link : '#')}" target="_blank" rel="noopener">Link uit je notitie</a>` : ''}</div>` : ''}<div class="antw"><small>Antwoord, alleen voor jou</small>${answerText(q)}${/^.*https?:/.test(q.source || '') ? `<a href="${esc(q.source.match(/https?:\S+/)[0])}" target="_blank" rel="noopener">Bron</a>` : ''}</div></div>`;
  }
  nakijken(v, q) {
    const f = fieldsOf(q), namen = { titel: 'Titel', artiest: 'Artiest', antwoord: '', ...Object.fromEntries(f.map((k, i) => [k, `Plek ${i + 1}`]).filter(([k]) => /^p\d/.test(k))) }; let twijfel = 0;
    const rows = v.pub.teams.map(t => { const g = v.grade[t.id]; if (!g) return ''; return `<div class="ga"><i style="background:${hexOf(t.color)}"></i><div class="wie"><b>${esc(t.name)}</b><span>${waarde(q, g.value) || 'Nog geen antwoord'}</span></div><div class="kn">${f.map(k => { const x = g.fields[k], tw = g.given && !x.sure; if (tw) twijfel++; return `<button class="oord ${x.ok ? 'g' : 'f'} ${tw ? 'tw' : ''}" ${C({ t: 'mark', qid: q.id, id: t.id, field: k, ok: !x.ok })} title="Klik om te wisselen">${namen[k] ? namen[k] + ' ' : ''}${x.ok ? 'goed' : 'fout'}${tw ? '?' : ''}</button>`; }).join('')}</div></div>`; }).join('');
    return `<div class="blok"><h2>Nakijken</h2>${v.pub.only ? '<p class="hulp">Alleen de teams die gelijk staan doen mee.</p>' : ''}<p class="hulp">${twijfel ? `<b class="twijfel">${twijfel} twijfelgeval${twijfel > 1 ? 'len' : ''}.</b> Klik op goed of fout om te wisselen.` : 'Automatisch nagekeken. Klik op goed of fout om te wisselen, ook na de onthulling.'}</p>${rows || '<p>Nog geen teams.</p>'}</div>`;
  }
  settings() {
    const d = this.root.querySelector('#h-set'), s = this.v.settings, T = { open: 'Open vraag', muziek: 'Raad het nummer', keuze: 'Meerkeuze', volgorde: 'Volgorde', schatting: 'Schatting' };
    d.innerHTML = `<h2>Instellingen</h2><h3>Tijd per vraag, in seconden</h3><div class="secs">${Object.entries(T).map(([k, l]) => `<label>${l}<input type="number" min="5" max="600" data-s="sec.${k}" value="${s.seconds[k]}"></label>`).join('')}</div>
    <h3>Spel</h3><label class="vink"><input type="checkbox" data-s="hideLast" ${s.hideLast ? 'checked' : ''}><span>Stand geheim tijdens de laatste ronde</span></label><label class="vink"><input type="checkbox" data-s="joker" ${s.joker ? 'checked' : ''}><span>Joker: elk team mag één ronde dubbel laten tellen</span></label>
    <h3>Geluid</h3><label class="vink"><input type="checkbox" data-s="sfx" ${s.sfx ? 'checked' : ''}><span>Geluidseffecten</span></label><label class="sl">Effecten<input type="range" min="0" max="1" step=".05" data-s="sfxVol" value="${s.sfxVol}"></label><label class="sl">Muziek<input type="range" min="0" max="1" step=".05" data-s="musicVol" value="${s.musicVol}"></label>
    <h3>Opnieuw beginnen</h3><div class="rij"><button class="k" ${C({ t: 'reset', teams: true })} data-zeker>Scores wissen, teams houden</button><button class="k" ${C({ t: 'reset' })} data-zeker>Alles wissen, zelfde code</button><button class="k" ${C({ t: 'reset', code: true })} data-zeker>Alles wissen, nieuwe code</button></div><p class="hulp">Je vragen, mp3's en foto's blijven altijd staan.</p><div class="rij eind"><button class="k accent" data-ui="dicht">Sluiten</button></div>`; d.showModal();
  }
  clock() {
    const v = this.v; if (!v) return; const e = performance.now() - this.at, t = this.root.querySelector('#h-t'), T = v.pub.timer;
    if (t && T) { const l = Math.max(0, T.run ? T.left - e : T.left); t.textContent = hms(l); t.classList.toggle('kort', T.run && l < 10000); }
    const g = this.root.querySelector('#h-vg'); if (g && v.music) { const tot = v.music.dur || (v.music.len ? v.music.len : 180); g.style.width = Math.min(100, 100 * (v.music.pos + e / 1000) / tot) + '%'; }
  }
}
