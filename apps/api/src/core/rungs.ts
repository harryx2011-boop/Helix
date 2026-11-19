import { detectBlock } from './block-detection.js';
import type { Tier } from './ladder.js';
import type { PipelineDeps, PipelineOptions, TierAttempt } from './pipeline.js';
import { wantsChallengeRetry } from './stealth-policy.js';
import { resolveProfileForEngine, type BrowserPool } from '../browser/pool.js';
import { renderIdentity } from '../browser/profiles.js';

export interface RungRunner {
  available(deps: PipelineDeps): boolean;
  attempt(options: PipelineOptions, deps: PipelineDeps, hostIsWalled: boolean): Promise<TierAttempt>;
}

export type RungRunners = Partial<Record<Tier, RungRunner>>;

/**
 * Whether the browser tier must run on the Playwright pool rather than
 * helix-scrape's browser: anything Scrapling's fetch cannot produce or honour
 * (an image, a PDF, scripted actions, a phone or custom viewport, dark mode, a
 * non-Chromium engine), and an operator who pointed the render tier at a remote
 * CDP browser or another default engine. Routing these to the pool keeps every
 * option honoured instead of silently dropped. A caller's profile is not one of
 * them: `/render` applies it as the pool does (`renderIdentity`).
 */
export function needsPlaywright(options: PipelineOptions, pool?: BrowserPool): boolean {
  return (
    options.formats.includes('screenshot') ||
    options.formats.includes('pdf') ||
    (options.actions?.length ?? 0) > 0 ||
    options.mobile === true ||
    options.viewport !== undefined ||
    options.darkMode === true ||
    (options.renderEngine !== undefined && options.renderEngine !== 'chromium') ||
    (pool !== undefined && (pool.remoteBrowser || pool.defaultEngine !== 'chromium'))
  );
}

/** Browser-only options this request set that the tier serving it cannot apply, as warnings. */
export function unappliedBrowserOptions(options: PipelineOptions, servedBy: string): string[] {
  const names = [
    ...(options.stealth ? ['stealth'] : []),
    ...(options.solveCloudflare ? ['solveCloudflare'] : []),
  ];
  return names.map((name) => `${name} was not applied: it needs helix-scrape's browser, and ${servedBy}.`);
}

const http = (tier: 'plain' | 'tls'): RungRunner => ({
  available: () => true,
  async attempt(options, deps) {
    // The identity is the caller's profile; with none, helix-scrape's default,
    // which is fixed per tier.
    const identity = { url: options.url, proxy: options.proxy, tier, profile: options.profile };
    const callerCookie = Object.keys(options.headers ?? {}).some((h) => h.toLowerCase() === 'cookie');
    const jarCookie = callerCookie ? undefined : deps.cookieJar?.header(identity);
    const result = await deps.fetchClient.fetch({
      url: options.url,
      impersonate: tier === 'tls',
      profile: options.profile,
      proxy: options.proxy,
      headers: jarCookie ? { ...options.headers, Cookie: jarCookie } : options.headers,
      timeoutMs: options.timeout,
      allowPrivate: options.allowPrivate,
      signal: options.signal,
    });
    deps.cookieJar?.store(identity, result.setCookies);

    return {
      facts: {
        statusCode: result.status ?? 0,
        headers: result.headers,
        body: result.body ?? '',
      },
      setCookies: result.setCookies,
      profileUsed: result.profileUsed,
      transportError: result.error,
    };
  },
});

