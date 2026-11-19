# Camoufox rung (stealth-ladder plan, step B11)

Plan: `docs/plans/2026-11-18-stealth-ladder.md`, step 11. Harry's answers 3 ("Camoufox, as `camoufox server` in its own process, automatic when installed"), 8 (stealth rungs follow robots.txt), 11 (Camoufox injects nothing) and 14 (lazy services: start on demand, stop when idle).

## Goal

The `camoufox` rung from B10 gets a runner. When Camoufox is installed, a request whose `browser` render is blocked climbs to Camoufox (a Firefox build with its own C++ fingerprint), and `tier: "camoufox"` runs it directly.

## Shape

- **Install:** its own Python environment, `apps/camoufox/.venv`, with `camoufox==0.5.9`; the browser is fetched once with `python -m camoufox fetch` (2.4 GB under `%LOCALAPPDATA%\camoufox`). Not in helix-scrape's environment: Camoufox needs Playwright below 1.63 and helix-scrape has 1.65.
- **Server:** `apps/camoufox/serve.py` calls Camoufox's `launch_server` headless with WebRTC blocked and prints a `ws://` endpoint. `camoufox server` itself takes no options and would open a visible window on Windows.
- **Version match:** the server speaks Playwright 1.62 (Python 1.62.0), the API pool is Playwright 1.62.1; a connection needs the same major.minor. Measured 2026-11-19: Node `firefox.connect` to the server works; npmjs.com/package/express rendered 200, 146 KB (headless Chromium got 403 there); start 22 s, about 8 s per page.
- **Supervisor (API):** `apps/api/src/browser/camoufox.ts` starts `serve.py` on the first camoufox render, reads the endpoint from its output, restarts it when it has exited, and stops it after `HELIX_CAMOUFOX_IDLE_S` (300 s) with no render in flight.
- **Pool connection:** `BrowserPool.renderConnected` renders on a browser another process serves, with the pool's guard proxy, request blocking and page driver, a fresh context per render. Camoufox runs on the same machine, so the guard on 127.0.0.1 holds.
- **Registration:** at boot, a probe checks the environment (`HELIX_CAMOUFOX_PYTHON`, else `apps/camoufox/.venv` found from the API's folder) and that the browser is installed (`camoufox.pkgman.launch_path()`). When it passes, `registerRung('camoufox', ...)` adds the runner; nothing else names the rung.
- **Identity:** no Helix profile is applied (answer 11); `profileUsed` stays absent.

## Scenarios

- **S47** Given a Python with Camoufox and its browser installed, when the API boots, then the `camoufox` rung is registered. Given none, then it is not, and `auto` stops at `browser` as in S28.
- **S48** Given the rung, when the first camoufox render arrives, then the supervisor starts `serve.py`, reads the `ws://` endpoint from its output (colour codes stripped), and the render runs on that endpoint.
- **S49** Given a running server, when a second render arrives, then no second process starts.
- **S50** Given the server process exited, when the next render arrives, then a new process starts.
- **S51** Given no camoufox render in flight for the idle time, then the process is stopped; a render in flight keeps it running.
- **S52** Given `serve.py` prints no endpoint within the start timeout, then the render fails with `camoufox: server did not start within Nms` and the process is stopped.
- **S53** Given a browser served by another process, when `renderConnected` loads a page on a private address without `allowPrivate`, then it fails with the pool's private-address refusal; with `allowPrivate` the page's HTML comes back.
- **S54** `normalizeTier('camoufox')` is `camoufox` with no warning; `lightpanda` still maps to `browser` with a warning.
- **S55** Given an explicit `tier: "camoufox"` and no Camoufox, then the request fails with `tier camoufox is not installed on this instance`.
- **S56** Given a running server, when the API shuts down, then the process is stopped.

## Edge cases

- Two camoufox renders at once share one server and one connection, each in its own context.
- A Camoufox or Playwright upgrade that breaks the 1.62 match makes the connect fail; the render reports that error and the ladder records it as a transport error, not a block.
- The 2.4 GB browser download is an operator step, written in the install docs, never done by the API.

## Out of scope

- Lazy start of helix-scrape and extract (stealth-ladder step 20).
- Camoufox screenshots, actions or PDF: the rung is `fullBrowser: false`, so those requests stay on the browser rung.
- Proxy geolocation (`geoip`) and Camoufox's `humanize` option.

## Test map

| Scenario | Test file |
|---|---|
| S47 | `apps/api/src/browser/camoufox.test.ts` (probe and finder), `apps/api/src/core/ladder.test.ts` (registration) |
| S48-S52, S56 | `apps/api/src/browser/camoufox.test.ts` (fake process) |
| S53 | `apps/api/src/browser/pool.connected.test.ts` (Chromium `launchServer` stands in for Camoufox) |
| S54 | `apps/api/src/core/escalation.test.ts` |
| S55 | `apps/api/src/core/ladder.test.ts` |
