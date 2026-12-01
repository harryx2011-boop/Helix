import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [, , siteUrl, framesDir, profileDir, debugPort] = process.argv;
const BROWSER = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
mkdirSync(framesDir, { recursive: true });

const proc = spawn(
  BROWSER,
  ['--headless=new', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profileDir}`, '--disable-gpu', '--hide-scrollbars', '--no-first-run', 'about:blank'],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect() {
  for (let i = 0; i < 60; i++) {
    try {
      const tabs = await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json();
      const page = tabs.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error('browser did not start');
}

const ws = new WebSocket(await connect());
await new Promise((r) => (ws.onopen = r));
let nextId = 1;
const waiting = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && waiting.has(msg.id)) {
    waiting.get(msg.id)(msg);
    waiting.delete(msg.id);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, (msg) => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + expression);
  return r.result.value;
};

const log = [];
const note = (name, value) => {
  log.push({ name, value });
  console.log(name, JSON.stringify(value));
};

const viewport = (width, height, mobile = false) =>
  send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });

const shot = async (name) => {
  await sleep(350);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(framesDir, `${name}.png`), Buffer.from(data, 'base64'));
  note('frame', name);
};

const key = async (k, extra = {}) => {
  const codes = { Tab: 9, Enter: 13, Escape: 27, ArrowDown: 40, ArrowUp: 38, Home: 36, End: 35, ' ': 32 };
  const base = { key: k, code: k === ' ' ? 'Space' : k, windowsVirtualKeyCode: codes[k], nativeVirtualKeyCode: codes[k], ...extra };
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
  if (k === 'Enter' || k === ' ') await send('Input.dispatchKeyEvent', { type: 'char', text: k === 'Enter' ? '\r' : ' ', ...base });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  await sleep(60);
};

const active = () => evaluate(`(() => { const a = document.activeElement; return a ? (a.id || a.dataset.preview || a.getAttribute('aria-label') || a.tagName) : null; })()`);
const state = (id) => evaluate(`(() => { const t = document.getElementById('nav-${id}-trigger'); const p = document.getElementById('nav-${id}-panel'); return { expanded: t.getAttribute('aria-expanded'), open: p.dataset.open, visibility: getComputedStyle(p).visibility }; })()`);
const shownHeading = () => evaluate(`document.querySelector('#nav-apis-panel h3')?.textContent`);

const tabTo = async (id) => {
  for (let i = 0; i < 12; i++) {
    await key('Tab');
    if ((await active()) === id) return true;
  }
  return false;
};

const mouseTo = async (selector) => {
  const box = await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x - 3, y: box.y - 3 });
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
  return box;
};

async function load(width, height, mobile = false) {
  await viewport(width, height, mobile);
  await send('Page.navigate', { url: siteUrl });
  for (let i = 0; i < 120; i++) {
    await sleep(500);
    const ready = await evaluate(`document.readyState === 'complete' && !!document.querySelector('header nav, header button')`).catch(() => false);
    if (ready) break;
  }
  await sleep(1200);
}

try {
  await send('Page.enable');
  await send('Runtime.enable');

  await load(1440, 900);
  await shot('rest-1440');
  note('tab to APIs', await tabTo('nav-apis-trigger'));
  await key('Enter');
  note('after Enter', await state('apis'));
  note('shown on open', await shownHeading());
  await shot('apis-open-first-1440');
  await key('ArrowDown');
  note('focus after Down from trigger', await active());
  await key('ArrowDown');
  await key('ArrowDown');
  note('focus after two more Down', await active());
  note('shown by keyboard', await shownHeading());
  await shot('apis-keyboard-middle-1440');
  await key('Tab');
  note('Tab from list', await active());
  await key('Tab');
  note('Tab again', await active());
  await key('Tab');
  note('Tab third', await active());
  await key('Escape');
  note('after Escape', { active: await active(), state: await state('apis') });

  await tabTo('nav-docs-trigger');
  note('focus', await active());
  await key(' ');
  note('Docs after Space', await state('docs'));
  await shot('docs-open-1440');
  await key('Escape');
  await key('Tab');
  note('Tab from Docs lands on', await evaluate(`document.activeElement.textContent + ' ' + document.activeElement.getAttribute('href')`));
  await shot('status-focus-1440');
  note('Tools trigger exists', await evaluate(`!!document.getElementById('nav-tools-trigger')`));

  await mouseTo('#nav-apis-trigger');
  await sleep(300);
  note('hover opens APIs', await state('apis'));
  await mouseTo('[data-preview="crawl"]');
  await sleep(40);
  note('shown 40ms after entering Crawl', await shownHeading());
  await sleep(250);
  note('shown after rest on Crawl', await shownHeading());
  await shot('apis-hover-crawl-1440');
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 1400, y: 880, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 1400, y: 880, button: 'left', clickCount: 1 });
  await sleep(300);
  note('outside click closes', await state('apis'));

  await load(1024, 768);
  await tabTo('nav-apis-trigger');
  await key('Enter');
  await key('ArrowDown');
  await key('ArrowDown');
  await shot('apis-open-1024');
  note('panel box 1024', await evaluate(`(() => { const r = document.querySelector('#nav-apis-panel').getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width, bottom: r.bottom, docScrollW: document.documentElement.scrollWidth }; })()`));

  await load(720, 450);
  await evaluate(`document.querySelector('button[aria-label="Open menu"]').click()`);
  await sleep(300);
  note('200 percent zoom (720x450) sheet', await evaluate(`(() => { const d = document.getElementById('nav-phone'); const body = d.children[1]; const dock = d.lastElementChild.getBoundingClientRect(); return { open: d.open, scrolls: body.scrollHeight > body.clientHeight, dockBottom: dock.bottom, vh: innerHeight, pageScrollW: document.documentElement.scrollWidth }; })()`));
  await shot('phone-open-720x450-zoom200');

  await load(390, 844, true);
  await shot('phone-closed-390');
  await evaluate(`document.querySelector('button[aria-label="Open menu"]').click()`);
  await sleep(300);
  note('phone open', await evaluate(`(() => { const d = document.getElementById('nav-phone'); const r = d.getBoundingClientRect(); return { open: d.open, w: r.width, h: r.height, overflow: document.documentElement.style.overflow, active: document.activeElement.getAttribute('aria-label'), scrollW: document.documentElement.scrollWidth }; })()`));
  await shot('phone-open-390');
  await evaluate(`document.querySelector('#nav-phone > div:nth-child(2)').scrollTop = 99999`);
  await shot('phone-open-scrolled-390');
  await key('Tab');
  note('phone Tab 1', await active());
  await key('Escape');
  await sleep(200);
  note('phone after Escape', await evaluate(`({ open: document.getElementById('nav-phone').open, active: document.activeElement.getAttribute('aria-label'), overflow: document.documentElement.style.overflow })`));
  await evaluate(`document.querySelector('button[aria-label="Open menu"]').click()`);
  await sleep(200);
  await evaluate(`document.querySelector('button[aria-label="Close menu"]').click()`);
  await sleep(200);
  note('phone after Close button', await evaluate(`({ open: document.getElementById('nav-phone').open, active: document.activeElement.getAttribute('aria-label') })`));
  await evaluate(`document.querySelector('button[aria-label="Open menu"]').click()`);
  await sleep(200);
  let trapped = true;
  for (let i = 0; i < 80; i++) {
    await key('Tab');
    trapped = trapped && (await evaluate(`document.getElementById('nav-phone').contains(document.activeElement)`));
  }
  note('focus stayed inside the sheet over 80 Tab presses', trapped);

  const appUrl = new URL('/app', siteUrl).href;
  await viewport(1440, 900);
  await send('Page.navigate', { url: appUrl });
  await sleep(4000);
  await evaluate(`localStorage.setItem('helix.apiKey', 'helix-demo-key-0000'); true`);
  await send('Page.navigate', { url: appUrl });
  for (let i = 0; i < 120; i++) {
    await sleep(500);
    const ready = await evaluate(`document.readyState === 'complete' && document.body.innerText.includes('Overview')`).catch(() => false);
    if (ready) break;
  }
  await sleep(1500);
  note('app overview', await evaluate(`({ path: location.pathname, sidebar: !!document.querySelector('nav[aria-label="App navigation"]'), headings: [...document.querySelectorAll('nav[aria-label="App navigation"] h3')].map((h) => h.textContent), activeBrowsersText: /active browsers/i.test(document.body.innerText) })`));
  await shot('app-1440-overview');
} finally {
  writeFileSync(join(framesDir, 'run-log.json'), JSON.stringify(log, null, 2));
  ws.close();
  proc.kill();
}
