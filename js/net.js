// Versleutelde groepsverbinding via openbare MQTT-brokers, plus een directe lijn tussen tabbladen op dezelfde laptop.
import { MiniMqtt } from './mqtt.js';
export const BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
const enc = new TextEncoder(), dec = new TextDecoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

async function pbkdf2(secret, salt, iterations, bits = 384) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations }, k, bits));
}
const split = async b => ({ topic: 'oq26/' + hex(b.slice(0, 12)), key: await crypto.subtle.importKey('raw', b.slice(16, 48), 'AES-GCM', false, ['encrypt', 'decrypt']) });
export const roomKeys = async code => split(await pbkdf2(code, 'oudejaarsquiz-kamer', 60000));
export const masterFrom = async password => hex(await pbkdf2(password, 'oudejaarsquiz-quizmaster', 250000, 256));
export const qmKeys = async (master, code) => split(await pbkdf2(master, 'qm:' + code, 1000));

export const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export class Hub {
  constructor({ onStatus = () => {}, brokers = BROKERS } = {}) {
    this.id = Math.random().toString(36).slice(2, 10); this.channels = new Map(); this.seen = new Set(); this.onStatus = onStatus;
    this.mq = brokers.map(u => new MiniMqtt(u, { onMessage: (t, p) => this.receive(t, p), onStatus: () => { for (const c of this.channels.values()) c.onUp?.(); this.onStatus(this.up()); } }));
  }
  up() { return this.mq.filter(m => m.ready).length; }
  poke() { this.mq.forEach(m => m.poke()); }
  async receive(topic, bytes) {
    const ch = this.channels.get(topic); if (!ch || bytes.length < 30) return;
    const iv = bytes.slice(0, 12), tag = hex(iv);
    if (this.seen.has(tag)) return;
    this.seen.add(tag); if (this.seen.size > 1500) this.seen = new Set([...this.seen].slice(-700));
    try {
      const m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, ch.key, bytes.slice(12))));
      if (m.f !== this.id) ch.onMsg(m.k, m.d, m.f);
    } catch { /* niet voor ons bedoeld */ }
  }
  open({ topic, key }, onMsg, onUp) {
    const ch = { topic, key, onMsg, onUp };
    this.channels.set(topic, ch); this.mq.forEach(m => m.subscribe(topic));
    if (typeof BroadcastChannel !== 'undefined') { ch.bc = new BroadcastChannel(topic); ch.bc.onmessage = e => (e.data?.raw ? ch.onMsg(e.data.raw, e.data.d, 'lokaal') : this.receive(topic, new Uint8Array(e.data))); }
    ch.send = async (k, d) => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify({ f: this.id, k, d }))));
      const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
      this.seen.add(hex(iv));
      ch.bc?.postMessage(out.buffer.slice(0));
      return this.mq.map(m => m.publish(topic, out)).some(Boolean);
    };
    ch.local = (k, d) => ch.bc?.postMessage({ raw: k, d }); // alleen deze browser, voor de muziekbalken
    ch.close = () => { ch.bc?.close(); ch.bc = null; this.channels.delete(topic); };
    return ch;
  }
}
