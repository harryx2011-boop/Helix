# Wire Preview nav: critic

Read on 2026-11-29, branch `restart/1.0.0`, head `18c0682`. All 11 frames in `frames-after-fixes/` opened and read, plus `run-log.json`. Scope: the header, the three panels, the phone sheet; the hero tab strip is listed only because it is a known open item at 390 px. Harry's ruling holds: the frame band, hero grid, pixel squares, ASCII pieces, globe, closing CTA and footer stay and are not defects.

Rule set: label rule (no small label next to a heading, at most 2 per screen), removal test, mono only for code and changing numbers, nothing fake, tokens only, motion never `transition: all` or `ease-in`, none on keyboard actions.

## Ranked rows

| Rank | Frame | Defect | Fix | File:line | Size |
|---|---|---|---|---|---|
| 1 | docs-open-1440, tools-open-1440, apis-open-first-1440 | The 90 percent scrim leaves 10 percent of the page showing: "utility hub", the tail of "frontier", the pixel squares at x 1220 all read through under the panel and past its edge. | Make the scrim fully opaque page colour (drop `opacity-90`). | `components/marketing/nav/desktop-menus.tsx:101` | S |
| 2 | apis-open-first-1440, apis-keyboard-middle-1440, apis-open-1024 | Scrape, Document and Extract panes run past the 36 rem panel: the response block is cut mid-line by the pane fade and the "Scrape docs" link is pushed below the fold. Only Crawl shows its link. The destination of the whole menu is hidden for the default view. | The pane fills the panel height and the response block scrolls inside itself (it is already a focusable scroll region); the docs link stays in view; drop the pane-level fade. | `apis-panel.tsx:66`, `preview-pane.tsx:13` | M |
| 3 | phone-closed-390 | The endpoint tab strip is cut after "Parse": Crawl is off screen, and every tab is about 31 px tall, under the 40 px target floor. | Phone: tabs fit the 358 px column (icons hidden below `sm`, tighter padding) and are 40 px tall; the strip no longer scrolls. | `components/shared/segmented.tsx:77`, `components/playground/prompt-box.tsx:264` | M |
| 4 | apis-keyboard-middle-1440, docs-open-1440, tools-open-1440 | Motion on keyboard actions: the chevron rotates over 150 ms and the open tint fades when a menu opens or closes by keyboard (the panel itself is already instant); the highlighted row fades when the arrow keys step through the list. | No transition on the chevron or trigger while `instant`; no colour transition on list rows. | `desktop-menus.tsx:13,120`, `api-row.tsx:31`, `link-list.tsx:20` | S |
| 5 | rest-1440, phone-closed-390 | Mono used for word labels: the endpoint tabs (Search, Map, Scrape, Parse, Crawl) are set in mono. | Sans for the tab labels. | `components/shared/segmented.tsx:77` | S |
| 6 | rest-1440, phone-closed-390 | Contrast: inactive tab text is ink at 56 percent on the page colour, 4.23:1 (under 4.5:1). | Use the `ink/72` step already used by every other nav label (7.37:1); hover goes to full ink. | `components/shared/segmented.tsx:82` | S |
| 7 | rest-1440, phone-open-390 | GitHub count reads a bare "0". It is real data from the GitHub API, so nothing is fake, but a zero beside the mark reads as broken. | Taste call: hide the count while it is 0, or keep it. Not applied. | `components/marketing/nav.tsx:36`, `phone-menu.tsx:148` | S |
| 8 | tools-open-1440 | The Tools menu has two rows and "Get the source" already appears in the banner, the hero and the prompt box. | Taste call: fold Tools away or keep it. Not applied. | `nav-rows.ts` | M |
| 9 | phone-open-390 | Hierarchy on the sheet: the group headings ("APIs", "Docs", "Tools") are 14 px, smaller than the 16 px rows under them; nine one-line sentences make the APIs group longer than a screen. | Taste call: heading size and whether phone rows keep their sentence. Not applied. | `phone-menu.tsx:23`, `phone-row.tsx:20` | M |
| 10 | apis-open-first-1440 | Code block padding is 14 px (`px-3.5`, `pl-3.5`) while the pane pad is 24 and the rows 12: off the 4 and 8 step rhythm. | Taste call (no rule names a step list for half steps). Not applied. | `code-block.tsx:22,30` | S |

## Contrast, computed

Ratios from the token values in `app/globals.css` (page `#f9f9f9`, surface `#ffffff`, ink `#0b1220`, violet `#7c3aed`, violet-deep `#5b21b6`), WCAG relative luminance.

| Pair | Ratio | Verdict |
|---|---|---|
| ink/72 on page (triggers, GitHub, phone sentences) | 7.37 | pass |
| ink/72 on panel surface (list rows, pane sentence) | 7.56 | pass |
| ink on violet-8 over surface (shown row) | 16.64 | pass |
| ink/72 on violet-8 (hover row) | 7.13 | pass |
| ink/72 on the open trigger tint | 7.08 | pass |
| violet-deep on page (docs link, request method) | 8.53 | pass |
| white on violet (banner, Open app) | 5.70 | pass |
| ink/56 on page (inactive hero tab) | 4.23 | **under 4.5** (row 6) |
| ink/40 on page (inactive tab icon, decoration) | 2.59 | under 3:1 for a UI mark; decorative beside its label, row 3 hides it on the phone |

## Targets under 40 px at 390

The nav controls pass: menu button, close button, every sheet row, GitHub link and Open app are 44 px (`h-11`, `min-h-11`; test S17). The only targets under 40 px at 390 are the hero endpoint tabs, about 31 px (row 3). Desktop list rows are 36 px but exist only from 1024 up.

## Clipped text

Row 2 (response block and docs link) and row 3 (Crawl tab). The long `"markdown": "# Example Domain ...` line fades at the right edge on purpose and scrolls inside its block.

## Keyboard state

One focus ring per frame in all six desktop frames (trigger or row, never both). Focus and preview agree (`apis-keyboard-middle-1440`: Extract ringed, Extract shown). `run-log.json`: Escape returns focus to the trigger, focus stays inside the phone sheet over 80 Tab presses. The panel opens instantly by keyboard; row 4 is the remaining motion.

## Slop count per frame

| Frame | Signs (of the 20) | Small labels | Note |
|---|---|---|---|
| rest-1440 | 1 (20: pixel squares, kept by Harry's ruling) | 0 | row 5 and 6 on the tab strip |
| apis-open-first-1440 | 0 (squares faint behind) | 0 | row 2 |
| apis-keyboard-middle-1440 | 0 | 0 | row 2, row 4 |
| apis-hover-crawl-1440 | 0 | 0 | none |
| apis-open-1024 | 0 | 0 | row 2 |
| docs-open-1440 | 0 | 0 | row 1 |
| tools-open-1440 | 0 | 0 | row 1, row 8 |
| phone-closed-390 | 0 | 0 | rows 3, 5, 6 |
| phone-open-390 | 0 | 1 ("APIs") | row 9 |
| phone-open-scrolled-390 | 0 | 2 ("Docs", "Tools") | at the limit, they carry grouping |
| phone-open-720x450-zoom200 | 0 | 1 ("APIs") | none |

No frame reaches 3 signs.

## Status after the fix pass

Rows 1 to 6 are fixed and proven on pixels in `frames-after-critic/` (see the last section of `slop-count.md`). Rows 7 to 10 are taste calls and stay for Harry. Not a critic row: the app overview now has an empty cell where the Active Browsers row was removed.
