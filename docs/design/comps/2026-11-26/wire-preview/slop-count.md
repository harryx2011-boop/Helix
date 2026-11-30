# Wire Preview nav: slop count

Shot 2026-11-29 on branch `restart/1.0.0` (head `9761b02`), `next dev` on port 3412, headless Chrome, `shoot.mjs` unchanged. All 11 frames opened and read. The page hydrated and every nav panel opened (see `frames/run-log.json`). The script does not record console or page errors; its error stream was empty, and the working triggers, panels and keyboard moves show the page hydrated.

Method: the 20 signs from the `anti-slop` skill, the label rule (no small label next to a heading, at most 2 small labels per screen) and the removal test. Counts are for the whole frame as shown. The nav under test is the header, the three panels and the phone sheet. The hero page behind it is not under test, but it is in the frame, so it is counted and marked.

Next.js dev badge (round "N", bottom left) is dev tooling, not product, and is ignored in the counts.

| Frame | Signs found | Count | Broken things |
|---|---|---|---|
| rest-1440 | 3 eyebrows (DISCOVER, EXTRACT, CRAWL over the tab strip); 20 ASCII as decoration (hero side art). Label rule fails on the hero page: 7 small mono labels ([ 200 OK ], [ SCRAPE ], DISCOVER, EXTRACT, CRAWL, [ REQUEST ], [ RESPONSE ]). Nav itself: 0. | 2 + label-rule fail (page, not nav) | Nothing broken in the nav. GitHub star count shows a bare "0". |
| apis-open-first-1440 | 20 ASCII (visible behind the panel). Panel: 0. | 1 | Request/response code in the panel is cut: the line `"markdown": "# Example Domain\n\nThis domain is for use in illustrative exam` is clipped at the right edge, and the response block is cut mid-line at the panel bottom (`"warnings": []`) with no scroll cue. Focus ring on the APIs trigger is visible. |
| apis-keyboard-middle-1440 | 20 ASCII behind the panel. Panel: 0. | 1 | Focus ring on "Extract" is visible and the right pane shows Extract, so keyboard focus and preview match. Same bottom cut of the response block as above. |
| docs-open-1440 | 20 ASCII behind the panel. Panel: 0. | 1 | Panel covers the hero headline and leaves a fragment of the letter "r" of "frontier" poking out at the panel's right edge. Focus ring on Docs is visible. |
| tools-open-1440 | 20 ASCII behind the panel. Panel: 0. | 1 | Nothing broken. Focus ring on Tools is visible. |
| apis-hover-crawl-1440 | 20 ASCII behind the panel. Panel: 0. | 1 | Two triggers look active at once: APIs (tint, open chevron) from hover and Tools with a full focus ring left over from the keyboard step. Large empty area at the bottom of the panel under "Crawl docs". |
| apis-open-1024 | 20 ASCII behind the panel. Panel: 0. | 1 | Panel touches the left edge of the screen (left 0, no gutter) and does not line up with the logo at x 28. The request code block ends at "ocr": "auto" with no closing brace (cut off, no scroll cue); the response block is cut mid-line again. Focus ring on "Document" is visible. No horizontal page scroll (scrollWidth 1024). |
| phone-open-720x450-zoom200 | None. 1 small label ("APIs" group heading, carries grouping). | 0 | The sheet scrolls and the "Open app" dock stays on screen; the Extract description runs under the dock, which is expected for a scrolling list. No visible focus ring on the close button (focus set by script after a click, so not a failure on its own). |
| phone-closed-390 | 2 eyebrows (DISCOVER, EXTRACT over the tab strip). Label rule fails on the hero page: 4 small mono labels ([ 200 OK ], [ SCRAPE ], DISCOVER, EXTRACT). Nav (logo plus menu button): 0. | 1 + label-rule fail (page, not nav) | Tab strip is cut at "Parse": the Crawl tab and its label are off screen. The headline highlight box splits "locally." onto its own line. |
| phone-open-390 | None. 1 small label ("APIs"). | 0 | The Agent description runs under the dock (scrolls, expected). No visible focus ring on the close button (same reason as above). |
| phone-open-scrolled-390 | None. 2 small labels ("Docs", "Tools"), at the limit and carrying grouping. | 0 | Nothing broken in the frame. |

