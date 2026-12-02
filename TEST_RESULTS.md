# TEST_RESULTS.md — Embun Pagi (best-gardening-game-20261201-2200)

Real test output, run 2026-12-02 00:25 WIB. Node v24.22.1, headless Chromium
(chromium-1255), Python 3 + PIL 10.2.0.

## 1. Simulation unit test (node, world.js + orders.js)

Plant tomato -> water -> advance 6 days -> growth 0.18 -> 0.89, stage 1 -> 4.
After the pest fix (growth -0.18 instead of halved) and order pruning, a
12-day scripted run (seed 7, 4 spring beds, water daily, harvest, fulfil):

- day 2: harvested 7, fulfilled 3 orders, coins 24 -> 77
- day 4: harvested 15, fulfilled 5 orders, coins 157
- sellAll: ok, coins 161. Final: ordersDone 5, harvested 15, planted 4.

Loop proven: plant -> water -> advance days -> harvest -> sell -> order fulfilled.

## 2. Browser autopilot (`?autopilot=1&seed=7`, headless Chrome)

`{"ok": true, "steps": 30}` — buy seeds, plant 4 carrot beds, water, advance
10 days, harvest 4 beds, sell surplus, fulfil order `order-1-1`, sell remaining.
Last steps all `"ok": true`.

## 3. Determinism — main.ts twice byte-identical

```sh
rm -rf out1 out2
MAKEFUN_OUTPUT_DIR=out1 node main.ts   # dossier.json written to out1
MAKEFUN_OUTPUT_DIR=out2 node main.ts   # dossier.json written to out2
diff -r out1 out2 && echo DETERMINISTIC
# -> DETERMINISTIC (no output from diff)
```

dossier.json: 788,579 bytes (< 1.5 MiB cap). out/ contains game/ (11 files),
screenshots/ (4 JPEGs), dossier.json. Re-run from a clean copy
(`/tmp/clean-test`): same result, `QA-DETERMINISTIC`.

## 4. Offline + console check (headless Chrome, `?shot=cover&seed=1`)

- HTTP 200 for `/` and `/src/main.js`; no `http://`, `fetch(`, `eval(`,
  `new Function`, service worker or cookie in `game/` (grep clean;
  `Math.random` only in `effects.js` visuals and `audio.js` noise buffer).
- Zero console errors. Only two INFO lines: AudioContext autoplay warning
  (expected headless, no gesture; audio resumes on first user gesture).
- Plain load `/` shows the title screen ("Start growing").

## 5. Screenshots (real renders, Chromium headless 1280x720, `?shot=...&seed=1`)

| File | Bytes | KiB | Visual check (read the image) |
| --- | --- | --- | --- |
| `screenshots/1-cover.jpg` | 135,721 | 132.5 | Summer day 9, coins 248, stars 14, DAY 9/28, calendar 9 current + 11 deadline + 12 harvest-day, subtitle "seed 6 🪙 · sells 7 🪙 each · ripe ~Day 12" fully legible, tooltip below bed 3 "half speed", orders show "+1/+2 ★", Summer seed group full-strength, others dimmed, bottom "ORDERS 9/28 · YEAR ★☆☆" |
| `screenshots/2-spring.jpg` | 116,835 | 114.1 | Spring day 2, drizzle, coins 52, basket Value 0 (tight early economy), subtitle "ripe ~Day 4" legible, calendar 2 current + 4 harvest-day, bed 13 strawberry stage 1, 2 orders due Day 4 |
| `screenshots/3-harvest.jpg` | 134,287 | 131.1 | Autumn day 17, ripe pumpkin/carrot/mushroom, bed 13 strawberry RIPE (red berries), basket x9/x12/x7 Value 283, 2 orders DONE, subtitle "ripe ~Day 23", calendar 17 current + 19 deadline + 23 harvest-day |
| `screenshots/4-winter.jpg` | 104,083 | 101.6 | Winter day 28, snow, Morning Dew Festival report (689 saved, 31 market ★ earned, 96 harvested, 2/3 objectives, "Missed: Complete 28 market orders", "FESTIVAL RATING" caption), all 3 orders DONE, calendar day 28, log "Bed 13 strawberry harvested — replanted with kale" |

