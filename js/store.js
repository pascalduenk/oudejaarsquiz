// Opslag in de browser: kleine dingen in localStorage, mp3's en foto's in IndexedDB.
export const ls = {
  get(k, d = null) { try { const v = localStorage.getItem('oq:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('oq:' + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem('oq:' + k); } catch {} },
};
let dbp;
const db = () => (dbp ||= new Promise((ok, no) => { const r = indexedDB.open('oudejaarsquiz', 1); r.onupgradeneeded = () => r.result.createObjectStore('media', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const tx = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('media', mode), r = f(t.objectStore('media')); t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error); }); };
export const media = {
  put: m => tx('readwrite', s => s.put(m)), get: id => tx('readonly', s => s.get(id)), all: () => tx('readonly', s => s.getAll()), del: id => tx('readwrite', s => s.delete(id)),
};
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 10);

export async function photoFrom(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const maak = async (max, q) => { const s = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height); return new Promise(ok => c.toBlob(ok, 'image/jpeg', q)); };
  const full = await maak(1800, 0.85); let small = await maak(900, 0.72);
  if (small.size > 130000) small = await maak(700, 0.6);
  const m = { id: uid(), kind: 'foto', name: file.name || 'foto', type: 'image/jpeg', blob: full, small };
  await media.put(m); return m;
}
export async function audioFrom(file) { const m = { id: uid(), kind: 'audio', name: file.name, type: file.type || 'audio/mpeg', blob: file }; await media.put(m); return m; }
export const askPersist = () => navigator.storage?.persist?.().catch(() => false);
