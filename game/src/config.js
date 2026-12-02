export const SEASONS = [
  {
    id: "spring",
    name: "Spring",
    label: "SPRING",
    color: "#6FA96A",
    backgroundColor: "#E9F4DD",
    soilColor: "#795640",
    days: 7,
  },
  {
    id: "summer",
    name: "Summer",
    label: "SUMMER",
    color: "#E7AD35",
    backgroundColor: "#FFF2CB",
    soilColor: "#946343",
    days: 7,
  },
  {
    id: "autumn",
    name: "Autumn",
    label: "AUTUMN",
    color: "#C97143",
    backgroundColor: "#F8E5D1",
    soilColor: "#75503F",
    days: 7,
  },
  {
    id: "winter",
    name: "Winter",
    label: "WINTER",
    color: "#729AB5",
    backgroundColor: "#E4EFF4",
    soilColor: "#625957",
    days: 7,
  },
];

export const GRID_SIZE = 4;
export const BED_COUNT = GRID_SIZE * GRID_SIZE;
export const DAYS_PER_YEAR = SEASONS.reduce(
  (total, season) => total + season.days,
  0,
);
export const YEAR_GOAL = 28;
export const START_COINS = 40;
export const COMPOST_COST = 4;
export const SCARECROW_COST = 12;
export const GREENHOUSE_COST = 150;
export const IRRIGATION_COST = 200;
// Beehives are the repeatable late-game investment (R10): each hive adds
// +5% daily growth, up to 5 hives. Prices double each time, so all five
// cost 1,240 coins — a real sink against a ~2,500-coin full-year income.
export const BEEHIVE_COSTS = [40, 80, 160, 320, 640];
export const BEEHIVE_MAX = 5;
export const BEEHIVE_GROWTH_PER_HIVE = 0.05;

export const CROPS = [
  {
    id: "pea", name: "Pea", season: "spring",
    growDays: 2, yield: 3, price: 4, seedCost: 3,
    waterNeed: 1, soilNeed: 30,
    seasonBonus: 1.5, offSeasonPenalty: 0.5,
    color: "#70A951", fruitColor: "#C4DD76", shape: "vine",
    desc: "A quick spring vine with bright pods. A useful first market crop.",
  },
  {
    id: "lettuce", name: "Lettuce", season: "spring",
    growDays: 3, yield: 4, price: 5, seedCost: 4,
    waterNeed: 2, soilNeed: 35,
    seasonBonus: 1.5, offSeasonPenalty: 0.5,
    color: "#6BAE61", fruitColor: "#B7D97C", shape: "leafy",
    desc: "Soft green leaves that reward steady watering and patient tending.",
  },
  {
    id: "strawberry", name: "Strawberry", season: "spring",
    growDays: 4, yield: 3, price: 8, seedCost: 6,
    waterNeed: 3, soilNeed: 45,
    seasonBonus: 1.5, offSeasonPenalty: 0.5,
    color: "#508E5B", fruitColor: "#DB6268", shape: "flower",
    desc: "A flowering berry plant. Its flowers invite bees to adjacent beds.",
  },
  {
    id: "tomato", name: "Tomato", season: "summer",
    growDays: 3, yield: 4, price: 7, seedCost: 6,
    waterNeed: 2, soilNeed: 45,
    seasonBonus: 1.5, offSeasonPenalty: 0.5,
    color: "#548B49", fruitColor: "#DD654C", shape: "vine",
    desc: "A generous summer vine with warm red fruit and a hearty harvest.",
  },
  {
    id: "corn", name: "Corn", season: "summer",
    growDays: 5, yield: 4, price: 9, seedCost: 7,
    waterNeed: 3, soilNeed: 55,
    seasonBonus: 1.5, offSeasonPenalty: 0.5,
    color: "#75964D", fruitColor: "#F1CB61", shape: "leafy",
    desc: "Tall golden cobs. Give this slower summer crop time and rich soil.",
  },
  {
    id: "chilli", name: "Chilli", season: "summer",
    growDays: 4, yield: 3, price: 9, seedCost: 6,
    waterNeed: 2, soilNeed: 40,
    seasonBonus: 1.5, offSeasonPenalty: 0.5,
    color: "#56834E", fruitColor: "#E77640", shape: "bush",
    desc: "A compact summer bush covered with small, bright market peppers.",
  },
  {
    id: "pumpkin", name: "Pumpkin", season: "autumn",
    growDays: 6, yield: 2, price: 18, seedCost: 9,
    waterNeed: 3, soilNeed: 60,
    seasonBonus: 1.5, offSeasonPenalty: 0.5,
    color: "#688047", fruitColor: "#DE923E", shape: "vine",
    desc: "A sprawling autumn vine with a small harvest of valuable pumpkins.",
  },
  {
    id: "carrot", name: "Carrot", season: "autumn",
    growDays: 3, yield: 4, price: 6, seedCost: 4,
    waterNeed: 1, soilNeed: 30,
    seasonBonus: 1.5, offSeasonPenalty: 0.5,
    color: "#75A15A", fruitColor: "#E7984A", shape: "root",
    desc: "A tidy autumn root crop with feathery tops and a generous yield.",
  },
  {
    id: "mushroom", name: "Mushroom", season: "autumn",
    growDays: 2, yield: 3, price: 7, seedCost: 5,
    waterNeed: 2, soilNeed: 35,
    seasonBonus: 1.5, offSeasonPenalty: 0.5,
    color: "#B3A28D", fruitColor: "#967A70", shape: "bush",
    desc: "Quick-growing autumn clusters. Their rounded caps do not attract bees.",
  },
  {
    id: "kale", name: "Kale", season: "winter",
    growDays: 3, yield: 3, price: 8, seedCost: 5,
    waterNeed: 1, soilNeed: 35,
    seasonBonus: 1.5, offSeasonPenalty: 0.5,
    color: "#4F8172", fruitColor: "#83A88A", shape: "leafy",
    desc: "Curled winter greens that bring a deep green patch to the cold season.",
  },
  {
    id: "garlic", name: "Garlic", season: "winter",
    growDays: 5, yield: 2, price: 15, seedCost: 7,
    waterNeed: 1, soilNeed: 45,
    seasonBonus: 1.5, offSeasonPenalty: 0.5,
    color: "#7A9E85", fruitColor: "#E4D9C6", shape: "root",
    desc: "A patient winter planting with pale bulbs and a valuable harvest.",
  },
  {
    id: "turnip", name: "Turnip", season: "winter",
    growDays: 2, yield: 3, price: 6, seedCost: 4,
    waterNeed: 2, soilNeed: 30,
    seasonBonus: 1.5, offSeasonPenalty: 0.5,
    color: "#729D70", fruitColor: "#B895BF", shape: "root",
    desc: "A quick winter root with violet shoulders. Useful for late market orders.",
  },
];

