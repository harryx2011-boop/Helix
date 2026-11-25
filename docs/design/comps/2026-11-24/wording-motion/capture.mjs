import { spawn } from 'node:child_process';
import fs from 'node:fs';

const BASE = process.env.BASE ?? 'http://localhost:3461';
const OUT = process.env.OUT ?? '/home/user/work/helix/.frames/out-w5';
const M = {};
const PORT = 9333;
fs.mkdirSync(OUT, { recursive: true });

const chrome = spawn('google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=/tmp/helix-w3-frames-profile', '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function wsUrl() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error('chrome did not start');
}

const ws = new WebSocket(await wsUrl());
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
const waiters = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? rej(new Error(m.error.message)) : res(m.result);
  } else if (m.method) {
    for (const w of [...waiters]) if (w.method === m.method) { waiters.splice(waiters.indexOf(w), 1); w.res(m.params); }
  }
};
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const waitEvent = (method) => new Promise((res) => waiters.push({ method, res }));
const js = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'eval failed');
  return r.result.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Animation.enable');

const CLIP = `(() => {
  const hideDevBadge = () => { const st = document.createElement('style'); st.textContent = 'nextjs-portal{display:none!important}'; document.documentElement.appendChild(st); };
  document.addEventListener('DOMContentLoaded', hideDevBadge);
  window.__usage = 'ok';
  window.__hold = false;
  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (!url.includes('/v1/usage')) return realFetch(input, init);
    return new Promise((resolve, reject) => {
      const settle = () => {
        if (window.__usage === 'offline') reject(new TypeError('Failed to fetch'));
        else resolve(new Response('{}', { status: window.__usage === 'rejected' ? 401 : 200 }));
      };
      if (window.__hold) window.__held = settle; else settle();
    });
  };
  window.__fail = false;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { if (window.__fail) throw new Error('denied'); window.__copied = t; } } });
})();`;
const clipScript = await send('Page.addScriptToEvaluateOnNewDocument', { source: CLIP });