All 1280x720 JPEG, each ≤ 256 KiB. No clipped text at the frame edges
(tool names shortened to "Water Can"/"Basket" so they fit; all 4 seed-shop
season groups visible). Known cosmetic overlap: the bed tooltip sits over the
garden subtitle when hovering a top-row bed (spring/harvest shots) — the
subtitle tail is partly hidden in those staged frames; the tooltip is the
hover feedback, not a layout bug.

## 6. Bugs found and fixed during testing

- Pest outbreak halved accumulated growth (0.89 -> 0.50) — changed to -0.18
  (about one stage) in `world.js`.
- `advanceDay` never pruned old orders — now drops expired/done orders when
  the new day's orders arrive.
- `shots.js` staged a different state shape (bed.crop, weather string,
  order {title, requirements}) — rewritten to the real `world.js` contract
  (cropId, weather object, order {cropId, qty, reward, done}).
- `index.html` shipped a static HUD with duplicate IDs that covered the
  renderer's live HUD — removed; added CSS for the renderer HUD.
- `main.js` passed a bare function where `render.js` expects a named
  callbacks object, so every HUD button was dead — now passes a named object
  plus action aliases; `render.js` gained the missing `end` action.
- `input.js` bed grid (270,90,180x120) did not match `render.js`
  (313,174,150x106) — now imports GRID from `render.js`.
- `main.js` shovel/compost/scarecrow used wrong bed fields — now calls
  `world.js` `shovelBed`/`applyCompost`/`placeScarecrow`; year-end detection
  now uses `dayPhase === 'complete'`.

## 7. R2 fixes, render.js split, balance evidence (2026-12-02 ~00:40 WIB)

- `render.js` split (mechanical, `/tmp/split-render.py`): canvas garden stays
  in `render.js` (324 lines), plant drawing in `plants.js` (360), DOM HUD in
  `hud.js` (488), shared helpers in `garden-utils.js` (116), shared geometry
  in `layout.js` (27). Also fixed the duplicate `end` key in ACTIONS.
  Split bugs found by re-screenshot (main.js swallows render errors silently,
  so a TEMP-DIAG console.error was added, then reverted): `progressOf` not
  imported in render.js, `droplet` not imported, `STAGES` not imported in
  hud.js. After fixes: zero RENDER-ERR, cover pixel-equivalent to pre-split.