export const TOOLS = [
  { id: "hoe", key: "1", name: "Hoe" },
  { id: "can", key: "2", name: "Water Can" },
  { id: "seeds", key: "3", name: "Seeds" },
  { id: "basket", key: "4", name: "Basket" },
  { id: "shovel", key: "5", name: "Shovel" },
  { id: "compost", key: "6", name: "Compost" },
  { id: "scarecrow", key: "7", name: "Scarecrow" },
];

export const SEED_PRICES = Object.fromEntries(
  CROPS.map((crop) => [crop.id, crop.seedCost]),
);

export const WEATHER_TYPES = [
  {
    id: "sunny",
    label: "Sunny",
    color: "#EAC35D",
    weights: { spring: 34, summer: 42, autumn: 26, winter: 20 },
  },
  {
    id: "cloudy",
    label: "Cloudy",
    color: "#A7B9C3",
    weights: { spring: 24, summer: 16, autumn: 30, winter: 38 },
  },
  {
    id: "rain",
    label: "Rain",
    color: "#739DBB",
    weights: { spring: 22, summer: 15, autumn: 26, winter: 22 },
  },
  {
    id: "heatwave",
    label: "Heatwave",
    color: "#DF8B54",
    weights: { spring: 4, summer: 22, autumn: 3, winter: 0 },
  },
  {
    id: "drizzle",
    label: "Drizzle",
    color: "#91ADB6",
    weights: { spring: 16, summer: 5, autumn: 15, winter: 20 },
  },
];

const CROP_INDEX = new Map(CROPS.map((crop) => [crop.id, crop]));

export function cropById(id) {
  return CROP_INDEX.get(id) ?? null;
}

function boundedDay(dayIndex) {
  const day = Number.isFinite(dayIndex) ? Math.trunc(dayIndex) : 0;
  return Math.max(0, Math.min(DAYS_PER_YEAR - 1, day));
}

export function seasonForDay(dayIndex) {
  let remaining = boundedDay(dayIndex);
  for (const season of SEASONS) {
    if (remaining < season.days) return season;
    remaining -= season.days;
  }
  return SEASONS[SEASONS.length - 1];
}

// Returns the human-readable day within a season: 1 through 7.
export function seasonDay(dayIndex) {
  let remaining = boundedDay(dayIndex);
  for (const season of SEASONS) {
    if (remaining < season.days) return remaining + 1;
    remaining -= season.days;
  }
  return SEASONS[SEASONS.length - 1].days;
}

export function cropsForSeason(seasonId) {
  return CROPS.filter((crop) => crop.season === seasonId);
}

// Shared here to avoid a world/orders import cycle. world.js re-exports this.
// Progress is a fraction in [0, 1], suitable for a native progress element.
export function computeObjectives(state) {
  const stats = state.stats ?? {};
  const winterReached = state.day >= 21 || state.seasonIndex >= 3;
  const definitions = [
    ["plant-8", "Plant 8 crops", stats.planted ?? 0, 8],
    ["water-20", "Water beds 20 times", stats.watered ?? 0, 20],
    ["harvest-12", "Harvest 12 produce", stats.harvested ?? 0, 12],
    ["orders-7", "Fulfil 7 market orders", stats.ordersDone ?? 0, 7],
    ["orders-14", "Fulfil 14 market orders", stats.ordersDone ?? 0, 14],
    ["orders-21", "Fulfil 21 market orders", stats.ordersDone ?? 0, 21],
    ["orders-28", "Fulfil 28 market orders", stats.ordersDone ?? 0, YEAR_GOAL],
    ["coins-500", "Earn 500 coins", stats.coinsEarned ?? 0, 500],
    ["reach-winter", "Reach winter", winterReached ? 1 : 0, 1],
  ];

  return definitions.map(([id, label, value, target]) => ({
    id,
    label,
    done: value >= target,
    progress: Math.max(0, Math.min(1, value / target)),
  }));
}