No frame reaches 3 signs, so no frame is marked "redo" on the sign count. The label rule fails on the two frames that show the hero page without a panel (rest-1440, phone-closed-390); that is hero-page copy, not the nav. Every frame with a panel open still shows the hero's ASCII art behind it.

## Broken things from `run-log.json` (not visible in the frames)

- Phone sheet focus trap leaks: "focus stayed inside the sheet over 80 Tab presses" is `false`. Tab moves focus out of the open sheet.
- The 40 ms after entering Crawl still shows "Scrape" in the preview; it switches after the 250 ms rest. This looks like an intended hover delay.

## The 3 weakest spots

1. The phone sheet does not hold focus. Eighty Tab presses left it, so a keyboard or screen-reader user can reach the page behind the full-screen menu.
2. The APIs panel at 1024 wide sits flush against the left edge of the screen and off the header grid, and its code blocks are cut (request block loses its closing brace, response block is cut mid-line) with nothing telling the reader they scroll. At 1440 the same blocks lose the end of the long markdown line at the right edge.
3. State is unclear while hovering: with the APIs panel opened by mouse, the Tools trigger keeps a full keyboard focus ring from the earlier step, so two triggers look selected. Alongside it, the Docs panel leaves a stray piece of the headline showing beside its edge.

## Fixed on 2026-11-29

Code changes only. No frame was re-shot, so each fix below is proven by a test and the typecheck, not by a new frame.

1. Phone sheet focus: the sheet already used `showModal()`. A native modal still lets Tab leave the page for the browser's own controls, so focus ended on the body. The dialog now wraps Tab at both ends (test S18). Re-run the 80-Tab check to confirm in a browser.
2. APIs panel at 1024: it now starts on the header's left padding instead of the screen edge (`placePanel`, S19 and S20). The request block's 13rem cap is gone, so its closing brace shows. Code blocks fade at the right edge and the pane fades at the bottom; the focus ring moved to the block so the mask does not hide it (S21).
3. Tools ring and Docs fragment: a hover open now blurs a focused trigger of another menu (S22, S23). An open menu puts a page-colour scrim at 90 percent under the panels, which hides the piece of headline showing past the Docs panel (S24).

Also done today from Harry's critic picks: no fake window dots in code panels, "Get the source" on every link to the download page, and the app sidebar labels in sentence case with the three format names as plain tabs.

Not proven without new frames: the panel's left edge at 1024 and 1440, the fade, the scrim colour and strength, and that the 80-Tab check now passes.

## After the merge and fixes, 2026-11-30

Branch `restart/1.0.0` after merging `main` (merge commit `edabf1f`), `next dev` on port 3412 from the worktree, headless Chrome, `shoot.mjs` unchanged. Frames are in `frames-after-fixes/` (11 frames plus `run-log.json`); `frames/` keeps the 2026-11-29 shots for comparison. All 11 new frames were opened. The page hydrated and every panel opened. As before, the script records no console or page errors.

The page behind the panel now comes from `main`: no ASCII or code rain, no mono bracket labels, no eyebrows over the tab strip. Harry's "keep all of it" pieces remain (frame band, hero grid, pixel squares).

