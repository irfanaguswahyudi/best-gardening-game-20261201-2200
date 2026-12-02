// garden-utils.js — shared helpers for Embun Pagi.
//
// One small module with three jobs, and nothing else:
//   1. Re-export the numbers the whole game agrees on (costs, seasons,
//      tools, the crop catalogue), so no screen invents its own.
//   2. Answer the questions every screen asks: what is this crop worth
//      today, when is it ripe, how many festival stars, what is the next
//      milestone, how far along is this bed.
//   3. Tiny formatting helpers (clamp a number, print coins, title-case).
//
// Nothing here touches the DOM or a canvas, so the node sims, the
// regression suite and the dossier build can all import it directly.
// Days are 0-indexed inside the game (day 0 is the first morning, day 27
// the last); anything shown to the player adds one.
//
// Two conventions run through the helpers, and the callers rely on them:
//   * number() and money() never return NaN — anything that is not a
//     number becomes 0 (money() also rounds to whole coins). That keeps
//     one missing value from poisoning a whole HUD line into "NaN".
//   * lookups that cannot find what they were asked for fall back to a
//     sensible default (tomato for a crop id, 5 days for a growing time,
//     a synthesized stand-in crop for an unknown id) instead of crashing,
//     while a genuinely missing crop object still throws where the
//     caller passed null outright.

import {
  BEEHIVE_COSTS,
  BEEHIVE_GROWTH_PER_HIVE,
  BEEHIVE_MAX,
  COMPOST_COST,
  CROPS,
  GREENHOUSE_COST,
  IRRIGATION_COST,
  SCARECROW_COST,
  SEASONS,
  TOOLS,
  cropById,
  seasonForDay,
} from './config.js';
import { ORDER_REWARD, marketPrice } from './orders.js';

// The numbers every screen agrees on, straight from the config.
export {
  BEEHIVE_COSTS,
  BEEHIVE_GROWTH_PER_HIVE,
  BEEHIVE_MAX,
  COMPOST_COST,
  GREENHOUSE_COST,
  IRRIGATION_COST,
  SCARECROW_COST,
};

// The game renders at 1280x720; the four screenshots are taken there.
export const WIDTH = 1280;
export const HEIGHT = 720;

// The garden's rectangle on the canvas: the left rail (shop, basket,
// toolbar) and the top bar leave exactly this area for the beds.
export const GARDEN = { x: 250, y: 64, w: 780, h: 616 };

// Growth stage names, index 0..5. A bed's stage is round(growth * 5),
// so a freshly planted bed is 'Seed' and a ripe one is 'Ripe'.
export const STAGES = ['Seed', 'Seedling', 'Sprout', 'Leafy', 'Flowering', 'Ripe'];

// Display colour per crop, used by the HUD accents and the almanac.
// (The plants themselves are drawn from the crop's own colour fields;
// this map is the UI's shorthand for "the colour of tomato".)
export const COLORS = {
  tomato: '#ef564d',
  corn: '#f8d35b',
  pumpkin: '#ef963f',
  carrot: '#fa973f',
  mushroom: '#c78670',
  kale: '#518d4d',
  garlic: '#eee4cf',
  turnip: '#b77ab1',
  pea: '#83bc63',
  lettuce: '#9bcc69',
  strawberry: '#ed526d',
  chilli: '#ef574d',
};

// The catalogue is the crop list, copied so no screen can mutate the
// config's own entries by accident.
export const CATALOG = CROPS.map((crop) => ({ ...crop }));

// Season views, all derived from the config's season table.
export const SEASON_LIST = SEASONS.map((season) => ({ ...season }));
export const SEASON_NAMES = SEASONS.map((season) => season.name);
export const SEASON_SYMBOLS = ['❀', '☀', '❧', '❄'];

// The seven tools, copied from the config's tool table.
export const TOOL_LIST = TOOLS.map((tool) => ({ ...tool }));

// ---- small helpers -------------------------------------------------------

export function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

