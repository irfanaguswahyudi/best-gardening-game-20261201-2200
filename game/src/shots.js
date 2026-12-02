import {
  createWorld,
  buySeed,
  plantSeed,
  waterBed,
  advanceDay,
  harvestBed,
  sellAllHarvest,
  sellHarvest
} from './world.js';
import { fulfilOrder, ORDER_REWARD } from './orders.js';
import { bedCenter } from './layout.js';
import { DAYS_PER_YEAR } from './config.js';

const CROP_NAMES = [
  'tomato',
  'corn',
  'chilli',
  'strawberry',
  'pumpkin',
  'pea',
  'lettuce',
  'carrot',
  'mushroom',
  'kale',
  'garlic',
  'turnip'
];

export const SHOTS = ['cover', 'spring', 'harvest', 'winter'];

function numberOr(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function copyFreshWorld(state) {
  const seed = numberOr(state && state.seed, 20261201);
  const fresh = createWorld(seed);

  for (const key of Object.keys(state)) {
    delete state[key];
  }

  Object.assign(state, fresh);
  state.seed = seed;
  return state;
}

function ensureBeds(state) {
  if (!Array.isArray(state.beds)) {
    state.beds = [];
  }

  while (state.beds.length < 16) {
    state.beds.push({});
  }

  return state.beds;
}

function ensureInventory(state) {
  if (!state.inventory || typeof state.inventory !== 'object') {
    state.inventory = {};
  }

  if (!state.inventory.seeds || typeof state.inventory.seeds !== 'object') {
    state.inventory.seeds = {};
  }

  if (!state.inventory.harvest || typeof state.inventory.harvest !== 'object') {
    state.inventory.harvest = {};
  }

  state.seeds = state.inventory.seeds;
  state.harvest = state.inventory.harvest;
  return state.inventory;
}

function setInventory(state, seeds = {}, harvest = {}) {
  const inventory = ensureInventory(state);

  // Full maps over every crop (0 default) — the renderer reads counts by id.
  inventory.seeds = Object.fromEntries(CROP_NAMES.map((id) => [id, numberOr(seeds[id], 0)]));
  inventory.harvest = Object.fromEntries(CROP_NAMES.map((id) => [id, numberOr(harvest[id], 0)]));
  state.seeds = inventory.seeds;
  state.harvest = inventory.harvest;
  return inventory;
}

function resetBed(bed) {
  Object.assign(bed, {
    cropId: null,
    stage: 0,
    growth: 0,
    water: 0,
    soil: 80,
    tilled: false,
    pest: false,
    beeBonus: false,
    daysPlanted: 0,
    dead: false,
    scarecrow: false,
  });
  return bed;
}

function setBed(state, index, crop, stage, options = {}) {
  const beds = ensureBeds(state);
  const bed = resetBed(beds[index] || {});
  beds[index] = bed;

  const growthStage = numberOr(stage, 0);
  const water = numberOr(options.water, 60);

  Object.assign(bed, {
    tilled: options.tilled !== false,
    cropId: crop || null,
    stage: growthStage,
    // world.js growth is 0..1; stage 5 is ripe at growth 1.
    growth: crop ? growthStage / 5 : 0,
    water,
    // Deterministic soil variety per bed so the soil meter is not flat 80% everywhere.
    soil: numberOr(options.soil, 55 + ((index * 37) % 45)),
    pest: Boolean(options.pest),
    beeBonus: numberOr(options.bees, 0) > 0,
    scarecrow: Boolean(options.scarecrow),
    daysPlanted: growthStage,
  });

  if (!crop) {
    bed.cropId = null;
    bed.stage = 0;
    bed.growth = 0;
  }

  return bed;
}

function setDay(state, season, day) {
  // day is 1-based (day 9 of the year); world.js state.day is 0-based.
  state.season = season;
  state.currentSeason = season;
  state.day = day - 1;
  state.dayOfSeason = day - 1 - ({ spring: 0, summer: 7, autumn: 14, winter: 21 }[season] ?? 0) + 1;
  state.seasonIndex = {
    spring: 0,
    summer: 1,
    autumn: 2,
    winter: 3
  }[season] ?? 0;
  state.calendarSeason = season;
}

const WEATHER_LABELS = {
  sunny: ['sunny', 'Sunny'],
  drizzle: ['drizzle', 'Drizzle'],
  rain: ['rain', 'Rain'],
  snow: ['snow', 'Snow'],
  cloudy: ['cloudy', 'Cloudy'],
  heatwave: ['heatwave', 'Heatwave'],
};

function setCommonSceneState(state, season, day) {
  setDay(state, season, day);
  state.screen = 'play';
  state.overlay = null;
  state.paused = false;
  state.dayEndOverlay = false;
  state.yearEndOverlay = false;
  state.dayPhase = 'morning';
  state.weather = { type: 'sunny', label: 'Sunny' };
  state.selectedTool = 'hoe';
  state.selectedSeed = 'carrot';
  state.tip = '';
  state.snow = season === 'winter';
  state.showSnow = state.snow;
}

function weatherOf(type) {
  const [id, label] = WEATHER_LABELS[type] || WEATHER_LABELS.sunny;
  return { type: id, label };
}

function setOrders(state, definitions, completed = 0, total = 28) {
  // Renderer shows the first 3 orders as {cropId, qty, reward, done}.
  // A shot definition may list several crops; the first one is the order.
  state.orders = definitions.map((order, index) => {
    const req = order.requirements || {};
    const firstCrop = Object.keys(req)[0] || 'carrot';
    const qty = numberOr(req[firstCrop], 2);
    return {
      id: order.id || `shot-order-${index + 1}`,
      cropId: firstCrop,
      qty,
      // Staged rewards use the same formula as live orders (ORDER_REWARD:
      // in-season market value + 25% premium), never a hand-picked number.
      reward: ORDER_REWARD(firstCrop, qty),
      bonus: qty >= 4 ? 2 : 1,
      // Clamp to the last day of the year (day index 27 = Day 28).
      deadlineDay: Math.min(state.day + 2, DAYS_PER_YEAR - 1),
      done: order.status === 'DONE',
      expired: false,
    };
  });

  state.orderBoard = state.orders;
  state.ordersCompleted = completed;
  state.completedOrders = completed;
  state.ordersDelivered = completed;
  state.orderTotal = total;
  state.orderProgress = { done: completed, total };
  if (state.stats) state.stats.ordersDone = completed;
}

function setLog(state, lines) {
  state.log = [...lines];
  state.logs = state.log;
}

function setObjectives(state, objectives) {
  state.objectives = objectives.map((objective) => ({
    id: objective.id,
    label: objective.label,
    text: objective.label,
    done: Boolean(objective.done),
    complete: Boolean(objective.done),
    progress: objective.progress || ''
  }));
}

function setScarecrow(state, index = 10) {
  state.scarecrows = (state.scarecrows || 0) + 1;
  state.scarecrowPlaced = true;

  const beds = ensureBeds(state);
  beds[index].scarecrow = true;
}

function coverShot(state) {
  setCommonSceneState(state, 'summer', 9);
  // Greenhouse bought on Day 5 for 150 coins: 248 earned - 150 spent = 98
  // on hand — irrigation (200) is now out of reach, a real sacrifice.
  // The top-bar button shows "Built ✓" vs "Irrigation 200" (unaffordable).
  state.coins = 98;
  state.stars = 14;
  state.greenhouse = true;
  state.weather = weatherOf('sunny');
  state.selectedTool = 'can';
  state.selectedSeed = 'tomato';
  state.bees = 3;
  state.beeCount = 3;

  const layout = [
    ['tomato', 5, 80],
    ['tomato', 4, 60],
    ['tomato', 3, 20],
    ['corn', 5, 70],
    ['corn', 2, 50],
    ['chilli', 4, 80],
    ['chilli', 1, 20],
    ['strawberry', 5, 65],
    ['pumpkin', 3, 45],
    ['tomato', 0, 20],
    ['corn', 1, 80],
    ['chilli', 2, 55],
    ['strawberry', 4, 70],
    ['pumpkin', 0, 40],
    ['tomato', 2, 20],
    ['corn', 4, 80]
  ];

  layout.forEach(([crop, stage, water], index) => {
    setBed(state, index, crop, stage, {
      water,
      pest: index === 2,
      bees: index === 7 ? 3 : 0,
      compost: index === 4
    });
  });

  setScarecrow(state, 10);
  setInventory(
    state,
    {
      tomato: 6,
      corn: 4,
      chilli: 5,
      strawberry: 3,
      pumpkin: 2
    },
    {
      tomato: 8,
      corn: 5,
      strawberry: 6
    }
  );

  setOrders(
    state,
    [
      {
        id: 'summer-berry',
        title: 'Berry baskets',
        season: 'summer',
        requirements: { strawberry: 3 },
        status: 'DONE'
      },
      {
        id: 'summer-salsa',
        title: 'Salsa stall',
        season: 'summer',
        requirements: { tomato: 4, chilli: 2 },
        status: 'READY'
      },
      {
        id: 'summer-corn',
        title: 'Sweet corn bundle',
        season: 'summer',
        requirements: { corn: 3 },
        status: 'READY'
      }
    ],
    9,
    28
  );

  setLog(state, [
    'Day 8: A warm breeze brought three busy bees.',
    'Day 8: The market accepted the strawberry basket.',
    'Day 8: Tomato leaves need a little more water.',
    'Day 8: Summer sunshine filled the garden with colour.',
    'Day 7: The scarecrow kept the crows away.',
    'Day 7: Chilli seedlings survived a dry afternoon.',
    'Day 5: Greenhouse built — tomatoes grow 25% faster.'
  ]);

  setObjectives(state, [
    {
      id: 'summer-harvest',
      label: 'Harvest 20 summer crops',
      done: true,
      progress: '20 / 20'
    },
    {
      id: 'market-orders',
      label: 'Fulfil 12 market orders',
      done: false,
      progress: '9 / 12'
    },
    {
      id: 'bee-friends',
      label: 'Welcome three bees',
      done: true,
      progress: '3 / 3'
    },
    {
      id: 'rich-soil',
      label: 'Compost five beds',
      done: false,
      progress: '2 / 5'
    }
  ]);

  state.tip = 'Tip: thirsty tomato plants are glowing amber. Water them before sunset.';
}

function springShot(state) {
  setCommonSceneState(state, 'spring', 2);
  state.coins = 52;
  state.stars = 3;
  state.weather = weatherOf('drizzle');
  state.selectedTool = 'seeds';
  state.selectedSeed = 'pea';

  const springBeds = [
    ['pea', 0],
    ['lettuce', 1],
    ['strawberry', 2],
    ['pea', 1],
    ['lettuce', 2],
    ['strawberry', 0]
  ];

  springBeds.forEach(([crop, stage], index) => {
    setBed(state, index, crop, stage, {
      water: index % 2 === 0 ? 70 : 35
    });
  });

  setBed(state, 6, null, 0, { tilled: true, water: 0 });
  setBed(state, 7, null, 0, { tilled: true, water: 0 });

  for (let index = 8; index < 16; index += 1) {
    setBed(state, index, null, 0, { tilled: false, water: 0 });
  }

  // Continuity thread: bed 13 holds a strawberry seedling here (day 2);
  // the cover (day 9) shows the same bed at stage 4.
  setBed(state, 12, 'strawberry', 1, { water: 65 });

  setInventory(
    state,
    {
      pea: 12,
      lettuce: 12,
      strawberry: 10,
      carrot: 10,
      tomato: 10,
      corn: 10,
      chilli: 10,
      pumpkin: 8
    },
    {}
  );

  setOrders(
    state,
    [
      {
        id: 'spring-greens',
        title: 'First greens',
        season: 'spring',
        requirements: { lettuce: 2, pea: 1 },
        status: 'READY'
      },
      {
        id: 'spring-basket',
        title: 'Rainy-day basket',
        season: 'spring',
        requirements: { strawberry: 2 },
        status: 'READY'
      }
    ],
    1,
    28
  );

  setLog(state, [
    'Day 1: Gentle drizzle softened the soil.',
    'Day 1: Six hopeful seedlings found a home.',
    'Day 1: The first market board is open.'
  ]);

  setObjectives(state, [
    {
      id: 'first-sprouts',
      label: 'Grow six spring seedlings',
      done: false,
      progress: '3 / 6'
    },
    {
      id: 'rain-ready',
      label: 'Keep three beds well watered',
      done: true,
      progress: '3 / 3'
    }
  ]);

  state.tip = 'Tip: drizzle keeps beds damp, but young peas still love a careful watering.';
}

function harvestShot(state) {
  setCommonSceneState(state, 'autumn', 17);
  // Both one-off upgrades are owned by now, in the same garden's timeline:
  // greenhouse bought on Day 5 for 150 (cover log), irrigation on Day 15
  // for 200. 412 earned - 200 - 150 = 62 coins on hand — tight, barely
  // enough for seeds, and the next beehive (40) is the only affordable
  // investment left.
  state.coins = 62;
  state.stars = 22;
  state.greenhouse = true;
  state.irrigation = true;
  // The harvest payoff stays visible: bed 16 was just harvested (+4 Carrot)
  // and its gold pill floats over the now-empty bed; bed 13's ripe
  // strawberry is next in line.
  state.lastHarvest = { bedIndex: 15, cropId: 'carrot', qty: 4 };
  state.weather = weatherOf('sunny');
  state.selectedTool = 'basket';
  state.selectedSeed = 'pumpkin';

  const layout = [
    ['pumpkin', 5],
    ['carrot', 5],
    ['mushroom', 5],
    ['pumpkin', 5],
    ['carrot', 5],
    ['mushroom', 5],
    ['carrot', 5],
    ['pumpkin', 4],
    ['carrot', 5],
    ['mushroom', 4],
    ['pumpkin', 5],
    ['carrot', 5],
    ['strawberry', 5],
    ['pumpkin', 5],
    ['carrot', 4],
    [null, 0]
  ];

  layout.forEach(([crop, stage], index) => {
    setBed(state, index, crop, stage, {
      water: crop ? 80 : 0,
      compost: index % 4 === 0
    });
  });

  setInventory(
    state,
    {
      pumpkin: 5,
      carrot: 7,
      mushroom: 4,
      kale: 6,
      garlic: 6,
      turnip: 6
    },
    {
      pumpkin: 9,
      carrot: 12,
      mushroom: 7
    }
  );

  setOrders(
    state,
    [
      {
        id: 'autumn-feast',
        title: 'Autumn feast',
        season: 'autumn',
        requirements: { pumpkin: 3, carrot: 2 },
        status: 'DONE'
      },
      {
        id: 'root-cellar',
        title: 'Root cellar',
        season: 'autumn',
        requirements: { carrot: 4, mushroom: 2 },
        status: 'DONE'
      },
      {
        id: 'lantern-night',
        title: 'Lantern night',
        season: 'autumn',
        requirements: { pumpkin: 2 },
        status: 'READY'
      }
    ],
    18,
    28
  );

  setLog(state, [
    'Day 16: The harvest moon made the pumpkins glow.',
    'Day 16: A full basket earned two market seals.',
    'Day 15: Mushroom beds stayed cool beneath the leaves.',
    'Day 17: Carrot order fulfilled — +51 🪙, +2 ✦.',
    'Day 15: Irrigation installed — mornings stay damp.',
    'Day 14: The carrot row came in sweet and crisp.'
  ]);

  setObjectives(state, [
    {
      id: 'full-basket',
      label: 'Fill the harvest basket',
      done: true,
      progress: '28 / 28'
    },
    {
      id: 'autumn-stars',
      label: 'Earn 25 market seals',
      done: false,
      progress: '22 / 25'
    },
    {
      id: 'root-cellar',
      label: 'Store three root crops',
      done: true,
      progress: '3 / 3'
    }
  ]);

  state.tip = 'Tip: ripe crops shimmer gold. Pick them before the first frost.';
}

function winterShot(state) {
  // Day 28: the last day of the year, so the festival report is consistent.
  // The year is complete here — that is why the festival overlay is up and
  // why no planting forecast is shown in the subtitle.
  setCommonSceneState(state, 'winter', 28);
  state.dayPhase = 'complete';
  state.coins = 689;
  state.stars = 31;
  state.greenhouse = true;
  state.irrigation = true;
  state.weather = weatherOf('snow');
  if (state.stats) {
    state.stats.harvested = 96;
    state.stats.planted = 112;
    state.stats.watered = 180;
    state.stats.sold = 49;
    state.stats.coinsEarned = 689;
  }
  state.selectedTool = 'basket';
  state.selectedSeed = 'kale';
  state.snow = true;
  state.showSnow = true;

  const layout = [
    ['kale', 5],
    ['garlic', 4],
    ['turnip', 5],
    ['kale', 3],
    ['garlic', 5],
    ['turnip', 4],
    ['kale', 5],
    ['garlic', 3],
    ['turnip', 5],
    ['kale', 4],
    ['garlic', 5],
    ['turnip', 3],
    ['kale', 5],
    ['garlic', 4],
    ['turnip', 5],
    [null, 0]
  ];

  layout.forEach(([crop, stage], index) => {
    setBed(state, index, crop, stage, {
      water: crop ? 60 : 0
    });
  });

  setInventory(
    state,
    {
      kale: 18,
      garlic: 16,
      turnip: 14,
      carrot: 12,
      mushroom: 10,
      pumpkin: 8,
      pea: 9,
      lettuce: 11
    },
    {
      kale: 11,
      garlic: 9,
      turnip: 13,
      carrot: 8,
      mushroom: 6
    }
  );

  setOrders(
    state,
    [
      {
        id: 'winter-warmth',
        title: 'Winter warmth',
        season: 'winter',
        requirements: { kale: 3, garlic: 2 },
        status: 'DONE'
      },
      {
        id: 'snowy-supper',
        title: 'Snowy supper',
        season: 'winter',
        requirements: { turnip: 4 },
        status: 'DONE'
      },
      {
        id: 'new-year-stew',
        title: 'New year stew',
        season: 'winter',
        requirements: { carrot: 2, mushroom: 2 },
        status: 'DONE'
      }
    ],
    24,
    28
  );

  setLog(state, [
    'Day 28: The year is complete — the festival begins.',
    'Day 27: Snow settled softly on every path.',
    'Day 26: The winter market reached 31 stars.',
    'Day 25: Bed 13 strawberry harvested — replanted with kale.',
    'Day 24: A clear morning ripened the last turnips.',
    'Day 23: The garden rested beneath a silver sky.'
  ]);

  setObjectives(state, [
    {
      id: 'winter-stock',
      label: 'Store 30 winter crops',
      done: true,
      progress: '33 / 30'
    },
    {
      id: 'market-year',
      label: 'Complete 28 market orders',
      done: false,
      progress: '24 / 28'
    },
    {
      id: 'year-stars',
      label: 'Earn 30 market seals',
      done: true,
      progress: '31 / 30'
    }
  ]);

  state.yearEndReport = {
    visible: true,
    title: 'Year-end garden report',
    stats: {
      coins: 689,
      stars: 31,
      orders: '24 / 28',
      bestCrop: 'turnip',
      daysGardened: 96
    }
  };
  state.yearEnd = state.yearEndReport;
  state.yearEndOverlay = true;
  state.overlay = 'yearEnd';
  state.screen = 'yearEnd';
  state.tip = 'Tip: take a breath and celebrate a year of patient growing.';
}

export function applyShot(state, shotName, rng) {
  if (!state || typeof state !== 'object') {
    return state;
  }

  copyFreshWorld(state);

  switch (shotName) {
    case 'cover':
      coverShot(state);
      break;
    case 'spring':
      springShot(state);
      break;
    case 'harvest':
      harvestShot(state);
      break;
    case 'winter':
      winterShot(state);
      break;
    default:
      setCommonSceneState(state, 'spring', 1);
      break;
  }

  state.shot = shotName;
  state.shotRng = rng || null;
  // Stage the pointer over a meaningful bed so the held tool (e.g. the
  // watering can) is shown targeting a crop, not parked at a default spot.
  const shotMouseBed = { cover: 2, spring: 0, harvest: 0, winter: 0 }[shotName];
  if (shotMouseBed !== undefined) state.shotMouse = bedCenter(shotMouseBed);
  return state;
}

function invokeVariants(fn, variants) {
  if (typeof fn !== 'function') {
    return { ok: false, value: null };
  }

  let lastValue = null;

  for (const args of variants) {
    try {
      const value = fn(...args);
      lastValue = value;
      if (value !== false) {
        return { ok: true, value };
      }
    } catch {
      // Try the next compatible calling convention.
    }
  }

  return { ok: false, value: lastValue };
}

function requirementFromOrder(order) {
  if (!order || typeof order !== 'object') {
    return { crop: 'carrot', amount: 1 };
  }

  const source = order.requirements || order.needs || order.items || {};
  if (Array.isArray(source)) {
    const item = source[0] || {};
    return {
      crop: item.crop || item.seed || item.type || 'carrot',
      amount: numberOr(item.amount || item.quantity, 1)
    };
  }

  const crop = Object.keys(source)[0] || 'carrot';
  return {
    crop,
    amount: numberOr(source[crop], 1)
  };
}

function cropStage(bed) {
  return numberOr(
    bed && (bed.stage ?? bed.growthStage ?? bed.growth),
    0
  );
}

export function runAutopilot(seed = 20261201) {
  const state = createWorld(numberOr(seed, 20261201));
  state.seed = numberOr(seed, 20261201);
  state.screen = 'play';

  const steps = [];
  const record = (name, result, details = '') => {
    steps.push({
      action: name,
      ok: Boolean(result.ok),
      details: details || (result.value == null ? '' : String(result.value))
    });
  };

  let order = Array.isArray(state.orders) ? state.orders[0] : null;
  if (!order) {
    state.orders = [
      {
        id: 'autopilot-order',
        requirements: { carrot: 1 },
        items: { carrot: 1 },
        reward: ORDER_REWARD('carrot', 1),
        status: 'READY'
      }
    ];
    order = state.orders[0];
  }

  const requirement = requirementFromOrder(order);
  const crop = CROP_NAMES.includes(requirement.crop)
    ? requirement.crop
    : 'carrot';

  const bought = invokeVariants(buySeed, [
    [state, crop, 4],
    [state, crop],
    [state, { crop, amount: 4 }]
  ]);
  record('buy seeds', bought, crop);

  for (let index = 0; index < 4; index += 1) {
    const planted = invokeVariants(plantSeed, [
      [state, index, crop],
      [state, crop, index],
      [state, index, { crop }]
    ]);
    record(`plant bed ${index + 1}`, planted, crop);
  }

  for (let index = 0; index < 4; index += 1) {
    const watered = invokeVariants(waterBed, [
      [state, index],
      [state, index, 100]
    ]);
    record(`water bed ${index + 1}`, watered);
  }

  let ripe = false;
  for (let day = 0; day < 14 && !ripe; day += 1) {
    if (day > 0) {
      for (let index = 0; index < 4; index += 1) {
        invokeVariants(waterBed, [
          [state, index],
          [state, index, 100]
        ]);
      }
    }

    const advanced = invokeVariants(advanceDay, [[state]]);
    record(`advance day ${day + 1}`, advanced);

    ripe = state.beds
      .slice(0, 4)
      .every((bed) => cropStage(bed) >= 5 || bed.ready === true);
  }

  for (let index = 0; index < 4; index += 1) {
    const harvested = invokeVariants(harvestBed, [
      [state, index],
      [state, index, crop]
    ]);
    record(`harvest bed ${index + 1}`, harvested);
  }

  const available = numberOr(
    state.inventory?.harvest?.[crop] ?? state.harvest?.[crop],
    0
  );

  if (available > requirement.amount) {
    const soldOne = invokeVariants(sellHarvest, [
      [state, crop, 1],
      [state, { crop, amount: 1 }]
    ]);
    record('sell surplus harvest', soldOne, crop);
  } else {
    record('sell surplus harvest', { ok: true, value: 'none needed' });
  }

  const orderId = order.id ?? order;
  const fulfilled = invokeVariants(fulfilOrder, [
    [state, orderId],
    [state, order],
    [state, orderId, order]
  ]);
  record('fulfil market order', fulfilled, String(orderId));

  const sold = invokeVariants(sellAllHarvest, [[state]]);
  record('sell remaining harvest', sold);

  const harvestCount = Object.values(
    state.inventory?.harvest || state.harvest || {}
  ).reduce((sum, value) => sum + numberOr(value, 0), 0);

  const ok = steps.length > 0 &&
    steps.every((step) => step.ok) &&
    harvestCount >= 0;

  return {
    steps,
    ok,
    details: {
      seed: state.seed,
      crop,
      day: state.day,
      coins: state.coins,
      order: orderId,
      ripe,
      harvestAfterSale: harvestCount
    }
  };
}