- R2 depth/feel fixes: subtitle adds seed cost + ripe day ("seed 6 🪙 · sells
  7 🪙 · ripe ~Day 12"); calendar marks order deadlines (orange outline) and
  the selected seed's harvest day (green dashed); festival report states star
  thresholds ("one per 7 orders (7 / 14 / 21)"); event log 6 -> 5 lines;
  spring bed 13 strawberry stage 1 continues to cover bed 13 stage 4;
  tooltip appends growth pace ("full speed"/"half speed"/"slow growth").
- Balance experiment (node, world.js directly, same tomato / same day /
  same cloudy weather, seed 13): water 90 -> +0.38 growth/day (water 90->65);
  water 10 -> +0.06 growth/day (water 10->0) — 6.3x slower. Strategy over 7
  summer days on 4 beds (start 40 coins): pea (2d, sells 4) 40 -> 40 coins
  (breakeven trap); tomato (3d, sells 7) 40 -> 84; corn (5d, sells 9)
  40 -> 85. Crop choice is consequential.
- Re-verified after split + R2 fixes: main.ts twice DETERMINISTIC (diff -r
  identical, dossier.json 841,708 bytes); clean-copy QA in /tmp/clean-test
  (serve 200, autopilot all steps ok, order-1-1 fulfilled); all 4 screenshots
  re-captured and visually re-read (table above).

## 8. R3 fixes + full-year sim (2026-12-02 ~01:00 WIB)

- R3 judge: **88/100** (same as R2; the judge worked from text descriptions
  only — JPEGs not attached to the critique call — and its "Day 13" forecast
  claim came from a sloppy line in the R3 prompt, not the code; the calendar
  zoom verified the truth: day 9 current, 11 deadline, 12 harvest-day,
  subtitle "ripe ~Day 12" — consistent).
- Fixes applied and visually verified in the re-captured shots:
  single-source forecast `ripeDayFor()` in garden-utils.js (subtitle +
  calendar marker); tooltip below top-row beds (subtitle fully legible in
  all 4 shots); "sells 7 🪙 each" + order rows show "+1/+2 ★" bonus;
  non-current seed seasons dimmed (opacity .55); festival "FESTIVAL RATING"
  caption + "31 market ★ earned"; bottom bar "ORDERS 9/28 · YEAR", tip
  de-duplicated (WHY line only); pest tip names the real action ("compost
  (tool 6) clears aphids"); winter orders all DONE + festival names the
  missed objective; bed 13 strawberry thread completed (spring stage 1 ->
  cover stage 4 -> harvest stage 5 ripe -> winter log "Bed 13 strawberry
  harvested — replanted with kale").
- Full-year sim (node, seed 42, scripted 28-day play): seasons 0,1,2,3 all
  seen, transitions on days 7/14/21, day 28 -> dayPhase 'complete', coins
  40 -> 2590, stars 101, orders done 78, harvested 270, 6 orders expired,
  festival rating 3/3, fresh world restarts clean (day 1, 40 coins).
- Re-verified after R3 fixes: main.ts twice DETERMINISTIC (dossier.json
  826,261 bytes); autopilot 31 steps all ok:true; zero console errors;
  screenshots re-captured (1-cover 135,721 B; 2-spring 116,835 B;
  3-harvest 134,287 B; 4-winter 104,083 B) and visually re-read.

## 9. R4 fixes (2026-12-02 ~01:30 WIB)

- Actionable orders gold-outlined + tinted (`.order-row.actionable` in
  index.html CSS; set in hud.js updateHud when owned >= qty): cover
  highlights Tomato x4 + Corn x3, harvest highlights Pumpkin x2.
- Festival thresholds [7,14,21] -> [7,14,28] (hud.js, single place);
  description reworded "Stars: 7 orders earn one, 14 earn two, 28 earn
  three." Winter finale now 2/3 stars at 24 orders — missing the objective
  and the top star tell the same story. Full-year sim (78 orders) still
  earns 3 stars.
- Pest tip shows the price: "compost (tool 6, 4 🪙) clears aphids"
  (COMPOST_COST re-exported via garden-utils.js; SCARECROW_COST 12 🪙).
- Subtitle disambiguates the forecast: "planted today → ripe Day N".
- Spring objective "Water three beds" -> "Keep three beds well watered"
  (shots.js staged label; drizzle credits it).
- Dew identity: 22 deterministic glints (render.js drawSky, seeded rng)
  on the bottom lawn strip + left margin in every scene.
- Re-verified after R4 fixes: main.ts twice DETERMINISTIC (dossier.json
  833,692 bytes); screenshots re-captured (1-cover 138,086 B; 2-spring
  118,196 B; 3-harvest 135,797 B; 4-winter 104,429 B) and visually re-read:
  cover subtitle fully legible, actionable outlines visible, winter
  festival 2/3 stars + "Missed: Complete 28 market orders".

## 10. R5 fixes + per-season balance (2026-12-02 ~02:10 WIB)

- Greenhouse (config GREENHOUSE_COST 60; world.js buyGreenhouse + x1.25
  growth factor in advanceDay; top-bar button in hud.js; 'greenhouse'
  action in main.js). Verified by node test: tomato +0.38/day ->
  +0.48/day with greenhouse; 59 coins fails, 60 succeeds (coins 60->0),
  second buy fails. Staged: cover owned (248 earned - 60 = 188 on hand,
  "Greenhouse ✓", log "Day 5: Greenhouse built"); spring unaffordable
  (52 < 60, button greyed); harvest affordable (412, button available);
  winter owned ("Greenhouse ✓").
- Bug caught during re-capture: hud.js used `active` before its `const`
  declaration (TDZ ReferenceError), freezing the whole HUD after
  coins/stars. Fixed by moving the greenhouse disabled line below the
  `const active` definition; re-captured and re-read all 4 shots.
- Event log 5 -> 3 lines; harvest payout log line ("Day 12: Carrot order
  fulfilled — +77 🪙, +2 ✦"); market stars renamed to market seals ✦
  everywhere (top bar, order rows, objectives, festival report); ★ now
  only the festival rating.
- Per-season balance test (node, 7 days / 4 beds / start 40 coins /
  water daily / replant / sell in-season; order rewards excluded):
  Spring net pea +159, lettuce +184, strawberry +192; Summer tomato
  +184, corn +189, chilli +132; Autumn pumpkin +126, carrot +212,
  mushroom +224; Winter kale +212, garlic +149, turnip +203.
  Unfinished plants 0-3, unsold stock value 0. Selling in-season pays
  more (pea 6 in spring vs 2 out of season). No crop dominated: fast
  crops win on speed/short-deadline orders, slow crops (pumpkin, garlic)
  on per-unit price + high-value orders (pumpkin order 92 coins).
  Test note: selling after the final advanceDay of the year correctly
  fails ("The market year has ended") — the first winter run sold 0
  because it sold after day 28 completed; re-run sells before the last
  day-end.
- Re-verified after R5 fixes: main.ts twice DETERMINISTIC (dossier.json
  829,860 bytes); autopilot 31 steps all ok:true; screenshots
  re-captured (1-cover 136,578 B; 2-spring 119,288 B; 3-harvest
  134,313 B; 4-winter 103,499 B) and visually re-read.

## 11. R6 fixes (2026-12-02 ~02:45 WIB)

- SALE-PRICE BUG (R6 finding 1, real): `harvestPrice()` in garden-utils.js
  returned the base `crop.price`, while `sellHarvest`/`sellAllHarvest`
  use `marketPrice()` (x1.5 in season, x0.5 out). Fixed at the source:
  `harvestPrice()` now delegates to `marketPrice(crop.id,
  seasonForDay(day).id)` (orders.js; no import cycle — orders.js imports
  only config.js). Verified: pea 6, tomato 11, pumpkin 27, kale 12.
  Subtitle + basket value both use it (cover basket 149 -> 182, harvest
  283 -> 428, winter 391 -> 504).
- IRRIGATION 90 🪙 (config IRRIGATION_COST; world.js buyIrrigation +
  +20 moisture to every bed each morning in advanceDay; top-bar button
  in hud.js; 'irrigation' action in main.js). Verified by node test:
  water 50 -> 25/day without, 45/day with; 89 coins fails, 90 succeeds.
  Staged: cover greenhouse-only (188 coins, "Irrigation 90" available);
  harvest irrigation-owned (412 - 90 = 322, "Irrigation ✓", log "Day 15:
  Irrigation installed"); winter both owned; spring both greyed (52).
  Top bar shortened to fit both buttons ("End Day" without "· Space",
  upgrade labels without 🪙).
- Forecast conditional: subtitle "ripe Day N if kept watered" + season
  crossing warning ("crosses into Winter — growth slows" in harvest).
- Log dates fixed: cover log rewritten so visible lines are season-valid
  (Day 5 greenhouse, Day 7 chilli/scarecrow); harvest payoff re-stamped
  to the current day ("Day 17: Carrot order fulfilled — +77 🪙, +2 ✦").
- Subtitle shortened: seed cost removed (stays on shop buy buttons);
  tool + crop + grow time + actual sale price + conditional forecast.
- Note: the 8091 dev server had died at some point before the R6
  re-capture (curl 000); restarted with nohup and re-verified 200.
- Re-verified after R6 fixes: main.ts twice DETERMINISTIC (dossier.json
  831,672 bytes); screenshots re-captured (1-cover 136,678 B; 2-spring
  119,610 B; 3-harvest 134,987 B; 4-winter 103,773 B) and visually
  re-read: subtitles show market prices (6/11/27/12), crossing warning
  in harvest, both upgrade buttons fit the top bar.

## 12. R7 fixes (2026-12-02 ~03:30 WIB)

- Upgrade costs recalibrated: GREENHOUSE_COST 60 -> 150, IRRIGATION_COST
  90 -> 200 (config.js). Verified by node test: 149 coins buys neither;
  200 coins buys irrigation and leaves 0 (greenhouse then unaffordable).
  Staged: cover greenhouse-owned, 98 coins left (248 - 150), "Irrigation
  200" unaffordable; harvest irrigation-owned, 212 left (412 - 200),
  "Greenhouse 150" available but would leave just 62; spring both
  greyed at 52; winter both "✓".
- Harvest payoff pill: main.js records state.lastHarvest on every
  successful harvest; render.js drawBed draws a gold "+N crop" pill over
  that bed until the next harvest (live game also fires effects.burst +
  bed flash). Staged in harvestShot: "+4 Carrot" over bed 16 (just
  harvested, now empty), bed 13 ripe strawberry next in line.
- Festival rating: thresholds [7,14,28] -> [10,20,35] + 3rd star needs
  all objectives (shared festivalRating/nextFestivalStar helpers in
  garden-utils.js, used by hud.js for the bottom bar and the festival
  overlay). Bottom bar shows the next milestone ("Next ★: 10/20/35
  orders" / "finish all objectives" / "Top rating"). Winter finale
  still 2/3 stars at 24 orders; full-year sim (78 orders, objectives
  incomplete) now rates 2/3 — the top rating genuinely demands
  broader mastery.
- Forecasts disambiguated: subtitle labelled "new planting"; bed
  tooltip carries its own dated forecast ("~2d left · ripe Day 11").
- Season-crossing price: subtitle states the expected harvest-season
  sale price ("expected winter sale: 9 🪙 each" for pumpkin).
- WHY causal: makeTip names the dominant penalty with its pace
  ("thirsty (20%) — growth at half speed — and has aphids. Water it,
  then compost." / "Lettuce is thirsty (35%) — growth at half speed.").
- NOT fixed (accepted): watering has no supply cap or action budget
  (R7 finding 4, -0.5). A can-capacity change would touch the core loop,
  the autopilot and both sims this late; irrigation already makes
  watering cheaper as a purchased tradeoff.
- Re-verified after R7 fixes: main.ts twice DETERMINISTIC (dossier.json
  840,745 bytes); autopilot 31 steps all ok:true; screenshots
  re-captured (1-cover 138,923 B; 2-spring 121,014 B; 3-harvest
  136,526 B; 4-winter 105,419 B) and visually re-read.

## 13. R8 fixes (2026-12-02 ~04:10 WIB)

- Terminal-year forecast: `ripeDayFor()` returns null when maturity
  exceeds day 28; subtitle shows "cannot mature before year-end" and
  the calendar shows no harvest-day marker (garden-utils.js, render.js,
  hud.js). Verified in the winter shot.
- Festival scope: description "the third star also needs every objective
  complete" (was "all 3 objectives"); the gate was already generic over
  the current objective list.
- Order rewards reconciled: `setOrders()` in shots.js now computes every
  reward from `ORDER_REWARD` (in-season unit price x qty x 1.25, ceil);
  all hardcoded `reward:` lines removed from shot definitions (the
  autopilot fallback order keeps its reward via the same formula).
  Verified values: strawberry x3 = 45, tomato x4 = 55, corn x3 = 53,
  pumpkin x3 = 102, carrot x4 = 45, pumpkin x2 = 68, kale x3 = 45,
  turnip x4 = 45, carrot x2 = 23, lettuce x2 = 20, strawberry x2 = 30.
  Harvest log line updated to "+45 🪙" (was "+77 🪙" from the stale
  fixture); the TIP "fulfil for 68" matches the pumpkin x2 formula
  reward automatically.
- Regression tests: new `tests/regression.mjs` (30 checks, all pass):
  upgrade boundaries 149/150 + 199/200 + repeat rejections + tradeoff
  (200 for irrigation leaves 0 for greenhouse); pricing equality
  harvestPrice == marketPrice (pea 6/2, tomato 11, pumpkin 27/9,
  kale 12); ORDER_REWARD values; ripeDayFor incl. null past year-end;
  festivalRating boundaries 9/10, 19/20, 34/35 + objectives gate;
  nextFestivalStar texts.
- NOT fixed (accepted gaps): watering has no supply cap / action budget
  (R7 finding 4, R8 finding 2 — a can-capacity change would touch the
  core loop, autopilot and both sims); crop-niche benchmarks beyond the
  per-season test + ORDER_REWARD reconciliation (R8 finding 3);
  contact-sheet hierarchy beyond actionable outlines + milestone
  (R8 finding 4).
- Re-verified after R8 fixes: main.ts twice DETERMINISTIC (dossier.json
  840,894 bytes); screenshots re-captured (1-cover 138,902 B; 2-spring
  121,054 B; 3-harvest 136,565 B; 4-winter 105,485 B) and visually
  re-read: winter subtitle "cannot mature before year-end", order
  rewards match the formula everywhere.

## 14. R9 + post-R9 fixes (2026-12-02 ~04:35 WIB)

- R9 judge: **96/100** (density & legibility 19/20; Fun & depth 18/20;
  Feel & polish 19/20; Look & originality 20/20; Structure & craft
  20/20) — highest score so far, 1 below the 97 gate.
- Post-R9 fixes (all visually verified in re-captured shots):
  unfulfillable orders show "NEED n" instead of "FULFIL" (spring:
  "NEED 2" at 0/2 ready, basket Value 0); subtitle forecast labelled
  "est. Day N (daily watering)"; bottom bar reworded to "Market orders
  N · Next ★: 10/20/35 orders" (the 28-order year objective stays in
  the objectives panel).
- NOT fixed (accepted gaps, recorded for the parent): weaker crops'
  economic niche not demonstrated with orders included (R9 finding 1);
  economy exhausts major purchases too early — no repeatable investment
  (R9 finding 2); autumn subtitle length (R9 finding 3 — the crossing
  consequence is already stated in the subtitle).
- Final verification: main.ts twice DETERMINISTIC (dossier.json
  839,525 bytes); regression tests/regression.mjs 30/30 pass;
  screenshots re-captured (1-cover 138,612 B; 2-spring 120,766 B;
  3-harvest 136,334 B; 4-winter 105,276 B) and visually re-read
  (spring "NEED 2", cover "Market orders 9 · Next ★: 10 orders",
  subtitle "est. Day 12 (daily watering)").

## 15. R10 fixes (2026-12-02 ~09:00-10:00 WIB)

All three R9 findings fixed; nothing accepted this round.

- CROP ALMANAC (R9 finding 1): the Help overlay (H) now carries a "Crop
  Almanac" table — 12 rows, computed live from the same price formula the
  game transacts on: in-season direct sale vs single-unit order value
  (ORDER_REWARD = ceil(peak unit x 1.25)) + the role the numbers support.
  Roles: 2-day crops = Fast cash; order value >= 18 = Order crop; the rest
  = Late-season (still mature when planted on the last days of their
  7-day season). Verified visually via a CDP screenshot of the Help
  overlay: all 12 rows legible, card fits the frame (Pea 2d 6/8 Fast cash;
  Pumpkin 6d 27/34 Order crop; Garlic 5d 23/29 Order crop).
- ORDER-INCLUSIVE BENCHMARK (measured, node, /tmp/almanac-bench.mjs; 7 days
  in the crop's own season, 4 beds, start 40 coins, water daily, replant,
  harvest + fulfil + sell every morning in-season):

  | Crop | Direct/unit | Order/unit | Direct net | Order net | Order coins |
  | --- | --- | --- | --- | --- | --- |
  | Pea | 6 | 8 | +153 | +203 | 242 |
  | Lettuce | 8 | 10 | +180 | +234 | 270 |
  | Strawberry | 12 | 15 | +246 | +321 | 375 |
  | Tomato | 11 | 14 | +242 | +319 | 374 |
  | Corn | 14 | 18 | +168 | +221 | 263 |
  | Chilli | 14 | 18 | +120 | +159 | 193 |
  | Pumpkin | 27 | 34 | +99 | +134 | 170 |
  | Carrot | 9 | 12 | +208 | +271 | 306 |
  | Mushroom | 11 | 14 | +288 | +382 | 446 |
  | Kale | 12 | 15 | +197 | +254 | 285 |
  | Garlic | 23 | 29 | +128 | +176 | 232 |
  | Turnip | 9 | 12 | +237 | +313 | 364 |

  Niche proven, not asserted: pumpkin has the WORST direct-sale net (+99,
  lowest of all 12) but the highest order value per unit (34) — it only
  pays through orders (pumpkin order x3 = 102 vs 81 direct sale for the
  same 3 pumpkins). Fast cash (pea/mushroom/turnip, 2d) turns coins over
  fastest; mushroom is the direct-sale king (+288). Slow order crops
  (pumpkin/garlic/corn/chilli) gain the most from the order channel in
  relative terms (+32-38% over direct-only).
- BEEHIVE (R9 finding 2): repeatable investment — config BEEHIVE_COSTS
  [40, 80, 160, 320, 640], cap 5, +5% daily growth per hive (world.js
  buyBeehive + beehiveFactor in advanceDay; top-bar button in hud.js next
  to Greenhouse/Irrigation; 'beehive' action in main.js). Verified by node
  test: 39 coins fails / 40 succeeds; all five cost 1,240 coins total
  (2,000 -> 760 left); 6th buy fails at the cap; tomato growth 0.383/day
  -> 0.479/day with 5 hives (x1.25, same seed/weather). Full-year sim
  (seed 42, /tmp/fullyear.mjs): all 5 beehives bought, greenhouse +
  irrigation bought, coins 40 -> 2,682, coins earned 4,914, orders done
  77, harvested 438, festival rating 3/3, all 4 seasons seen, day 27 ->
  dayPhase 'complete' verified separately. The 1,240-coin hive ladder is
  a genuine late-game sink against ~2,500-4,900 coins of yearly income.
- AUTUMN SUBTITLE (R9 finding 3): render.js crossing clause shortened
  from "· crosses into Winter — growth slows · expected winter sale: 9 🪙
  each" to "· → Winter · slows · sells 9 🪙 each". Full subtitle now:
  "Basket · Pumpkin — 6d to grow · sells 27 🪙 each in season · new
  planting → est. Day 23 (daily watering) · → Winter · slows · sells 9 🪙
  each" — one line, fully legible, verified in the re-captured
  3-harvest.jpg (no clipping at the garden edge).
- Regression tests: tests/regression.mjs extended 30 -> 62 checks, all pass
  (beehive cost curve + 39/40 boundary + x5 total 1240 + cap rejection +
  growth x1.25; all 12 order-unit values; all 10 role assignments;
  almanac 12 rows with pumpkin 27/34/Order crop).
- Re-verified after R10 fixes: main.ts twice DETERMINISTIC (dossier.json
  839,473 bytes); autopilot 30 steps all ok:true, order-1-1 fulfilled;
  screenshots re-captured (1-cover 149,600 B; 2-spring 131,622 B;
  3-harvest 147,237 B; 4-winter 114,871 B) and visually re-read: top bar
  fits all three upgrade buttons in every shot (cover "Greenhouse ✓ ·
  Irrigation 200 · Beehive 40"; winter "Greenhouse ✓ · Irrigation ✓ ·
  Beehive 40"); spring "NEED 2" orders intact; winter festival 2/3 stars
  intact; no clipped text at the frame edges.

## 16. R11 fixes (2026-12-02 ~10:30-11:30 WIB)

All five R10 findings fixed; nothing accepted this round.

- SLOW-CROP REBALANCE (R10 finding 1): ORDER_REWARD premium now scales
  with growing time — 1.25 + 0.05 x growDays (orders.js, still one formula,
  no hand-picked numbers). New single-unit order values: pea 9, lettuce 12,
  strawberry 18, tomato 16, corn 21, chilli 21, pumpkin 42, carrot 13,
  mushroom 15, kale 17, garlic 35, turnip 13. Pumpkin order x3 = 126 vs 81
  direct sale (was 102). Staged order rewards recompute automatically
  (cover Strawberry x3 = 53, Tomato x4 = 62, Corn x3 = 63; harvest
  Pumpkin x3 = 126, Carrot x4 = 51, Pumpkin x2 = 84; winter Kale x3 = 51,
  Turnip x4 = 49, Carrot x2 = 26); the hardcoded harvest log line follows
  the formula (+51 🪙) and the TIP recomputes ("fulfil for 84").
- ORDER-INCLUSIVE BENCHMARK RE-RUN (same method as §15, new formula):
  direct net vs order net — pea +153/+229, lettuce +180/+270, strawberry
  +246/+385, tomato +242/+364, corn +168/+273, chilli +120/+191, pumpkin
  +99/+174, carrot +208/+311, mushroom +288/+416, kale +197/+292, garlic
  +128/+220, turnip +237/+345. Pumpkin still loses a 7-day head-to-head
  on one bed (one 6-day cycle), so the niche is proven at strategy level:
- STRATEGY COMPARISON (measured, node, /tmp/strategy.mjs; full 28-day
  year, seed 42, same scripted player, two planting policies; the
  supply-aware order generator offers each garden orders for what it
  grows, so the books differ — the comparison measures end-to-end
  performance):

  | Policy | Coins | Earned | Order coins | Orders done | Offered value | Missed value | Harvested | Unfinished |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | FAST-only | 2,546 | 4,766 | 3,011 | 74 | 3,438 | 427 (10) | 481 | 16 |
  | MIXED (slow crops kept) | 2,917 | 5,134 | 3,434 | 70 | 4,313 | 727 (12) | 420 | 16 |

  The mixed garden earns +371 coins (+15%) and +423 order coins despite
  fulfilling FEWER orders (70 vs 74) and harvesting less (420 vs 481):
  keeping slow crops planted means the board offers +875 more coins of
  order value, and each slow-crop order pays far more per unit (pumpkin
  42 vs pea 9). Fewer, bigger orders beat many small ones — that is the
  slow-crop niche. Honest caveat: the mixed garden also misses more order
  value (727 vs 427) because slow-crop orders expire if the crop is not
  ripe in time — planting ahead is the skill.
- GREENHOUSE CONTINUITY (R10 finding 2): harvest shot now owns the
  greenhouse (bought Day 5, per the cover log) — coins 62 = 412 earned -
  200 irrigation - 150 greenhouse. Timeline is now consistent: spring
  Day 2 no greenhouse, cover Day 9 "Greenhouse ✓", harvest Day 17
  "Greenhouse ✓", winter Day 28 "Greenhouse ✓". The only affordable
  investment left at harvest is the next beehive (40).
- FESTIVAL REPORT (R10 finding 3): year-end description shortened to
  "28 mornings, one growing garden. 24 market orders completed. Missed:
  Complete 28 market orders." plus a gold requirements line: "Third star:
  24/35 orders · Objectives 2/3 — needs 35 orders + every objective".
  The full 10/20/35 threshold sentence moved to the Help list. Verified
  in the re-captured 4-winter.jpg.
- FORECAST FOLLOWS THE INTERACTION (R10 finding 4): the calendar
  harvest-day marker now follows the hovered bed's own dated forecast
  (same formula as the tooltip) instead of the selected seed's new-planting
  forecast — cover calendar now marks Day 11 (tooltip: ripe Day 11),
  verified with a zoomed crop of the calendar. And the planting forecast
  is suppressed once the year is complete: winterShot sets
  dayPhase = 'complete' (the year IS complete — that is why the festival
  overlay is up), so the winter subtitle reads "Basket · Kale — 3d to
  grow · sells 12 🪙 each in season" with no planting advice.
- OUT-OF-SEASON BADGE (R10 finding 5): non-current seed groups now say
  "· OUT OF SEASON" in their heading and keep usable contrast (opacity
  .55 -> .85 for groups and rows). Unaffordable upgrades stay greyed-out
  (disabled); out-of-season seeds stay readable and labelled. Verified in
  all 4 shots (cover: SPRING/AUTUMN/WINTER badged, SUMMER current).
- Regression tests: tests/regression.mjs 63 checks, all pass (new order
  rewards + order units + strawberry now an Order crop under the >= 18
  rule; almanac pumpkin 27 direct / 42 order / Order crop).
- Re-verified after R11 fixes: main.ts twice DETERMINISTIC (dossier.json
  919,334 bytes); autopilot 30 steps all ok:true, order-1-1 fulfilled;
  full-year sim (seed 42, buys beehives): coins 40 -> 3,058, earned
  5,287, orders 75, harvested 438, 5 beehives, festival 3/3;
  screenshots re-captured (1-cover 153,918 B; 2-spring 136,183 B;
  3-harvest 151,627 B; 4-winter 119,159 B) and visually re-read: cover
  calendar Day 11 marker matches the tooltip; harvest coins 62 +
  Greenhouse ✓ + log +51 + TIP 84; winter subtitle has no planting
  advice + requirements line legible; Help overlay re-verified via CDP
  (9 help lines incl. festival thresholds, almanac rows updated to the
  new formula, card fits).

## 17. R11 judge result (2026-12-02 ~11:45 WIB)

- R11 judge: **97/100 — GATE REACHED, SHIP.** (density & legibility 19/20;
  Fun & depth 19/20; Feel & polish 19/20; Look & originality 20/20;
  Structure & craft 20/20). All 5 R10 fixes accepted with full credit.
- Remaining 3 points (recorded, NOT fixed — the task stops at >= 97):
  subtitle still too verbose at contact-sheet scale (-1); chilli lacks a
  demonstrated niche vs corn within Order crop (+191 vs +273
  order-inclusive, -1); almanac single-unit quotes round up vs actual
  order totals (tomato x4 implies 64, board pays 62, -1 — presentation
  fix: label the per-unit values as approximate guides).
- Judge trajectory: 80 -> 88 -> 88 -> 92 -> 94 -> 94 -> 95 -> 94 -> 96 ->
  95 -> 97. Package status: READY for the main session (repo + push +
  bundle + kit check + submit at the 17:00 WIB midpoint).

## Judge critique rounds

See checklist "Judge critique rounds" — rounds recorded there.
