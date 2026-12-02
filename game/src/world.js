import {
  BED_COUNT,
  GRID_SIZE,
  DAYS_PER_YEAR,
  SEASONS,
  CROPS,
  WEATHER_TYPES,
  START_COINS,
  YEAR_GOAL,
  COMPOST_COST,
  SCARECROW_COST,
  GREENHOUSE_COST,
  IRRIGATION_COST,
  BEEHIVE_COSTS,
  BEEHIVE_MAX,
  BEEHIVE_GROWTH_PER_HIVE,
  cropById,
  seasonForDay,
  seasonDay,
  computeObjectives,
} from "./config.js";
import { makeRng } from "./random.js";
import {
  generateDailyOrders,
  checkOrderExpiry,
  marketPrice,
  yearGoalProgress,
} from "./orders.js";

export { computeObjectives };

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function fail(reason) {
  return { ok: false, reason };
}

function actionProblem(state) {
  if (!state || !Array.isArray(state.beds)) return "The garden is unavailable.";
  if (state.dayPhase === "complete") return "The market year has ended.";
  if (state.paused) return "Resume the game to tend the garden.";
  return null;
}

function bedTarget(state, bedIndex) {
  const reason = actionProblem(state);
  if (reason) return { bed: null, reason };
  if (
    !Number.isInteger(bedIndex) ||
    bedIndex < 0 ||
    bedIndex >= state.beds.length
  ) {
    return { bed: null, reason: "Choose a valid garden bed." };
  }
  return { bed: state.beds[bedIndex], reason: null };
}

function appendLog(state, messages) {
  state.log.push(...messages);
  if (state.log.length > 8) {
    state.log.splice(0, state.log.length - 8);
  }
}

function recordAction(state, message) {
  state.objectives = computeObjectives(state);
  appendLog(state, [message]);
}

// Stage 5 is reserved for ripe crops; growth below 1 never becomes harvestable.
function stageForGrowth(growth) {
  return growth >= 1 ? 5 : Math.min(4, Math.floor(clamp(growth, 0, 1) * 6));
}

function clearCrop(bed) {
  bed.cropId = null;
  bed.stage = 0;
  bed.growth = 0;
  bed.daysPlanted = 0;
  bed.pest = false;
  bed.dead = false;
  bed.beeBonus = false;
}

function refreshGardenBonuses(state) {
  const flowers = [];
  state.beds.forEach((bed, index) => {
    if (bed.cropId === "strawberry" && !bed.dead) flowers.push(index);
  });

  state.bees = flowers.length > 0 ? 2 : 0;
  state.scarecrows = state.beds.filter((bed) => bed.scarecrow).length;

  state.beds.forEach((bed, index) => {
    const row = Math.floor(index / GRID_SIZE);
    const column = index % GRID_SIZE;
    bed.beeBonus = flowers.some((flowerIndex) => {
      const flowerRow = Math.floor(flowerIndex / GRID_SIZE);
      const flowerColumn = flowerIndex % GRID_SIZE;
      return Math.abs(row - flowerRow) + Math.abs(column - flowerColumn) === 1;
    });
  });
}

function chooseWeather(rng, seasonId) {
  const total = WEATHER_TYPES.reduce(
    (sum, weather) => sum + (weather.weights[seasonId] ?? 0),
    0,
  );
  let roll = rng.next() * total;
  for (const weather of WEATHER_TYPES) {
    roll -= weather.weights[seasonId] ?? 0;
    if (roll < 0) return { type: weather.id, label: weather.label };
  }
  const fallback = WEATHER_TYPES[0];
  return { type: fallback.id, label: fallback.label };
}

// Preview the next weather draw without consuming the saved random sequence.
// advanceDay draws it again, so the displayed weather matches its resolution.
function forecastWeather(state) {
  return chooseWeather(
    makeRng(state.rngState),
    seasonForDay(state.day).id,
  );
}