// Coins as plain text, rounded to whole coins; anything that is not a
// number prints as 0, never as NaN. The caller adds the coin glyph.
export function money(n) {
  const v = Number(n);
  const f = Number.isFinite(v) ? v : 0;
  return Math.round(f).toLocaleString('en-US');
}

// Coerce anything number-ish to a number; anything that is not a number
// becomes 0, so a missing value cannot poison an addition into NaN.
export function number(n, fallback = 0) {
  const v = Number(n);
  return Number.isFinite(v) ? v : fallback;
}

// Capitalize each word; anything falsy (null, 0, an empty string) has no
// words to capitalize and prints as nothing.
export function titleCase(text) {
  if (!text) return '';
  return String(text)
    .split(' ')
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(' ');
}

// The crop's own id, whatever shape it arrived in. An id that is not a
// known crop, a number, or nothing at all falls back to tomato, the
// first crop in the catalogue, so a label never shows a blank.
export function cropKind(crop) {
  return cropById(crop?.id ?? crop)?.id ?? 'tomato';
}

// Days a crop needs at full watering pace. Unknown crops fall back to 5,
// the middle of the 2..6 day range, so a forecast never crashes.
export function growthDays(crop) {
  return crop.growDays ?? 5;
}

// What one seed costs. A crop may carry the price under either name;
// unknown crops fall back to 5 coins.
export function seedPrice(crop) {
  return crop.seedPrice ?? crop.seedCost ?? 5;
}

// The season a crop belongs to, as its index (0 spring .. 3 winter).
// When the crop has no season of its own, a second argument may stand
// in: it is read as a day count, a third of which maps to a season,
// capped at the last season. With no second argument at all there is
// nothing to fall back on, and the answer is NaN; a second argument
// that is not a number at all answers null.
export function cropSeason(crop, fallback) {
  const index = SEASONS.findIndex((season) => season.id === crop.season);
  if (index >= 0) return index;
  if (arguments.length < 2) return NaN;
  const n = Number(fallback);
  if (Number.isNaN(n)) return null;
  return Math.min(SEASONS.length - 1, Math.floor(n / 3));
}

// The role the numbers give a crop: 2-day crops are fast cash, crops whose
// single-unit order pays 18 or more are order crops, the rest are
// late-season (they still mature when planted on the last days of their
// 7-day season).
export function cropRole(crop) {
  if (crop.growDays === 2) return 'Fast cash';
  if (ORDER_REWARD(crop.id, 1) >= 18) return 'Order crop';
  return 'Late-season';
}

// The crop for an id — or for a crop object, the object itself. An
// unknown id gets a stand-in crop (its own id, a title-cased name, the
// default fruit colour, five growing days) so a bed that names a crop
// the catalogue has never heard of still renders; an empty id gets
// nothing back.
export function getCrop(crop) {
  if (typeof crop === 'object') return crop;
  return (
    cropById(crop) ??
    (crop
      ? {
          id: crop,
          name: titleCase(String(crop)),
          fruitColor: '#dc925c',
          growDays: 5,
        }
      : null)
  );
}

// The price of the next beehive (0-based count owned), or null at the cap.
// The count is read as a whole number, never below zero, so a stray
// value still prices the first hive instead of crashing.
export function beehiveCost(owned) {
  return BEEHIVE_COSTS[Math.max(0, owned | 0)] ?? null;
}

// ---- game rules ----------------------------------------------------------

// One almanac row per crop: what a unit sells for today in season, what
// one unit earns through an order, and the role the numbers support.
// The Help overlay renders this table live, so the board never lies about
// what a crop is worth.
export function almanacRows() {
  return CROPS.map((crop) => ({
    id: crop.id,
    name: crop.name,
    season: crop.season,
    growDays: crop.growDays,
    direct: marketPrice(crop.id, crop.season),
    orderUnit: ORDER_REWARD(crop.id, 1),
    role: cropRole(crop),
  }));
}

// What one unit of this crop sells for on the given day's season. The
// second argument is the game state (or anything with a .day); a missing
// day falls back to spring, the first season, exactly as the season table
// does for an unknown day.
export function harvestPrice(crop, state) {
  return marketPrice(crop?.id, seasonForDay(state?.day).id);
}

