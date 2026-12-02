import {
  CROPS,
  DAYS_PER_YEAR,
  YEAR_GOAL,
  cropById,
  seasonForDay,
  computeObjectives,
} from "./config.js";

function positiveCount(value) {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function appendLog(state, message) {
  if (!Array.isArray(state.log)) state.log = [];
  state.log.push(message);
  if (state.log.length > 8) {
    state.log.splice(0, state.log.length - 8);
  }
}

function weightedPick(candidates, weightFor, next) {
  const weights = candidates.map(weightFor);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = next() * total;
  for (let index = 0; index < candidates.length; index += 1) {
    roll -= weights[index];
    if (roll < 0) return candidates[index];
  }
  return candidates[candidates.length - 1];
}

export function marketPrice(cropId, seasonId) {
  const crop = cropById(cropId);
  if (!crop) return 0;
  const multiplier = crop.season === seasonId
    ? crop.seasonBonus
    : crop.offSeasonPenalty;
  return Math.max(1, Math.round(crop.price * multiplier));
}

// Orders pay a premium above the crop's rounded in-season market value —
// and the premium grows with growing time, because slow crops are rarer
// at market. A 2-day pea earns a 35% premium; a 6-day pumpkin earns 55%.
// That is what makes slow crops pay through orders instead of direct sale
// (pumpkin order x3 = 126 vs 81 direct sale for the same 3 pumpkins).
export function ORDER_REWARD(crop, qty) {
  const definition = typeof crop === "string" ? cropById(crop) : crop;
  if (
    !definition ||
    !Number.isSafeInteger(qty) ||
    qty < 1 ||
    !Number.isFinite(definition.price) ||
    !Number.isFinite(definition.seasonBonus)
  ) {
    return 0;
  }
  const peakUnitPrice = Math.max(
    1,
    Math.round(definition.price * definition.seasonBonus),
  );
  const growDays = Number.isFinite(definition.growDays)
    ? Math.max(1, definition.growDays)
    : 5;
  const premium = 1.25 + 0.05 * growDays;
  return Math.ceil(peakUnitPrice * qty * premium);
}

// Accepts makeRng() or a seeded random function.
// Optional rng.orderContext is a read-only supply snapshot:
// { harvest: counts, ready: counts, planted: bedCounts, growth: fractions }.
// Without hints, orders use seasonal crops and yield-scaled quantities.
// With hints, stored or ripe produce takes priority over growing crops.
// A request never exceeds known unreserved supply when at least 2 units exist.
export function generateDailyOrders(rng, dayIndex, seasonId) {
  if (
    !Number.isInteger(dayIndex) ||
    dayIndex < 0 ||
    dayIndex >= DAYS_PER_YEAR
  ) {
    return [];
  }
  if (
    typeof rng !== "function" &&
    (!rng || typeof rng.next !== "function")
  ) {
    throw new TypeError("Daily orders require a seeded RNG.");
  }

  const next = typeof rng === "function" ? rng : () => rng.next();
  const currentSeasonId = seasonId ?? seasonForDay(dayIndex).id;
  const context = rng.orderContext ?? {};
  const harvested = context.harvest ?? {};
  const ripe = context.ready ?? {};
  const planted = context.planted ?? {};
  const growth = context.growth ?? {};
  const remaining = new Map(
    CROPS.map((crop) => [
      crop.id,
      positiveCount(harvested[crop.id]) + positiveCount(ripe[crop.id]),
    ]),
  );

  const seasonal = CROPS.filter((crop) => crop.season === currentSeasonId);
  const fallback = seasonal.length > 0 ? seasonal : CROPS;
  const selected = new Set();
  const orders = [];

  for (let slot = 0; slot < 3; slot += 1) {
    const supplied = CROPS.filter((crop) => remaining.get(crop.id) >= 2);
    const growing = CROPS.filter((crop) => positiveCount(planted[crop.id]) > 0);
    let candidates = supplied.length > 0
      ? supplied
      : growing.length > 0
        ? growing
        : fallback;

    // Prefer different crops when the same supply tier offers a choice.
    const unused = candidates.filter((crop) => !selected.has(crop.id));
    if (unused.length > 0) candidates = unused;

    const crop = weightedPick(
      candidates,
      (candidate) => {
        const seasonalWeight = candidate.season === currentSeasonId ? 4 : 1;
        const readiness = Number.isFinite(growth[candidate.id])
          ? Math.max(0, Math.min(1, growth[candidate.id]))
          : 0;
        return seasonalWeight * (1 + readiness * 2);
      },
      next,
    );

    const available = remaining.get(crop.id);
    // At most one extra unit beyond a normal harvest; a second planting or
    // pollination can cover that extra unit when no supply is known yet.
    let maxQty = Math.min(5, Math.max(2, crop.yield + 1));
    if (available >= 2) maxQty = Math.min(maxQty, available);
    const qty = 2 + Math.floor(next() * (maxQty - 1));

    orders.push({
      id: `order-${dayIndex + 1}-${slot + 1}`,
      cropId: crop.id,
      qty,
      reward: ORDER_REWARD(crop, qty),
      bonus: qty >= 4 ? 2 : 1,
      deadlineDay: dayIndex + 1,
      done: false,
      expired: false,
    });

    remaining.set(crop.id, Math.max(0, available - qty));
    selected.add(crop.id);
  }

  return orders;
}

export function checkOrderExpiry(state) {
  if (!state || !Array.isArray(state.orders)) return [];
  const expired = [];
  const marketClosed = state.dayPhase === "complete";

  for (const order of state.orders) {
    if (order.done || order.expired) continue;
    // Deadlines are inclusive: an order due on day 4 is valid all of day 4.
    // Closing the year expires every remaining order, even a final-day one.
    if (marketClosed || state.day > order.deadlineDay) {
      order.expired = true;
      order.expiredDay = state.day;
      expired.push(order);
    }
  }

  return expired;
}

export function fulfilOrder(state, orderId) {
  const failure = (reason) => ({ ok: false, reason, coins: 0 });

  if (!state || !Array.isArray(state.orders)) {
    return failure("The market is unavailable.");
  }
  if (state.dayPhase === "complete") {
    return failure("The market year has ended.");
  }
  if (state.paused) {
    return failure("Resume the game to fulfil market orders.");
  }

  checkOrderExpiry(state);
  const order = state.orders.find((entry) => entry.id === orderId);
  if (!order) return failure("That market order was not found.");
  if (order.done) return failure("This market order is already complete.");
  if (order.expired) return failure("This market order has expired.");

  const crop = cropById(order.cropId);
  if (!crop || !Number.isSafeInteger(order.qty) || order.qty < 1) {
    return failure("This market order is invalid.");
  }

  const stored = state.inventory?.harvest?.[crop.id] ?? 0;
  if (stored < order.qty) {
    return failure(`This order needs ${order.qty} ${crop.name}; you have ${stored}.`);
  }

  const coins = Number.isSafeInteger(order.reward) && order.reward > 0
    ? order.reward
    : ORDER_REWARD(crop, order.qty);
  const stars = positiveCount(order.bonus);

  // Consume produce directly. Calling a market sale here would pay twice.
  state.inventory.harvest[crop.id] = stored - order.qty;
  state.coins += coins;
  state.stars += stars;
  state.xp += 10 + order.qty * 2;
  state.stats.sold += order.qty;
  state.stats.ordersDone += 1;
  state.stats.coinsEarned += coins;
  order.done = true;
  order.completedDay = state.day;
  state.objectives = computeObjectives(state);

  appendLog(
    state,
    `Fulfilled an order for ${order.qty} ${crop.name}: +${coins} coins, +${stars} star${stars === 1 ? "" : "s"}.`,
  );

  return {
    ok: true,
    reason: "Market order fulfilled.",
    coins,
    stars,
    cropId: crop.id,
    qty: order.qty,
  };
}

export function yearGoalProgress(state) {
  const recorded = state?.stats?.ordersDone;
  const completed = Number.isFinite(recorded)
    ? positiveCount(recorded)
    : (state?.orders ?? []).filter((order) => order.done).length;
  return { done: completed, total: YEAR_GOAL };
}