// Supply hints are a snapshot, never a reference to mutable inventory.
// Keeping them on a temporary RNG facade preserves the three-argument API.
function rngForOrders(state, rng) {
  const harvest = {};
  const ready = {};
  const planted = {};
  const growth = {};

  for (const crop of CROPS) {
    harvest[crop.id] = state.inventory.harvest[crop.id] ?? 0;
    ready[crop.id] = 0;
    planted[crop.id] = 0;
    growth[crop.id] = 0;
  }

  for (const bed of state.beds) {
    const crop = cropById(bed.cropId);
    if (!crop || bed.dead) continue;
    planted[crop.id] += 1;
    growth[crop.id] = Math.max(growth[crop.id], bed.growth);
    if (bed.stage === 5 && bed.growth >= 1) {
      ready[crop.id] += crop.yield + (bed.beeBonus ? 1 : 0);
    }
  }

  // Reserve existing supply for outstanding orders before offering new ones.
  for (const order of state.orders) {
    if (order.done || order.expired || state.day > order.deadlineDay) continue;
    if (!(order.cropId in harvest)) continue;
    const fromStorage = Math.min(harvest[order.cropId], order.qty);
    harvest[order.cropId] -= fromStorage;
    ready[order.cropId] = Math.max(
      0,
      ready[order.cropId] - (order.qty - fromStorage),
    );
  }

  return {
    ...rng,
    orderContext: { harvest, ready, planted, growth },
  };
}

function readyBedIndices(state) {
  const indices = [];
  state.beds.forEach((bed, index) => {
    if (bed.cropId && !bed.dead && bed.stage === 5 && bed.growth >= 1) {
      indices.push(index);
    }
  });
  return indices;
}

function daySummary(state, weather, grown, completedDay, expiredOrders = 0) {
  const readyBeds = readyBedIndices(state);
  const goal = yearGoalProgress(state);
  return {
    day: state.day,
    completedDay,
    season: seasonForDay(state.day).id,
    weather: { type: weather.type, label: weather.label },
    grown,
    harvestedReady: readyBeds.length,
    readyBeds,
    ordersDone: goal.done,
    expiredOrders,
    yearComplete: state.dayPhase === "complete",
    goalReached: goal.done >= goal.total,
  };
}

function creditSale(state, qty, coins) {
  state.coins += coins;
  state.stats.sold += qty;
  state.stats.coinsEarned += coins;
  state.xp += qty;
}

export function createWorld(seed = "embun-pagi") {
  const rng = makeRng(seed);
  const normalizedSeed = rng.getState();
  const seeds = Object.fromEntries(CROPS.map((crop) => [crop.id, 0]));
  const harvest = Object.fromEntries(CROPS.map((crop) => [crop.id, 0]));
  seeds.pea = 4;
  seeds.lettuce = 4;
  seeds.strawberry = 3;

  const state = {
    seed: normalizedSeed,
    rngState: normalizedSeed,
    day: 0,
    seasonIndex: 0,
    coins: START_COINS,
    stars: 0,
    xp: 0,
    beds: Array.from({ length: BED_COUNT }, () => ({
      cropId: null,
      stage: 0,
      growth: 0,
      water: 35,
      soil: 80,
      tilled: false,
      pest: false,
      beeBonus: false,
      daysPlanted: 0,
      dead: false,
      scarecrow: false,
    })),
    inventory: { seeds, harvest },
    weather: { type: "sunny", label: "Sunny" },
    log: [
      "Welcome to Embun Pagi. Till a bed, plant a seed, and tend the garden.",
    ],
    orders: [],
    objectives: [],
    stats: {
      planted: 0,
      watered: 0,
      harvested: 0,
      sold: 0,
      ordersDone: 0,
      coinsEarned: 0,
    },
    bees: 0,
    beehives: 0,
    scarecrows: 0,
    marigold: false,
    greenhouse: false,
    irrigation: false,
    paused: false,
    muted: false,
    dayPhase: "morning",
  };

  state.orders = generateDailyOrders(
    rngForOrders(state, rng),
    state.day,
    seasonForDay(state.day).id,
  );
  state.rngState = rng.getState();
  state.weather = forecastWeather(state);
  state.objectives = computeObjectives(state);
  return state;
}

