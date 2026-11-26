# context.md history: 2026-09
Entries moved unchanged out of context.md by ~/.claude/scripts/context-rotate.mjs (rules/context-budget.md). Search this file with qmd or grep; never read it whole.

## Persona — split out of this repo (2026-09-12)

**Persona no longer lives here.** It is a standalone repo at `D:\Persona`, with its own git
history starting at the split. Helix keeps no link to it: the nav row, the footer row and
`PERSONA_URL` in `lib/mode.ts` are gone, and so are the three hosted migrations that carried
its tables (`0002_persona`, `0004_persona_sync`, `0009_persona_share_origin`) — `schema.sql`
and `schema-idempotent.sql` are regenerated without them.

The split also removed Persona's last server dependency. It had no accounts already; the only
database-backed feature was share links, so those became self-contained URLs — the snapshot is
deflated into the `/s/<token>` path itself, no upload and no backend. Forks, favourites, values
and settings were already localStorage and are unchanged.

Two things are deliberately **not** done: the `persona_*` tables still exist in the live
Supabase project (dropping them is a destructive action needing owner approval), and
`apps/dashboard/lib/supabase/database.types.ts` still declares them because it is generated
from that live database. Both resolve together when the tables are dropped.

The rest of this section is the historical record from when Persona lived in `apps/persona`.

