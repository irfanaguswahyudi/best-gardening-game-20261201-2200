import { CROPS, TOOLS, SEASONS, COMPOST_COST, SCARECROW_COST, GREENHOUSE_COST, IRRIGATION_COST, BEEHIVE_COSTS, BEEHIVE_MAX, BEEHIVE_GROWTH_PER_HIVE, cropById, seasonForDay } from "./config.js";
import { marketPrice, ORDER_REWARD } from "./orders.js";

const WIDTH = 1280;
const HEIGHT = 720;
const GARDEN = { x: 250, y: 64, w: 780, h: 616 };
const SEASON_NAMES = ["Spring", "Summer", "Autumn", "Winter"];
const SEASON_SYMBOLS = ["❀", "☀", "❧", "❄"];
const STAGES = ["Seed", "Seedling", "Sprout", "Leafy", "Flowering", "Ripe"];
const COLORS = {
  tomato: "#ef564d", corn: "#f8d35b", pumpkin: "#ef963f",
  carrot: "#fa973f", mushroom: "#c78670", kale: "#518d4d",
  garlic: "#eee4cf", turnip: "#b77ab1", pea: "#83bc63",
  lettuce: "#9bcc69", strawberry: "#ed526d", chilli: "#ef574d"
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const number = (v, fallback = 0) => Number.isFinite(Number(v)) ? Number(v) : fallback;
const money = value => Math.round(number(value)).toLocaleString("en-US");
const titleCase = value => String(value || "").replace(/(^|[\s_-])\w/g, s => s.toUpperCase());

function records(source) {
  if (Array.isArray(source)) {
    return source.map((value, i) => typeof value === "string"
      ? { id: value, name: titleCase(value) }
      : { id: String(i), ...value });
  }
  return Object.entries(source || {}).map(([id, value]) =>
    typeof value === "string" ? { id, name: value } : { id, ...value });
}

const CATALOG = records(CROPS);
const SEASON_LIST = records(SEASONS);
const DEFAULT_TOOLS = [
  { id: "hoe", name: "Hoe" }, { id: "seed", name: "Plant" },
  { id: "can", name: "Water" }, { id: "harvest", name: "Harvest" },
  { id: "pest", name: "Pest care" }, { id: "bees", name: "Bee house" },
  { id: "scarecrow", name: "Scarecrow" }
];
const TOOL_LIST = records(TOOLS).length ? records(TOOLS).slice(0, 7) : DEFAULT_TOOLS;

function getCrop(id) {
  if (!id) return null;
  if (typeof id === "object") return id;
  const found = typeof cropById === "function" ? cropById(id) : cropById?.[id];
  return found || CATALOG.find(c => String(c.id) === String(id)) || {
    id, name: titleCase(id), fruitColor: "#dc925c", growDays: 5
  };
}

function cropKind(crop) {
  const name = `${crop?.id || ""} ${crop?.name || ""}`.toLowerCase();
  return Object.keys(COLORS).find(key => name.includes(key)) ||
    (/chili|pepper/.test(name) ? "chilli" : "tomato");
}

function seasonIndex(value) {
  if (typeof value === "number") return clamp(Math.floor(value), 0, 3);
  const key = String(value?.id ?? value?.name ?? value ?? "").toLowerCase();
  const index = SEASON_LIST.findIndex(s =>
    String(s.id).toLowerCase() === key || String(s.name).toLowerCase() === key);
  if (index >= 0 && index < 4) return index;
  return SEASON_NAMES.findIndex(name => key.includes(name.toLowerCase()));
}

function currentSeason(state) {
  const index = seasonIndex(seasonForDay(clamp(number(state.day), 0, 27)));
  return index >= 0 ? index : Math.floor(clamp(number(state.day), 0, 27) / 7);
}

function cropSeason(crop, index) {
  const value = crop.season ?? crop.seasons?.[0] ?? crop.plantingSeason;
  const resolved = seasonIndex(value);
  return resolved >= 0 ? resolved : Math.min(3, Math.floor(index / 3));
}

function seedPrice(crop) {
  return number(crop.seedPrice ?? crop.seedCost ?? crop.buyPrice ?? crop.cost, 5);
}

function harvestPrice(crop, state) {
  // The displayed sale price MUST equal the transaction price: marketPrice
  // applies the seasonal multiplier (x1.5 in season, x0.5 out of season).
  // The old base-price fallback understated in-season sales (pea 4 vs 6).
  if (!crop) return 0;
  const day = state && Number.isFinite(Number(state.day)) ? Number(state.day) : 0;
  return marketPrice(crop.id, seasonForDay(day).id);
}

function growthDays(crop) {
  return Math.max(1, number(crop.growDays ?? crop.growthDays ??
    crop.daysToGrow ?? crop.days ?? crop.duration, 5));
}

function ripeDayFor(seed, dayIndex) {
  // Single source of truth for the harvest forecast: the 1-indexed day a seed
  // planted today would be ripe. Returns null when it cannot mature before
  // the year ends (day 28) — a terminal-year planting must say so, not
  // show a plausible-looking final date.
  const ripe = number(dayIndex) + 1 + growthDays(seed);
  return ripe > 28 ? null : ripe;
}

// Festival rating: 1 star at 10 orders, 2 at 20, 3 at 35 orders AND all
// objectives complete — the top rating must reflect the whole garden, not
// just order volume (a 28-order year alone is not enough).
const FESTIVAL_THRESHOLDS = [10, 20, 35];
function festivalRating(ordersDone, objectivesDone, objectivesTotal) {
  const done = number(ordersDone);
  const allObjectives = number(objectivesTotal) > 0 &&
    number(objectivesDone) >= number(objectivesTotal);
  if (done >= 35 && allObjectives) return 3;
  if (done >= 20) return 2;
  if (done >= 10) return 1;
  return 0;
}

function nextFestivalStar(ordersDone, objectivesDone, objectivesTotal) {
  const rating = festivalRating(ordersDone, objectivesDone, objectivesTotal);
  if (rating >= 3) return "Top rating ★★★";
  if (rating === 2) {
    return number(ordersDone) >= 35
      ? "Next ★: finish all objectives"
      : "Next ★: 35 orders";
  }
  if (rating === 1) return "Next ★: 20 orders";
  return "Next ★: 10 orders";
}

function progressOf(bed, crop) {
  if (number(bed.stage) >= 5) return 1;
  return clamp(Math.max(number(bed.stage) / 5,
    number(bed.growth) / growthDays(crop)), 0, 0.99);
}

function countOf(value) {
  return Array.isArray(value) ? value.length : Math.max(0, number(value));
}

// Price of the NEXT beehive when `owned` are already kept; null at the cap.
function beehiveCost(owned) {
  const count = Math.max(0, Math.floor(number(owned)));
  return count >= BEEHIVE_MAX ? null : BEEHIVE_COSTS[count];
}

// Crop Almanac role (R10): each crop's niche, measured with orders included
// (see TEST_RESULTS.md §15). 2-day crops turn coins over fastest; crops
// whose single-unit order pays >= 18 coins earn most through orders (their
// direct sale alone is the weakest channel); the rest still mature when
// planted late in their 7-day season.
function cropRole(crop) {
  if (growthDays(crop) <= 2) return "Fast cash";
  if (ORDER_REWARD(crop, 1) >= 18) return "Order crop";
  return "Late-season";
}

// One almanac row per crop: in-season direct sale vs single-unit order
// value, both computed from the same price formula the game transacts on.
function almanacRows() {
  return CATALOG.map((crop) => ({
    id: crop.id,
    name: crop.name || titleCase(crop.id),
    season: crop.season,
    growDays: growthDays(crop),
    direct: marketPrice(crop.id, crop.season),
    orderUnit: ORDER_REWARD(crop, 1),
    role: cropRole(crop),
  }));
}

function toolKind(tool) {
  const key = `${tool?.id || tool || ""} ${tool?.name || ""}`.toLowerCase();
  if (/water|can/.test(key)) return "can";
  if (/scarecrow/.test(key)) return "scarecrow";
  if (/bee|hive/.test(key)) return "bees";
  if (/pest|bug|net|spray/.test(key)) return "pest";
  if (/harvest|basket|sickle/.test(key)) return "harvest";
  if (/seed|plant/.test(key)) return "seed";
  return "hoe";
}

export {
  WIDTH, HEIGHT, GARDEN, SEASON_NAMES, SEASON_SYMBOLS, STAGES, COLORS,
  COMPOST_COST, SCARECROW_COST, GREENHOUSE_COST, IRRIGATION_COST,
  BEEHIVE_COSTS, BEEHIVE_MAX, BEEHIVE_GROWTH_PER_HIVE, beehiveCost,
  cropRole, almanacRows,
  clamp, number, money, titleCase, records, CATALOG, SEASON_LIST, TOOL_LIST,
  getCrop, cropKind, seasonIndex, currentSeason, cropSeason, seedPrice,
  harvestPrice, growthDays, ripeDayFor, progressOf, countOf, toolKind,
  festivalRating, nextFestivalStar,
};
