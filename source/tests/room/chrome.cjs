/* Sterowanie Chrome lub Edge bez okna i bez dodatkowych bibliotek (protokół DevTools). */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process'), J = JSON.stringify, wait = ms => new Promise(r => setTimeout(r, ms));
const EXE = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(x => x && fs.existsSync(x));
module.exports = async function chrome() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokoj-')), ch = spawn(EXE, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', '--lang=pl', '--disable-popup-blocking', 'about:blank'], { stdio: 'ignore' });
  const pf = path.join(dir, 'DevToolsActivePort'); for (let i = 0; !fs.existsSync(pf) && i < 150; i++) await wait(100); await wait(150);
  const [port, p2] = fs.readFileSync(pf, 'utf8').split('\n'), ws = new WebSocket(`ws://127.0.0.1:${port}${p2}`); await new Promise(r => { ws.onopen = r; });
  let id = 0; const W = new Map(), errors = [], requests = [], on = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = W.get(m.id); W.delete(m.id); if (w) m.error ? w[1](new Error(m.error.message)) : w[0](m.result); return; } if (m.method === 'Runtime.exceptionThrown') errors.push(J(m.params.exceptionDetails.exception || m.params.exceptionDetails).slice(0, 500)); if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url.slice(0, 120)); on.forEach(f => f(m)); };
  const cdp = (method, params = {}, sessionId) => new Promise((a, b) => { const n = ++id, t = setTimeout(() => { W.delete(n); b(new Error('przeglądarka nie odpowiada: ' + method)); }, 25000); W.set(n, [x => { clearTimeout(t); a(x); }, x => { clearTimeout(t); b(x); }]); ws.send(J({ id: n, method, params, sessionId })); });
  const attach = async targetId => {
    const { sessionId: s } = await cdp('Target.attachToTarget', { targetId, flatten: true }); for (const d of ['Runtime', 'Page', 'Network']) await cdp(d + '.enable', {}, s);
    const ev = async x => { const r = await cdp('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true, userGesture: true }, s); if (r.exceptionDetails) throw new Error(x.slice(0, 160) + ' → ' + J(r.exceptionDetails.exception || r.exceptionDetails).slice(0, 400)); return r.result.value; };
    const until = async (x, ms = 12000) => { const t = Date.now(); while (!(await ev(`!!(${x})`).catch(() => false))) { if (Date.now() - t > ms) throw new Error('nie doczekano: ' + x); await wait(40); } };
    const size = (w, h) => cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 }, s);
    const shot = async name => { if (!process.env.SHOTS) return; const r = await cdp('Page.captureScreenshot', { format: 'png' }, s); fs.writeFileSync(path.join(process.env.SHOTS, name + '.png'), Buffer.from(r.data, 'base64')); };
    const key = async k => { const K = { Tab: 9, Enter: 13, Escape: 27 }, o = { key: k, code: K[k] ? k : 'Key' + k.toUpperCase(), windowsVirtualKeyCode: K[k] || k.toUpperCase().charCodeAt(0) }; await cdp('Input.dispatchKeyEvent', Object.assign({ type: 'keyDown', text: k === 'Enter' ? '\r' : k === 'Tab' ? undefined : k }, o), s); await cdp('Input.dispatchKeyEvent', Object.assign({ type: 'keyUp' }, o), s); };
    const type = async t => { for (const c of String(t)) await key(c); };
    const click = q => ev(`(()=>{const b=document.querySelector(${J(q)});if(!b)throw new Error('brak '+${J(q)});b.click()})()`);
    return { s, ev, until, size, shot, key, type, click, reload: async () => { await ev('window.__old=1'); await cdp('Page.reload', {}, s); await until('!window.__old&&document.querySelector("#root>.app")'); }, go: async u => { await cdp('Page.navigate', { url: u }, s); await until('document.querySelector("#root>.app")'); } };
  };
  const tab = async (url, w = 1280, h = 720) => { const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' }), t = await attach(targetId); await t.size(w, h); await t.go(url); return t; };
  const pupil = async (url, w = 375, h = 740) => { const { browserContextId } = await cdp('Target.createBrowserContext'), { targetId } = await cdp('Target.createTarget', { url: 'about:blank', browserContextId }), t = await attach(targetId); await t.size(w, h); await t.go(url); return t; };
  const popup = async part => { for (let i = 0; i < 100; i++) { const t = (await cdp('Target.getTargets')).targetInfos.find(x => x.type === 'page' && x.url.includes(part)); if (t) return attach(t.targetId); await wait(50); } throw new Error('brak okna ' + part); };
  return { cdp, tab, pupil, popup, errors, requests, wait, close: async () => { ch.kill(); await wait(500); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* Windows zwalnia pliki z opóźnieniem */ } } };
};