`apps/persona` was its own Next.js app in the workspace (Inter + JetBrains Mono, black primary, blue only for actions, eleven role tints; tokens in `app/globals.css` as `--p-*` plus shadcn hsl aliases so the copied `components/ui/*` work). The catalog is files: `content/roles.json`, `content/personas/<role>/<slug>.md` (frontmatter + body with `{{TOKENS}}`), `content/guides/*.md` (config-keys block + steps), loaded by the server-only `lib/catalog.ts` and gated by `pnpm check:content` (`node --conditions=react-server` because `server-only` throws outside Next). `lib/placeholders.ts` is the deterministic engine (scan, alias the wizard-era `Q1.1_*` names onto the guides' keys, fill, segment); `lib/store.ts` is local-first state (forks, favourites, template values, settings) in localStorage with a cross-component change event; Phase 4 merges it into the `persona_*` tables. GOTCHA: gray-matter parses `date: 2026-09-02` as a Date, which React refuses to render; the loader normalises history dates to ISO days. Vercel project `persona-ai` on **persona-helix.vercel.app** — `persona-ai.vercel.app` belongs to another account's "AI Interviewer" site and returns 409 on attach — (root `apps/persona`, deployed from the repo root with `VERCEL_PROJECT_ID` set, since `.vercel/` at the root belongs to helixapi-dev).

**Persona 1.6.0 (2026-09-05): the library rebalance, the last item of `PERSONA-REVAMP.md`.** The four thin departments each gain three roles rather than more variants of the roles they had: Sales adds Sales Engineering, Revenue Operations and Partnerships; Security adds Application Security, Vendor Security and Detection Engineering; Legal adds Contract Review, Privacy Operations and IP and Licensing; Education adds Course Design, Assessment and Feedback and Academic Advising. Twelve roles, thirty-six personas (a default and two competing stances each), a platform guide and an LLM guide per role, written by a twelve-agent sonnet fleet against one brief that restates the Support Agent bar (six sections in order, 900 to 1,300 words, exact output templates, placeholder-driven thresholds, both refusal lines, checkable escalation triggers, every `{{KEY}}` declared and used). The library is now 48 roles, 148 personas, 302 guides, 995 placeholders; `check:content` is green and `INDEX.md`, `/api/personas` and `/skill.md` all carry the new roles by construction. Adjacencies the writers checked and kept distinct: Privacy Operations executes requests where the existing Legal variant reviews policies; Application Security reviews for defects where Code Review's security variant reviews a PR; Academic Advising handles requirements where Education and Tutoring teaches. Not touched: the twelve pre-existing guide files that carry a UTF-8 BOM and CRLF from an earlier session.

**Persona 1.5.0 (2026-09-05, Track 3 of `PERSONA-REVAMP.md`): the agent surface, standalone.** Persona was already infrastructure for this machine's agents (`~/.claude/rules/persona-agents.md` grepped `content/INDEX.md`); it is now a public surface, with nothing in `apps/api` and no MCP tool. `lib/agent-api.ts` derives everything from `content/`, so no route can name a persona that does not exist. `GET /api/personas` (static, CORS `*`, cached an hour at the edge) returns roles and every persona with tone, platforms, version, placeholder keys with labels, hints and defaults, and both URLs. `GET /api/personas/<role>/<slug>` returns the persona as JSON (body, placeholders, guides with their config keys, history) or the system prompt alone as `text/markdown` on `?format=md` or an `Accept` that asks for it, with the version in an `x-persona-version` header; unknown pairs are a JSON 404. `GET /skill.md` is a generated SKILL.md in the shape of Helix's `lib/skill.ts`: the frontmatter, where the file lives per harness, the three calls (list, fetch, fill), how to place the body first in a system prompt, and a directory of every persona with its keys, so a well-behaved agent needs no second request. The landing footer links it as "For agents". The harness rule now fetches the index and the body from the site, with the `INDEX.md` grep as the offline fallback. Verified on 4200: index and detail JSON shapes, both markdown paths, 404s, and a 322-line skill file listing all 112 personas; tsc and lint clean.

**Persona 1.4.0 (2026-09-05, Track 2 of `PERSONA-REVAMP.md`): the visual and IA revamp, measured against the Helix landing with Persona's own palette.** What travelled from Helix is structure and motion grammar, not colour: `components/marketing/frame.tsx` gives the landing a framed column (full-height hairlines at sm+), `FrameBand` dividers carrying an ambient strip, and `SectionHeader`, which puts the mono index (`[ 01 / 04 ] · the library`) beside the heading at lg and below it on mobile, never above it (the owner rule). `components/marketing/ambient.tsx` ports the two-`<pre>` field contract (`TokenRain`, `PixelSquares`, `AsciiFluid`, `ScrollStrip`) with Persona-shaped tokens (`{{COMPANY_NAME}}`, `role:`, `tone:`, `v3`) on new `--p-illus` / `--p-blue-60` tokens; every field is in-view gated and settles under reduced motion. Buttons follow Helix: `PillLink` primary is ink with `shadow-btn` deepening on hover, secondary is an ink wash (`--p-wash`), and every hover lift on the marketing surface became a shadow change. The landing reorders to lead with breadth: hero (role pill kept, fluid flanks at lg) → the roles grid → the wizard (card only; its copy moved into the page) → one app mockup → four capabilities in a hairline row (share links join the three) → a closing band. The second and third mockups (`wizard-mockup`, `editor-mockup`, their `animated-cursor` and `browser-window`) are deleted; they rendered blank under scroll gating and their 385px panels were the source of the horizontal overflow at 390. App shell: the sidebar's three tabs are gone; it is Search and filters, then a collapsible **Library** group with a fork count, then a footer holding the theme switch (the only setting left) and the Helix credit; the mobile sheet reuses the same body. Role page: "Fill in the blanks" is the one primary, "Open in editor" the wash secondary, Copy moved into the menu. Share landing gets a mono `shared · date` chip. Also: `min-height: 100dvh` on body and `h-dvh` on the sidebar (tastemaker's viewport-height gate), the wizard demo's sample company renamed off "Acme". Verified: tsc, lint, `check:content`; the tastemaker anti-slop scan and motion audit run over the changed paths (remaining findings are the marketing loops and the global reduced-motion rule, both intentional); screenshots at 1440 and 390 for `/`, `/roles`, `/roles/support-chat` (`apps/persona/.screenshots/track2-after-*.png`, no overflow at either width); the 14-step Track 1 e2e still passes with the sidebar assertion updated to the theme switch.

**Persona 1.3.0 (2026-09-05, Track 1 of `PERSONA-REVAMP.md`): the loop closes, without accounts.** Decided the same day: no accounts ever (Phase 4 is dead, `@clerk/nextjs` removed from the app), no "Try it", the editor ceiling is code blocks plus tables, the current icon stays, and the visual track measures against the Helix landing while keeping the sibling palette and the hero role pill. Shipped: **share links** (`POST /api/share` freezes title, body, values and slug origin into `persona_shares` under a 24-char `base64url` token; `/s/[token]` resolves server-side only, renders with the sharer's values substituted, is `noindex`, and offers Fork this / Copy; migration `0009_persona_share_origin.sql` adds `role_slug`/`persona_slug`/`source_version` the way 0004 did for forks; `schema.sql` regenerated), a **version chip** under the fork title (`/api/catalog` now returns `version`; "Based on Support Agent v3", plus "v4 available" and a start-from-latest link when the catalog moved), **tables** in the editor (`@tiptap/extension-table*`, insert 3×3 with a header row, row/column/delete actions only while inside a table; `lib/fork.ts` parses and serialises pipe tables, `\|` escaped in cells, and a table inserted while the cursor sat in a list item is hoisted after the list instead of being flattened into raw `<th>` text, which is what happened first; `.txt` export lays tables out in aligned columns; the print route renders them with the existing CSS), and the dead **Settings API key** field removed with a one-time scrub of any key a browser still held. Three pre-existing converter bugs surfaced by the round-trip and fixed: intraword underscores were italicised, so `{{HELP_CENTER_URL}}` came back from the editor as `{{HELP*CENTER*URL}}` (tokens are now excluded from inline rules and `_` needs a word boundary); `^\s*` in the plain-text list strip ate the blank line before every list; lists serialised loose. Verified live on 4200: a 14-step Playwright run (`apps/persona/.screenshots/e2e-track1.mjs`) covering fork → table → autosave → four exports → print → share → fork from a fresh browser → 390px overflow; tsc, lint, `check:content` clean; migrations 0008 (pending from 1.11.1) and 0009 pushed to the live Supabase project; a Vercel preview build green. **Not done:** the `persona-ai` Vercel project still lacks `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_SECRET_KEY` (the CLI write was blocked in this session), so shares answer 503 `not_configured` on the deploy until Harry adds them, and production has not been promoted.

## Setup prompt and the Exa read (2026-09-02)

`research/18-exa.md` is the Exa teardown: what an agent-first search company states as principles (content not links, freshness as a parameter, speed tiers, a setup prompt written for the agent rather than the person) and what Helix adopts. Adopted the same day, all docs/copy: the generated SKILL.md preamble (`lib/skill.ts`) now says where the file lives per harness and carries a secret-handling rule; `lib/setup-prompt.ts` is a prompt written for the agent (install the skill first, presence-check the key without printing it, smoke-test with a status code, then optionally wire MCP); the Setup section's "Agent onboarding" panel shows it with a copy button above the cURL. Deliberately NOT adopted: Exa's benchmark and speed claims, which the claims guard forbids. Two API ideas are parked, not built: a cache-age ceiling on scrape/crawl (`maxAgeHours`-shaped) and search-by-URL on `/v1/search`.

`components/marketing/setup-prompt.tsx` is the hero's split pill under the CTA pair: "Copy setup prompt" on the left, the three harness marks plus a chevron on the right opening OPEN IN → Claude Code · Codex · Cursor, then View SKILL.md. Cursor uses its documented MCP install deep link (`cursor://anysphere.cursor-deeplink/mcp/install`, config base64); Claude Code and Codex have no install scheme, so those items copy the prompt and go to `/docs/agents`. Marks in `public/agents/*.png` (Google favicon service, verified by eye: Claude starburst, OpenAI blossom for Codex, Cursor cube). GOTCHA: Radix portals the menu to `<body>`, outside `[data-surface='marketing']`, so the `m-*` tokens were undefined and the menu rendered see-through — the content carries `data-surface="marketing"` and an inline surface background. Exa's own docs page, fetched raw, has no such dropdown (one code block titled "Copy this setup prompt into your agent"); the split pill is Helix's shape.

## One database: Supabase back, with the API's own tables (2026-09-02)

The 2026-08-29 removal below was right about duplication and wrong about the remedy. Hosted mode now has **one Postgres**: the hosted API's `DATABASE_URL` is the Supabase project's direct connection, `apps/api/migrations` run there at boot, and the dashboard's server routes insert into the API's `api_keys` table (`profile_id` added by `supabase/migrations/0001_hosted_identity.sql`) — a key created at `/app/keys` authenticates on the next request with no mirror. `lib/supabase/server.ts` (service role, `server-only`), `lib/profiles.ts` (ensureProfile, createApiKey/list/revoke by profile), `app/api/webhooks/clerk/route.hosted.ts` (svix; `user.deleted` revokes keys before the cascade), `app/api/app/keys/*.hosted.ts` (401 signed-out, **503 `not_configured`** when Supabase is absent, which the keys page treats as "fall back to the instance/ephemeral flow"). Self-host is untouched; both `tsc` modes and lint pass. `@supabase/supabase-js` pinned exactly.

RLS is on for all 24 public tables (the API connects as owner, unaffected). Policies exist only where a signed-in browser should read directly: own profile, own keys (table grant revoked and re-granted column by column so `key_hash` is never readable — a column-level REVOKE alone is a no-op under Supabase's default table grants), own jobs and monitors, Persona's own rows. `current_clerk_user_id()` reads `sub` from `request.jwt.claims` (Clerk as Supabase third-party auth). Verified on a scratch Postgres 18: `schema.sql` applies clean; user A sees only A's keys/forks and cannot select `key_hash`; unauthenticated sees nothing; `migrate()` against the seeded DB reports 8 skipped; on an empty DB reports 8 applied then the hosted files push on top; the pre-fix 001 checksum is tolerated once and rewritten.

**`supabase/schema.sql` is generated** (`node supabase/build-schema.mjs`): API migrations + hosted migrations + a `schema_migrations` seed carrying each API file's sha256, so a project set up from it boots the API with nothing to apply. Fresh projects only (the API migrations lack IF NOT EXISTS). Regenerate whenever a migration lands on either side.

**pgvector bug, fixed.** `001_init.sql`'s chunks block put `$sql$` inside a `--` comment within a dollar-quoted string, terminating it early; the block was syntactically broken but unreachable everywhere so far (no pgvector). Supabase ships pgvector, so the first hosted boot would have died in migration 001. Fixed in place; `migrate.ts` carries `PRIOR_CHECKSUMS` so databases that recorded the old hash are not refused (`migrate.test.ts`, 4 tests; 810 API tests pass). Still not executed against a real pgvector server — parsed only.

DEPLOY.md is rewritten for this model (direct-connection `DATABASE_URL`, `schema.sql` in the SQL editor, Clerk third-party auth + webhook, `migration repair` for later pushes). PERSONA.md carried the Persona plan and `research/persona/` its PRD, content files, role-pill component and avatar; both moved to `D:\Persona` in the 2026-09-12 split.

## Modularity (2026-09-14)

Audited against the `## Code` rule in `~/.claude/CLAUDE.md` (full playbook:
`~/.claude/reference/modular-code.md`). Every number below was verified by command.
Scope note: `apps/persona` left this repo in `1978166` and was excluded.

- **MEDIUM — two parallel webhook implementations.** `apps/api/src/monitor/webhooks.ts` (191
  lines) and `apps/api/src/webhooks/dispatcher.ts` (296) + `signature.ts` (48) are independent
  implementations of one capability: HMAC-sign, deliver, exponential backoff, dead-letter,
  private-target refusal. `monitor/webhooks.ts:33` reimplements `signPayload` **byte-for-byte**
  from `signature.ts:12` —
  `createHmac('sha256', secret).update(\`${timestamp}.${body}\`).digest('hex')` — and imports
  `createHmac` directly at line 1 rather than importing the seam. It carries its own
  `BACKOFF_SECONDS` table too. At 535 lines this is well past the "few duplicated lines is
  fine" exemption. Fix: a shared `webhooks/core.ts` both construct against, leaving the two
  callers differing only in row-source query and event-type union.
  **Resolved in two steps.** `6ec5fc1` (2026-09-23): one `signPayload`, imported from
  `webhooks/signature.ts`. 2026-09-24: one retry policy. `BACKOFF_SECONDS` is gone; both
  dispatchers use `retryDelayMs` and `WEBHOOK_MAX_ATTEMPTS` (20) from `webhooks/deliveries.ts`,
  and `HELIX_WEBHOOK_MAX_ATTEMPTS` now governs monitor deliveries too. Deliberate behaviour
  change: monitor webhooks went from 10 attempts over ~4 days to 20 over ~3 days. The two
  dispatchers still differ in row source and retryability rules (monitor retries a 4xx; crawl
  dead-letters it); merging those was not asked for.
- **MEDIUM — `packages/sdk-ts/src/client.ts`.** 482 lines, **43** hand-written methods, one per
  API operation. Commit `fee9da1` ("the SDK finally reaches every endpoint") is direct evidence
  the tax was paid in arrears. The neighbouring `apps/api/src/mcp/` derives every MCP tool from
  `openapi.yaml` with zero hand-written registration — the same spec could populate the SDK.
  Mitigating: `HelixClient` is itself a stable narrow seam; the defect is how it is populated.
  **Resolved 2026-09-24 (SDK 1.6.2).** `src/client.ts` is generated by
  `packages/sdk-ts/codegen/generate.ts`, which reads `openapi.yaml` through the MCP loader
  (`apps/api/src/mcp/spec.ts`: `loadSpec`, `deref`, `flattenAllOf`). `codegen/methods.ts` is the
  registry: one row per method, holding only what the spec cannot say (public name, `types.ts`
  types, argument shapes); request mechanics are in `src/transport.ts`. Every spec operation is a
  row or sits in `NOT_IN_SDK` with a reason, or generation fails. `src/codegen.test.ts` (and
  `npm run check:generated`, and a new `sdk` CI job) fails when the spec, the table, `client.ts`
  or the README's method table drift. Public surface compared through the TypeScript checker:
  identical. Behaviour changes: path segments are now `encodeURIComponent`-encoded; a
  `metadataScrub` aborted by the caller now rethrows the `AbortError` like every other method
  (it was wrapped as `HelixApiError` status 0); `parse` upload parts follow the spec's field
  order. Still hand-written: `types.ts` (1,168 lines, not yet generated from the spec).
  13 spec operations have no SDK method yet, listed in `NOT_IN_SDK`.
- **LOW — `apps/extract/helix_extract/schema_gen.py:22`** imports `_anthropic_supports_output_format`,
  `_openai_wire_credentials`, `_resolve` from `llm.py`'s private namespace. Co-churn is real.
  Fix: promote to a public `provider_resolution.py`.
- **Not a finding —** `apps/api/src/providers/{cloud-models,verify}.ts` `switch (provider)`
  blocks are compiler-exhaustive TypeScript union switches with genuinely distinct per-arm
  logic and 1-2 commits of churn. Abstracting now would be speculative.

**Already right — copy these.** `apps/dashboard/lib/catalog.ts:41` is the model:
`ENDPOINTS: readonly EndpointDef[]` is the single registry, and marketing pages, sidebar,
playground tabs, docs CTAs and SKILL.md generation are all `.filter()`/`.map()` derivations of
it. `apps/api/src/mcp/` generates tools from the OpenAPI spec. `routes/document.ts:23`
dispatches through an `OPERATIONS` dict plus Fastify `inject()` rather than re-implementing
each operation. `search/providers.ts:415` is a clean `SearchProvider` seam with a
three-way factory. `apps/api/src/index.ts:16` — one `registerX(app)` per route module, pure
composition with no conditional logic.
- **Sitemap and robots (2026-10-17):** `apps/dashboard/app/sitemap.ts` already listed the public marketing and docs pages; added `app/robots.ts` (allow `/`, disallow `/api/` and `/app/`, names `${SITE_URL}/sitemap.xml`). Live https://helixapi-dev.vercel.app/robots.txt returned 404 before.