// The day a crop planted on `day` (0-indexed) is ripe, as the 1-indexed
// day the player sees — or null when it cannot mature before the year
// ends on day 28. One formula, used by the subtitle, the bed tooltip and
// the calendar marker alike, so the three can never disagree. The day is
// read through number(), so a missing day counts as day zero.
export function ripeDayFor(crop, day) {
  const ripe = number(day) + (crop.growDays ?? 5) + 1;
  return ripe > 28 ? null : ripe;
}

// Festival stars: 10 orders earn one, 20 earn two, 35 earn three — and the
// third star also needs every objective complete, which is only possible
// when there is at least one objective to complete. The objectives gate
// only ever holds back the third star.
export function festivalRating(ordersDone, objectivesDone, objectivesTotal) {
  const orders = Number(ordersDone) || 0;
  if (orders >= 35 && objectivesTotal > 0 && objectivesDone >= objectivesTotal) return 3;
  if (orders >= 20) return 2;
  if (orders >= 10) return 1;
  return 0;
}

// The bottom bar's next milestone: the next star threshold, or the
// objectives gate, or the top rating once there is nothing left to earn.
export function nextFestivalStar(ordersDone, objectivesDone, objectivesTotal) {
  const orders = Number(ordersDone) || 0;
  if (orders < 10) return 'Next ★: 10 orders';
  if (orders < 20) return 'Next ★: 20 orders';
  if (orders < 35) return 'Next ★: 35 orders';
  return objectivesTotal > 0 && objectivesDone >= objectivesTotal
    ? 'Top rating ★★★'
    : 'Next ★: finish all objectives';
}

// How far along a bed is, as a 0..1 fraction. A bed that already has a
// stage reports its stage in fifths; a bed without one yet (a fresh
// planting, stage 0) reports its growth spread over the crop's growing
// days instead. A bed with no growth at all is exactly zero, never NaN.
export function progressOf(bed, crop) {
  if (bed.stage >= 5) return 1;
  const stage = bed.stage;
  const days = crop.growDays ?? 5;
  if (stage) return stage / 5;
  return ((bed.growth ?? 0) / days) || 0;
}

// The season the game is in right now, as its index (0 spring .. 3
// winter), worked out from the state's day — the day is the source of
// truth, and the season follows it.
export function currentSeason(state) {
  return seasonIndex(seasonForDay(state.day));
}

// A season's index, from an id ('summer' -> 1), a season object, or a
// number clamped into range.
export function seasonIndex(season) {
  if (typeof season === 'number') return clamp(season, 0, SEASONS.length - 1);
  const id = typeof season === 'string' ? season : season?.id;
  return SEASONS.findIndex((entry) => entry.id === id);
}

// How many items a list holds. A bare number counts as itself, and
// anything that is not a number counts as nothing — the callers pass a
// list that already holds exactly the things they want counted, or a
// count they already worked out.
export function countOf(list) {
  return Array.isArray(list) ? list.length : Math.max(0, Number(list) || 0);
}

// The state's own fields, as id records — the shape the inspectors and
// the record-keeping screens iterate over. A field whose value is text
// carries that text along as its name; other fields carry just the id.
export function records(state) {
  if (!state) return [];
  return Object.keys(state).map((key) =>
    typeof state[key] === 'string' ? { id: key, name: state[key] } : { id: key, ...state[key] },
  );
}

// The family a tool belongs to: hoeing tools dig, the can waters, seeds
// plant, the basket harvests, the scarecrow guards. Unknown tools dig.
const TOOL_KINDS = {
  hoe: 'hoe',
  can: 'can',
  water: 'can',
  seeds: 'seed',
  seed: 'seed',
  basket: 'harvest',
  harvest: 'harvest',
  shovel: 'hoe',
  compost: 'hoe',
  scarecrow: 'scarecrow',
};

export function toolKind(tool) {
  const id = typeof tool === 'string' ? tool : tool?.id;
  return TOOL_KINDS[id] ?? 'hoe';
}