async function setup(w, h, reduced, windows = true) {
  if (windows) await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', platform: 'Win32', userAgentMetadata: { platform: 'Windows', platformVersion: '10.0.0', architecture: 'x86', model: '', mobile: false } });
  else await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', platform: 'Linux x86_64', userAgentMetadata: { platform: 'Linux', platformVersion: '6.0.0', architecture: 'x86', model: '', mobile: false } });
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
}
async function goto(path) {
  const loaded = waitEvent('Page.loadEventFired');
  await send('Page.navigate', { url: BASE + path });
  await loaded;
  await js('document.fonts.ready.then(() => true)');
  await sleep(2500);
}
async function rect(sel, pad = 24) {
  return js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: Math.max(0, r.x + scrollX - ${pad}), y: Math.max(0, r.y + scrollY - ${pad}), width: r.width + ${pad * 2}, height: r.height + ${pad * 2} }; })()`);
}
async function shot(name, clipSel, pad) {
  let params = { format: 'png' };
  if (clipSel && pad === 'view') {
    await js(`document.querySelector(${JSON.stringify(clipSel)})?.scrollIntoView({ block: 'center' })`);
    await sleep(120);
  } else if (clipSel) {
    await sleep(60);
    const r = await rect(clipSel, pad);
    if (!r) throw new Error(`no element ${clipSel}`);
    const vw = await js('document.documentElement.scrollWidth');
    r.width = Math.min(r.width, vw - r.x);
    params = { format: 'png', clip: { ...r, scale: 1 } };
  }
  const { data } = await send('Page.captureScreenshot', params);
  fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(data, 'base64'));
  console.log('shot', name);
}
const click = (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error('missing ${sel.replace(/'/g, '')}'); e.click(); return true; })()`);
const clickText = (tag, text, root = 'body') => js(`(() => { const r = document.querySelector(${JSON.stringify(root)}); const e = [...r.querySelectorAll(${JSON.stringify(tag)})].find((x) => x.textContent.trim().startsWith(${JSON.stringify(text)})); if (!e) throw new Error('missing text ${text}'); e.click(); return true; })()`);
async function press(tag, text, root = 'body') {
  const r = await js(`(() => { const e = [...document.querySelector(${JSON.stringify(root)}).querySelectorAll(${JSON.stringify(tag)})].find((x) => x.textContent.trim().startsWith(${JSON.stringify(text)})); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  if (!r) throw new Error('missing text ' + text);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...r });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...r, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...r, button: 'left', clickCount: 1 });
}
const FR = 'section:has(ol) > div';
const G = 'section:has([aria-label="Setup language"])';
const GP = `${G} .mt-5.grid`;

async function scrub(prefix, action, clipSel, pad) {
  await js('window.__before = new Set(document.getAnimations()); true');
  await send('Animation.setPlaybackRate', { playbackRate: 0 });
  await action();
  await sleep(120);
  const ends = await js(`(() => { window.__anims = document.getAnimations().filter((a) => !window.__before.has(a) && Number.isFinite(a.effect.getComputedTiming().endTime) && a.effect.getComputedTiming().endTime > 0); return window.__anims.length; })()`);
  console.log(prefix, 'animations', ends);
  const total = await js('Math.max(...window.__anims.map((a) => a.effect.getComputedTiming().endTime))');
  console.log(prefix, 'timeline ms', Math.round(total));
  for (const pct of [0, 25, 50, 75, 100]) {
    await js(`window.__anims.forEach((a) => { a.pause(); a.currentTime = ${pct / 100} * ${total}; }); true`);
    await sleep(40);
    await shot(`${prefix}-${String(pct).padStart(3, '0')}`, clipSel, pad);
  }
  await js('window.__anims.forEach((a) => a.finish()); true');
  await send('Animation.setPlaybackRate', { playbackRate: 1 });
}

const scenarios = {
  async download(vp, w, h) {
    await setup(w, h, false);
    await goto('/download');
    await shot(`download-${vp}-rest`, null);
    await setup(w, h, false, false);
    await goto('/download');
    await shot(`download-${vp}-nonwindows`, 'section', 40);
    await setup(w, h, false, true);
    await goto('/download');
    await shot(`download-${vp}-steps-rest`, FR, 16);
    await scrub(`download-${vp}-copy-step`, () => click('button[aria-label="Copy step 1"]'), FR, 16);
    await click('button[aria-label="Copy step 2"]');
    await sleep(500);
    await shot(`download-${vp}-progress`, FR, 16);
    await sleep(1900);
    await click('button[aria-label="Copy code"]');
    await sleep(1900);
    await click('button[aria-label="Start over"]');
    await sleep(900);
    await scrub(`download-${vp}-complete`, () => click('button[aria-label="Copy code"]'), FR, 16);
    await sleep(400);
    await shot(`download-${vp}-complete`, FR, 16);
    await click('button[aria-label="Start over"]');
    await js('window.__fail = true; true');
    await click('button[aria-label="Copy step 3"]');
    await sleep(500);
    await shot(`download-${vp}-failed`, FR, 16);
    await setup(w, h, true);
    await goto('/download');
    await click('button[aria-label="Copy step 1"]');
    await sleep(300);
    await shot(`download-${vp}-reduced-end`, FR, 16);
    await sleep(1900);
    await click('button[aria-label="Copy code"]');
    await sleep(300);
    await shot(`download-${vp}-reduced-complete`, FR, 16);
  },
  async hero(vp, w, h) {
    await setup(w, h, false);
    await goto('/');
    await shot(`home-${vp}-rest`, null);
    const sel = 'button[aria-label="Open Helix in your coding agent"]';
    await scrub(`home-${vp}-hero-copy`, () => clickText('button', 'Copy setup prompt'), sel, 'view');
    await sleep(2000);
    await js('window.__fail = true; true');
    await clickText('button', 'Copy setup prompt').catch(() => click('button:not([aria-label])'));
    await sleep(500);
    await shot(`home-${vp}-hero-failed`, sel, 'view');
    await js('window.__fail = false; true');
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
    const r = await js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; })()`);
    await sleep(150);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x + r.width / 2, y: r.y + r.height / 2 });
    await sleep(900);
    await shot(`home-${vp}-hero-tooltip`, sel, 'view');
    await click(sel).catch(() => {});
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x + r.width / 2, y: r.y + r.height / 2, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x + r.width / 2, y: r.y + r.height / 2, button: 'left', clickCount: 1 });
    await sleep(700);
    await shot(`home-${vp}-hero-menu`, null);
  },
  async guides(vp, w, h) {
    await setup(w, h, false);
    await goto('/');
    await clickText('button', 'Agent', G);
    await sleep(300);
    await clickText('button', 'MCP', G);
    for (const client of ['Claude Code', 'Codex', 'Cursor']) {
      await clickText('button', client, G);
      await sleep(2200);
      await shot(`home-${vp}-guides-mcp-${client.toLowerCase().replace(' ', '-')}`, GP, 16);
    }
    await clickText('button', 'Cursor', G);
    await scrub(`home-${vp}-guides-switch`, () => clickText('button', 'Codex', G), GP, 16);
  },
};

const SUBMIT = `document.querySelector('form button[type=submit]').click(); true`;
const KEEP = '(() => { const o = window.setTimeout; window.setTimeout = (f, ms, ...a) => o(f, ms === 450 ? 60000 : ms, ...a); return true; })()';
const DLG = `(() => { const r = document.querySelector('[role=dialog]').getBoundingClientRect(); return { top: Math.round(r.top), height: Math.round(r.height) }; })()`;