export function hoeBed(state, bedIndex) {
  const { bed, reason } = bedTarget(state, bedIndex);
  if (reason) return fail(reason);
  if (bed.scarecrow) return fail("Move the scarecrow with the shovel first.");
  if (bed.cropId) return fail("This bed already contains a crop.");
  if (bed.tilled) return fail("This bed is already tilled.");

  bed.tilled = true;
  state.xp += 1;
  recordAction(state, `Tilled bed ${bedIndex + 1}.`);
  return { ok: true, reason: "The bed is ready for seeds." };
}

export function buySeed(state, cropId, n = 1) {
  const problem = actionProblem(state);
  if (problem) return fail(problem);
  const crop = cropById(cropId);
  if (!crop) return fail("That seed is not available.");
  if (!Number.isSafeInteger(n) || n < 1) {
    return fail("Choose a positive whole number of seeds.");
  }
  const cost = crop.seedCost * n;
  if (!Number.isSafeInteger(cost) || state.coins < cost) {
    return fail("Not enough coins for those seeds.");
  }

  state.coins -= cost;
  state.inventory.seeds[crop.id] =
    (state.inventory.seeds[crop.id] ?? 0) + n;
  recordAction(state, `Bought ${n} ${crop.name} seed${n === 1 ? "" : "s"} for ${cost} coins.`);
  return { ok: true, reason: "Seeds purchased.", cropId, qty: n, cost };
}

export function plantSeed(state, bedIndex, cropId) {
  const { bed, reason } = bedTarget(state, bedIndex);
  if (reason) return fail(reason);
  const crop = cropById(cropId);
  if (!crop) return fail("Choose a valid crop seed.");
  if (!bed.tilled) return fail("Use the hoe on this bed first.");
  if (bed.scarecrow) return fail("This bed is occupied by a scarecrow.");
  if (bed.cropId || bed.dead) return fail("Clear this bed before planting.");
  if ((state.inventory.seeds[crop.id] ?? 0) < 1) {
    return fail(`Buy a ${crop.name} seed first.`);
  }

  state.inventory.seeds[crop.id] -= 1;
  bed.cropId = crop.id;
  bed.growth = 0;
  bed.stage = 0;
  bed.daysPlanted = 0;
  bed.pest = false;
  bed.dead = false;
  state.stats.planted += 1;
  state.xp += 2;
  refreshGardenBonuses(state);
  recordAction(state, `Planted ${crop.name} in bed ${bedIndex + 1}.`);
  return { ok: true, reason: "Seed planted.", cropId: crop.id };
}

export function waterBed(state, bedIndex) {
  const { bed, reason } = bedTarget(state, bedIndex);
  if (reason) return fail(reason);
  if (!bed.tilled) return fail("Till the bed before watering it.");
  if (bed.scarecrow) return fail("This bed is occupied by a scarecrow.");
  if (bed.water >= 100) return fail("This bed already has full moisture.");

  const added = Math.min(45, 100 - bed.water);
  bed.water = clamp(bed.water + 45, 0, 100);
  state.stats.watered += 1;
  state.xp += 1;
  recordAction(state, `Watered bed ${bedIndex + 1}.`);
  return { ok: true, reason: "Bed watered.", water: bed.water, added };
}

export function harvestBed(state, bedIndex) {
  const { bed, reason } = bedTarget(state, bedIndex);
  if (reason) return { ...fail(reason), crop: null, qty: 0, coins: 0 };
  const crop = cropById(bed.cropId);
  if (!crop || bed.dead || bed.stage !== 5 || bed.growth < 1) {
    return {
      ...fail("This bed has no ripe crop to harvest."),
      crop: null,
      qty: 0,
      coins: 0,
    };
  }

  const qty = crop.yield + (bed.beeBonus ? 1 : 0);
  state.inventory.harvest[crop.id] =
    (state.inventory.harvest[crop.id] ?? 0) + qty;
  state.stats.harvested += qty;
  state.xp += 4 + qty * 3;
  clearCrop(bed);
  refreshGardenBonuses(state);
  recordAction(state, `Harvested ${qty} ${crop.name}. Produce is stored for orders or sale.`);
  return {
    ok: true,
    reason: "Harvest stored.",
    crop,
    cropId: crop.id,
    qty,
    coins: 0,
  };
}

