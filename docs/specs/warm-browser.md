# Warm browser per host (speed plan P2 and P3)

Plan: `docs/plans/2026-11-18-speed.md`, steps P2 and P3. Harry picked both on 2026-11-18.

## Goal

A render costs about 1.45 s before the page matters, because `/render` launches Chrome, a guard proxy, a thread and an event loop for every request. With headed real Chrome, the browser for a host now stays open between renders: one browser per host profile, a fresh tab per request, closed after an idle timeout.

All warm browsers live on one event loop in one thread (`helix_scrape/warm.py`, P3's shared loop). Each warm browser keeps its own guard proxy for its life; the guard's records are cleared at the start of each render, so a refusal from one page is never blamed on the next. One guard per browser, not one for all: a shared guard could not tell which concurrent render a refusal belongs to.

## Scope

Warm browsers are for the headed path only (real Chrome, one persistent profile per host). That path already keeps a host's cookies and storage between renders by design. The headless path (no Chrome, Docker, CI, the VM) keeps one browser per render: a shared headless browser would carry one caller's cookies into another caller's render.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `HELIX_SCRAPE_WARM_IDLE_S` | 120 | Seconds an unused warm browser stays open. 0 turns warm browsers off: every render opens and closes its own browser, as before. |
| `HELIX_SCRAPE_MAX_RENDERS` | 2 | Existing render cap; also the most warm browsers kept open. |

## Launch options and per-request options

A warm browser is reused only when the request's launch options match the ones it was opened with: profile folder, private-address mode (guard or not), caller proxy, `stealth` (it sets the WebRTC lock) and `block_ads`. Otherwise the old browser closes and a new one opens.

Per-request options go to that request's fetch, never to the launch: `timeout`, `wait`, `wait_selector`, `network_idle`, `solve_cloudflare`, the stealth referer, `disable_resources`, `headers`, and the page setup. Request cookies are added to the browser context before navigation.

## Scenarios

- **S35** Given headed Chrome and warm browsers on, when two renders of one host run one after the other, then one browser opens, both succeed, and it is still open after the second.
- **S36** Given a warm browser whose guard recorded a name that did not resolve, when a later render of that host fails with a tunnel error on a page path through that name, then the error is not reported as a DNS failure (the guard's records were cleared for the new render).
- **S37** Given a warm browser, when a render fails with a browser error, then that browser is closed and the next render of the host opens a fresh one.
- **S38** Given `HELIX_SCRAPE_WARM_IDLE_S=0.2`, when a render ends and nothing else uses the browser for longer than that, then the browser is closed.
- **S39** Given `HELIX_SCRAPE_MAX_RENDERS=1` and a warm browser for host A, when a render for host B arrives, then A's browser closes before B's opens.
- **S40** Given a warm browser opened without a caller proxy, when a render of the same host sends `proxy`, then the old browser closes and a new one opens with that proxy.
- **S41** Given `HELIX_SCRAPE_WARM_IDLE_S=0`, when two renders of one host run, then each opens and closes its own browser.
- **S42** Given the headless path, when two renders of one host run, then each opens and closes its own browser.
- **S43** Given a warm browser, when a render sends wait, headers, network idle and cookies, then they reach that render's fetch and page setup, and the browser launch options carry none of them.
- **S44** Given headed Chrome and a render that asks to solve a Cloudflare challenge, when the solver runs past `HELIX_SCRAPE_CHALLENGE_BUDGET_MS`, then the render fails with `challenge: not solved within Nms` and `challenge_ms`, as in S9.
- **S45** Given a closing browser for a host (failed or idle), when the next render of that host arrives, then the new browser opens only after the old one has closed, so two browsers never hold one profile folder.
- **S46** Given open warm browsers, when the service shuts down, then every warm browser closes.

## Edge cases

- A browser that does not close within 10 s is abandoned; the next launch on its profile may fail and report an error, and that browser is then discarded too.
- A render that hits its deadline closes its browser in the background; the host's next render waits for that close inside its own deadline.
- Connections a previous page left open (keep-alive, beacons) can add to the guard's records after they are cleared. A failed render only uses records for its own page path, as before.

## Out of scope

- Warm headless browsers (fresh context per request): a later step if the headless path needs the speed.
- The guard's DNS cache and lazy-start of the other services (stealth-ladder steps 16 and 20).
- Re-measuring the speed table: done after the code lands, recorded in the speed plan.

## Test map

| Scenario | Test file |
|---|---|
| S35-S44, S46 | `apps/scrape/tests/test_render.py` (warm browser section) |
| S45, the idle setting, the shared loop | `apps/scrape/tests/test_warm.py` |
