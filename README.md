# Embun Pagi — Four-Season Market Garden

[![make.fun · best-gardening-game-20261201-2200](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/irfanaguswahyudi/best-gardening-game-20261201-2200/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/irfanaguswahyudi/best-gardening-game-20261201-2200/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A complete, original 2D gardening game for the make.fun bounty
**best-gardening-game-20261201-2200** — "Make the best gardening game".

**16 beds · 12 crops · 4 seasons · 28 market orders.** Till 16 beds, plant 12
crops (3 per season) on different pay-off schedules, carry water and soil
between days, welcome bees, fight aphids with scarecrows, and fulfil 28 market
orders across a 28-day year (4 seasons × 7 days). Rain waters for free;
heatwaves dry the soil. Every screenshot is a real render of this code.

## Play

```sh
node serve.ts --port 8091
# open http://127.0.0.1:8091/
```

- **Mouse:** click a bed to use the selected tool.
- **1–7:** Hoe, Water Can, Seeds, Basket, Shovel, Compost, Scarecrow.
- **Space:** end the day. **H:** help. **P:** pause. **M:** mute.
- **S:** sell all harvest. **B:** buy the selected seed.

No network request, no audio files: all sound is WebAudio synth, all art is
canvas-drawn. Runs offline from static files under `game/`.

## Files

| File | Job |
| --- | --- |
| `main.ts` | Entry program: copies `game/` + `screenshots/` to `/output`, writes `dossier.json` |
| `vendor/makefun-game.ts` | Kit copy, unchanged |
| `game/index.html` | Page + HUD styling |
| `game/src/config.js` | 12 crops, 4 seasons, prices, tools |
| `game/src/random.js` | Seeded RNG |
| `game/src/world.js` | State + simulation: water/soil carry-over, growth, weather, bees, pests |
| `game/src/orders.js` | Market orders + objectives |
| `game/src/render.js` | Canvas garden + DOM HUD |
| `game/src/input.js` | Mouse + keyboard |
| `game/src/audio.js` | WebAudio synth SFX + generative music |
| `game/src/effects.js` | Particles, droplets, floating text |
| `game/src/shots.js` | Deterministic `?shot=` staging + autopilot playtest |
| `game/src/main.js` | Game loop + action wiring |
| `shots.json` | The 4 screenshot scenes |
| `serve.ts` | Static dev server |

## Test

```sh
# 1. Determinism: main.ts twice must write identical bytes
rm -rf out1 out2
MAKEFUN_OUTPUT_DIR=out1 node main.ts
MAKEFUN_OUTPUT_DIR=out2 node main.ts
diff -r out1 out2 && echo DETERMINISTIC

# 2. Playtest autopilot (plant -> water -> advance days -> harvest -> sell -> order)
#    open http://127.0.0.1:8091/?autopilot=1&seed=7 in a browser (see TEST_RESULTS.md)

# 3. Screenshots (deterministic staging)
node serve.ts --port 8091
# chromium headless, one per shots.json entry, e.g.:
# chromium --headless=new --screenshot=/tmp/1-cover.png --window-size=1280,720 \
#   --virtual-time-budget=9000 'http://127.0.0.1:8091/?shot=cover&seed=1'
```

## Screenshots

| Shot | Scene |
| --- | --- |
| `screenshots/1-cover.jpg` | Summer day 9: all growth stages, watering can in hand, seed + harvest inventory, season calendar, market orders |
| `screenshots/2-spring.jpg` | Spring day 2: planting pea/lettuce/strawberry seedlings |
| `screenshots/3-harvest.jpg` | Autumn day 17: ripe pumpkins/carrots/mushrooms, full basket, orders fulfilled |
| `screenshots/4-winter.jpg` | Winter day 24: Morning Dew Festival year-end report |

## License

MIT — see `LICENSE`.