export function applyCompost(state, bedIndex) {
  const { bed, reason } = bedTarget(state, bedIndex);
  if (reason) return fail(reason);
  if (!bed.tilled) return fail("Till this bed before adding compost.");
  if (bed.scarecrow) return fail("This bed is occupied by a scarecrow.");
  if (bed.soil >= 100 && !bed.pest) {
    return fail("This bed already has rich soil and no aphids.");
  }
  if (state.coins < COMPOST_COST) {
    return fail(`Compost costs ${COMPOST_COST} coins.`);
  }

  const clearedPest = bed.pest;
  state.coins -= COMPOST_COST;
  bed.soil = clamp(bed.soil + 40, 0, 100);
  bed.pest = false;
  state.xp += 2;
  recordAction(
    state,
    `Composted bed ${bedIndex + 1}${clearedPest ? " and cleared its aphids" : ""}.`,
  );
  return {
    ok: true,
    reason: "Compost applied.",
    soil: bed.soil,
    clearedPest,
    cost: COMPOST_COST,
  };
}

export function placeScarecrow(state, bedIndex) {
  const { bed, reason } = bedTarget(state, bedIndex);
  if (reason) return fail(reason);
  if (bed.cropId || bed.dead || bed.scarecrow) {
    return fail("Choose an empty bed for the scarecrow.");
  }
  if (state.coins < SCARECROW_COST) {
    return fail(`A scarecrow costs ${SCARECROW_COST} coins.`);
  }

  state.coins -= SCARECROW_COST;
  bed.scarecrow = true;
  state.xp += 3;
  refreshGardenBonuses(state);
  recordAction(state, `Placed a scarecrow in bed ${bedIndex + 1}. Aphid risk is halved.`);
  return {
    ok: true,
    reason: "Scarecrow placed.",
    cost: SCARECROW_COST,
    scarecrows: state.scarecrows,
  };
}

export function buyGreenhouse(state) {
  if (state.greenhouse) return fail("The greenhouse is already built.");
  if (state.coins < GREENHOUSE_COST) {
    return fail(`A greenhouse costs ${GREENHOUSE_COST} coins.`);
  }
  state.coins -= GREENHOUSE_COST;
  state.greenhouse = true;
  state.xp += 10;
  recordAction(
    state,
    `Built a greenhouse for ${GREENHOUSE_COST} coins — crops grow 25% faster.`,
  );
  return {
    ok: true,
    reason: "Greenhouse built.",
    cost: GREENHOUSE_COST,
    greenhouse: true,
  };
}

export function buyBeehive(state) {
  // Repeatable investment: each hive is bought on its own, prices double
  // (40/80/160/320/640), capped at 5 hives (+25% growth at the cap).
  if (state.beehives >= BEEHIVE_MAX) {
    return fail(`You already keep ${BEEHIVE_MAX} beehives.`);
  }
  const cost = BEEHIVE_COSTS[state.beehives];
  if (state.coins < cost) {
    return fail(`A beehive costs ${cost} coins.`);
  }
  state.coins -= cost;
  state.beehives += 1;
  state.xp += 10;
  recordAction(
    state,
    `Bought a beehive for ${cost} coins — crops grow ${Math.round(BEEHIVE_GROWTH_PER_HIVE * 100)}% faster per hive (${state.beehives}/${BEEHIVE_MAX}).`,
  );
  return {
    ok: true,
    reason: "Beehive bought.",
    cost,
    beehives: state.beehives,
  };
}

export function buyIrrigation(state) {
  if (state.irrigation) return fail("Irrigation is already installed.");
  if (state.coins < IRRIGATION_COST) {
    return fail(`Irrigation costs ${IRRIGATION_COST} coins.`);
  }
  state.coins -= IRRIGATION_COST;
  state.irrigation = true;
  state.xp += 10;
  recordAction(
    state,
    `Installed irrigation for ${IRRIGATION_COST} coins — every bed gains 20 moisture each morning.`,
  );
  return {
    ok: true,
    reason: "Irrigation installed.",
    cost: IRRIGATION_COST,
    irrigation: true,
  };
}

