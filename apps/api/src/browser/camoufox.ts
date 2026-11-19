import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { firefox } from 'playwright';
import type { BrowserPool, RenderResult } from './pool.js';
import type { Log } from '../core/logger.js';
import { registerRung, type RungRunner } from '../core/rungs.js';

const ENDPOINT = /ws:\/\/[\w.:[\]/-]+/;
const DEFAULT_START_TIMEOUT_MS = 90_000;
const PROBE_TIMEOUT_MS = 30_000;
const OUTPUT_TAIL = 2_000;
const PROBE_CODE = 'from camoufox.pkgman import launch_path; launch_path()';
const DIR_CANDIDATES = ['../camoufox', 'apps/camoufox'];
const VENV_PYTHON = process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python';

export interface ServerProcess {
  stdout: Readable | null;
  stderr: Readable | null;
  stdin: Writable | null;
  exitCode: number | null;
  kill(): boolean;
  once(event: 'exit', listener: (code: number | null) => void): unknown;
}

export interface CamoufoxServerOptions {
  python: string;
  script: string;
  idleMs: number;
  startTimeoutMs?: number;
  spawnServer?: (python: string, script: string) => ServerProcess;
}

export type ProbeRun = (python: string, args: string[]) => Promise<number>;

export function findCamoufox(
  cwd: string,
  python: string | undefined,
  exists: (path: string) => boolean = existsSync,
): { python: string; script: string } | undefined {
  for (const candidate of DIR_CANDIDATES) {
    const dir = resolve(cwd, candidate);
    const script = resolve(dir, 'serve.py');
    if (!exists(script)) continue;
    const interpreter = python ?? resolve(dir, VENV_PYTHON);
    if (python || exists(interpreter)) return { python: interpreter, script };
  }
  return undefined;
}

const runProbe: ProbeRun = (python, args) =>
  new Promise((done, fail) => {
    execFile(python, args, { timeout: PROBE_TIMEOUT_MS, windowsHide: true }, (error) => {
      if (error && typeof error.code !== 'number') fail(error);
      else done(error ? Number(error.code) : 0);
    });
  });

export async function probeCamoufox(python: string, run: ProbeRun = runProbe): Promise<boolean> {
  try {
    return (await run(python, ['-c', PROBE_CODE])) === 0;
  } catch {
    return false;
  }
}

const spawnServe = (python: string, script: string): ServerProcess =>
  spawn(python, [script], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });

export class CamoufoxServer {
  readonly #options: CamoufoxServerOptions;
  #process: ServerProcess | undefined;
  #endpoint: Promise<string> | undefined;
  #inFlight = 0;
  #idle: NodeJS.Timeout | undefined;

  constructor(options: CamoufoxServerOptions) {
    this.#options = options;
  }

  get running(): boolean {
    return this.#process !== undefined && this.#process.exitCode === null;
  }

  async use<T>(work: (endpoint: string) => Promise<T>): Promise<T> {
    this.#inFlight++;
    clearTimeout(this.#idle);
    try {
      return await work(await this.#start());
    } finally {
      this.#inFlight--;
      if (this.#inFlight === 0) this.#idle = setTimeout(() => void this.stop(), this.#options.idleMs);
    }
  }

  async stop(): Promise<void> {
    clearTimeout(this.#idle);
    const child = this.#process;
    this.#process = undefined;
    this.#endpoint = undefined;
    if (!child || child.exitCode !== null) return;
    const exited = new Promise<void>((done) => child.once('exit', () => done()));
    child.stdin?.end();
    child.kill();
    await exited;
  }

  #start(): Promise<string> {
    if (this.#endpoint && this.running) return this.#endpoint;
    const spawnServer = this.#options.spawnServer ?? spawnServe;
    const child = spawnServer(this.#options.python, this.#options.script);
    this.#process = child;
    this.#endpoint = this.#awaitEndpoint(child).catch(async (error: unknown) => {
      if (this.#process === child) await this.stop();
      throw error;
    });
    return this.#endpoint;
  }

  #awaitEndpoint(child: ServerProcess): Promise<string> {
    const limit = this.#options.startTimeoutMs ?? DEFAULT_START_TIMEOUT_MS;
    return new Promise((done, fail) => {
      let output = '';
      const timer = setTimeout(() => fail(new Error(`camoufox: server did not start within ${limit}ms`)), limit);
      const read = (chunk: Buffer | string) => {
        output = (output + chunk.toString()).slice(-OUTPUT_TAIL);
        const match = ENDPOINT.exec(output);
        if (!match) return;
        clearTimeout(timer);
        done(match[0]);
      };
      child.stdout?.on('data', read);
      child.stderr?.on('data', read);
      child.once('exit', (code) => {
        clearTimeout(timer);
        fail(new Error(`camoufox: server exited (code ${code}) before it printed an endpoint: ${output.trim()}`));
      });
    });
  }
}

function toAttempt(rendered: RenderResult): Awaited<ReturnType<RungRunner['attempt']>> {
  return {
    facts: { statusCode: rendered.status ?? 0, headers: rendered.headers, body: rendered.html ?? '' },
    finalUrl: rendered.finalUrl,
    ...(rendered.warnings?.length ? { warnings: rendered.warnings } : {}),
    transportError: rendered.error,
  };
}

export function camoufoxRung(server: CamoufoxServer, pool: BrowserPool): RungRunner {
  return {
    available: () => true,
    async attempt(options, _deps, hostIsWalled) {
      try {
        const rendered = await server.use((endpoint) =>
          pool.renderConnected(`camoufox:${endpoint}`, () => firefox.connect(endpoint, { timeout: 20_000 }), 'firefox', {
            url: options.url,
            timeout: options.timeout,
            headers: options.headers,
            proxy: options.proxy,
            blockAds: options.blockAds,
            blockResources: !hostIsWalled,
            allowPrivate: options.allowPrivate,
            signal: options.signal,
          }),
        );
        return toAttempt(rendered);
      } catch (error) {
        return toAttempt({ headers: {}, timingMs: 0, error: error instanceof Error ? error.message : String(error) });
      }
    },
  };
}

export async function registerCamoufox(options: {
  cwd: string;
  python: string | undefined;
  idleMs: number;
  pool: BrowserPool;
  log: Log;
}): Promise<CamoufoxServer | undefined> {
  const found = findCamoufox(options.cwd, options.python);
  if (!found || !(await probeCamoufox(found.python))) {
    options.log.info({ found: Boolean(found) }, 'camoufox rung not installed');
    return undefined;
  }
  const server = new CamoufoxServer({ ...found, idleMs: options.idleMs });
  registerRung('camoufox', camoufoxRung(server, options.pool));
  options.log.info({ python: found.python }, 'camoufox rung ready');
  return server;
}
