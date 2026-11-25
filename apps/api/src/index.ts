import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import Fastify, { type FastifyError } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import { loadConfig } from './config.js';
import { redactUrlToken } from './core/logger.js';
import { RateLimiter } from './core/rate-limit.js';
import { ensureBootstrapKey, verifyApiKey } from './core/api-keys.js';
import { InternalTickets, registerAuth } from './core/auth.js';
import { closePool, createPool } from './db/pool.js';
import { migrate } from './db/migrate.js';
import { startSweeper } from './db/sweeper.js';
import { FetchClient } from './fetch/client.js';
import { ExtractClient } from './extract/client.js';
import { BrowserPool } from './browser/pool.js';
import { registerCamoufox } from './browser/camoufox.js';
import { SessionRegistry } from './browser/sessions.js';
import { registerHealth } from './routes/health.js';
import { registerScrape } from './routes/scrape.js';
import { registerParse } from './routes/parse.js';
import { registerMetadata } from './routes/metadata.js';
import { registerKeys } from './routes/keys.js';
import { registerProviders } from './routes/providers.js';
import { createLocalDetector } from './providers/detect.js';
import { deriveEncryptionKey } from './providers/crypto.js';
import type { Provider } from './providers/repository.js';
import { registerMap } from './routes/map.js';
import { registerCrawl } from './routes/crawl.js';
import { registerBatch } from './routes/batch.js';
import { registerJobs } from './routes/jobs.js';
import { registerJobLadder } from './routes/job-ladder.js';
import { registerJobCost } from './routes/job-cost.js';
import { registerVectors } from './routes/vectors.js';
import { registerUsage } from './routes/usage.js';
import { UsageRecorder, pruneUsage } from './core/usage.js';
import { CrawlWorker } from './crawl/worker.js';
import { registerSearch } from './routes/search.js';
import { registerImageSheet } from './routes/image-sheet.js';
import { registerAgent } from './routes/agent.js';
import { registerEnrich } from './routes/enrich.js';
import { registerDiff } from './routes/diff.js';
import { registerProfiles } from './routes/profiles.js';
import { registerScreenshot } from './routes/screenshot.js';
import { registerPdfAssess } from './routes/pdf-assess.js';
import { registerDocument } from './routes/document.js';
import { registerExtract } from './routes/extract.js';
import { registerRobots } from './routes/robots.js';
import { registerInternal } from './routes/internal.js';
import { registerStatus } from './routes/status.js';
import { StatusSampler } from './status/sampler.js';
import { API_VERSION } from './status/checks.js';
import { registerSettings } from './routes/settings.js';
import { readOverrides } from './settings/store.js';
import { registerInteract } from './routes/interact.js';
import { createSearchProvider } from './search/providers.js';
import { WebhookDispatcher as CrawlWebhookDispatcher } from './webhooks/dispatcher.js';
import { registerMcp } from './mcp/server.js';
import { registerStatic } from './static/serve.js';
import { registerMonitor } from './routes/monitor.js';
import { PgMonitorStore } from './monitor/store.js';
import { MonitorScheduler } from './monitor/scheduler.js';
import { WebhookDispatcher as MonitorWebhookDispatcher } from './monitor/webhooks.js';
import { includeSelectorsFor, runCheck, type FetchOutcome } from './monitor/checker.js';
import { runPipeline } from './core/pipeline.js';
import { pinProxyUrl } from './core/url-guard.js';
import type { MonitorRecord } from './monitor/store.js';
import { tierMemory } from './core/tier-memory.js';
import { cookieJar } from './core/cookie-jar.js';
import { stealthRobots } from './core/stealth-policy.js';
import { RobotsCache } from './crawl/robots.js';

const config = loadConfig();

const app = Fastify({
  logger: {
    level: config.logLevel,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers["x-api-key"]',
        'req.url',
        '*.apiKey',
        '*.api_key',
        '*.proxy',
      ],
      censor: (value: unknown, path: string[]) =>
        path[path.length - 1] === 'url' && typeof value === 'string' ? redactUrlToken(value) : '[redacted]',
    },
  },
  trustProxy: true,
  bodyLimit: 5 * 1024 * 1024,
  forceCloseConnections: true,
});

if (!process.env['HELIX_DB']) {
  app.log.warn(
    config.db === 'pglite' ? { driver: config.db, dataDir: config.dataDir } : { driver: config.db },
    'HELIX_DB is not set; database driver chosen by default',
  );
}