export function shovelBed(state, bedIndex) {
  const { bed, reason } = bedTarget(state, bedIndex);
  if (reason) return fail(reason);
  if (!bed.cropId && !bed.pest && !bed.dead && !bed.scarecrow) {
    return fail("This bed is already empty.");
  }

  const removedCropId = bed.cropId;
  const removedScarecrow = Boolean(bed.scarecrow);
  clearCrop(bed);
  bed.scarecrow = false;
  refreshGardenBonuses(state);
  recordAction(state, `Cleared bed ${bedIndex + 1}. Its moisture and soil were preserved.`);
  return {
    ok: true,
    reason: "Bed cleared.",
    removedCropId,
    removedScarecrow,
  };
}

export function sellHarvest(state, cropId, qty = 1) {
  const problem = actionProblem(state);
  if (problem) return { ...fail(problem), coins: 0 };
  const crop = cropById(cropId);
  if (!crop) return { ...fail("That crop is not available."), coins: 0 };
  if (!Number.isSafeInteger(qty) || qty < 1) {
    return { ...fail("Choose a positive whole quantity to sell."), coins: 0 };
  }
  const stored = state.inventory.harvest[crop.id] ?? 0;
  if (stored < qty) {
    return { ...fail("There is not enough harvested produce."), coins: 0 };
  }

  const unitPrice = marketPrice(crop.id, seasonForDay(state.day).id);
  const coins = qty * unitPrice;
  state.inventory.harvest[crop.id] = stored - qty;
  creditSale(state, qty, coins);
  recordAction(state, `Sold ${qty} ${crop.name} for ${coins} coins.`);
  return {
    ok: true,
    reason: "Produce sold.",
    cropId: crop.id,
    qty,
    unitPrice,
    coins,
  };
}

export function sellAllHarvest(state) {
  const problem = actionProblem(state);
  if (problem) return { ...fail(problem), coins: 0, qty: 0, sales: [] };

  const seasonId = seasonForDay(state.day).id;
  const sales = [];
  let qty = 0;
  let coins = 0;

  for (const crop of CROPS) {
    const count = state.inventory.harvest[crop.id] ?? 0;
    if (count <= 0) continue;
    const unitPrice = marketPrice(crop.id, seasonId);
    const proceeds = count * unitPrice;
    sales.push({ cropId: crop.id, qty: count, unitPrice, coins: proceeds });
    qty += count;
    coins += proceeds;
  }

  if (qty === 0) {
    return { ...fail("There is no harvested produce to sell."), coins: 0, qty: 0, sales: [] };
  }

  for (const sale of sales) state.inventory.harvest[sale.cropId] = 0;
  creditSale(state, qty, coins);
  recordAction(state, `Sold all ${qty} stored produce for ${coins} coins.`);
  return { ok: true, reason: "All produce sold.", qty, coins, sales };
}

