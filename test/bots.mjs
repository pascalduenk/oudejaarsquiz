// Testteams die via de echte verbinding meespelen: node test/bots.mjs CODE [seconden] [antwoorden.json]
import { readFileSync } from 'node:fs'; import { Hub, roomKeys } from '../js/net.js';
const [code, dur = '60', pad] = process.argv.slice(2), goed = pad ? JSON.parse(readFileSync(pad, 'utf8')) : {};
const T = [['De Vuurvreters', 'rood', 'pioen', 0.9], ['Team Oliebol', 'geel', 'ring', 0.7], ['Knalpot', 'blauw', 'hart', 0.55], ['De Late Uurtjes van 2026', 'paars', 'palm', 0.35]], L = ['Alex', 'Robin', 'Sam', 'Kim'];
const keys = await roomKeys(code), stats = { ack: [], fout: 0 };
T.forEach(([name, color, effect, skill], i) => {
  const hub = new Hub(), id = 'bot' + i; let st, laatst = '', wacht = null, t0 = 0, n = Date.now() % 1e9;
  const ch = hub.open(keys, (k, d) => {
    if (k !== 'state' || (st && d.rev <= st.rev)) return; st = d; if (!d.teams.some(t => t.id === id)) return ch.send('join', { id, name, color, effect, members: L });
    if (wacht) { const a = d.ack?.[id]; if (a && a[1] >= wacht.n) { stats.ack.push(Date.now() - t0); wacht = null; } }
    const q = d.question; if (d.phase === 'vraag' && q.id !== laatst) { laatst = q.id; setTimeout(() => { const raak = Math.random() < skill, g = goed[q.id]; let v; if (q.type === 'keuze') v = raak && g !== undefined ? g : Math.floor(Math.random() * q.options.length); else if (q.type === 'volgorde') v = raak && g ? g : g ? [g[0], ...g.slice(1).reverse()] : q.options.map((_, j) => j).reverse(); else if (q.type === 'schatting') v = g ? +(g * (1 + (Math.random() - 0.5) * (1.4 - skill))).toFixed(q.unit.dec ? 2 : 0) : 100 + i; else if (q.type === 'muziek') v = raak && g ? g : { titel: g && Math.random() < 0.5 ? g.titel : 'Geen idee', artiest: 'De Toppers' }; else v = raak && g ? g : ['Weten we niet', 'Iets met vuurwerk', 'Oliebollen'][i % 3]; wacht = { id, qid: q.id, value: v, n: ++n, dev: id }; t0 = Date.now(); ch.send('answer', wacht); }, 200 + i * 350); }
  }, () => ch.send('hello', { id }));
  setInterval(() => { ch.send('hello', { id }); }, 5000); setInterval(() => { if (wacht) { stats.fout++; ch.send('answer', wacht); } }, 1300); setTimeout(() => ch.send('hello', { id }), 300);
});
setTimeout(() => { const a = stats.ack.sort((x, y) => x - y); console.log(`antwoorden bevestigd: ${a.length}, mediaan ${a[a.length >> 1]} ms, max ${a.at(-1)} ms, herhaald: ${stats.fout}`); process.exit(0); }, +dur * 1000);
