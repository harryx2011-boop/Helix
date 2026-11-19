import { describe, expect, it, vi } from 'vitest';
import { LADDER, RENDER_TIERS, STEALTH_TIERS, TIER_ORDER } from './ladder.js';
import { runPipeline, type PipelineDeps } from './pipeline.js';
import { registerRung, type RungRunner } from './rungs.js';
import { StealthRobots } from './stealth-policy.js';
import { TierMemory } from './tier-memory.js';
import type { FetchClient } from '../fetch/client.js';
import type { ExtractClient } from '../extract/client.js';

const ARTICLE_TEXT = 'Real article text about a real topic. '.repeat(30);
const ARTICLE = `<html><body><article>${ARTICLE_TEXT}</article></body></html>`;
const CHALLENGE = `<html><head><title>Just a moment...</title></head>
<body><div class="cf-browser-verification">Checking your browser before accessing</div></body></html>`;
const EMPTY_SHELL = '<html><body><div id="root"></div></body></html>';
const URL_A = 'https://example.com/a';

function fetchClient(fetched: string, rendered: string): FetchClient {
  return {
    fetch: vi.fn(async () => ({ success: true, status: 200, headers: {}, body: fetched, timingMs: 5 })),
    render: vi.fn(async () => ({ success: true, status: 200, headers: {}, body: rendered, finalUrl: URL_A, timingMs: 5 })),
    health: vi.fn(async () => true),
  } as unknown as FetchClient;
}

const extractClient = {
  extract: vi.fn(async ({ html }: { html: string }) => {
    const text = html.includes('Real article') ? ARTICLE_TEXT : '';
    return { markdown: text, text, links: [], extractorUsed: 'trafilatura', contentHash: 'h' };
  }),
  health: vi.fn(async () => true),
} as unknown as ExtractClient;

function camoufox(body = ARTICLE): RungRunner & { attempt: ReturnType<typeof vi.fn> } {
  return {
    available: () => true,
    attempt: vi.fn(async () => ({ facts: { statusCode: 200, headers: {}, body }, finalUrl: URL_A })),
  };
}

const deps = (over: Partial<PipelineDeps>): PipelineDeps => ({
  fetchClient: fetchClient(CHALLENGE, CHALLENGE),
  extractClient,
  ...over,
});

const auto = { url: URL_A, formats: ['markdown' as const] };

describe('the ladder registry (plan step B10)', () => {
  it('S27: lists five rungs in order; browser, camoufox and real are stealth and render rungs', () => {
    expect(TIER_ORDER).toEqual(['plain', 'tls', 'browser', 'camoufox', 'real']);
    expect(LADDER.map((rung) => rung.id)).toEqual(TIER_ORDER);
    expect([...STEALTH_TIERS]).toEqual(['browser', 'camoufox', 'real']);
    expect([...RENDER_TIERS]).toEqual(['browser', 'camoufox', 'real']);
  });

  it('S28: a rung with no runner is skipped, so a block at browser is the end', async () => {
    const result = await runPipeline(auto, deps({}));
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.reason).toBe('challenge');
    expect(result.tiersAttempted).toEqual(['tls', 'browser']);
  });

  it('S29: auto climbs from a blocked browser rung to a rung that has a runner', async () => {
    const runner = camoufox();
    const result = await runPipeline(auto, deps({ rungs: { camoufox: runner } }));
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.tier).toBe('camoufox');
    expect(result.tiersAttempted).toEqual(['tls', 'browser', 'camoufox']);
    expect(result.escalations.at(-1)?.reason.startsWith('blocked')).toBe(true);
    expect(runner.attempt).toHaveBeenCalledTimes(1);
  });

  it('S30: missing content without a block does not enter a block-only rung', async () => {
    const runner = camoufox();
    const result = await runPipeline(
      auto,
      deps({ fetchClient: fetchClient(EMPTY_SHELL, EMPTY_SHELL), rungs: { camoufox: runner } }),
    );
    expect(result.tiersAttempted).toEqual(['tls', 'browser']);
    expect(runner.attempt).not.toHaveBeenCalled();
  });

  it('S31: the host is remembered, so the next auto request starts at the stealth rung', async () => {
    const runner = camoufox();
    const shared = deps({ rungs: { camoufox: runner }, tierMemory: new TierMemory() });
    await runPipeline(auto, shared);
    const second = await runPipeline(auto, shared);
    expect(second.success).toBe(true);
    if (!second.success) return;
    expect(second.tiersAttempted).toEqual(['camoufox']);
  });

  it('S32: robots.txt gates the new rungs like the browser rung', async () => {
    const runner = camoufox();
    const gate = new StealthRobots();
    gate.configure({ forUrl: async () => ({ isAllowed: () => false }) });
    const memory = new TierMemory();
    memory.learn(URL_A, 'camoufox');
    const result = await runPipeline(auto, deps({ rungs: { camoufox: runner }, tierMemory: memory, stealthRobots: gate }));
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.reason).toBe('robots_denied');
    expect(runner.attempt).not.toHaveBeenCalled();
  });

  it('S33: a remembered rung whose runner is gone is not used as the floor', async () => {
    const memory = new TierMemory();
    memory.learn(URL_A, 'camoufox');
    const result = await runPipeline(auto, deps({ fetchClient: fetchClient(ARTICLE, ARTICLE), tierMemory: memory }));
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.tiersAttempted).toEqual(['tls']);
  });

  it('S34: a request that needs a full browser stays on the browser rung', async () => {
    const runner = camoufox();
    const result = await runPipeline({ ...auto, waitFor: 500 }, deps({ rungs: { camoufox: runner } }));
    expect(result.success).toBe(false);
    expect(runner.attempt).not.toHaveBeenCalled();
  });
});

describe('the camoufox rung registration (plan step B11)', () => {
  it('S47: a runner registered at boot serves the camoufox rung, and unregistering removes it', async () => {
    const runner = camoufox();
    const unregister = registerRung('camoufox', runner);
    try {
      const result = await runPipeline(auto, deps({}));
      expect(result.success).toBe(true);
      expect(result.tiersAttempted).toEqual(['tls', 'browser', 'camoufox']);
      expect(runner.attempt).toHaveBeenCalledTimes(1);
    } finally {
      unregister();
    }
    expect((await runPipeline(auto, deps({}))).tiersAttempted).toEqual(['tls', 'browser']);
  });

  it('S55: an explicit camoufox tier with nothing installed fails and says so', async () => {
    const result = await runPipeline({ ...auto, tier: 'camoufox' }, deps({}));
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).toContain('tier camoufox is not installed on this instance');
  });
});