app.setErrorHandler((error: FastifyError, request, reply) => {
  const statusCode = error.statusCode !== undefined && error.statusCode >= 400 ? error.statusCode : 500;
  if (statusCode >= 500) {
    request.log.error({ error }, 'request failed');
    return reply.code(statusCode).send({
      error: 'internal_error',
      message: 'The request could not be completed.',
      requestId: request.id,
    });
  }
  return reply.code(statusCode).send({
    error: 'invalid_request',
    message: error.message,
    requestId: request.id,
  });
});

const pool = createPool({ driver: config.db, connectionString: config.databaseUrl, dataDir: config.dataDir }, app.log);

try {
  const stored = await readOverrides();
  for (const [key, value] of stored) {
    (config as Record<string, unknown>)[key] = value;
  }
  if (stored.size > 0) app.log.info({ count: stored.size }, 'instance setting overrides loaded');
} catch (error) {
  app.log.debug({ error }, 'no stored settings to load');
}

const fetchClient = new FetchClient(config.fetchUrl, app.log, config.serviceToken, config.renderUrl);
stealthRobots.configure(new RobotsCache(config.userAgent, app.log));
const extractClient = new ExtractClient(config.extractUrl, app.log, config.serviceToken);

const browserPool = new BrowserPool({
  size: config.browserPoolSize,
  maxContexts: config.browserMaxContexts,
  recycleAfter: config.browserRecycleAfter,
  defaultEngine: config.browserEngine,
  browserChannel: config.browserChannel,
  ...(config.remoteCdpUrl ? { remoteCdpUrl: config.remoteCdpUrl } : {}),
  logger: app.log,
});

const camoufoxReady = registerCamoufox({
  cwd: process.cwd(),
  python: config.camoufoxPython,
  idleMs: config.camoufoxIdleSeconds * 1_000,
  pool: browserPool,
  log: app.log,
}).catch(() => undefined);

const sessions = new SessionRegistry({
  lease: (options) => browserPool.lease(options),
  maxSessions: config.interactMaxSessions,
  idleTimeoutMs: config.interactIdleTimeoutSeconds * 1_000,
  hardTimeoutMs: config.interactHardTimeoutSeconds * 1_000,
  logger: app.log,
});

const searchProvider = createSearchProvider(
  config.searchProvider,
  { ...process.env, SEARXNG_URL: config.searxngUrl },
  app.log,
);

const providerEncryptionKey = deriveEncryptionKey(config.encryptionKey, config.bootstrapKey);
const instanceHasLocalBaseUrl = Boolean(process.env['OPENAI_COMPATIBLE_BASE_URL']);
const detectLocal = createLocalDetector();
const instanceConfigured: Record<Provider, boolean> = {
  anthropic: Boolean(process.env['ANTHROPIC_API_KEY']),
  openai: Boolean(process.env['OPENAI_API_KEY']),
  gemini: Boolean(process.env['GEMINI_API_KEY'] || process.env['GOOGLE_API_KEY']),
  openrouter: Boolean(process.env['OPENROUTER_API_KEY']),
  ollama: instanceHasLocalBaseUrl,
  vllm: instanceHasLocalBaseUrl,
  'openai-compatible': instanceHasLocalBaseUrl,
};

const crawlWorker = new CrawlWorker({
  fetchClient,
  extractClient,
  browserPool,
  userAgent: config.userAgent,
  maxHostConcurrency: config.maxHostConcurrency,
  minHostConcurrency: config.minHostConcurrency,
  sessionPoolSize: config.crawlSessionPoolSize,
  sessionMaxBlocks: config.crawlSessionMaxBlocks,
  ...(config.proxyUrl ? { proxyUrl: config.proxyUrl } : {}),
  encryptionKey: providerEncryptionKey,
  defaultModel: process.env['HELIX_LLM_MODEL'] ?? 'unset',
  allowPrivateUrls: config.allowPrivateUrls,
  logger: app.log,
});

const crawlWebhookDispatcher = new CrawlWebhookDispatcher({
  db: pool,
  secret: config.webhookSecret,
  maxAttempts: config.webhookMaxAttempts,
  retentionHours: config.resultTtlHours,
  logger: app.log,
});

const monitorStore = new PgMonitorStore(pool);
const monitorRetention = {
  keep: config.monitorRetainSnapshots,
  maxAgeDays: config.monitorRetainDays,
  keepChecks: config.monitorRetainChecks,
};

