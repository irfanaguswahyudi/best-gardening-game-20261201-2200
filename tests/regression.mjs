// Regression tests for the rules changed in critique rounds R5-R8 and R10.
// Run: node tests/regression.mjs  (exit 0 = all pass)
// Exercises world.js (upgrades) and garden-utils.js (pricing, forecast,
// festival rating, beehive costs, crop almanac) directly — no browser needed.
import assert from 'node:assert/strict';
import { createWorld, buyGreenhouse, buyIrrigation, buyBeehive, buySeed, hoeBed, plantSeed, advanceDay } from '../game/src/world.js';
import {
  harvestPrice, ripeDayFor, festivalRating, nextFestivalStar,
  beehiveCost, cropRole, almanacRows,
} from '../game/src/garden-utils.js';
import { marketPrice, ORDER_REWARD } from '../game/src/orders.js';
import { cropById } from '../game/src/config.js';

let n = 0;
function check(name, actual, expected) {
  n += 1;
  assert.equal(actual, expected, `${name}: got ${actual}, want ${expected}`);
  console.log(`ok ${n} - ${name}`);
}

// --- Upgrade purchase boundaries (R5/R7: costs 150 / 200) ---
{
  const w = createWorld(5);
  w.coins = 149;
  assert.equal(buyGreenhouse(w).ok, false, 'greenhouse at 149 coins must fail');
  w.coins = 150;
  assert.equal(buyGreenhouse(w).ok, true, 'greenhouse at 150 coins must succeed');
  assert.equal(w.coins, 0, 'greenhouse spends exactly 150');
  assert.equal(buyGreenhouse(w).ok, false, 'second greenhouse must fail');
  console.log(`ok ${++n} - greenhouse 149/150 + repeat rejection`);
}
{
  const w = createWorld(5);
  w.coins = 199;
  assert.equal(buyIrrigation(w).ok, false, 'irrigation at 199 coins must fail');
  w.coins = 200;
  assert.equal(buyIrrigation(w).ok, true, 'irrigation at 200 coins must succeed');
  assert.equal(w.coins, 0, 'irrigation spends exactly 200');
  assert.equal(buyIrrigation(w).ok, false, 'second irrigation must fail');
  console.log(`ok ${++n} - irrigation 199/200 + repeat rejection`);
}
{
  // One purchase must delay the other (R7 tradeoff).
  const w = createWorld(5);
  w.coins = 200;
  assert.equal(buyIrrigation(w).ok, true);
  assert.equal(buyGreenhouse(w).ok, false, 'after irrigation, 0 coins cannot buy the greenhouse');
  console.log(`ok ${++n} - irrigation purchase delays greenhouse`);
}

// --- Pricing: displayed price must equal the transaction price (R6) ---
check('pea in spring sells for 6', harvestPrice({ id: 'pea' }, { day: 0 }), 6);
check('pea out of season sells for 2', harvestPrice({ id: 'pea' }, { day: 8 }), 2);
check('tomato in summer sells for 11', harvestPrice({ id: 'tomato' }, { day: 8 }), 11);
check('pumpkin in autumn sells for 27', harvestPrice({ id: 'pumpkin' }, { day: 16 }), 27);
check('pumpkin in winter sells for 9', harvestPrice({ id: 'pumpkin' }, { day: 22 }), 9);
check('kale in winter sells for 12', harvestPrice({ id: 'kale' }, { day: 27 }), 12);
check('marketPrice matches harvestPrice', marketPrice('tomato', 'summer'), 11);

// --- Order rewards follow the formula (R8, R11): peak unit x qty x (1.25 + 0.05 x growDays) ---
check('pumpkin x3 order pays 126', ORDER_REWARD('pumpkin', 3), 126);
check('tomato x4 order pays 62', ORDER_REWARD('tomato', 4), 62);
check('strawberry x3 order pays 53', ORDER_REWARD('strawberry', 3), 53);
check('carrot x4 order pays 51', ORDER_REWARD('carrot', 4), 51);

// --- Forecast: ripeDayFor, incl. terminal-year null (R8) ---
check('tomato planted day 9 ripens day 12', ripeDayFor({ growDays: 3 }, 8), 12);
check('pea planted day 2 ripens day 4', ripeDayFor({ growDays: 2 }, 1), 4);
check('pumpkin planted day 17 ripens day 23', ripeDayFor({ growDays: 6 }, 16), 23);
assert.equal(ripeDayFor({ growDays: 3 }, 27), null, 'kale planted day 28 cannot mature');
console.log(`ok ${++n} - ripeDayFor returns null past year-end`);

// --- Festival rating boundaries (R7: [10, 20, 35] + all objectives for 3) ---
check('9 orders -> 0 stars', festivalRating(9, 0, 3), 0);
check('10 orders -> 1 star', festivalRating(10, 0, 3), 1);
check('19 orders -> 1 star', festivalRating(19, 0, 3), 1);
check('20 orders -> 2 stars', festivalRating(20, 0, 3), 2);
check('34 orders -> 2 stars', festivalRating(34, 0, 3), 2);
check('35 orders, objectives incomplete -> 2 stars', festivalRating(35, 2, 3), 2);
check('35 orders, objectives complete -> 3 stars', festivalRating(35, 3, 3), 3);
check('78 orders, objectives complete -> 3 stars', festivalRating(78, 3, 3), 3);
check('next star at 9 orders', nextFestivalStar(9, 0, 3), 'Next ★: 10 orders');
check('next star at 24 orders', nextFestivalStar(24, 2, 3), 'Next ★: 35 orders');
check('next star at 35 orders, objectives open', nextFestivalStar(35, 2, 3), 'Next ★: finish all objectives');
check('top rating text', nextFestivalStar(35, 3, 3), 'Top rating ★★★');