async function openGate(w, h, reduced) {
  await setup(w, h, reduced);
  await goto('/app');
  await js('localStorage.clear(); true');
  await goto('/app');
}
async function typeKey() {
  await click('#api-key');
  await send('Input.insertText', { text: 'helix-demo-key-0000' });
  await sleep(150);
}

scenarios.gate = async function gate(vp, w, h) {
  await openGate(w, h, false);
  await shot(`gate-${vp}-idle`, null);
  await typeKey();
  await shot(`gate-${vp}-filled`, null);
  await js(KEEP);
  const heights = { filled: await js(DLG) };
  await js("window.__usage = 'rejected'; window.__hold = true; true");
  await scrub(`gate-${vp}-checking`, () => js(SUBMIT), '[role=dialog]', 'view');
  heights.checking = await js(DLG);
  await scrub(`gate-${vp}-failed-motion`, () => js('window.__held(); true'), '[role=dialog]', 'view');
  await sleep(200);
  await shot(`gate-${vp}-failed`, '[role=dialog]', 'view');
  heights.failed = await js(DLG);
  M[`gate-${vp}-failed-focus`] = await js(`({ id: document.activeElement && document.activeElement.id, value: document.getElementById('api-key').value, invalid: document.getElementById('api-key').getAttribute('aria-invalid') })`);
  await js("window.__usage = 'offline'; window.__hold = false; true");
  await js(SUBMIT);
  await sleep(300);
  await shot(`gate-${vp}-offline`, '[role=dialog]', 'view');
  heights.offline = await js(DLG);
  await js("window.__usage = 'ok'; window.__hold = true; true");
  await js(SUBMIT);
  await sleep(300);
  await shot(`gate-${vp}-working`, '[role=dialog]', 'view');
  await scrub(`gate-${vp}-connect`, () => js('window.__held(); true'), '[role=dialog]', 'view');
  await sleep(200);
  await shot(`gate-${vp}-connected`, '[role=dialog]', 'view');
  heights.connected = await js(DLG);
  M[`gate-${vp}-dialog`] = heights;

  await openGate(w, h, true);
  await typeKey();
  await js(KEEP);
  await js("window.__usage = 'rejected'; window.__hold = true; true");
  await js(SUBMIT);
  await sleep(150);
  await shot(`gate-${vp}-reduced-checking`, '[role=dialog]', 'view');
  await js('window.__held(); true');
  await sleep(150);
  await shot(`gate-${vp}-reduced-failed`, '[role=dialog]', 'view');
  await js("window.__usage = 'ok'; true");
  await js(SUBMIT);
  await js('window.__held(); true');
  await sleep(150);
  await shot(`gate-${vp}-reduced-connected`, '[role=dialog]', 'view');
};

scenarios.appsetup = async function appsetup(vp, w, h) {
  await setup(w, h, false);
  await goto('/app');
  await js(`localStorage.setItem('helix.apiKey', 'helix-demo-key-0000'); true`);
  await goto('/app');
  await shot(`app-${vp}-overview`, null);
  await clickText('button', 'Pick a client');
  await sleep(500);
  await shot(`app-${vp}-connect-sheet`, null);
  const sheet = { 'Claude Code': await js(DLG) };
  for (const client of ['Codex', 'Cursor']) {
    await press('button', client, '[role=dialog]');
    await sleep(400);
    await shot(`app-${vp}-connect-sheet-${client.toLowerCase()}`, null);
    sheet[client] = await js(DLG);
  }
  M[`sheet-${vp}`] = sheet;
  const PANEL = '[role=tabpanel][data-state=active]';
  await scrub(`app-${vp}-connect-copy`, () => click(`${PANEL} button[aria-label$="MCP config"]`), '[role=dialog]', 'view');
  await sleep(1900);
  await click(`${PANEL} button[aria-label$="MCP config"]`);
  await sleep(300);
  await shot(`app-${vp}-connect-sheet-copied`, null);
  await sleep(1900);
  await js('window.__fail = true; true');
  await click(`${PANEL} button[aria-label="Copy CLI command"]`);
  await sleep(500);
  await shot(`app-${vp}-connect-sheet-failed`, null);
  await setup(w, h, true);
  await goto('/app');
  await clickText('button', 'Pick a client');
  await sleep(500);
  await click(`${PANEL} button[aria-label$="MCP config"]`);
  await sleep(200);
  await shot(`app-${vp}-connect-sheet-reduced-copied`, null);
};

const only = process.argv.slice(2);
try {
  for (const [vp, w, h] of [['1440', 1440, 900], ['390', 390, 844]]) {
    for (const [name, fn] of Object.entries(scenarios)) {
      if (only.length && !only.includes(name)) continue;
      try { await fn(vp, w, h); } catch (e) { console.log('FAILED', name, vp, e.message); }
    }
  }
} finally {
  fs.writeFileSync(`${OUT}/measure-w5.json`, JSON.stringify(M, null, 2));
  ws.close();
  chrome.kill();
}
