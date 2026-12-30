// Kleine MQTT 3.1.1-client over WebSocket (alleen QoS 0). Bewust zonder externe bibliotheek.
const enc = new TextEncoder();
const dec = new TextDecoder();

function str(s) {
  const b = enc.encode(s);
  return [b.length >> 8, b.length & 255, ...b];
}
function packet(type, body) {
  const len = [];
  let n = body.length;
  do { let b = n % 128; n = Math.floor(n / 128); if (n > 0) b |= 128; len.push(b); } while (n > 0);
  const out = new Uint8Array(1 + len.length + body.length);
  out[0] = type; out.set(len, 1); out.set(body, 1 + len.length);
  return out;
}

export class MiniMqtt {
  constructor(url, { onMessage, onStatus }) {
    this.url = url; this.onMessage = onMessage; this.onStatus = onStatus || (() => {});
    this.topics = new Set(); this.ready = false; this.closed = false; this.retry = 0;
    this.buf = new Uint8Array(0);
    this.connect();
  }
  connect() {
    if (this.closed) return;
    clearTimeout(this.retryT);
    let ws;
    try { ws = new WebSocket(this.url, 'mqtt'); } catch { return this.again(); }
    this.ws = ws; ws.binaryType = 'arraybuffer'; this.buf = new Uint8Array(0);
    this.openT = setTimeout(() => { if (!this.ready && this.ws === ws) this.drop(ws); }, 9000);
    ws.onopen = () => {
      const id = 'q' + Math.random().toString(36).slice(2, 14);
      ws.send(packet(0x10, Uint8Array.from([...str('MQTT'), 4, 2, 0, 40, ...str(id)])));
    };
    ws.onmessage = (e) => { if (this.ws === ws) { this.last = Date.now(); this.feed(new Uint8Array(e.data)); } };
    ws.onclose = () => { if (this.ws === ws) this.drop(ws); };
    ws.onerror = () => {};
  }
  drop(ws) {
    if (this.ws !== ws) return;
    clearTimeout(this.openT); clearInterval(this.pingT);
    this.ws = null; try { ws.close(); } catch {}
    if (this.ready) { this.ready = false; this.onStatus(false); }
    this.again();
  }
  again() {
    if (this.closed) return;
    clearTimeout(this.retryT);
    this.retryT = setTimeout(() => this.connect(), Math.min(8000, 500 * 2 ** this.retry++));
  }
  // Na schermvergrendeling: controleer meteen of de verbinding nog leeft.
  poke() {
    if (this.closed) return;
    this.retry = 0;
    if (!this.ws) return this.connect();
    if (this.ready) {
      const t = Date.now(), ws = this.ws;
      this.raw(packet(0xc0, new Uint8Array(0)));
      setTimeout(() => { if (this.ws === ws && !(this.last >= t)) this.drop(ws); }, 2500);
    }
  }
  raw(p) { try { if (this.ws && this.ws.readyState === 1) { this.ws.send(p); return true; } } catch {} return false; }
  feed(chunk) {
    const b = new Uint8Array(this.buf.length + chunk.length);
    b.set(this.buf); b.set(chunk, this.buf.length); this.buf = b;
    for (;;) {
      if (this.buf.length < 2) return;
      let mul = 1, len = 0, i = 1, byte;
      do {
        if (i >= this.buf.length) return;
        byte = this.buf[i++]; len += (byte & 127) * mul; mul *= 128;
      } while (byte & 128);
      if (this.buf.length < i + len) return;
      const head = this.buf[0], body = this.buf.slice(i, i + len);
      this.buf = this.buf.slice(i + len);
      this.handle(head, body);
    }
  }
  handle(head, body) {
    const type = head >> 4;
    if (type === 2) {
      if (body[1] !== 0) return this.drop(this.ws);
      clearTimeout(this.openT); this.ready = true; this.retry = 0;
      for (const t of this.topics) this.sendSub(t);
      clearInterval(this.pingT);
      this.pingT = setInterval(() => {
        if (Date.now() - this.last > 45000) return this.drop(this.ws);
        this.raw(packet(0xc0, new Uint8Array(0)));
      }, 15000);
      this.onStatus(true);
    } else if (type === 3) {
      const tl = (body[0] << 8) | body[1];
      const topic = dec.decode(body.subarray(2, 2 + tl));
      const off = 2 + tl + ((head & 6) ? 2 : 0);
      this.onMessage(topic, body.subarray(off));
    }
  }
  sendSub(topic) {
    this.sid = ((this.sid || 0) % 65000) + 1;
    this.raw(packet(0x82, Uint8Array.from([this.sid >> 8, this.sid & 255, ...str(topic), 0])));
  }
  subscribe(topic) { this.topics.add(topic); if (this.ready) this.sendSub(topic); }
  publish(topic, payload) {
    if (!this.ready) return false;
    const t = str(topic), body = new Uint8Array(t.length + payload.length);
    body.set(t); body.set(payload, t.length);
    return this.raw(packet(0x30, body));
  }
  close() { this.closed = true; clearTimeout(this.retryT); clearInterval(this.pingT); clearTimeout(this.openT); const w = this.ws; this.ws = null; try { w && w.close(); } catch {} }
}