// --- Beehives: repeatable investment, doubling prices, cap 5 (R10) ---
check('beehive 1st costs 40', beehiveCost(0), 40);
check('beehive 2nd costs 80', beehiveCost(1), 80);
check('beehive 3rd costs 160', beehiveCost(2), 160);
check('beehive 4th costs 320', beehiveCost(3), 320);
check('beehive 5th costs 640', beehiveCost(4), 640);
assert.equal(beehiveCost(5), null, 'no 6th beehive price');
console.log(`ok ${++n} - beehive cost curve 40/80/160/320/640 + cap`);
{
  const w = createWorld(5);
  w.coins = 39;
  assert.equal(buyBeehive(w).ok, false, 'beehive at 39 coins must fail');
  w.coins = 40;
  assert.equal(buyBeehive(w).ok, true, 'beehive at 40 coins must succeed');
  assert.equal(w.coins, 0, 'first beehive spends exactly 40');
  assert.equal(w.beehives, 1, 'one beehive kept');
  console.log(`ok ${++n} - beehive 39/40 boundary`);
}
{
  // All five hives cost 1,240 coins; the 6th fails even with coins left.
  const w = createWorld(5);
  w.coins = 2000;
  const costs = [];
  for (let i = 0; i < 5; i++) {
    assert.equal(buyBeehive(w).ok, true, `beehive ${i + 1} must succeed`);
    costs.push(w.beehives);
  }
  assert.equal(w.coins, 760, 'five beehives spend 40+80+160+320+640 = 1240');
  assert.equal(w.beehives, 5, 'five beehives kept');
  assert.equal(buyBeehive(w).ok, false, '6th beehive must fail at the cap');
  console.log(`ok ${++n} - beehive x5 costs 1240 total, 6th rejected`);
}
{
  // Growth effect: same seed, same weather, same bed — 5 hives grow 25%
  // faster than 0 hives (1 + 5 x 0.05), greenhouse off.
  const growthWith = (hives) => {
    const w = createWorld(13);
    w.day = 7; w.seasonIndex = 1;
    w.coins = 2000;
    for (let i = 0; i < hives; i++) buyBeehive(w);
    buySeed(w, 'tomato', 1); hoeBed(w, 0); plantSeed(w, 0, 'tomato');
    w.beds[0].water = 90; w.beds[0].soil = 80;
    advanceDay(w);
    return w.beds[0].growth;
  };
  const g0 = growthWith(0);
  const g5 = growthWith(5);
  assert.ok(g0 > 0.3 && g0 < 0.45, `0-hive tomato growth ${g0} near 0.38`);
  assert.ok(Math.abs(g5 / g0 - 1.25) < 0.01, `5 hives grow 1.25x: ${g0} -> ${g5}`);
  console.log(`ok ${++n} - beehive growth 0 hives ${g0.toFixed(3)}/day -> 5 hives ${g5.toFixed(3)}/day (x1.25)`);
}

// --- Crop Almanac: order value per unit + role per crop (R10) ---
check('pea order unit 9', ORDER_REWARD('pea', 1), 9);
check('lettuce order unit 12', ORDER_REWARD('lettuce', 1), 12);
check('strawberry order unit 18', ORDER_REWARD('strawberry', 1), 18);
check('tomato order unit 16', ORDER_REWARD('tomato', 1), 16);
check('corn order unit 21', ORDER_REWARD('corn', 1), 21);
check('chilli order unit 21', ORDER_REWARD('chilli', 1), 21);
check('pumpkin order unit 42', ORDER_REWARD('pumpkin', 1), 42);
check('carrot order unit 13', ORDER_REWARD('carrot', 1), 13);
check('mushroom order unit 15', ORDER_REWARD('mushroom', 1), 15);
check('kale order unit 17', ORDER_REWARD('kale', 1), 17);
check('garlic order unit 35', ORDER_REWARD('garlic', 1), 35);
check('turnip order unit 13', ORDER_REWARD('turnip', 1), 13);
check('pea is fast cash', cropRole(cropById('pea')), 'Fast cash');
check('mushroom is fast cash', cropRole(cropById('mushroom')), 'Fast cash');
check('turnip is fast cash', cropRole(cropById('turnip')), 'Fast cash');
check('pumpkin is an order crop', cropRole(cropById('pumpkin')), 'Order crop');
check('garlic is an order crop', cropRole(cropById('garlic')), 'Order crop');
check('corn is an order crop', cropRole(cropById('corn')), 'Order crop');
check('chilli is an order crop', cropRole(cropById('chilli')), 'Order crop');
check('strawberry is an order crop', cropRole(cropById('strawberry')), 'Order crop');
check('tomato is late-season', cropRole(cropById('tomato')), 'Late-season');
check('lettuce is late-season', cropRole(cropById('lettuce')), 'Late-season');
check('kale is late-season', cropRole(cropById('kale')), 'Late-season');
{
  const rows = almanacRows();
  assert.equal(rows.length, 12, 'almanac covers all 12 crops');
  const pumpkin = rows.find((r) => r.id === 'pumpkin');
  assert.equal(pumpkin.direct, 27, 'almanac pumpkin direct sale 27');
  assert.equal(pumpkin.orderUnit, 42, 'almanac pumpkin order value 42');
  assert.equal(pumpkin.role, 'Order crop', 'almanac pumpkin role');
  console.log(`ok ${++n} - almanac 12 rows, pumpkin 27 direct / 42 order / Order crop`);
}

console.log(`\nAll ${n} regression checks passed.`);
