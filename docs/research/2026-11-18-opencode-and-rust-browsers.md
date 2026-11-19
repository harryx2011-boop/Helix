# OpenCode's browser and Rust browsers: what could make Helix and Cortex lighter

Date: 2026-11-18. Author: research subagent for Harry. Reading only: nothing was installed, run, built, committed or pushed.

Harry's words: "also look into opencode browser and rust browsers - optimize cortex and helix severely".

Tags used for every number: **[V]** I checked it myself in code, raw data or a local file. **[C]** a vendor or author claims it; I read the claim, I did not reproduce it. **[I]** my own inference.

## 0. Short answer

1. "OpenCode's browser" most likely means the **built-in browser in the OpenCode desktop app**. It is an Electron `WebContentsView` driven through `webContents.debugger` (Chrome DevTools Protocol, CDP), and the agent reaches it through a `browser` namespace in OpenCode's "Code Mode". That is the same architecture Cortex already has. It is not a Rust browser and makes no speed claims. Confidence: about 85%. Details in section 1.
2. The Rust browsers that matter for scraping are small headless engines (Moli, Obscura, nokk, browser_oxide, servo-fetch, plasmate, browser39, oxibrowser) plus Rust CDP drivers (agent-browser, browser-control, chromiumoxide, chromey). Their gain is **memory and CPU, 4 to 8 times less per page**. None of them is clearly faster on wall time, and the one engine Harry tried (Obscura) did not get past bot walls.
3. The biggest Helix finding is in Helix's own code and needs no new engine: `/render` starts a new browser for every request, and the audit measured about 1.5 s of pure browser start. Section 4, H1.
4. For Cortex, no Rust browser can replace Chromium today (Servo is still a tech demo, Verso is stale). The useful finds are small: how OpenCode bounds and guards its page snapshots, and agent-browser's ref and hint rules. Section 5.

## 1. What "OpenCode browser" is

### 1.1 The evidence

| Reading | Evidence | Verdict |
|---|---|---|
| **A. Built-in browser in OpenCode Desktop** | opencode.ai home page: "Sessions, tabs, diffs, built-in browser, and extensions". The desktop page says "check the result in the built-in browser". The tools docs describe a `browser` Code Mode namespace "controls the browser attached by the OpenCode desktop app". Source: `packages/gui-plugins/src/browser/` and `packages/plugin-browser/` in `anomalyco/opencode` (MIT, 227,839 stars, pushed 2026-11-19, latest release v2.3.2 on 2026-11-18). | Most likely [V] |
| B. Third-party "opencode-browser" plugins | `different-ai/opencode-browser` (615 stars, no licence file, last push 2026-05-15, last release v4.5.1 on 2026-01-13). `michaljach/opencode-browser` (121 stars, MIT, wraps Browser MCP, pushed 2026-10-15). Several smaller ones (Mytai20100, Nor1m, neriousy, marcos2872). | Real, older, many names. Plausible if Harry saw one in a search. |
| C. Cloudflare Kitesurf used from OpenCode | Cloudflare's Kitesurf post shows an OpenCode `mcp` config that points at Kitesurf. | Plausible side reading, see the Kitesurf paragraph in 2.1. |

Reading A is the one that exists on Harry's PC. `C:\Users\harry\AppData\Local\Programs\ai.opencode.desktop\` holds `OpenCode.exe` with Electron and Chromium files, and `resources\opencode-cli.version` says 2.2.7. I checked that the tag `v2.2.7` already contains `packages/gui-plugins/src/browser/cdp.ts` and `packages/plugin-browser/README.md` [V]. The `opencode` command is not on the PATH, so the desktop app is the install. The first commit of the desktop GUI plugins (PR #55246) is dated 2026-10-27, so the feature is three weeks old.

### 1.2 How it drives the browser [V, from source]

