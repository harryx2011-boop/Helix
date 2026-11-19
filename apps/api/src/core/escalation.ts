/**
 * Fetch-tier escalation.
 *
 * The rungs live in `ladder.ts`. The three every install has, cheapest first:
 *
 *   plain       ~5ms     raw HTTP, no TLS mimicry
 *   tls        ~50ms     coherent JA4 + HTTP/2 settings (helix-scrape /fetch)
 *   browser   ~2-5s      full render: helix-scrape's patched Chromium (/render),
 *                        or the Playwright pool when the request needs a
 *                        screenshot, actions or a phone layout
 *
 * v3 dropped lightpanda and camoufox; their names, and `chromium` (the old
 * name of the browser rung), are still accepted and mapped by `normalizeTier`.
 *
 * The rule that matters: escalate on EVIDENCE, never on a guess about the
 * framework a site uses. Next.js, Nuxt and SvelteKit routinely server-render
 * real content, so "detected React, therefore browser" burns the expensive tier
 * on pages a plain fetch already answered. What we test is whether the content
 * is actually present.
 */

import { detectBlock, type ResponseFacts } from './block-detection.js';
import { TIER_ORDER, TOP_TIER, rungOf, type Tier } from './ladder.js';

export { TIER_ORDER, type Tier } from './ladder.js';

/** Tier names a request may carry: the ladder, `auto`, and the names v3 retired. */
export const REQUEST_TIERS = ['auto', 'plain', 'tls', 'browser', 'lightpanda', 'chromium', 'camoufox'] as const;
export type RequestTier = (typeof REQUEST_TIERS)[number];

/**
 * A request's tier on the v3 ladder.
 *
 * Old names keep working (stored monitors and crawls carry them): `chromium`
 * is the same rung under its old name; `lightpanda` and `camoufox` are gone,
 * so they get the browser rung and a warning instead of a 400.
 */
export function normalizeTier(tier: RequestTier): {
  tier: Exclude<RequestTier, 'chromium' | 'lightpanda' | 'camoufox'>;
  warning?: string;
} {
  if (tier === 'chromium') return { tier: 'browser' };
  if (tier === 'lightpanda' || tier === 'camoufox') {
    return {
      tier: 'browser',
      warning: `tier: the ${tier} tier was removed in v3; the request ran on the browser tier.`,
    };
  }
  return { tier };
}

/** The ceiling when a caller does not set one: the top of the ladder. */
export const DEFAULT_MAX_TIER: Tier = TOP_TIER;

export interface Capabilities {
  screenshot?: boolean;
  actions?: boolean;
  visualLayout?: boolean;
  pdfRender?: boolean;
  waitFor?: number;
  proxy?: boolean;
}

export interface EscalationDecision {
  escalate: boolean;
  nextTier?: Tier;
  reason: string;
}

/** Anything visual or script-dependent needs a rung marked `fullBrowser`. */
export function tierSupports(tier: Tier, caps: Capabilities): boolean {
  const needsBrowser =
    caps.screenshot ||
    caps.actions ||
    caps.visualLayout ||
    caps.pdfRender ||
    (caps.waitFor !== undefined && caps.waitFor > 0);
  return needsBrowser ? rungOf(tier).fullBrowser : true;
}

export function minimumViableTier(caps: Capabilities): Tier {
  for (const tier of TIER_ORDER) {
    if (tier === 'plain') continue;
    if (tierSupports(tier, caps)) return tier;
  }
  return DEFAULT_MAX_TIER;
}

const MIN_CONTENT_CHARS = 200;
const MIN_SHORT_PAGE_CHARS = 40;
const SHORT_PAGE_SLACK_CHARS = 100;

const EMPTY_ROOT = /<div[^>]+id=["'](root|app|__next|__nuxt)["'][^>]*>\s*<\/div>/i;
const JS_REQUIRED = /(enable|turn on) javascript|javascript is (required|disabled)|requires javascript/i;

function visibleText(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scriptHeavy(html: string): boolean {
  const scriptBytes = (html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) ?? []).join('').length;
  return html.length > 0 && scriptBytes / html.length > 0.9;
}

export function contentLooksAbsent(html: string, extractedText?: string): boolean {
  if (extractedText !== undefined) {
    const text = extractedText.trim();
    if (text.length >= MIN_CONTENT_CHARS) return false;
    return (
      text.length < MIN_SHORT_PAGE_CHARS ||
      EMPTY_ROOT.test(html) ||
      JS_REQUIRED.test(html) ||
      scriptHeavy(html) ||
      visibleText(html).length - text.length > SHORT_PAGE_SLACK_CHARS
    );
  }

  if (EMPTY_ROOT.test(html)) return true;
  if (visibleText(html).length < MIN_CONTENT_CHARS) return true;
  return scriptHeavy(html);
}

export interface EscalationInput {
  currentTier: Tier;
  response: ResponseFacts;
  capabilities: Capabilities;
  maxTier?: Tier;
  /** Whether a rung can run here (it has a runner). Default: every rung. */
  available?: (tier: Tier) => boolean;
}

export function shouldEscalate(input: EscalationInput): EscalationDecision {
  const { currentTier, response, capabilities, maxTier = DEFAULT_MAX_TIER, available = () => true } = input;

  const currentIndex = TIER_ORDER.indexOf(currentTier);
  const ceilingIndex = TIER_ORDER.indexOf(maxTier);

  if (currentIndex >= ceilingIndex) {
    return { escalate: false, reason: 'already at the maximum permitted tier' };
  }

  const next = (from: number, blocked: boolean): Tier | undefined => {
    for (let i = from + 1; i <= ceilingIndex; i++) {
      const tier = TIER_ORDER[i];
      if (!tier || !tierSupports(tier, capabilities) || !available(tier)) continue;
      if (blocked || rungOf(tier).entersOn === 'evidence') return tier;
    }
    return undefined;
  };

  const verdict = detectBlock(response);
  if (verdict.blocked) {
    const nextTier = next(currentIndex, true);
    return nextTier
      ? {
          escalate: true,
          nextTier,
          reason: `blocked (${verdict.detectedBy.join(', ')})`,
        }
      : { escalate: false, reason: 'blocked, but no higher tier is available' };
  }

  if (contentLooksAbsent(response.body, response.extractedText)) {
    const nextTier = next(currentIndex, false);
    return nextTier
      ? { escalate: true, nextTier, reason: 'content absent from raw HTML' }
      : { escalate: false, reason: 'content absent, but no higher tier is available' };
  }

  return { escalate: false, reason: 'content present' };
}
