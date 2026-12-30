// Het hart van de quiz: draait in het quizmasterscherm op de laptop en bewaart alles lokaal.
import { Hub, roomKeys, qmKeys, b64 } from './net.js';
import { ls, media } from './store.js';
import { Sound } from './audio.js';
import { newGame, newCode, apply, publicView, hostView, current, timeLeft, PLAYER_CMDS } from './engine.js';
import { allQuestions } from './parse.js';
import { untilMidnight } from './art.js';

export class Host {
  constructor(master, onView) {
    this.master = master; this.onView = onView; this.quiz = ls.get('quiz') || { title: 'Oudejaarsquiz', rounds: [], reserve: [] };
    this.S = ls.get('spel') || newGame(newCode()); this.S.settings = { ...newGame('').settings, ...this.S.settings };
    this.snd = new Sound(); this.snd.volumes(this.S.settings); this.seen = {}; this.tv = 0; this.remote = 0; this.lib = {}; this.rev = 0; this.sentMedia = {}; this.lastSec = null; this.warn = '';
    this.hub = new Hub({ onStatus: () => this.changed() }); this.save(); this.loadLib(); this.open();
    // Een worker tikt door, ook als dit tabblad achter het tv-scherm zit.
    this.w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' }))); let i = 0; this.w.onmessage = () => this.tick(i++);
  }
  async open() {
    this.room?.close(); this.qm?.close(); const c = this.S.code;
    this.room = this.hub.open(await roomKeys(c), (k, d, f) => this.fromRoom(k, d, f), () => this.publish());
    this.qm = this.hub.open(await qmKeys(this.master, c), (k, d) => this.fromRemote(k, d)); this.changed();
  }
  save() { if (!ls.set('spel', this.S)) this.warn = 'Opslaan lukt niet: de browseropslag is vol.'; }
  saveQuiz() { ls.set('quiz', this.quiz); this.loadLib(); this.changed(); }
  async loadLib() {
    for (const q of allQuestions(this.quiz)) if (q.type === 'muziek') {
      const id = q.media.audio, had = this.lib[q.id]; if (had?.id === (id || null) && had) continue;
      const m = id ? await media.get(id).catch(() => null) : null; if (m) this.snd.load(m.id, m.blob).el.currentTime = q.media.start || 0;
      this.lib[q.id] = { id: m ? m.id : null, rec: m || null }; this.changed();
    }
  }
  online() { const n = Date.now(), o = {}; for (const id of this.S.order) o[id] = n - (this.seen[id] || 0) < 20000; return o; }
  changed() { if (this.pend) return; this.pend = true; queueMicrotask(() => { this.pend = false; this.publish(); }); }
  publish() {
    const now = Date.now(), on = this.online(); this.rev = Math.max(now, this.rev + 1);
    const v = hostView(this.S, this.quiz, now, on); v.pub.rev = this.rev; v.pub.music = !!this.snd.now;
    this.pub = v.pub; this.room?.send('state', v.pub);
    Object.assign(v, { music: this.snd.status(), lib: Object.fromEntries(Object.entries(this.lib).map(([k, m]) => [k, m.rec ? m.rec.name : null])), tv: now - this.tv < 9000, remote: now - this.remote < 20000, up: this.hub.up(), nUp: this.hub.mq.length, warn: this.warn, rev: this.rev });
    this.view = v; this.beat = now; this.onView(v); if (now - this.remote < 25000) this.qm?.send('view', v);
  }
  fromRoom(k, d, f) {
    if (k === 'hello') { const was = this.seen[d.id]; this.seen[d.id] = Date.now(); if (!was || Date.now() - was > 15000) this.changed(); else if (Date.now() - this.beat > 1000) this.publish(); }
    else if (k === 'tv') { const nieuw = Date.now() - this.tv > 9000; this.tv = Date.now(); if (nieuw) this.changed(); }
    else if (k === 'needmedia') this.sendMedia(d.id);
    else if (PLAYER_CMDS.has(k)) { this.seen[d.id] = Date.now(); this.dispatch({ ...d, t: k }); }
  }
  fromRemote(k, d) {
    const was = this.remote; this.remote = Date.now();
    if (k === 'hello') { if (Date.now() - was > 20000 || Date.now() - this.beat > 1000) this.publish(); }
    else if (k === 'cmd') { if (!this.S.seenCmds.includes(d.cid)) { this.S.seenCmds.push(d.cid); this.S.seenCmds = this.S.seenCmds.slice(-60); this.dispatch(d.c); } this.changed(); }
  }
  async sendMedia(id) {
    if (!id || (this.pub?.question?.photo !== id && this.pub?.reveal?.photo !== id) || Date.now() - (this.sentMedia[id] || 0) < 900) return;
    this.sentMedia[id] = Date.now(); const m = await media.get(id); if (m) this.room.send('media', { id, t: m.type, b: b64(new Uint8Array(await (m.small || m.blob).arrayBuffer())) });
  }
  dispatch(c) {
    const now = Date.now(); this.snd.unlock();
    if (c.t === 'music') return this.music(c);
    if (c.t === 'sfx') { this.snd.play1(c.n); return; }
    if (c.t === 'reset') { const o = this.S, s = newGame(c.code ? newCode() : o.code); s.settings = o.settings; if (c.teams) { s.order = o.order; s.teams = Object.fromEntries(o.order.map(id => [id, { ...o.teams[id], joker: null, adjust: 0 }])); } this.S = s; this.snd.stop(0.3); this.snd.fuse(false); this.fuse = false; if (c.code) this.open(); this.save(); this.changed(); return; }
    const voor = current(this.S, this.quiz)?.id, ev = apply(this.S, this.quiz, c, now); this.after(ev, voor); this.save(); this.changed();
  }
  after(ev, voor) {
    const S = this.S, q = current(S, this.quiz), P = n => this.snd.play1(n);
    if (q?.id !== voor) this.snd.now && this.snd.stop(1.2);
    for (const e of ev) {
      if (['join', 'in', 'allin', 'joker', 'timeup'].includes(e.e)) P(e.e);
      if (e.e === 'phase' && !e.back) {
        if (e.to === 'ronde') P('ronde'); else if (e.to === 'vraag' && !e.fuse && q?.id !== voor) P('vraag'); else if (e.to === 'antwoord') P('antwoord'); else if (e.to === 'stand') P('stand');
        else if (e.to === 'finale') { const n = this.finaleN(); P(S.step === 0 ? 'drum' : S.step < n ? 'plek' : 'winnaar'); }
        if (e.to === 'vraag') this.sendMedia2(q?.media.photo); if (e.to === 'antwoord') this.sendMedia2(q?.media.answerPhoto);
      }
    }
    const f = S.phase === 'vraag' && !!S.timer?.endsAt && q.type !== 'muziek'; if (f !== this.fuse) { this.fuse = f; this.snd.fuse(f); }
    if ('settings' in S) this.snd.volumes(S.settings);
  }
  finaleN() { return publicView(this.S, this.quiz, Date.now()).finale?.n || 0; }
  sendMedia2(id) { if (id) setTimeout(() => this.sendMedia(id), 60); }
  async music(c) {
    const q = allQuestions(this.quiz).find(x => x.id === c.qid), m = this.lib[c.qid]?.rec;
    if (c.a === 'stop' || !q || !m) { this.snd.stop(0.6); this.changed(); return; }
    try {
      const st = this.snd.status(), door = c.a === 'door';
      await this.snd.play(m.id, m.blob, { start: q.media.start || 0, dur: door ? 0 : q.media.duration, key: q.id, from: door && st?.key === q.id ? st.at : undefined }); this.warn = '';
    } catch (e) { this.warn = e.name === 'NotAllowedError' ? 'De browser blokkeert geluid. Klik één keer in het quizmasterscherm op de laptop en probeer opnieuw.' : `Dit bestand kan niet worden afgespeeld: ${m.name}`; }
    this.changed();
  }
  tick(i) {
    const now = Date.now(), S = this.S;
    if (this.snd.now) { if (this.snd.tick()) this.changed(); else this.room?.local('fft', this.snd.levels()); }
    if (i % 2) return;
    const voor = current(S, this.quiz)?.id, ev = apply(S, this.quiz, { t: 'tick' }, now); if (ev.length) { this.after(ev, voor); this.save(); this.changed(); }
    let sec = null; if (S.phase === 'vraag' && S.timer?.endsAt) { sec = Math.ceil(timeLeft(S, now) / 1000); if (sec > 5) sec = null; }
    if (S.overlay === 'aftellen') { const u = untilMidnight(); const s = Math.ceil(u.ms / 1000); if (s <= 0 && this.lastSec === 1) this.snd.play1('winnaar'); sec = s <= 10 ? Math.max(0, s) : null; }
    if (sec !== this.lastSec) { this.lastSec = sec; if (sec) this.snd.play1('tick'); }
    if (now - (this.beat || 0) > (this.snd.now ? 1000 : 2500)) this.publish();
  }
}
