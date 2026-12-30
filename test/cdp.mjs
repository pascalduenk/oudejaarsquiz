// Klein hulpmiddel om een eigen, tijdelijke Chrome te besturen voor tests.
import { spawn } from 'node:child_process'; import { mkdtempSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
export const slaap = ms => new Promise(r => setTimeout(r, ms));
export async function chrome() {
  const prof = mkdtempSync(join(tmpdir(), 'quiztest-')), exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
  const p = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', 'about:blank'], { stdio: 'ignore' });
  let poort; for (let i = 0; i < 100 && !poort; i++) { await slaap(100); try { poort = readFileSync(join(prof, 'DevToolsActivePort'), 'utf8').split('\n'); } catch {} }
  const ws = new WebSocket(`ws://127.0.0.1:${poort[0]}${poort[1].trim()}`); await new Promise(r => { ws.onopen = r; }); let id = 0; const wacht = new Map(), sess = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = wacht.get(m.id); wacht.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); } else sess.get(m.sessionId)?.(m); };
  const stuur = (method, params = {}, sessionId) => new Promise((ok, no) => { wacht.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  return {
    context: async () => (await stuur('Target.createBrowserContext')).browserContextId,
    async page(ctx, url, w, h, mobiel) {
      const { targetId } = await stuur('Target.createTarget', { url: 'about:blank', browserContextId: ctx, width: w, height: h, newWindow: true }), { sessionId } = await stuur('Target.attachToTarget', { targetId, flatten: true }), fouten = [], S = (m, p) => stuur(m, p, sessionId);
      sess.set(sessionId, m => { if (m.method === 'Runtime.exceptionThrown') fouten.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') fouten.push(m.params.args.map(a => a.value || a.description).join(' ')); });
      await S('Runtime.enable'); await S('Page.enable'); await S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!mobiel }); if (mobiel) await S('Emulation.setTouchEmulationEnabled', { enabled: true }); await S('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__ws=[];window.WebSocket=class extends WebSocket{constructor(...a){super(...a);window.__ws.push(this)}}' }); await S('Page.navigate', { url });
      const js = async expr => { const r = await S('Runtime.evaluate', { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'js-fout'); return r.result.value; };
      return { fouten, js, S, front: () => stuur('Target.activateTarget', { targetId }), foto: async f => writeFileSync(f, Buffer.from((await S('Page.captureScreenshot', { format: 'jpeg', quality: 82 })).data, 'base64')), tot: async (expr, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(`return !!(${expr})`).catch(() => false)) return Date.now() - t; await slaap(60); } throw new Error('duurde te lang: ' + expr); } };
    },
    async stop() { try { await stuur('Browser.close'); } catch {} await slaap(600); try { rmSync(prof, { recursive: true, force: true }); } catch {} },
  };
}