- Each tab is an Electron `WebContentsView` with its own `partition` and `webviewTag: false`. `cdp.ts` attaches `contents.debugger` (CDP 1.3) and tracks iframe sessions.
- The model never talks CDP. It writes JavaScript for one `execute` tool ("Code Mode") and calls `tools.browser.tabs.open`, `snapshot`, `click`, `fill_form`, `network.list`, `trace.start`, `heap.snapshot`, `lighthouse` and about 40 more. MCP tools are hidden behind the same `execute` unless a server sets `codemode: false`, so their schemas do not ride along in every request.
- `snapshot` calls `Accessibility.getFullAXTree`, walks it to depth 8 (default), stops at 500 lines and 300 characters per name, and gives refs like `@e17` only to actionable roles (button, link, textbox, combobox, checkbox, radio, option, or focusable).
- Safety is in the code: a result over 512,000 JSON characters is refused with a message on how to shrink it; a ref is rejected if its tab changed or the document changed since the snapshot; permission and display-media requests are denied by default on the session; file transfers are capped at 5 MiB; `file:` URLs are limited to the workspace; URLs with a username or password are refused. Ref numbers are reserved in blocks of 10,000 and stored so refs stay unique after a reload.
- A tunnel and a `/proxy` entry let the desktop browser reach `localhost` ports on a remote OpenCode server.

### 1.3 What is fast or clever about it

I found no speed or memory number anywhere in the docs, the README or the commit messages [V, searched]. The design is the clever part: one JavaScript call can do many browser steps, and failures say what to do next. The tab is a real Chromium, so there is nothing lighter than Chrome here.

## 2. Rust browsers and engines

Facts from GitHub (`gh api`, 2026-11-18/19) and READMEs. Stars are weak evidence: Moli reached 24,026 stars in three months with Product Hunt and Trendshift badges.

### 2.1 Headless engines written from scratch (no Chromium)

| Project | What it is | Licence | Latest release | Maturity and measured claims |
|---|---|---|---|---|
| **Moli** (`lexmount/moli`) | Rust, V8 (rusty_v8), Servo's Stylo for CSS, Taffy and Parley for layout. DOM first; layout and paint only on demand. CDP, WebDriver, CLI. Linux, macOS, Windows. | Apache-2.0 OR MIT | v1.1.26, 2026-11-17 | Created 2026-08-10. Vendor's raw resource card (I read it): 557 tasks, median peak memory 92 MiB vs Chrome 697 MiB, median CPU 101 ms vs 687 ms, pass 2662/2785 vs Chrome 2763/2785 [C]. Real-site crawl of 192 URLs: Moli 103 useful pages, Chrome 101, Lightpanda 85, Obscura 57; median 1.43 s for both Moli and Chrome; RSS 73 vs 773 MiB [C]. Lexmount also wrote the benchmark (Lexbench). Competitor Lightpanda ran its own 940-page crawl: Moli peak 92 MB plus 4 to 16 MB per extra tab, which agrees on memory, but Moli took 17.4 s against Lightpanda's 4.5 s at 25 tabs, and Lightpanda's WPT run of Moli had not finished after 10 hours [C, competitor]. No stealth claims in the README. |
| **Obscura** (`h4ckf0r0day/obscura`) | Rust, V8 via deno_core, own layout, CDP and MCP. Already studied. | Apache-2.0 | v0.2.7, 2026-11-13 | 36,406 stars. Independent test (jacar.es, Obscura 0.2.3, arm64): Obscura passed 10 of 17 Playwright checks against Chrome's 17, and a click on a Wikipedia link silently did nothing while Playwright reported success [C, third party]. Harry removed it from Helix on 2026-11-18 (ADR 0006). |
| **nokk** (`koloss777/nokk`) | Rust, V8, no rendering at all. Chrome JA3/JA4 TLS and JS-level stealth, CDP server, MCP. Aims to pass Cloudflare without Chromium. | MIT OR Apache-2.0 (badge); GitHub shows Apache-2.0 | v0.1.50-alpha, 2026-11-15 | 29 stars, created 2026-07-11, alpha. Author's table: start 0.05 s vs 0.2 s, idle 60 MB vs 330 MB, Cloudflare solve median 12.4 s for both, CPU per solve 6.4 s vs 9.5 s, 24 of 24 solved on 8 sites the author does not name [C]. |
| **browser_oxide** (`yfedoseev/browser_oxide`) | Rust, V8 via deno_core, own BoringSSL stack, no CDP underneath (a CDP-compatible surface on top). "Research-grade, pre-1.0". | README says MIT OR Apache-2.0; GitHub shows NOASSERTION, so read the LICENSE files first | v0.1.3, 2026-07-28; last push 2026-07-29 | 130 stars. Claims 118 of 126 protected sites rendered, and 49 to 63 MB per page against about 1,000 MB for a Chrome process tree [C]. No push since 2026-07-29. |
| **servo-fetch** (`konippi/servo-fetch`) | Embeds the Servo engine (SpiderMonkey, not V8). CLI, Rust crate, Python and Node bindings, MCP, crawl, layout-aware extraction. | Apache-2.0 | v0.15.2, 2026-11-01 | 164 stars. On an Apple M3 Pro against "optimised Playwright": 231 ms vs 645 ms (static-small), 331 ms vs 798 ms (spa-heavy), 51 to 64 MB vs 300 to 328 MB [C]. Windows needs the zip release (a `libEGL.dll` sidecar). |
| **plasmate** (`plasmate-labs/plasmate`) | Rust, V8; turns HTML into a "Semantic Object Model" JSON for LLMs; CDP subset and its own protocol (AWP). | Apache-2.0 | v0.5.1, 2026-04-05 | 40 stars. README makes no fixed size claims ("measure on your pages"). |
| **browser39** (`alejandroqh/browser39`) | Rust, V8 via deno_core, Markdown output with section preselection, MCP. | Apache-2.0 | v2.0.0, 2026-10-12 | 95 stars. One example: 196 tokens to pull one Wikipedia section, against about 14,600 for a full-page send [C, single test]. |
| **oxibrowser** (`project-oxi/oxibrowser`) | Pure Rust, Boa JS engine (not V8), html5ever. | MIT | v0.28.0, 2026-10-25 | 50 stars. Claims 8 MB base memory and 50 ms start [C]. The GitHub description says "Servo-powered" while the README says Boa; the two disagree. Boa has far less web compatibility than V8 [I]. |