const browser: RungRunner = {
  available: () => true,
  async attempt(options, deps, hostIsWalled) {
    if (!needsPlaywright(options, deps.browserPool)) {
      // helix-scrape's browser is Chromium: a profile of another family is dropped, as on the pool.
      const resolved = resolveProfileForEngine(options.profile, 'chromium', deps.logger);
      const renderStarted = Date.now();
      const request = {
        url: options.url,
        proxy: options.proxy,
        headers: options.headers,
        timeoutMs: options.timeout,
        waitMs: options.waitFor,
        stealth: options.stealth,
        solveCloudflare: options.solveCloudflare,
        blockAds: options.blockAds,
        // Skipping images, fonts and media saves most of a render's transfer; a bot
        // wall can read the missing loads as a tell, so walled hosts get them all.
        disableResources: !hostIsWalled,
        allowPrivate: options.allowPrivate,
        identity: resolved.profile && renderIdentity(resolved.profile),
        signal: options.signal,
      };
      let rendered = await deps.fetchClient.render(request);
      const firstVerdict = rendered.success
        ? detectBlock({ statusCode: rendered.status ?? 0, headers: rendered.headers, body: rendered.body ?? '' })
        : undefined;
      if (wantsChallengeRetry({ solveCloudflare: options.solveCloudflare, reason: firstVerdict?.reason })) {
        const left = options.timeout === undefined ? undefined : options.timeout - (Date.now() - renderStarted);
        if (left === undefined || left > 0) {
          rendered = await deps.fetchClient.render({ ...request, solveCloudflare: true, timeoutMs: left });
        }
      }
      return {
        facts: { statusCode: rendered.status ?? 0, headers: rendered.headers, body: rendered.body ?? '' },
        finalUrl: rendered.finalUrl,
        profileUsed: rendered.profileUsed,
        challengeMs: rendered.challengeMs,
        ...(resolved.warnings.length > 0 ? { warnings: resolved.warnings } : {}),
        transportError: rendered.success ? undefined : (rendered.error ?? 'helix-scrape render failed'),
      };
    }

    if (!deps.browserPool) {
      return {
        facts: { statusCode: 0, headers: {}, body: '' },
        transportError: 'tier browser requested but no browser pool is configured',
      };
    }

    const rendered = await deps.browserPool.render({
      url: options.url,
      renderEngine: options.renderEngine,
      waitFor: options.waitFor,
      timeout: options.timeout,
      headers: options.headers,
      proxy: options.proxy,
      screenshot: options.formats.includes('screenshot'),
      screenshotOptions: options.screenshotOptions,
      viewport: options.viewport,
      blockAds: options.blockAds,
      blockResources: !hostIsWalled,
      pdf: options.formats.includes('pdf'),
      darkMode: options.darkMode,
      actions: options.actions,
      mobile: options.mobile,
      profile: options.profile,
      allowPrivate: options.allowPrivate,
      signal: options.signal,
    });

    return {
      facts: {
        statusCode: rendered.status ?? 0,
        headers: rendered.headers,
        body: rendered.html ?? '',
      },
      finalUrl: rendered.finalUrl,
      screenshot: rendered.screenshot,
      screenshotResult: rendered.screenshotResult,
      profileUsed: rendered.profileUsed,
      engineUsed: rendered.engineUsed,
      warnings: [
        ...unappliedBrowserOptions(options, 'this render ran on the Playwright pool'),
        ...(rendered.warnings ?? []),
      ],
      transportError: rendered.error,
    };
  },
};

const RUNNERS: RungRunners = { plain: http('plain'), tls: http('tls'), browser };

export function registerRung(tier: Tier, runner: RungRunner): () => void {
  RUNNERS[tier] = runner;
  return () => {
    if (RUNNERS[tier] === runner) delete RUNNERS[tier];
  };
}

export function runnerFor(tier: Tier, deps: PipelineDeps): RungRunner | undefined {
  const runner = deps.rungs?.[tier] ?? RUNNERS[tier];
  return runner?.available(deps) ? runner : undefined;
}

export function attemptRung(
  tier: Tier,
  options: PipelineOptions,
  deps: PipelineDeps,
  hostIsWalled: boolean,
): Promise<TierAttempt> {
  const runner = runnerFor(tier, deps);
  if (runner) return runner.attempt(options, deps, hostIsWalled);
  return Promise.resolve({
    facts: { statusCode: 0, headers: {}, body: '' },
    transportError: `tier ${tier} is not installed on this instance`,
  });
}
