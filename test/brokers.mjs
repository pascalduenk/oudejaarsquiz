// Meet bereikbaarheid, vertraging en berichtgrootte van openbare MQTT-brokers.
import { MiniMqtt } from '../js/mqtt.js';
const urls = ['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://test.mosquitto.org:8081/mqtt','wss://mqtt.eclipseprojects.io:443/mqtt'];
await Promise.all(urls.map(url => new Promise(async done => {
  const t0 = Date.now(), topic = 'nyq-test/' + Math.random().toString(36).slice(2); let conn = 0; const got = {};
  const c = new MiniMqtt(url, { onStatus: ok => { if (ok && !conn) conn = Date.now() - t0; }, onMessage: (t, p) => { got[p.length] = got[p.length] || []; got[p.length].push(Date.now()); } });
  c.subscribe(topic);
  while (!conn && Date.now() - t0 < 9000) await new Promise(r => setTimeout(r, 50));
  if (!conn) { console.log(url, 'GEEN VERBINDING'); c.close(); return done(); }
  await new Promise(r => setTimeout(r, 600));
  const lat = [];
  for (let i = 0; i < 20; i++) { const s = Date.now(); c.publish(topic, new Uint8Array(200 + i)); let n = 0; while (!got[200 + i] && n++ < 200) await new Promise(r => setTimeout(r, 5)); lat.push(got[200 + i] ? got[200 + i][0] - s : null); }
  const big = {};
  for (const size of [30000, 120000, 250000]) { const s = Date.now(); c.publish(topic, new Uint8Array(size)); let n = 0; while (!got[size] && n++ < 100) await new Promise(r => setTimeout(r, 50)); big[size] = got[size] ? got[size][0] - s : 'WEG'; }
  const ok = lat.filter(x => x !== null).sort((a, b) => a - b);
  console.log(url, `verbonden ${conn}ms`, `ontvangen ${ok.length}/20`, `mediaan ${ok[ok.length >> 1]}ms max ${ok.at(-1)}ms`, 'groot', JSON.stringify(big));
  c.close(); done();
})));
process.exit(0);