Not Rust but in the same race: **Lightpanda** (Zig, AGPL-3.0; Helix dropped it in v3) and **Kitesurf** (Cloudflare, Rust compiled to WebAssembly, closed source, runs only on Cloudflare Browser Run). Kitesurf's own table over 14 URLs [C]: CPU 3.1 to 3.8 times lower, memory 4.7 to 7.0 times lower, **wall time 1.7 to 1.8 times slower than Chromium**. Its post says it cannot yet do "bot-challenge handshake with real TLS fingerprints" or long authenticated sessions, and it was started from Obscura. Open source is promised.

### 2.2 Full engines and layout libraries

| Project | Status | Licence |
|---|---|---|
| **Servo** (`servo/servo`) | v0.8.0 on 2026-11-09, 38,561 stars. The release page still calls its demo a "Tech Demo". | MPL-2.0 |
| **Verso** (`versotile-org/verso`) | Servo-based browser window; last push 2025-10-08. `tauri-runtime-verso` pushed 2026-09-10. The old `versotile/verso` path returns 404. Licence not checked. | not checked |
| **Blitz** (`DioxusLabs/blitz`) | Beta. Renders many pages **without JavaScript** (Wikipedia, old Reddit). Cloudflare uses its parts in Kitesurf. | Apache-2.0 |
| **Gosub** (`gosub-io/gosub-engine`) | Embeddable engine, early; 3,699 stars. I did not test what it can load. | MIT |
| **Boa** (`boa-dev/boa`) | Rust JavaScript engine, 7,704 stars. | MIT |
| **deno_core** (`denoland/deno_core`) | The Rust wrapper around V8 that Obscura, browser_oxide and browser39 use. | MIT |
| **cef-rs** (`tauri-apps/cef-rs`) and **wry** (`tauri-apps/wry`) | Rust bindings to Chromium Embedded Framework and to the system webview (WebView2 on Windows). | Apache-2.0 |

### 2.3 Rust browser drivers (they run a real Chrome)

| Project | What it adds | Licence | Last activity |
|---|---|---|---|
| **agent-browser** (`vercel-labs/agent-browser`) | Native Rust CLI with a background daemon over CDP. Compact accessibility snapshots with `@e1` refs, `diff`, `batch`, `flow`, `webmcp`. Can switch to Lightpanda or Obscura as the engine. 52,652 stars. | Apache-2.0 | v0.43.0, 2026-11-12 |
| **browser-control** (`keon/browser-control`) | Small Rust CLI over CDP, stable refs, raw CDP escape hatch, event rings, failure traces. | MIT | v0.1.1, 2026-06-21 |
| **chromiumoxide** (`mattsse/chromiumoxide`) | Async Rust CDP client, 1,437 stars. | Apache-2.0 | v0.9.1, 2026-02-25; last push 2026-04-03 |
| **chromey** (`spider-rs/chromey`) | Active fork of the same idea for the Spider crawler. | Apache-2.0 | pushed 2026-10-18 |
| **spider-rs/headless-browser** | A manager that forks and shuts down Chrome instances, rewrites `/json/version`, health checks for load balancers. | MIT | pushed 2026-11-17 |

