// Inloggen, en daarna: laptop (hart van de quiz) of telefoon (afstandsbediening).
import { Host } from './host-core.js';
import { HostUI } from './host-ui.js';
import { Editor } from './editor.js';
import { Hub, masterFrom, qmKeys } from './net.js';
import { ls, askPersist } from './store.js';
import { esc, icon } from './art.js';
const $ = s => document.querySelector(s), live = $('#live'), edit = $('#edit'), login = $('#login');
const check = async m => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('controle' + m)))].map(x => x.toString(16).padStart(2, '0')).join('');
const ses = { get: () => { try { return JSON.parse(sessionStorage.getItem('oq:qm')); } catch { return null; } }, set: v => sessionStorage.setItem('oq:qm', JSON.stringify(v)), del: () => sessionStorage.removeItem('oq:qm') };
const kop = '<h1>Quizmaster</h1>', logout = () => { ses.del(); location.reload(); };

async function start() {
  const s = ses.get(); if (s?.remote) return alsRemote(s.master, s.code); if (s && ls.get('qm') === await check(s.master)) return alsLaptop(s.master);
  if (ls.get('qm')) return inlog(); keuze();
}
function keuze() {
  login.innerHTML = `${kop}<p>Waar log je op in?</p><div class="keus"><button class="blok" id="l1">${icon('record')}<b>Deze laptop leidt de quiz</b><span>Hier staan de vragen, de muziek en het tv-scherm.</span></button><button class="blok" id="l2">${icon('gebeurtenis')}<b>Afstandsbediening</b><span>Bedien de quiz vanaf je telefoon, terwijl de laptop aan de tv hangt.</span></button></div>`;
  $('#l1').onclick = nieuw; $('#l2').onclick = () => remoteForm();
}
function vorm(html, cb) { login.innerHTML = `${kop}<form class="blok">${html}<p class="warn" id="lf" hidden></p></form>`; const f = login.querySelector('form'), fout = t => { $('#lf').hidden = !t; $('#lf').textContent = t; }; f.querySelector('input')?.focus(); f.onsubmit = async e => { e.preventDefault(); const b = f.querySelector('button[type=submit]'); b.disabled = true; fout(''); await cb(f, fout); b.disabled = false; }; }
function nieuw() {
  vorm(`<h2>Kies een wachtwoord</h2><p>Hiermee log je in als quizmaster, ook op je telefoon. Kies minstens 6 tekens en gebruik geen wachtwoord dat je ergens anders hebt.</p><label>Wachtwoord<input type="password" id="p1" autocomplete="new-password" minlength="6" required></label><label>Nog een keer<input type="password" id="p2" autocomplete="new-password" required></label><button type="submit" class="k accent">Begin als quizmaster</button>`, async (f, fout) => {
    if ($('#p1').value !== $('#p2').value) return fout('De wachtwoorden zijn niet gelijk.'); const m = await masterFrom($('#p1').value); ls.set('qm', await check(m)); ses.set({ master: m }); alsLaptop(m); });
}
function inlog() {
  vorm(`<h2>Log in</h2><label>Wachtwoord<input type="password" id="p1" autocomplete="current-password" required></label><button type="submit" class="k accent">Inloggen</button><button type="button" class="mini" id="kw">Wachtwoord vergeten</button>`, async (f, fout) => { const m = await masterFrom($('#p1').value); if (ls.get('qm') !== await check(m)) return fout('Dat wachtwoord klopt niet.'); ses.set({ master: m }); alsLaptop(m); });
  $('#kw').onclick = () => { vorm(`<h2>Nieuw wachtwoord</h2><p>Je vragen, mp3's en de stand op deze laptop blijven staan.</p><button type="submit" class="k accent">Kies een nieuw wachtwoord</button>`, async () => { ls.del('qm'); nieuw(); }); };
}
function remoteForm(err = '') {
  vorm(`<h2>Afstandsbediening</h2><label>Quizcode<input type="text" id="rc" maxlength="6" autocapitalize="characters" autocomplete="off" required value="${esc(ls.get('rcode') || '')}"></label><label>Wachtwoord van de quizmaster<input type="password" id="p1" autocomplete="current-password" required></label><button type="submit" class="k accent">Verbind</button>`, async () => { const c = $('#rc').value.toUpperCase().replace(/[^A-Z0-9]/g, ''), m = await masterFrom($('#p1').value); ls.set('rcode', c); await alsRemote(m, c); });
  if (err) { $('#lf').hidden = false; $('#lf').textContent = err; }
}
async function alsRemote(master, code) {
  const hub = new Hub(); let ui = null, last = 0, wacht = [];
  const ch = hub.open(await qmKeys(master, code), (k, v) => { if (k !== 'view' || v.rev <= last) return; last = v.rev; at = Date.now(); wacht = wacht.filter(w => !v.acks.includes(w.cid)); if (!ui) { ses.set({ master, code, remote: true }); login.hidden = true; live.hidden = false; ui = new HostUI(live, { remote: true, send, onLogout: logout }); wake(); } ui.update(v); }, () => ch?.send('hello', {}));
  let at = 0, dood = false; const send = c => { const w = { cid: hub.id + Math.random().toString(36).slice(2, 8), c, n: 0 }; wacht.push(w); ch.send('cmd', w); };
  const iv = [setInterval(() => { wacht = wacht.filter(w => w.n++ < 8); wacht.forEach(w => ch.send('cmd', w)); }, 900), setInterval(() => ch.send('hello', {}), 5000)]; ch.send('hello', {});
  setInterval(() => { const weg = ui && Date.now() - at > 9000; $('#weg').hidden = !weg; if (weg) hub.poke(); }, 2000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !dood) { hub.poke(); ch.send('hello', {}); wake(); } });
  const t0 = Date.now(); while (!ui && Date.now() - t0 < 9000) await new Promise(r => setTimeout(r, 200));
  if (!ui && !ses.get()?.remote) { iv.forEach(clearInterval); dood = true; ch.close(); hub.mq.forEach(m => m.close()); remoteForm('Geen verbinding. Klopt de code en het wachtwoord, en staat het quizmasterscherm open op de laptop?'); } else if (!ui) { login.innerHTML = `${kop}<div class="blok"><h2>Laptop zoeken…</h2><p>Zet het quizmasterscherm op de laptop aan. Ik blijf zoeken.</p><button class="k" id="lo">Uitloggen</button></div>`; $('#lo').onclick = logout; }
}
const wake = () => navigator.wakeLock?.request('screen').catch(() => {});
async function alsLaptop(master) {
  const vrij = await new Promise(ok => { navigator.locks ? navigator.locks.request('oq-quizmaster', { ifAvailable: true }, l => { ok(!!l); return l ? new Promise(() => {}) : null; }) : ok(true); });
  if (!vrij) { login.innerHTML = `${kop}<div class="blok"><h2>De quiz draait al in een ander tabblad</h2><p>Ga naar dat tabblad, of sluit het en probeer opnieuw.</p><button class="k accent" id="op">Opnieuw proberen</button></div>`; $('#op').onclick = () => location.reload(); return; }
  askPersist(); login.hidden = true; live.hidden = false; let ui, ed;
  const host = window.host = new Host(master, v => ui?.update(v));
  const sluit = () => { edit.hidden = true; live.hidden = false; edit.innerHTML = ''; ed = null; host.changed(); }, open = () => { live.hidden = true; edit.hidden = false; ed = new Editor(edit, host, sluit); };
  ui = new HostUI(live, { remote: false, send: c => host.dispatch(c), unlock: () => host.snd.unlock(), onLogout: logout, onEdit: open, onTv: () => { const w = window.open('tv.html#' + host.S.code, 'oq-tv', 'popup,width=1280,height=720'); if (!w) alert('De browser blokkeert het venster. Sta pop-ups toe voor deze site.'); } });
  addEventListener('beforeunload', e => { if (host.S.phase !== 'lobby' && host.S.phase !== 'finale') e.preventDefault(); });
  document.addEventListener('dragover', e => e.preventDefault()); document.addEventListener('drop', e => { e.preventDefault(); if (edit.hidden && e.dataTransfer.files.length) { open(); ed.files([...e.dataTransfer.files]); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); }); wake(); host.changed(); if (!host.quiz.rounds.length) open();
}
start();
