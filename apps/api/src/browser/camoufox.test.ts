import { EventEmitter } from 'node:events';
import { resolve } from 'node:path';
import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { CamoufoxServer, camoufoxRung, findCamoufox, probeCamoufox, type ServerProcess } from './camoufox.js';
import type { BrowserPool } from './pool.js';
import type { PipelineDeps, PipelineOptions } from '../core/pipeline.js';

class FakeProcess extends EventEmitter {
  stdout = new PassThrough();
  stderr = new PassThrough();
  stdin = new PassThrough();
  exitCode: number | null = null;
  killed = false;

  kill(): boolean {
    this.killed = true;
    this.exit(1);
    return true;
  }

  exit(code: number): void {
    if (this.exitCode !== null) return;
    this.exitCode = code;
    this.emit('exit', code);
  }

  announce(port: number): void {
    this.stdout.write(`Launching server...\nWebsocket endpoint:\x1b[93m ws://[::1]:${port}/abc \x1b[0m\n`);
  }
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

function harness(over: { idleMs?: number; startTimeoutMs?: number; silent?: boolean } = {}) {
  const spawned: FakeProcess[] = [];
  const server = new CamoufoxServer({
    python: 'python',
    script: 'serve.py',
    idleMs: over.idleMs ?? 60_000,
    startTimeoutMs: over.startTimeoutMs ?? 2_000,
    spawnServer: () => {
      const child = new FakeProcess();
      spawned.push(child);
      if (!over.silent) setImmediate(() => child.announce(5555 + spawned.length));
      return child as unknown as ServerProcess;
    },
  });
  return { server, spawned };
}

describe('the camoufox server supervisor (plan step B11)', () => {
  it('S48: starts serve.py on first use and hands over the endpoint without colour codes', async () => {
    const { server, spawned } = harness();
    expect(server.running).toBe(false);
    const endpoint = await server.use(async (ws) => ws);
    expect(endpoint).toBe('ws://[::1]:5556/abc');
    expect(spawned).toHaveLength(1);
    expect(server.running).toBe(true);
    await server.stop();
  });

  it('S49: a second render, at once or later, reuses the running server', async () => {
    const { server, spawned } = harness();
    await Promise.all([server.use(async () => 1), server.use(async () => 2)]);
    await server.use(async () => 3);
    expect(spawned).toHaveLength(1);
    await server.stop();
  });

  it('S50: a server that exited is started again on the next render', async () => {
    const { server, spawned } = harness();
    await server.use(async () => undefined);
    spawned[0]?.exit(0);
    const endpoint = await server.use(async (ws) => ws);
    expect(spawned).toHaveLength(2);
    expect(endpoint).toBe('ws://[::1]:5557/abc');
    await server.stop();
  });

  it('S51: an idle server is stopped, but not while a render is in flight', async () => {
    const { server, spawned } = harness({ idleMs: 40 });
    const slow = server.use(() => sleep(150));
    await sleep(100);
    expect(spawned[0]?.killed).toBe(false);
    await slow;
    await sleep(120);
    expect(spawned[0]?.killed).toBe(true);
    expect(server.running).toBe(false);
  });

  it('S52: a server that prints no endpoint in time fails the render and is stopped', async () => {
    const { server, spawned } = harness({ silent: true, startTimeoutMs: 50 });
    await expect(server.use(async () => undefined)).rejects.toThrow(/camoufox: server did not start within 50ms/);
    expect(spawned[0]?.killed).toBe(true);
  });

  it('S52: a server that exits before printing an endpoint fails the render with its output', async () => {
    const { server, spawned } = harness({ silent: true });
    const pending = server.use(async () => undefined);
    await sleep(10);
    spawned[0]?.stderr.write('ModuleNotFoundError: camoufox\n');
    await sleep(10);
    spawned[0]?.exit(1);
    await expect(pending).rejects.toThrow(/exited.*ModuleNotFoundError: camoufox/s);
  });

  it('S56: stop ends the process', async () => {
    const { server, spawned } = harness();
    await server.use(async () => undefined);
    await server.stop();
    expect(spawned[0]?.killed).toBe(true);
    expect(server.running).toBe(false);
  });
});

describe('finding and probing camoufox (plan step B11)', () => {
  const api = resolve('/repo/apps/api');
  const dir = resolve(api, '../camoufox');
  const venvPython = process.platform === 'win32'
    ? resolve(dir, '.venv/Scripts/python.exe')
    : resolve(dir, '.venv/bin/python');

  it('S47: finds the venv beside the API with its serve.py', () => {
    const files = new Set([resolve(dir, 'serve.py'), venvPython]);
    expect(findCamoufox(api, undefined, (path) => files.has(path))).toEqual({
      python: venvPython,
      script: resolve(dir, 'serve.py'),
    });
  });

  it('S47: an explicit python wins over the venv', () => {
    const files = new Set([resolve(dir, 'serve.py')]);
    expect(findCamoufox(api, 'C:/py/python.exe', (path) => files.has(path))?.python).toBe('C:/py/python.exe');
  });

  it('S47: finds nothing when there is no serve.py or no python', () => {
    expect(findCamoufox(api, undefined, () => false)).toBeUndefined();
    const onlyScript = new Set([resolve(dir, 'serve.py')]);
    expect(findCamoufox(api, undefined, (path) => onlyScript.has(path))).toBeUndefined();
  });

  it('S47: the probe passes only when the browser is installed', async () => {
    const run = vi.fn(async (_python: string, _args: string[]) => 0);
    expect(await probeCamoufox('python', run)).toBe(true);
    expect(run.mock.calls[0]?.[1].join(' ')).toContain('launch_path');
    expect(await probeCamoufox('python', async () => 1)).toBe(false);
    expect(await probeCamoufox('python', async () => Promise.reject(new Error('ENOENT')))).toBe(false);
  });
});

describe('the camoufox rung (plan step B11)', () => {
  it('S48: renders on the server endpoint as firefox with no Helix profile', async () => {
    const renderConnected = vi.fn(async () => ({
      html: '<p>ok</p>',
      status: 200,
      headers: { 'content-type': 'text/html' },
      finalUrl: 'https://example.com/',
      timingMs: 5,
    }));
    const { server } = harness();
    const rung = camoufoxRung(server, { renderConnected } as unknown as BrowserPool);
    const options = { url: 'https://example.com/', formats: ['markdown'], profile: 'chrome-149-macos', timeout: 9_000 };
    const attempt = await rung.attempt(options as PipelineOptions, {} as PipelineDeps, true);
    expect(attempt.facts).toEqual({ statusCode: 200, headers: { 'content-type': 'text/html' }, body: '<p>ok</p>' });
    expect(attempt.finalUrl).toBe('https://example.com/');
    expect(attempt.transportError).toBeUndefined();
    const [key, , engine, sent] = renderConnected.mock.calls[0] as unknown as [string, unknown, string, Record<string, unknown>];
    expect(key).toBe('camoufox:ws://[::1]:5556/abc');
    expect(engine).toBe('firefox');
    expect(sent.profile).toBeUndefined();
    expect(sent.blockResources).toBe(false);
    expect(sent.timeout).toBe(9_000);
    await server.stop();
  });

  it('S52: a server that will not start is a transport error, not a block', async () => {
    const { server } = harness({ silent: true, startTimeoutMs: 30 });
    const rung = camoufoxRung(server, { renderConnected: vi.fn() } as unknown as BrowserPool);
    const attempt = await rung.attempt({ url: 'https://example.com/', formats: ['markdown'] } as PipelineOptions, {} as PipelineDeps, true);
    expect(attempt.transportError).toMatch(/camoufox: server did not start/);
  });
});