const fetchMonitorPage = async (monitor: MonitorRecord): Promise<FetchOutcome> => {
  const options = monitor.scrapeOptions;
  let proxy = options.proxy?.url;
  if (proxy) {
    const pinned = await pinProxyUrl(proxy, { allowPrivate: config.allowPrivateUrls });
    if (!pinned.ok) return { ok: false, reason: 'unsafe_url', detail: `proxy: ${pinned.reason}` };
    proxy = pinned.url;
  }
  const result = await runPipeline(
    {
      url: monitor.url,
      formats: ['markdown'],
      tier: options.tier ?? 'auto',
      onlyMainContent: options.onlyMainContent ?? true,
      includeSelectors: includeSelectorsFor(monitor),
      excludeSelectors: options.excludeSelectors ?? [],
      extractor: options.extractor ?? 'trafilatura',
      waitFor: options.waitFor,
      timeout: options.timeout ?? 30_000,
      headers: options.headers,
      profile: options.profile,
      proxy,
    },
    { fetchClient, extractClient, browserPool, logger: app.log, tierMemory, cookieJar },
  );
  if (!result.success) return { ok: false, reason: result.reason, detail: result.detail };
  const content = result.content.markdown || result.content.text || '';
  if (content.trim().length === 0) return { ok: false, reason: 'empty', detail: 'The page produced no readable text.' };
  return { ok: true, content, contentHash: result.content.contentHash };
};

const extractMonitorJson = async (monitor: MonitorRecord, content: string): Promise<Record<string, unknown>> => {
  const jsonOptions = monitor.jsonOptions;
  if (!jsonOptions) throw new Error('extractMonitorJson called without jsonOptions');
  const structured = await extractClient.structured({
    content,
    schema: jsonOptions.schema,
    prompt: jsonOptions.prompt,
    provider: jsonOptions.provider,
    model: jsonOptions.model,
  });
  return structured.data;
};

const monitorScheduler = new MonitorScheduler({
  store: monitorStore,
  concurrency: config.monitorConcurrency,
  check: (monitor) =>
    runCheck(monitor, {
      store: monitorStore,
      fetchPage: fetchMonitorPage,
      extractJson: extractMonitorJson,
      retention: monitorRetention,
      maxContentBytes: config.monitorMaxContentBytes,
      logger: app.log,
    }),
  logger: app.log,
});

const monitorWebhookDispatcher = new MonitorWebhookDispatcher({
  store: monitorStore,
  defaultSecret: config.webhookSecret,
  maxAttempts: config.webhookMaxAttempts,
  logger: app.log,
});

const statusSampler = new StatusSampler({
  pool,
  fetchClient,
  extractClient,
  browserPool,
  remoteCdpConfigured: Boolean(config.remoteCdpUrl),
  logger: app.log,
});

const limiter = new RateLimiter({
  limit: 1000,
  windowMs: 60_000,
  onDegraded: (error) =>
    app.log.warn(
      { error },
      'rate limiter degraded — allowing request (fail open). Requests are NOT being limited right now.',
    ),
});

setInterval(() => limiter.prune(), 60_000).unref();

const usageRecorder = new UsageRecorder({
  onError: (error) => app.log.warn({ error }, 'usage flush failed — counts for this interval are lost'),
});

const tickets = new InternalTickets();

await app.register(helmet, { contentSecurityPolicy: false });
await app.register(cors, { origin: config.corsOrigins });

registerAuth(app, {
  verifyApiKey,
  limiter,
  tickets,
  usage: usageRecorder,
  open: ['/v1/health', '/v1/status', '/v1/interact/live/', '/settings'],
});

