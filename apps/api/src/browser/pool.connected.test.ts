import { createServer, type Server } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { chromium, type BrowserServer } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BrowserPool } from './pool.js';

const PUBLIC_ANSWER = '93.184.215.14';
const NAME = 'localtest.me';

let site: Server;
let sitePort = 0;
let listener: Server;
let listenerPort = 0;
let listenerHits = 0;
let served: BrowserServer;

beforeAll(async () => {
  listener = createServer((_, response) => response.end('secret'));
  listener.on('connection', () => listenerHits++);
  await new Promise<void>((resolve) => listener.listen(0, '0.0.0.0', resolve));
  listenerPort = (listener.address() as AddressInfo).port;

  site = createServer((request, response) => {
    if (request.url === '/to-loopback') {
      response.writeHead(302, { location: `http://127.0.0.1:${listenerPort}/secret` });
      response.end();
      return;
    }
    response.writeHead(200, { 'content-type': 'text/html', 'set-cookie': 'seen=1' });
    response.end(`<html><body><p>served page</p><p id="cookie">${request.headers.cookie ?? 'none'}</p></body></html>`);
  });
  await new Promise<void>((resolve) => site.listen(0, '127.0.0.1', resolve));
  sitePort = (site.address() as AddressInfo).port;

  served = await chromium.launchServer();
}, 60_000);

afterAll(async () => {
  await served?.close();
  await new Promise<void>((resolve) => site.close(() => resolve()));
  await new Promise<void>((resolve) => listener.close(() => resolve()));
});

function pool(): BrowserPool {
  return new BrowserPool({
    size: 1,
    maxContexts: 4,
    recycleAfter: 100,
    lookup: async (host) => (host === NAME ? [{ address: PUBLIC_ANSWER, family: 4 }] : []),
    connect: (address: string, port: number) => connect(port, address === PUBLIC_ANSWER ? '127.0.0.1' : address),
  });
}

const url = (path: string) => `http://${NAME}:${sitePort}${path}`;
const remote = () => chromium.connect(served.wsEndpoint());

describe('rendering on a browser another process serves (plan step B11)', () => {
  it('S53: renders the page behind the pool guard, a fresh context each time', async () => {
    const browsers = pool();
    try {
      const first = await browsers.renderConnected('served', remote, 'chromium', { url: url('/'), timeout: 20_000 });
      expect(first.error).toBeUndefined();
      expect(first.html).toContain('served page');
      const second = await browsers.renderConnected('served', remote, 'chromium', { url: url('/'), timeout: 20_000 });
      expect(second.html).toContain('<p id="cookie">none</p>');
    } finally {
      await browsers.close();
    }
  }, 60_000);

  it('S53: a redirect to a private address is refused, as on the pool', async () => {
    const browsers = pool();
    try {
      listenerHits = 0;
      const result = await browsers.renderConnected('served', remote, 'chromium', {
        url: url('/to-loopback'),
        timeout: 20_000,
      });
      expect(listenerHits).toBe(0);
      expect(result.error ?? '').toMatch(/private or local address/);
      expect(result.html ?? '').not.toContain('secret');
    } finally {
      await browsers.close();
    }
  }, 60_000);

  it('S53: a browser that cannot be reached is an error, not a crash', async () => {
    const browsers = pool();
    try {
      const result = await browsers.renderConnected(
        'gone',
        () => Promise.reject(new Error('connect ECONNREFUSED')),
        'firefox',
        { url: url('/'), timeout: 5_000 },
      );
      expect(result.error).toMatch(/ECONNREFUSED/);
    } finally {
      await browsers.close();
    }
  });
});