| Frame | Signs found | Count | Fix check |
|---|---|---|---|
| rest-1440 | 20 decoration: pixel squares around the hero (kept by Harry's ruling). No eyebrows, no mono labels. | 1 | Hero button, prompt-box submit and top banner all say "Get the source". |
| apis-open-first-1440 | None. Pixel squares are faint behind the panel. Panel: 0. | 0 | Panel left edge at x 180 (header container), logo at 192, not the screen edge. Request block shows its closing brace. Long markdown line fades at the right edge; response block fades at the bottom. One focus ring (APIs). |
| apis-keyboard-middle-1440 | None. | 0 | One focus ring, on Extract. APIs trigger shows a tint only. |
| docs-open-1440 | None. | 0 | Headline fragment: the bold "r" of "frontier" is gone; a very faint trace remains under the scrim at x 845. Scrim dims the page. |
| tools-open-1440 | None. | 0 | One focus ring (Tools). Menu reads "Get the source", "Status". |
| apis-hover-crawl-1440 | None. | 0 | Hover: APIs tint only, Tools has no ring (was two triggers active before). |
| apis-open-1024 | None. | 0 | Panel left 16, right 914, inside the header padding (was left 0); `run-log.json` panel box agrees. Request block ends with its closing brace. Response block fades at the bottom. |
| phone-closed-390 | None. | 0 | Banner and both hero buttons say "Get the source". Tab strip still cut at "Parse" (Crawl off screen); not changed by this work. |
| phone-open-390 | 1 small label ("APIs" group heading, carries grouping). | 0 | No window dots, sentence-case labels. |
| phone-open-scrolled-390 | 2 small labels ("Docs", "Tools"), at the limit, carry grouping. | 0 | Tools list reads "Get the source". |
| phone-open-720x450-zoom200 | 1 small label ("APIs"). | 0 | Sheet scrolls, "Open app" dock stays. |

No frame reaches 3 signs. Phone sheet focus: `run-log.json` reports "focus stayed inside the sheet over 80 Tab presses" as `true` (was `false`).

Open items: the phone tab strip clips Crawl; the very faint "r" trace under the Docs panel.

## After the critic pass (frames-after-critic, 2026-11-29)

Branch `restart/1.0.0` after the fixes for `critic.md` rows 1 to 6 and leftovers 3 and 4, `next dev` on port 3412 (headless Chrome, BelowNormal, 4 cores), `shoot.mjs` plus one new frame (the app overview at 1440, with the demo key string `helix-demo-key-0000`, which is not a secret). All 12 frames opened and read. Total CPU before the run 32.9 percent (PowerShell counter) and 39 percent (`resources_now`); 42.6 percent right after the server stopped. The server was stopped by its PID tree (root 7044).

| Frame | Signs found | Small labels | What the pixels show |
|---|---|---|---|
| rest-1440 | 1 (20: pixel squares, kept by Harry's ruling) | 0 | Endpoint tabs now set in sans, inactive tabs darker; strip is narrower. |
| apis-open-first-1440 | 0 | 0 | Page behind the panel is plain page colour. "Scrape docs" is visible under the response block; the response scrolls inside its box (last line half cut, as a scroll cue). One focus ring. |
| apis-keyboard-middle-1440 | 0 | 0 | Extract ringed and shown, "Extract docs" in view. APIs trigger shows a tint only. |
| apis-hover-crawl-1440 | 0 | 0 | "Crawl docs" sits under the response block, no empty hole under it. |
| apis-open-1024 | 0 | 0 | Panel inside the gutter (left 16); "Document docs" in view; no trace of the page. |
| docs-open-1440 | 0 | 0 | Leftover 1 holds: nothing of the headline, the pixel squares or the grid shows past the panel. |
| tools-open-1440 | 0 | 0 | Same: plain page below the panel. |
| phone-closed-390 | 0 | 0 | Leftover 2 holds: Search, Map, Scrape, Parse and Crawl all fit inside the column; each tab is 40 px tall (80 px in the 2x frame); icons are hidden on the phone. |
| phone-open-390 | 0 | 1 ("APIs") | Unchanged. |
| phone-open-scrolled-390 | 0 | 2 ("Docs", "Tools") | Unchanged. |
| phone-open-720x450-zoom200 | 0 | 1 ("APIs") | Unchanged. |
| app-1440-overview | 0 | 4 (sidebar group headings "Playground", "Utilities", "Instance", "Account") | Leftover 4: SKILL.md, CLI and MCP read as three plain tabs, sentence-case sidebar headings, no "[ LIVE ]", no Active Browsers row. The cell where that row sat is now empty apart from the ASCII art at its bottom (a layout hole, listed for Harry). Four sidebar headings is over the cap of 2 on one screen; they carry grouping, and whether sidebar headings count as chrome was left as Harry's call in `wave3-critic.md`. |

No frame reaches 3 signs. `run-log.json` agrees with the earlier run: Escape returns focus to the trigger, focus stays inside the sheet over 80 Tab presses, the app overview has the sidebar and reports no "active browsers" text.

Leftover 3 (window dots) has no frame: the evidence chip and the browser bar are on inner capability pages and the Hard parts block, outside the 12 frames. It is proven by the test in `components/marketing/window-dots.test.tsx` only.