export function advanceDay(state) {
  const problem = actionProblem(state);
  if (problem) {
    const weather = state?.weather ?? { type: "sunny", label: "Sunny" };
    return {
      events: [problem],
      summary: state && Array.isArray(state.beds)
        ? daySummary(state, weather, [], null)
        : null,
    };
  }

  const completedDay = state.day;
  const season = seasonForDay(completedDay);
  const rng = makeRng(state.rngState);
  const weather = chooseWeather(rng, season.id);
  const events = [`${season.name} day ${seasonDay(completedDay)}: ${weather.label}.`];
  const growthBefore = state.beds.map((bed) => bed.growth);

  refreshGardenBonuses(state);

  if (weather.type === "rain") {
    for (const bed of state.beds) bed.water = clamp(bed.water + 60, 0, 100);
    events.push("Rain added 60 moisture to every bed.");
  }

  if (state.irrigation) {
    for (const bed of state.beds) bed.water = clamp(bed.water + 20, 0, 100);
  }

  // Heatwaves lose 45 moisture in total; other days lose 25.
  // Cloudy and drizzle use the normal decay without an extra watering bonus.
  const waterLoss = weather.type === "heatwave" ? 45 : 25;

  for (const bed of state.beds) {
    const crop = cropById(bed.cropId);
    if (bed.tilled && crop && !bed.dead) {
      bed.daysPlanted += 1;
      const waterFactor = bed.water >= 40 ? 1 : bed.water >= 15 ? 0.5 : 0.15;
      const soilFactor = 0.6 + bed.soil / 250;
      const seasonFactor = crop.season === season.id ? 1.25 : 0.6;
      const beeFactor = bed.beeBonus ? 1.3 : 1;
      const greenhouseFactor = state.greenhouse ? 1.25 : 1;
      const beehiveFactor =
        1 + BEEHIVE_GROWTH_PER_HIVE * (state.beehives ?? 0);
      const dailyGrowth =
        (1 / crop.growDays) *
        waterFactor *
        soilFactor *
        seasonFactor *
        beeFactor *
        greenhouseFactor *
        beehiveFactor;
      bed.growth = clamp(bed.growth + dailyGrowth, 0, 1);
      bed.stage = stageForGrowth(bed.growth);
    }

    bed.water = clamp(bed.water - waterLoss, 0, 100);
    bed.soil = clamp(bed.soil - 4, 0, 100);
  }

  const plantedBeds = [];
  state.beds.forEach((bed, index) => {
    if (bed.tilled && bed.cropId && !bed.dead) plantedBeds.push(index);
  });

  const pestChance = state.scarecrows > 0 ? 0.06 : 0.12;
  if (plantedBeds.length > 0 && rng.chance(pestChance)) {
    const bedIndex = rng.pick(plantedBeds);
    const bed = state.beds[bedIndex];
    const crop = cropById(bed.cropId);
    // An outbreak sets growth back about one stage; shovel the bed to clear it.
    bed.pest = true;
    bed.growth = clamp(bed.growth - 0.18, 0, 1);
    bed.stage = stageForGrowth(bed.growth);
    events.push(`Aphids hit ${crop.name} in bed ${bedIndex + 1}; growth set back a stage.`);
  }

  const grown = [];
  state.beds.forEach((bed, index) => {
    if (bed.growth > growthBefore[index]) grown.push(index);
  });

  const readyCount = readyBedIndices(state).length;
  if (readyCount > 0) {
    events.push(`${readyCount} bed${readyCount === 1 ? " is" : "s are"} ready to harvest.`);
  }

  let expired;
  if (completedDay === DAYS_PER_YEAR - 1) {
    // Keep day in 0..27. Resolving day 27 closes the 28th and final day.
    state.dayPhase = "complete";
    state.weather = weather;
    expired = checkOrderExpiry(state);
    events.push(
      `The market year is complete: ${state.stats.ordersDone}/${YEAR_GOAL} orders fulfilled.`,
    );
    if (state.stats.ordersDone >= YEAR_GOAL) {
      events.push("The garden reached its yearly market goal!");
    }
  } else {
    state.day += 1;
    const nextSeason = seasonForDay(state.day);
    state.seasonIndex = SEASONS.findIndex((entry) => entry.id === nextSeason.id);
    state.dayPhase = "morning";

    if (nextSeason.id !== season.id) {
      events.push(`${nextSeason.name} begins. Water, soil, and living crops carry over.`);
    }

    expired = checkOrderExpiry(state);
    // Yesterday's orders leave the board: only today's live orders are shown.
    state.orders = state.orders.filter((order) => !order.expired && !order.done);
    state.orders.push(
      ...generateDailyOrders(rngForOrders(state, rng), state.day, nextSeason.id),
    );
    events.push("Three fresh market orders arrived.");
  }

  if (expired.length > 0) {
    events.push(`${expired.length} unfinished market order${expired.length === 1 ? "" : "s"} expired.`);
  }

  state.rngState = rng.getState();
  if (state.dayPhase !== "complete") state.weather = forecastWeather(state);
  state.objectives = computeObjectives(state);
  appendLog(state, events);

  // The summary describes the resolved day; state.weather forecasts the new day.
  return {
    events,
    summary: daySummary(state, weather, grown, completedDay, expired.length),
  };
}