await app.register(
  async (instance) => {
    await registerHealth(instance, {
      fetchClient,
      extractClient,
      browserPool,
      remoteCdpConfigured: Boolean(config.remoteCdpUrl),
      detectLocal,
      searxngUrl: config.searxngUrl,
    });
    await registerStatus(instance);
    await registerScrape(instance, {
      fetchClient,
      extractClient,
      browserPool,
      proxyUrl: config.proxyUrl,
      allowPrivateUrls: config.allowPrivateUrls,
      encryptionKey: providerEncryptionKey,
      defaultMaxAgeMs: config.scrapeDefaultMaxAgeMs,
    });
    await registerParse(instance, {
      extractClient,
      maxUploadBytes: config.parseMaxUploadMb * 1024 * 1024,
      maxInFlight: config.parseMaxInflight,
      userAgent: config.userAgent,
      encryptionKey: providerEncryptionKey,
    });
    await registerMetadata(instance, {
      extractClient,
      maxUploadBytes: config.parseMaxUploadMb * 1024 * 1024,
      maxInFlight: config.parseMaxInflight,
      userAgent: config.userAgent,
    });
    await registerExtract(instance, {
      fetchClient,
      extractClient,
      browserPool,
      proxyUrl: config.proxyUrl,
      allowPrivateUrls: config.allowPrivateUrls,
      encryptionKey: providerEncryptionKey,
    });
    await registerKeys(instance, { adminToken: config.internalAdminToken, publicUrl: config.publicUrl });
    await registerProviders(instance, { encryptionKey: providerEncryptionKey, instanceConfigured, detectLocal });
    await registerMap(instance, {
      fetchClient,
      extractClient,
      userAgent: config.userAgent,
      allowPrivateUrls: config.allowPrivateUrls,
    });
    await registerCrawl(instance, {
      fetchClient,
      extractClient,
      userAgent: config.userAgent,
      allowPrivateUrls: config.allowPrivateUrls,
      defaultModel: process.env['HELIX_LLM_MODEL'] ?? 'unset',
      limits: {
        defaultLimit: config.crawlDefaultLimit,
        maxLimit: config.crawlMaxLimit,
        maxDepth: config.crawlMaxDepth,
        respectRobots: config.respectRobots,
      },
    });
    await registerBatch(instance, { allowPrivateUrls: config.allowPrivateUrls });
    await registerJobs(instance);
    await registerJobLadder(instance);
    await registerJobCost(instance);
    await registerVectors(instance, { extractClient });
    await registerUsage(instance);
    await registerSearch(instance, {
      provider: searchProvider,
      fetchClient,
      extractClient,
      browserPool,
      maxResults: config.searchMaxResults,
      scrapeConcurrency: config.searchScrapeConcurrency,
      cacheTtlMs: config.searchCacheTtlMs,
      maxDurationMs: config.searchMaxDurationMs,
    });
    await registerImageSheet(instance, {
      provider: searchProvider,
      maxResults: config.searchMaxResults,
      maxDurationMs: config.searchMaxDurationMs,
    });
    await registerMonitor(instance, {
      store: monitorStore,
      scheduler: monitorScheduler,
      minIntervalSeconds: config.monitorMinIntervalSeconds,
      allowPrivateUrls: config.allowPrivateUrls,
    });
    await registerInteract(instance, { sessions, extractClient, publicUrl: config.publicUrl });
    await registerAgent(instance, { extractClient, encryptionKey: providerEncryptionKey });
    await registerEnrich(instance, {
      fetchClient,
      extractClient,
      browserPool,
      searchProvider,
      encryptionKey: providerEncryptionKey,
      concurrency: config.searchScrapeConcurrency,
    });
    await registerDiff(instance, {
      fetchClient,
      extractClient,
      browserPool,
      allowPrivateUrls: config.allowPrivateUrls,
    });
    await registerProfiles(instance);
    await registerScreenshot(instance, {
      fetchClient,
      extractClient,
      browserPool,
      proxyUrl: config.proxyUrl,
      allowPrivateUrls: config.allowPrivateUrls,
    });
    await registerPdfAssess(instance, {
      extractClient,
      maxUploadBytes: config.parseMaxUploadMb * 1024 * 1024,
      userAgent: config.userAgent,
    });
    await registerRobots(instance, { userAgent: config.userAgent, allowPrivateUrls: config.allowPrivateUrls });
    await registerDocument(instance);
  },
  { prefix: '/v1' },
);

await registerInternal(app, { adminToken: config.internalAdminToken, publicUrl: config.publicUrl });

