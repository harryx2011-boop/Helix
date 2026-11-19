# Ladder registry (stealth-ladder plan, step B10)

Plan: `docs/plans/2026-11-18-stealth-ladder.md`, step 10. Harry's answers 3, 6, 8, 9.

## Goal

The fetch ladder is a list of rungs in one module. A new rung is one entry in that list plus one runner (the code that performs the rung). Nothing else names the rung: not the escalation rule, the robots gate, the crawl worker or the tier memory.

This step adds the rungs `camoufox` and `real` to the list. Their runners arrive in B11 and B12. A rung with no runner is skipped, so behaviour on the wire does not change in this step.

## Rung fields

| Field | Meaning |
|---|---|
| `id` | the tier name |
| `stealth` | robots-gated (answer 8) |
| `render` | its time counts as browser time in a crawl |
| `fullBrowser` | serves screenshot, actions, PDF, phone layout and `waitFor` |
| `entersOn` | `evidence`: entered on a block or on missing content. `block`: entered only on a block verdict (answer 9) |

| Rung | stealth | render | fullBrowser | entersOn |
|---|---|---|---|---|
| plain | no | no | no | evidence |
| tls | no | no | no | evidence |
| browser | yes | yes | yes | evidence |
| camoufox | yes | yes | no | block |
| real | yes | yes | no | block |

## Scenarios

- **S27** Given the registry, then the order is plain, tls, browser, camoufox, real; the stealth rungs and the render rungs are browser, camoufox and real.
- **S28** Given no runner for `camoufox` or `real`, when the browser rung returns a block page on `auto`, then the request fails as blocked at `browser` and only `tls` and `browser` were attempted.
- **S29** Given a `camoufox` runner, when the browser rung returns a block page on `auto`, then the pipeline runs `camoufox`, succeeds, and records an escalation whose reason starts with `blocked`.
- **S30** Given a `camoufox` runner, when the browser rung returns a page that is not blocked but has no content, then the pipeline does not run `camoufox`.
- **S31** Given S29 happened for a host, when the next `auto` request for that host arrives, then it starts at `camoufox`.
- **S32** Given a `camoufox` runner and a robots.txt that disallows the URL, when `auto` would start at `camoufox`, then the request fails with `robots_denied` and `camoufox` did not run.
- **S33** Given a remembered `camoufox` floor and the runner gone, when an `auto` request arrives, then it starts at the normal floor and does not fail on the missing rung.
- **S34** Given a request that needs a full browser (`waitFor`), when the browser rung is blocked and a `camoufox` runner exists, then the pipeline does not climb to `camoufox`.

## Edge cases

- A transport error on the browser rung (service down) is not block evidence: no climb to a `block` rung.
- An explicit `tier` is still floor and ceiling.

## Out of scope

- The request enum and `normalizeTier`: `camoufox` keeps mapping to `browser` with a warning until B11; `real` is not a request value until B12.
- OpenAPI, SDK and dashboard tier lists.
- The Camoufox and real-browser runners (B11, B12).

## Test map

| Scenario | Test file |
|---|---|
| S27 | `apps/api/src/core/ladder.test.ts` |
| S28-S34 | `apps/api/src/core/ladder.test.ts` (through `runPipeline`) |