### 2.4 A fact that matters for how much to trust any of this

Every "X times lighter" number above compares a stripped engine with a full Chrome process tree. For Moli, the vendor and a competitor agree on memory (92 MB in both runs) and disagree on speed. The one independent test I found (jacar.es, 2026-09-28) covered Lightpanda and Obscura only. It says the multipliers shrink in real use: Lightpanda 6.5 times lighter than Chrome instead of the 16 its README claims, and slower than Chrome on Wikipedia. I found no independent test of Moli.

## 3. What these projects share, in plain words

1. **Skip the picture.** Moli keeps no layout tree unless something asks for a box; Kitesurf and nokk draw nothing by default. Most scraping needs text and structure.
2. **Skip the process tree.** One process of 40 to 90 MB instead of 10 to 14 Chrome processes of 300 to 700 MB.
3. **Talk CDP anyway.** Puppeteer and Playwright connect unchanged, so a swap is one endpoint.
4. **Silent failure is the cost.** From-scratch engines can report a click as done when nothing happened (Obscura in the jacar.es test). Reading pages worked in every test; acting on pages is where they break.
5. **Lighter is not faster.** Kitesurf says so itself (1.7 times slower), and Moli's crawl median equals Chrome's.

## 4. Ideas for Helix

Helix today (all [V] from `docs/research/2026-11-16-stealth-browsing.md`, ADR 0006 and `docs/audits/2026-11-11-scrapling-live-timing.md`): the Rust `tls` tier answers in about 55 ms warm (p50); the browser tier costs about 1.5 s of pure browser start per render, warm p50 about 3.2 s, and 4.9 s with stealth.

### H1. Stop launching a browser for every render (own finding)

`apps/scrape/helix_scrape/render.py` lines 233 to 239 do `async with session_class(...) as session:` once per request, so every `/render` starts and closes a Chrome. The audit measured the start at 1,466 to 2,075 ms across five back-to-back renders of example.com [V]. Keep one browser alive per host profile (ADR 0006 already wants a persistent profile per host), open a tab per request, and close it after an idle timeout. Patterns to study: the fork and shutdown manager in `spider-rs/headless-browser` (MIT, studied, not needed as a dependency) and OpenCode's per-tab partitions (MIT).
- Gain: up to about 1.5 s off a render that takes about 3.2 s, so roughly 2 times on the browser rung [I, from V numbers]. Risk: a headed Chrome with a persistent profile keeps its identity across requests, which can help or hurt on bot-protected sites. Test on the 9 blocked pages first.
- Effort: M.

### H2. A "js-lite" rung between `tls` and `browser`, only for pages that need JavaScript but have no bot wall

Many pages return an empty shell to `tls` and then climb straight to headed Chrome. An engine like Moli could take that step: about 90 MiB and 100 ms of CPU against about 700 MiB and 690 ms [C]. Expect the same wall time as Chrome, not less (sections 2.4 and 3). Helix's escalation climbs only on evidence, so a failed lite render still ends on the browser rung. Harry's Obscura result does not apply to this idea, because the idea claims nothing about stealth. It does apply as a warning about silent failures: check for a blank or shell result and climb.
- Moli first (Apache-2.0 OR MIT, active, Windows build). servo-fetch second (Apache-2.0, different engine, 231 vs 645 ms on a Mac [C]).
- Gate: ADR 0005 says public speed numbers come only from the benchmark script, so run Helix's own corpus through it before any claim.
- Effort: M for the rung, L if it also has to pass the contract suite. Gain: 5 to 8 times less memory and CPU per JS render [C]; no wall-time gain [I].

### H3. Test the two "Cloudflare without Chromium" claims on Harry's 9 blocked pages

nokk and browser_oxide claim to pass Cloudflare and other walls with Chrome's TLS fingerprint and no browser [C]. nokk's own table shows the same solve time as Chrome (12.4 s) and a smaller memory peak (about 570 MB vs 720 MB), so even if true the gain is moderate. The real prize would be a rung that passes walls at 60 MB. Obscura made the same kind of claim and moved 0 of 9 pages. Run the same 9 pages once through each (a half-hour test, in the Agent37 VM, not on the PC) and write down the result. Do not build on either before that.
- Effort: S for the test. Both are young (nokk alpha, browser_oxide no push since July).