const settingsEnvValues: Record<string, unknown> = {
  browserMaxContexts: config.browserMaxContexts,
  browserRecycleAfter: config.browserRecycleAfter,
  interactMaxSessions: config.interactMaxSessions,
  interactIdleTimeoutSeconds: config.interactIdleTimeoutSeconds,
  interactHardTimeoutSeconds: config.interactHardTimeoutSeconds,
  respectRobots: config.respectRobots,
  maxHostConcurrency: config.maxHostConcurrency,
  minHostConcurrency: config.minHostConcurrency,
  crawlSessionPoolSize: config.crawlSessionPoolSize,
  crawlSessionMaxBlocks: config.crawlSessionMaxBlocks,
  crawlDefaultLimit: config.crawlDefaultLimit,
  crawlMaxLimit: config.crawlMaxLimit,
  crawlMaxDepth: config.crawlMaxDepth,
  searchMaxResults: config.searchMaxResults,
  searchScrapeConcurrency: config.searchScrapeConcurrency,
  searchCacheTtlMs: config.searchCacheTtlMs,
  searchMaxDurationMs: config.searchMaxDurationMs,
  scrapeDefaultMaxAgeMs: config.scrapeDefaultMaxAgeMs,
  parseMaxUploadMb: config.parseMaxUploadMb,
  parseMaxInflight: config.parseMaxInflight,
  monitorMinIntervalSeconds: config.monitorMinIntervalSeconds,
  monitorConcurrency: config.monitorConcurrency,
  monitorRetainSnapshots: config.monitorRetainSnapshots,
  monitorRetainDays: config.monitorRetainDays,
  monitorRetainChecks: config.monitorRetainChecks,
  resultTtlHours: config.resultTtlHours,
  webhookMaxAttempts: config.webhookMaxAttempts,
  userAgent: config.userAgent,
  logLevel: config.logLevel,
  corsOrigins: config.corsOrigins,
  allowPrivateUrls: config.allowPrivateUrls,
  browserEngine: config.browserEngine,
  remoteCdpUrl: config.remoteCdpUrl,
  searxngUrl: config.searxngUrl,
};

await registerSettings(app, {
  adminToken: config.internalAdminToken,
  envValues: settingsEnvValues,
  live: { browserPool, sessions },
  encryptionKey: providerEncryptionKey,
  publicUrl: config.publicUrl,
});

await registerMcp(app, { prefix: '/v1', tickets, only: config.mcpTools, version: API_VERSION });
if (config.staticDir) await registerStatic(app, { dir: config.staticDir });

const start = async (): Promise<void> => {
  try {
    const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
    const result = await migrate(migrationsDir, app.log);
    if (result.applied.length > 0) {
      app.log.info({ applied: result.applied }, 'migrations applied');
    }

    if (config.bootstrapKey) {
      await ensureBootstrapKey(config.bootstrapKey);
      app.log.info('bootstrap API key registered');
    } else {
      app.log.warn(
        'HELIX_BOOTSTRAP_KEY is not set — no API key exists yet, so every request will be rejected. ' +
          'Set it and restart, or insert a key directly.',
      );
    }


    void crawlWorker.start();
    void crawlWebhookDispatcher.start();
    await monitorScheduler.start();
    monitorWebhookDispatcher.start();
    sessions.startSweeper();
    statusSampler.start();
    usageRecorder.start();

    setInterval(() => {
      void pruneUsage(new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)).catch((error: unknown) =>
        app.log.warn({ error }, 'usage retention sweep failed'),
      );
    }, 60 * 60 * 1000).unref();
    startSweeper({ ttlHours: config.resultTtlHours, vacuum: config.db === 'pglite', logger: app.log });

    await app.listen({ port: config.port, host: config.host });
    app.log.info(
      { port: config.port },
      'Helix API listening. Provider credentials are read from the environment; Helix calls your models with your keys.',
    );
  } catch (error) {
    app.log.error(error, 'failed to start');
    await closePool().catch(() => undefined);
    process.exit(1);
  }
};

let shuttingDown = false;
const shutdown = (reason: string): void => {
  if (shuttingDown) return;
  shuttingDown = true;
  app.log.info({ reason }, 'shutting down');
  setTimeout(() => process.exit(0), 8_000).unref();

  const within = (work: Promise<unknown>, ms: number): Promise<unknown> =>
    Promise.race([work.catch(() => undefined), new Promise((resolve) => setTimeout(resolve, ms).unref())]);

  void (async () => {
    crawlWorker.stop();
    monitorScheduler.stop();
    monitorWebhookDispatcher.stop();
    crawlWebhookDispatcher.stop();
    statusSampler.stop();
    usageRecorder.stop();
    await usageRecorder.flush().catch(() => undefined);
    await within(sessions.closeAll(), 2_000);
    await within(app.close(), 3_000);
    await closePool().catch(() => undefined);
    await within(camoufoxReady.then((server) => server?.stop()), 3_000);
    await browserPool.close().catch(() => undefined);
    process.exit(0);
  })();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => shutdown(signal));
}
process.on('message', (message: unknown) => {
  if (typeof message === 'object' && message !== null && (message as { type?: unknown }).type === 'shutdown') {
    shutdown('ipc');
  }
});

await start();