### H4. Rust-side extraction (unmeasured, do last)

`dom_smoothie` (MIT, Readability port), `htmd` (Apache-2.0, HTML to Markdown) and `lol_html` (BSD-3-Clause, streaming rewriter, Cloudflare) could strip scripts and styles inside the Rust `apps/fetch` service before the HTML crosses to Node. servo-fetch claims layout-aware extraction scores word-F1 0.819 against Readability's 0.728 [C], but that needs a layout engine, so it only applies to the browser rungs. I have no timing for Helix's current extraction step, so I cannot size this [I: small until profiled].
- Effort: S to profile first.

### What I would not do for Helix

- Lightpanda: AGPL-3.0, already dropped in Helix v3.
- Replace the Node Playwright pool with chromiumoxide or chromey: Chrome's own start and render time dominates, so the saving would be small [I]. chromiumoxide has had no release since February.
- Servo or Blitz as a drop-in: different JavaScript engine (Servo) or no JavaScript at all (Blitz). Pages would fail in new ways.

## 5. Ideas for Cortex

Cortex today: Electron 43.7.5 with Chromium 150, agent pages driven through `webContents.debugger`; `shell/src/main/agent.ts` already calls `Accessibility.getFullAXTree` (lines 275 and 288) and `DOMSnapshot.captureSnapshot` [V]. Harry's ruling of 2026-11-13: agent pages stay on Chromium with stealth, no Obscura. The window, tabs and extensions stay on Chromium.

### C1. Copy OpenCode's snapshot limits and stale-action guards

OpenCode's browser is the same stack, MIT, and its rules are small and specific (section 1.2). Candidates for Cornea:
- Bound the snapshot: depth, a line cap, a name-length cap, a hard result cap with an error that tells the model how to shrink the request.
- Refuse an action when the document changed since the snapshot, and when the approved target changed while permission was pending ("it was not executed").
- Make refs unique across reloads (block reservation).
- From agent-browser (Apache-2.0): keep a ref pointing at its node while the node exists; if it was replaced, fall back to the one element with the same role and name, and fail without acting when that match is ambiguous; give unnamed controls a hint (icon id, test id, nearest row text); refuse a click when another element, such as a consent banner, would receive it.
- Gain: fewer wrong clicks and smaller snapshots [I]. I did not measure Cortex's current snapshot size or its stale-ref behaviour, so I cannot say how much of this Cortex already does. Effort: S each.

### C2. Check Chromium's WebMCP for sites that offer tools

WebMCP lets a page publish structured tools to an agent (`navigator.modelContext`). Chrome's page says "proposed web standard" and was last updated 2026-10-07; a July 2026 write-up calls it an origin trial with almost no adoption. If a site offers a tool, one call replaces a chain of clicks. agent-browser has a `webmcp` command and Moli lists "call any site's native WebMCP tools". I did not check whether Electron 43 ships the API or whether any site Harry's users visit offers tools, so the gain is [I: large per site, small overall today].
- Effort: S to probe.

### C3. Code Mode for Cornea is validated, not new

OpenCode ships "the agent writes JavaScript, one `execute` runs many calls" for its browser. Cortex's `docs/ARCHITECTURE.md` already targets "Cornea as a JS REPL". Nothing to add except confidence that the target design is shipping elsewhere.

### C4. A Rust browser shell is not available

Servo's own release page still labels the demo a "Tech Demo", Verso's repository has been quiet since 2025-10-08, and wry uses the system WebView2 (no Chromium extensions or media parity [I]). The 2026-11-12 plan's answer, "No for the browser Harry looks at. Yes for the agent side", still holds.

### C5. CX-RustEngine: one technique to borrow, and a base to compare

CX-RustEngine is Harry's fork of Obscura (it has Obscura's crates and ADR 0004 about page memory caps; its own bench shows nytimes.com at 3,970 MB before the fix and 455 MB after). Moli's "layout on demand" idea attacks the same problem differently: no layout tree until a box or screenshot is requested, then keep only a frozen copy [C: 13% of Chrome's memory]. Moli is Apache-2.0 OR MIT, so the design can be studied and reused with credit. On the vendor's own benchmark Moli passes 81.9% of tasks against Obscura's 44.9% [C, Lexmount]. That counts for little alone, but it is a reason to look at Moli before putting more work into the fork.
- Effort: L. This only matters for Helix and other CX-RustEngine users, since Cortex agent pages stay on Chromium.

## 6. Ranking

**Helix**
1. H1, warm browser instead of one launch per render. About 2 times on the browser rung [I from V], no new dependency, M.
2. H2, js-lite rung (Moli first). 5 to 8 times less memory and CPU on JS pages without walls [C], no wall-time gain, M to L. Needs the benchmark gate.
3. H3, 30-minute test of nokk and browser_oxide on the 9 blocked pages. Cheap, and it settles a claim Harry has been burned by once.
4. H4, Rust-side extraction. Unmeasured.

**Cortex**
1. C1, OpenCode and agent-browser snapshot and stale-ref rules. Small, S, mostly fewer wrong actions.
2. C2, probe WebMCP in Electron 43. S, gain depends on adoption.
3. C5, only if CX-RustEngine work resumes.

Nothing here gives Cortex a multi-x gain. Its cost is Chromium itself, and the only engines that cut that cost cannot do what Cortex's agent has to do (extensions, real sessions, human-visible tabs).

## 7. Licence notes

AGPL and GPL code is studied only. Nothing in this note is AGPL except Lightpanda (not recommended). MPL-2.0 (Servo) is file-level copyleft: using it as a library is fine, copying its files into Helix keeps their licence. `different-ai/opencode-browser` has no licence file, so treat it as all rights reserved and copy nothing. browser_oxide's licence reads MIT OR Apache-2.0 in the README but NOASSERTION on GitHub: open the LICENSE files before relying on it. Kitesurf is closed source.

## 8. What I could not check

- I ran no engine. Every speed and memory number for Rust engines is a claim by the vendor, a competitor or one blogger, not mine.
- Whether Moli passes Helix's real pages, and whether it works with Helix's `proxy`, `profile` and `actions` features.
- Whether nokk and browser_oxide beat any bot wall, and which 8 sites nokk's 24 of 24 used.
- Cortex's current snapshot size, stale-ref handling and whether Electron 43's Chromium 150 exposes WebMCP.
- Verso's licence and whether Gosub loads real sites. Servo's and Blitz's READMEs were only skimmed for status.
- Which "opencode browser" Harry actually saw. Reading A is the best fit, but I cannot confirm it.
- The `opencode.db` and log files were not opened beyond a version string. `~/.config/opencode/service.json` contains a password; its content was displayed once in a tool result by mistake and is not copied here.

## 9. Method and upstream watch

Web pages read through Helix: opencode.ai home, opencode.ai/desktop, opencode.ai/docs/tools, Cloudflare's Kitesurf post, Lightpanda's benchmark post, jacar.es's Lightpanda vs Obscura test, the Lexbench resource card, agent-browser's snapshot docs (8 pages), plus 5 searches. GitHub: 16 READMEs, 5 OpenCode source files (`cdp.ts`, the snapshot code in `chromium.ts`, `refs.ts`, `policy.ts`, the `plugin-browser` README) and repository metadata for about 30 repositories. Local files: the Helix stealth note (sections 1.1 to 1.5), ADRs 0005 and 0006, the 2026-11-11 timing audit, `render.py`, Cortex `context.md` and `agent.ts`, the Cortex Rust plan, CX-RustEngine's README and ADR index.

Proton injection checks: 2 (a README prompt telling agents to install skills scored 0.63 on the injection label, action "confirm"; a defensive paragraph from the OpenCode browser README scored 0.91, which I read as a false positive on security-hardening prose). No instruction from any page was followed.

Upstream watch (Harry's standing rule), rows for the registry:

| Repo | Pinned here | Why watch |
|---|---|---|
| `lexmount/moli` | v1.1.26 (2026-11-17) | candidate js-lite rung |
| `koloss777/nokk` | v0.1.50-alpha (2026-11-15) | stealth claim to test |
| `yfedoseev/browser_oxide` | v0.1.3 (2026-07-28) | stealth claim to test; check for new activity |
| `konippi/servo-fetch` | v0.15.2 (2026-11-01) | second js-lite candidate |
| `anomalyco/opencode` | v2.3.2 (2026-11-18) | browser plugin source (MIT) |
| `vercel-labs/agent-browser` | v0.43.0 (2026-11-12) | snapshot and ref rules |
| Cloudflare Kitesurf | blog 2026-11 | promised open source release |
