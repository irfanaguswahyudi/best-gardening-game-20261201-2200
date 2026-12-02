import { CATALOG, TOOL_LIST, SEASON_NAMES, SEASON_SYMBOLS, STAGES, COMPOST_COST, GREENHOUSE_COST, IRRIGATION_COST, BEEHIVE_MAX, beehiveCost, almanacRows, number, money, titleCase, clamp, getCrop, currentSeason, cropSeason, seedPrice, harvestPrice, growthDays, ripeDayFor, progressOf, countOf, festivalRating, nextFestivalStar } from "./garden-utils.js";
import { drawCrop, drawToolIcon } from "./plants.js";
import { bedCenter } from "./layout.js";

const ACTIONS = {
  tool: ["onSelectTool", "onToolSelect", "onTool", "selectTool"],
  seed: ["onSelectSeed", "onSeedSelect", "onSeed", "selectSeed"],
  buy: ["onBuySeed", "onBuy", "buySeed"],
  sell: ["onSellAll", "onSell", "sellAllHarvest", "sellAll"],
  fulfil: ["onFulfilOrder", "onFulfillOrder", "onFulfil", "fulfilOrder"],
  start: ["onStart", "onStartGame", "startGame", "start"],
  next: ["onNextDay", "onContinue", "nextDay"],
  restart: ["onPlayAgain", "onRestart", "playAgain", "restart"],
  pause: ["onPause", "onTogglePause", "togglePause"],
  mute: ["onMute", "onToggleMute", "toggleMute"],
  help: ["onHelp", "onToggleHelp", "toggleHelp"],
  beehive: ["onBuyBeehive", "onBeehive", "buyBeehive", "beehive"],
  closeHelp: ["onCloseHelp", "closeHelp"],
  end: ["onEndDay", "endDay", "end"],
};
function element(tag, id, className, parent, text) {
  const node = document.createElement(tag);
  if (id) node.id = id;
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

function setText(node, value) {
  const text = String(value ?? "");
  if (node.textContent !== text) node.textContent = text;
}

function setClass(node, name, enabled) {
  if (node.classList.contains(name) !== Boolean(enabled)) node.classList.toggle(name, Boolean(enabled));
}

function setHidden(node, hidden) {
  if (node.hidden !== Boolean(hidden)) node.hidden = Boolean(hidden);
}

function icon(parent, id, crop, size = 24) {
  const node = element("canvas", id, "crop-icon", parent);
  node.width = size;
  node.height = size;
  node.setAttribute("aria-hidden", "true");
  if (crop) drawCrop(node.getContext("2d"), size / 2, size * 0.47, size * 0.78, crop, 5);
  return node;
}

function updateIcon(node, cropId) {
  if (node.dataset.crop === String(cropId || "")) return;
  node.dataset.crop = String(cropId || "");
  const ctx = node.getContext("2d");
  ctx.clearRect(0, 0, node.width, node.height);
  if (cropId) drawCrop(ctx, node.width / 2, node.height * 0.47, node.width * 0.78, getCrop(cropId), 5);
}

// The DOM HUD: top bar, toolbar, seed shop, harvest basket, season calendar,
// market orders, objectives, event log, WHY/FIX tip, bottom bar, tooltip and
// the title / day-end / year-end / help / paused overlays. The canvas garden
// lives in render.js; this file only owns DOM nodes and their text.
export function createHud(host, state, callbacks = {}) {
  let current = state;
  let helpReturn = "play";
  let baseline = null;
  let previousScreen = "";
    function dispatch(action, ...args) {
      for (const name of ACTIONS[action] || []) {
        if (typeof callbacks[name] === "function") {
          callbacks[name](...args);
          return true;
        }
      }
      return false;
    }

    function button(parent, id, text, action, className = "button") {
      const node = element("button", id, className, parent, text);
      node.type = "button";
      node.addEventListener("click", action);
      return node;
    }

    function openHelp() {
      helpReturn = current.screen || "play";
      if (!dispatch("help")) current.screen = "help";
    }

    function closeHelp() {
      if (!dispatch("closeHelp") && !dispatch("help")) current.screen = helpReturn;
    }

    function buildHud() {
      // index.html owns all HUD styling, panel geometry, and responsive scaling.
      const root = element("div", "embun-hud", "hud", host);
      const top = element("header", "top-bar", "topbar top-bar", root);
      element("h1", "game-title", "game-title", top, "EMBUN PAGI ☀ Four-Season Market Garden");
      const coins = element("span", "coins", "stat coins", top);
      const stars = element("span", "stars", "stat stars", top);
      const day = element("span", "day-counter", "stat day-counter", top);
      const season = element("span", "season-chip", "chip season-chip", top);
      const weather = element("span", "weather", "stat weather", top);
      const controls = element("div", "top-controls", "top-controls", top);
      const pause = button(controls, "pause-button", "Pause", () => {
        if (!dispatch("pause")) current.paused = !current.paused;
      });
      const mute = button(controls, "mute-button", "Mute", () => {
        if (!dispatch("mute")) current.muted = !current.muted;
      });
      button(controls, "help-button", "Help · H", openHelp);
      const end = button(controls, "end-day-button", "End Day",
        () => dispatch("end"), "button primary");
      // Three substantial investments, priced in the top bar so the choice is
      // visible in every frame: greenhouse 150 (growth +25%), irrigation 200
      // (+20 moisture every morning), beehive 40/80/160/320/640 (+5% growth
      // each, max 5). Labels stay short so all three fit.
      const greenhouse = button(controls, "greenhouse-button", "Greenhouse 150",
        () => dispatch("greenhouse"), "button");
      const irrigation = button(controls, "irrigation-button", "Irrigation 200",
        () => dispatch("irrigation"), "button");
      const beehive = button(controls, "beehive-button", "Beehive 40",
        () => dispatch("beehive"), "button");

      const left = element("aside", "left-panel", "sidebar left-panel", root);
      const toolsPanel = element("section", "toolbar", "hud-section toolbar", left);
      element("h2", "toolbar-heading", "section-title", toolsPanel, "TOOLBAR");
      const toolsGrid = element("div", "tool-grid", "tool-grid", toolsPanel);
      const tools = TOOL_LIST.map((tool, i) => {
        const node = button(toolsGrid, `tool-${i}`, "", () => {
          if (!dispatch("tool", tool.id)) current.selectedTool = tool.id;
        }, "tool-button");
        element("kbd", `tool-key-${i}`, "tool-key", node, i + 1);
        const image = element("canvas", `tool-icon-${i}`, "tool-icon", node);
        image.width = 28;
        image.height = 28;
        image.setAttribute("aria-hidden", "true");
        drawToolIcon(image, tool);
        element("span", `tool-name-${i}`, "tool-name", node, tool.name || tool.label || titleCase(tool.id));
        node.setAttribute("aria-label", `${i + 1}: ${tool.name || tool.id}`);
        return { node, tool };
      });

      const basket = element("section", "harvest-basket", "hud-section harvest-basket", left);
      element("h2", "basket-heading", "section-title", basket, "HARVEST BASKET");
      const basketItems = element("div", "basket-items", "basket-items", basket);
      const harvest = CATALOG.map((crop, i) => {
        const row = element("span", `basket-item-${i}`, "basket-item", basketItems);
        icon(row, `basket-icon-${i}`, crop, 20);
        const text = element("span", `basket-count-${i}`, "basket-count", row);
        row.title = crop.name || titleCase(crop.id);
        return { crop, row, text };
      });
      const basketEmpty = element("p", "basket-empty", "muted", basketItems, "Fresh harvest goes here.");
      const basketValue = element("span", "basket-value", "basket-value", basket);
      const sell = button(basket, "sell-all-button", "SELL ALL",
        () => dispatch("sell"), "button primary sell-all");

      const shop = element("section", "seed-shop", "hud-section seed-shop", left);
      element("h2", "seed-shop-heading", "section-title", shop, "SEED SHOP");
      const seeds = [];
      const seedGroups = [];
      for (let s = 0; s < 4; s++) {
        const group = element("div", `seed-season-${s}`, "seed-group", shop);
        const title = element("h3", `seed-season-heading-${s}`, "seed-group-title", group, `${SEASON_SYMBOLS[s]} ${SEASON_NAMES[s].toUpperCase()}`);
        seedGroups.push({ group, title });
        CATALOG.forEach((crop, index) => {
          if (cropSeason(crop, index) !== s) return;
          const key = seeds.length;
          const row = element("div", `seed-row-${key}`, "seed-row", group);
          const select = button(row, `select-seed-${key}`, "", () => {
            if (!dispatch("seed", crop.id)) current.selectedSeed = crop.id;
          }, "seed-select");
          icon(select, `seed-icon-${key}`, crop, 16);
          element("span", `seed-name-${key}`, "seed-name", select, crop.name || titleCase(crop.id));
          const count = element("span", `seed-count-${key}`, "seed-count", select);
          const buy = button(row, `buy-seed-${key}`, `${seedPrice(crop)} 🪙`,
            () => dispatch("buy", crop.id), "button buy-seed");
          buy.setAttribute("aria-label", `Buy one ${crop.name || crop.id} seed`);
          seeds.push({ crop, row, select, count, buy });
        });
      }

      const right = element("aside", "right-panel", "sidebar right-panel", root);
      const calendar = element("section", "season-calendar", "hud-section season-calendar", right);
      element("h2", "calendar-heading", "section-title", calendar, "SEASON CALENDAR");
      const days = [];
      for (let s = 0; s < 4; s++) {
        const row = element("div", `calendar-season-${s}`, "calendar-season", calendar);
        const label = element("div", `calendar-label-${s}`, "calendar-label", row);
        element("span", `calendar-name-${s}`, "calendar-name", label, `${SEASON_SYMBOLS[s]} ${SEASON_NAMES[s]}`);
        const crops = element("span", `calendar-crops-${s}`, "calendar-crops", label);
        CATALOG.filter((crop, i) => cropSeason(crop, i) === s).forEach((crop, i) =>
          icon(crops, `calendar-crop-${s}-${i}`, crop, 18));
        const cells = element("div", `calendar-days-${s}`, "calendar-days", row);
        for (let d = 0; d < 7; d++) {
          const index = s * 7 + d;
          const cell = element("span", `calendar-day-${index}`, "calendar-day", cells, index + 1);
          cell.title = `${SEASON_NAMES[s]}, day ${d + 1}`;
          days.push(cell);
        }
      }

      const ordersPanel = element("section", "market-orders", "hud-section market-orders", right);
      element("h2", "orders-heading", "section-title", ordersPanel, "MARKET ORDERS");
      const orders = Array.from({ length: 3 }, (_, i) => {
        const row = element("div", `order-${i}`, "order-row", ordersPanel);
        const image = icon(row, `order-icon-${i}`, null, 26);
        const info = element("div", `order-info-${i}`, "order-info", row);
        const name = element("span", `order-name-${i}`, "order-name", info);
        const detail = element("span", `order-detail-${i}`, "order-detail", info);
        const fulfil = button(row, `fulfil-order-${i}`, "FULFIL", () => {
          const order = current.orders?.[i];
          if (order && !order.done) dispatch("fulfil", order.id);
        }, "button fulfil-button");
        return { row, image, name, detail, fulfil };
      });

      const objectivePanel = element("section", "objectives", "hud-section objectives", right);
      element("h2", "objectives-heading", "section-title", objectivePanel, "OBJECTIVES");
      const objectives = Array.from({ length: 6 }, (_, i) =>
        element("div", `objective-${i}`, "objective-row", objectivePanel));
      const logPanel = element("section", "event-log", "hud-section event-log", right);
      element("h2", "log-heading", "section-title", logPanel, "EVENT LOG");
      const logs = Array.from({ length: 3 }, (_, i) =>
        element("div", `log-line-${i}`, "log-line", logPanel));
      const why = element("p", "why-fix-tip", "why-fix-tip", right);

      const bottom = element("footer", "bottom-bar", "bottom-bar", root);
      element("span", "keyboard-hints", "keyboard-hints", bottom,
        "1–7 tools · Click bed to act · Space end day · H help");
      const goal = element("span", "year-goal", "year-goal", bottom);
      const tip = element("span", "bottom-tip", "bottom-tip", bottom);
      const tooltip = element("div", "bed-tooltip", "bed-tooltip", root);
      tooltip.setAttribute("role", "tooltip");
      tooltip.hidden = true;

      const overlays = element("div", "screen-overlays", "screen-overlays", root);
      function overlay(id, heading, subtitle) {
        const layer = element("div", `${id}-overlay`, `screen-overlay ${id}-overlay`, overlays);
        layer.hidden = true;
        layer.setAttribute("role", "dialog");
        layer.setAttribute("aria-modal", "true");
        layer.setAttribute("aria-labelledby", `${id}-heading`);
        const card = element("div", `${id}-card`, "overlay-card", layer);
        element("h2", `${id}-heading`, "overlay-title", card, heading);
        const description = element("p", `${id}-description`, "overlay-description", card, subtitle);
        return { layer, card, description };
      }
      const title = overlay("title", "EMBUN PAGI",
        "A little dew. A busy garden. Four seasons to make the morning market bloom.");
      element("p", "title-details", "overlay-detail", title.card,
        "16 beds · 12 crops · 28 days · Plant in-season for +25% growth");
      button(title.card, "start-button", "Start growing", () => dispatch("start"), "button primary");
      button(title.card, "title-help-button", "How to play", openHelp);

      const dayEnd = overlay("day-end", "A good day's growing", "");
      const daySummary = element("div", "day-summary", "summary-grid", dayEnd.card);
      const summaryCoins = element("p", "summary-coins", "summary-item", daySummary);
      const summaryOrders = element("p", "summary-orders", "summary-item", daySummary);
      const summaryRipe = element("p", "summary-ripe", "summary-item", daySummary);
      const summaryHarvest = element("p", "summary-harvest", "summary-item", daySummary);
      button(dayEnd.card, "next-day-button", "Next Day",
        () => dispatch("next"), "button primary");

      const yearEnd = overlay("year-end", "Morning Dew Festival", "");
      element("p", "festival-rating-label", "festival-rating-label", yearEnd.card, "Festival rating");
      const festivalRating = element("p", "festival-rating", "festival-rating", yearEnd.card);
      // One-line requirements summary: what the third star needs and where
      // this garden stands. The full 10/20/35 threshold explanation lives
      // in Help, not in the report.
      const reportRequirements = element("p", "report-requirements", "report-requirements", yearEnd.card);
      const festivalReport = element("div", "festival-report", "summary-grid", yearEnd.card);
      const reportCoins = element("p", "report-coins", "summary-item", festivalReport);
      const reportStars = element("p", "report-stars", "summary-item", festivalReport);
      const reportHarvest = element("p", "report-harvest", "summary-item", festivalReport);
      const reportObjectives = element("p", "report-objectives", "summary-item", festivalReport);
      button(yearEnd.card, "play-again-button", "Play Again",
        () => dispatch("restart"), "button primary");

      const help = overlay("help", "A small guide to growing", "Every season lasts seven days. Your garden year lasts 28.");
      const helpList = element("ul", "help-list", "help-list", help.card);
      [
        "Choose a tool with 1–7, then click a bed.",
        "Hoe empty ground, select a seed, then use Plant.",
        "Buy seeds in the shop. Each planted crop uses one seed.",
        "Water thirsty plants and deal with pests.",
        "Ripe crops have a full gold ring. Harvest them for your basket.",
        "Fulfil market orders or sell your basket for coins.",
        "End Day with Space. Check your crops before deliveries close.",
        "Festival stars: 10 orders earn one, 20 earn two, 35 earn three — the third star also needs every objective complete.",
        "Use Pause to take a break; H opens this guide."
      ].forEach((text, i) => element("li", `help-line-${i}`, "help-line", helpList, text));
      // Crop Almanac (R10): every crop's niche, computed from the same price
      // formula the game transacts on — in-season direct sale vs single-unit
      // order value (ORDER_REWARD = ceil(peak unit x (1.25 + 0.05 x growDays))),
      // plus the role the numbers support. Fast cash turns over
      // in 2 days; order crops pay most per unit through orders; late-season
      // crops still mature when planted on the last days of their season.
      element("h3", "almanac-heading", "almanac-heading", help.card,
        "Crop Almanac — sale vs order value per unit, in season");
      const almanac = element("table", "crop-almanac", "almanac", help.card);
      const headRow = element("tr", "almanac-head-row", "", almanac);
      ["Crop", "Grows", "Sells", "Order", "Role"].forEach((text) =>
        element("th", "", "", headRow, text));
      for (const row of almanacRows()) {
        const tr = element("tr", "", "", almanac);
        element("td", "", "almanac-crop", tr, row.name);
        element("td", "", "", tr, `${row.growDays}d`);
        element("td", "", "", tr, `${row.direct} 🪙`);
        element("td", "", "", tr, `${row.orderUnit} 🪙`);
        element("td", "", "almanac-role", tr, row.role);
      }
      button(help.card, "close-help-button", "Back to garden", closeHelp, "button primary");
      const paused = overlay("paused", "A quiet moment", "Your garden is paused.");
      button(paused.card, "resume-button", "Resume", () => {
        if (!dispatch("pause")) current.paused = false;
      }, "button primary");

      return {
        root, coins, stars, day, season, weather, pause, mute, end, greenhouse, irrigation, beehive, tools, seeds, seedGroups,
        harvest, basketEmpty, basketValue, sell, days, orders, objectives, logs,
        why, goal, tip, tooltip, title, dayEnd, yearEnd, help, paused,
        summaryCoins, summaryOrders, summaryRipe, summaryHarvest,
        festivalRating, reportRequirements, reportCoins, reportStars, reportHarvest, reportObjectives
      };
    }

    const hud = buildHud();

    function getObjectives(s) {
      if (s.objectives?.length) return s.objectives;
      const stats = s.stats || {};
      const harvested = number(stats.harvested ?? stats.cropsHarvested ?? stats.totalHarvested);
      const orders = number(stats.ordersCompleted ?? stats.ordersFulfilled ?? stats.fulfilledOrders);
      return [
        { label: "Harvest 12 crops", done: harvested >= 12, progress: `${harvested}/12` },
        { label: "Complete 7 orders", done: orders >= 7, progress: `${orders}/7` },
        { label: "Save 250 coins", done: number(s.coins) >= 250, progress: `${money(s.coins)}/250` },
        { label: "Earn 10 market seals", done: number(s.stars) >= 10, progress: `${number(s.stars)}/10` },
        { label: "Welcome a bee house", done: countOf(s.bees) > 0 },
        { label: "Place a scarecrow", done: countOf(s.scarecrows) > 0 }
      ];
    }

    function completedOrders(s) {
      const stats = s.stats || {};
      return number(stats.ordersCompleted ?? stats.ordersFulfilled ??
        stats.fulfilledOrders ?? stats.ordersDone);
    }

    function harvestedCount(s) {
      const stats = s.stats || {};
      return number(stats.harvested ?? stats.cropsHarvested ?? stats.totalHarvested);
    }

    function makeTip(s) {
      const planted = (s.beds || []).filter(b => b.cropId);
      // Explain the dominant growth penalty for the worst bed, ordered by
      // impact: low water halves growth (0.5x, or 0.15x below 15%); aphids
      // shave about one stage. Name the cause, not just the action.
      const thirsty = [...planted].filter(b => number(b.stage) < 5)
        .sort((a, b) => number(a.water) - number(b.water))[0];
      const pest = planted.find(b => b.pest);
      if (thirsty && number(thirsty.water) < 40) {
        const pace = number(thirsty.water) >= 15 ? "half speed" : "slow growth";
        const name = getCrop(thirsty.cropId).name;
        const water = Math.round(number(thirsty.water));
        if (pest && pest.cropId === thirsty.cropId) {
          return `💡 WHY: ${name} is thirsty (${water}%) — growth at ${pace} — and has aphids. Water it, then compost.`;
        }
        return `💡 WHY: ${name} is thirsty (${water}%) — growth at ${pace}. Water it.`;
      }
      if (pest) return `💡 WHY: ${getCrop(pest.cropId).name} has aphids — they eat a stage of growth. Compost (tool 6, ${COMPOST_COST} 🪙) clears them.`;
      const available = (s.orders || []).find(o => !o.done &&
        number(s.inventory?.harvest?.[o.cropId]) >= number(o.qty));
      if (available) return `💡 TIP: ${getCrop(available.cropId).name} order ready — fulfil for ${money(available.reward)} 🪙.`;
      const ripe = planted.find(b => number(b.stage) >= 5);
      if (ripe) return `💡 TIP: ${getCrop(ripe.cropId).name} is ripe — harvest for the market.`;
      const order = (s.orders || []).find(o => !o.done);
      if (order) return `💡 WHY: Today's order needs ${order.qty} ${getCrop(order.cropId).name} — deliver before End Day.`;
      const empty = (s.beds || []).find(b => !b.cropId);
      if (empty) return empty.tilled
        ? "💡 FIX: Tilled soil is ready — select a seed, then Plant."
        : "💡 FIX: Empty ground needs a hoe before planting.";
      return "💡 FIX: Crops are tended. Check the basket, then End Day.";
    }

    function updateHud(s, hover, screen) {
      const season = currentSeason(s);
      const weather = s.weather || {};
      const temperature = number(weather.temperature ?? weather.temp, [18, 26, 15, 6][season]);
      const label = weather.label || titleCase(weather.type || "Sunny");
      const symbol = /rain|storm/.test(String(weather.type)) ? "☂" : /snow/.test(String(weather.type)) ? "❄" : "☀";
      setText(hud.coins, `🪙 ${money(s.coins)}`);
      // Market seals (✦) are the accumulating order reward; ★ is reserved
      // for the three-step festival rating.
      setText(hud.stars, `✦ ${money(s.stars)}`);
      setText(hud.greenhouse, s.greenhouse ? "Greenhouse ✓" : `Greenhouse ${money(GREENHOUSE_COST)}`);
      setText(hud.irrigation, s.irrigation ? "Irrigation ✓" : `Irrigation ${money(IRRIGATION_COST)}`);
      // Beehive: price of the next hive while any remain; owned count once
      // bought; a check at the 5-hive cap.
      const hives = Math.max(0, Math.floor(number(s.beehives)));
      const nextHive = beehiveCost(hives);
      setText(hud.beehive, nextHive === null
        ? `Beehives ×${BEEHIVE_MAX} ✓`
        : hives === 0 ? `Beehive ${money(nextHive)}` : `Beehive ×${hives} ${money(nextHive)}`);
      setText(hud.day, `DAY ${clamp(number(s.day) + 1, 1, 28)} / 28`);
      setText(hud.season, `${SEASON_NAMES[season].toUpperCase()} ${SEASON_SYMBOLS[season]}`);
      setText(hud.weather, `${symbol} ${label}${/°/.test(label) ? "" : ` ${temperature}°`}`);
      setText(hud.pause, s.paused ? "Resume" : "Pause");
      setText(hud.mute, s.muted ? "Unmute" : "Mute");
      hud.pause.setAttribute("aria-pressed", String(Boolean(s.paused)));
      hud.mute.setAttribute("aria-pressed", String(Boolean(s.muted)));
      const active = screen === "play" && !s.paused;
      hud.pause.disabled = screen !== "play";
      hud.end.disabled = !active;
      hud.greenhouse.disabled = !active || Boolean(s.greenhouse) || number(s.coins) < GREENHOUSE_COST;
      hud.irrigation.disabled = !active || Boolean(s.irrigation) || number(s.coins) < IRRIGATION_COST;
      hud.beehive.disabled = !active || nextHive === null || number(s.coins) < nextHive;

      hud.tools.forEach(({ node, tool }) => {
        const selected = s.selectedTool === tool.id;
        setClass(node, "selected", selected);
        node.setAttribute("aria-pressed", String(selected));
        node.disabled = !active;
      });
      hud.seeds.forEach(({ crop, row, select, count, buy }) => {
        const owned = number(s.inventory?.seeds?.[crop.id]);
        setText(count, `×${owned}`);
        setClass(row, "selected", s.selectedSeed === crop.id);
        setClass(row, "out-of-season", cropSeason(crop, CATALOG.indexOf(crop)) !== season);
        select.setAttribute("aria-pressed", String(s.selectedSeed === crop.id));
        select.disabled = !active;
        buy.disabled = !active || number(s.coins) < seedPrice(crop);
      });
      let basketCount = 0, basketValue = 0;
      hud.harvest.forEach(({ crop, row, text }) => {
        const qty = number(s.inventory?.harvest?.[crop.id]);
        setHidden(row, qty <= 0);
        setText(text, `×${qty}`);
        basketCount += qty;
        basketValue += qty * harvestPrice(crop, s);
      });
      setHidden(hud.basketEmpty, basketCount > 0);
      setText(hud.basketValue, `Value ${money(basketValue)} 🪙`);
      hud.sell.disabled = !active || basketCount === 0;

      hud.days.forEach((cell, i) => {
        setClass(cell, "current", i === number(s.day));
        setClass(cell, "past", i < number(s.day));
        // Hierarchy: the current season's seeds stay full-strength; other
      // seasons keep usable contrast and say so in their heading — dimming
      // alone used to mean both "unavailable" (upgrades) and "usable but
      // out of season" (seeds), which read as the same state.
      (hud.seedGroups || []).forEach(({ group, title }, j) => {
        setClass(group, "other-season", j !== season);
        setText(title, j === season
          ? `${SEASON_SYMBOLS[j]} ${SEASON_NAMES[j].toUpperCase()}`
          : `${SEASON_SYMBOLS[j]} ${SEASON_NAMES[j].toUpperCase()} · OUT OF SEASON`);
      });
        // The harvest-day marker follows the bed under the pointer when one
        // is hovered (its own dated forecast, same formula as the tooltip);
        // otherwise it forecasts the selected seed. No marker when the seed
        // cannot mature before year-end.
        let ripeDay = ripeDayFor(getCrop(s.selectedSeed) || { growDays: 5 }, s.day);
        const hoverBed = hover >= 0 ? s.beds?.[hover] : null;
        if (hoverBed?.cropId && number(hoverBed.stage) < 5) {
          const crop = getCrop(hoverBed.cropId);
          const daysLeft = Math.max(0, Math.ceil((1 - progressOf(hoverBed, crop)) * growthDays(crop)));
          ripeDay = number(s.day) + 1 + daysLeft;
        }
        const ripeIndex = ripeDay === null ? -1 : ripeDay - 1;
        setClass(cell, "deadline", (s.orders || []).some(o => !o.done && number(o.deadlineDay) === i));
        setClass(cell, "harvest-day", i === ripeIndex && ripeIndex !== number(s.day));
        if (i === number(s.day)) cell.setAttribute("aria-current", "date");
        else if (cell.hasAttribute("aria-current")) cell.removeAttribute("aria-current");
      });
      hud.orders.forEach((row, i) => {
        const order = s.orders?.[i];
        setHidden(row.row, !order);
        if (!order) return;
        const crop = getCrop(order.cropId);
        const owned = number(s.inventory?.harvest?.[order.cropId]);
        updateIcon(row.image, order.cropId);
        setText(row.name, `${crop.name || titleCase(crop.id)} ×${order.qty}`);
        setText(row.detail, `${Math.min(owned, number(order.qty))}/${order.qty} ready · ${money(order.reward)} 🪙 · +${number(order.bonus ?? 1)} ✦ · due Day ${number(order.deadlineDay) + 1}`);
        setText(row.fulfil, order.done ? "DONE ✓" : owned >= number(order.qty) ? "FULFIL" : `NEED ${number(order.qty) - owned}`);
        setClass(row.row, "done", order.done);
        // The next actionable order is the cover's dominant decision.
        setClass(row.row, "actionable", !order.done && owned >= number(order.qty));
        row.fulfil.disabled = !active || Boolean(order.done) || owned < number(order.qty);
      });
      const objectives = getObjectives(s);
      hud.objectives.forEach((node, i) => {
        const objective = objectives[i];
        setHidden(node, !objective);
        if (!objective) return;
        const progress = objective.progress;
        const suffix = progress === undefined || progress === "" || objective.done ? ""
          : ` · ${typeof progress === "object" ? `${progress.current ?? 0}/${progress.target ?? 1}` : progress}`;
        setText(node, `${objective.done ? "✓" : "○"} ${objective.label}${suffix}`);
        setClass(node, "done", objective.done);
      });
      const lines = (s.log || []).slice(-3).reverse();
      hud.logs.forEach((node, i) => {
        const entry = lines[i];
        setHidden(node, entry === undefined && i !== 0);
        setText(node, entry === undefined ? "The garden is waking up."
          : typeof entry === "string" ? entry : entry.text ?? entry.message ?? entry.label ?? "");
      });
      const tip = makeTip(s);
      setText(hud.why, tip);
      // Bottom bar keeps only the year progress; the tip lives in the WHY
      // line above the log, so it is never shown twice at once.
      setText(hud.tip, "");
      hud.why.title = tip;
      hud.tip.title = tip;
      const orders = completedOrders(s);
      const objectivesDone = objectives.filter(o => o.done).length;
      const rating = festivalRating(orders, objectivesDone, objectives.length);
      const nextStar = nextFestivalStar(orders, objectivesDone, objectives.length);
      // Bottom bar names the annual progress plainly: market orders done,
      // then the next festival milestone. The 28-order year objective lives
      // in the objectives panel, not competing here.
      const goalText = rating >= 3
        ? `Market orders ${orders} · ★★★ Top rating`
        : `Market orders ${orders} · ${nextStar}`;
      setText(hud.goal, goalText);

      setHidden(hud.tooltip, hover < 0 || !active);
      if (hover >= 0 && active) {
        // Anchor the tooltip to the hovered bed. Top-row beds get the tooltip
        // BELOW the bed so it never covers the garden subtitle (y≈111).
        const bedPos = bedCenter(hover);
        const topRow = Math.floor(hover / 4) === 0;
        hud.tooltip.style.left = `${Math.min(bedPos.x - 110, 1280 - 330)}px`;
        hud.tooltip.style.top = `${topRow ? bedPos.y + 55 : Math.max(70, bedPos.y - 130)}px`;
        const bed = s.beds?.[hover];
        if (bed?.cropId) {
          const crop = getCrop(bed.cropId);
          const days = Math.max(0, Math.ceil((1 - progressOf(bed, crop)) * growthDays(crop)));
          const pace = number(bed.water) >= 40 ? "full speed" : number(bed.water) >= 15 ? "half speed" : "slow growth";
          // The hovered plant gets its own dated forecast, distinct from the
          // subtitle's new-planting forecast.
          const ripeDay = days === 0 ? "Ready!" : `~${days}d left · ripe Day ${number(s.day) + 1 + days}`;
          setText(hud.tooltip, `${crop.name} · ${STAGES[clamp(number(bed.stage), 0, 5)]} · Water ${Math.round(number(bed.water))}% · Soil ${Math.round(number(bed.soil))}% · ${ripeDay} · ${pace}`);
        } else {
          setText(hud.tooltip, `Bed ${hover + 1} · ${bed?.tilled ? "Tilled — ready to plant" : "Use the hoe first"} · Water ${Math.round(number(bed?.water))}% · Soil ${Math.round(number(bed?.soil))}%`);
        }
      }

      setHidden(hud.title.layer, screen !== "title");
      setHidden(hud.dayEnd.layer, screen !== "dayEnd");
      setHidden(hud.yearEnd.layer, screen !== "yearEnd");
      setHidden(hud.help.layer, screen !== "help");
      setHidden(hud.paused.layer, screen !== "play" || !s.paused);
      if (screen === "dayEnd") {
        const summary = s.daySummary || s.summary || {};
        const earned = number(summary.coinsEarned ?? summary.coins, number(s.coins) - number(baseline?.coins));
        const harvested = number(summary.harvested, Math.max(0, harvestedCount(s) - number(baseline?.harvested)));
        const done = (s.orders || []).filter(order => order.done).length;
        setText(hud.dayEnd.description, `Day ${clamp(number(s.day) + 1, 1, 28)} · ${label}`);
        setText(hud.summaryCoins, `${earned >= 0 ? "+" : "−"}${money(Math.abs(earned))} 🪙 net coins`);
        setText(hud.summaryOrders, `${done}/${(s.orders || []).length} daily orders complete`);
        setText(hud.summaryRipe, `${(s.beds || []).filter(b => b.cropId && number(b.stage) >= 5).length} ripe beds`);
        setText(hud.summaryHarvest, `${harvested} crops harvested`);
      }
      if (screen === "yearEnd") {
        const missed = objectives.find(o => !o.done);
        const missedText = missed ? ` Missed: ${missed.label}.` : "";
        // The report names the result and the miss; the threshold paragraph
        // moved to Help. The requirements line says exactly what the third
        // star still needs.
        setText(hud.yearEnd.description, `28 mornings, one growing garden. ${orders} market orders completed.${missedText}`);
        setText(hud.festivalRating, `${"★".repeat(rating)}${"☆".repeat(3 - rating)}`);
        setText(hud.reportRequirements, rating >= 3
          ? "Top rating ★★★ — 35+ orders · every objective complete"
          : `Third star: ${orders}/35 orders · Objectives ${objectivesDone}/${objectives.length} — needs 35 orders + every objective`);
        setText(hud.reportCoins, `${money(s.coins)} 🪙 saved`);
        setText(hud.reportStars, `${money(s.stars)} market ✦ earned`);
        setText(hud.reportHarvest, `${harvestedCount(s)} crops harvested`);
        setText(hud.reportObjectives, `${objectives.filter(o => o.done).length}/${objectives.length} objectives`);
      }
    }

  function update(nextState, hover, screen) {
    current = nextState;
    const s = nextState;
    if (screen === "help" && previousScreen !== "help" && previousScreen) helpReturn = previousScreen;
    if (!baseline || (screen === "play" && baseline.day !== s.day)) {
      baseline = { day: s.day, coins: number(s.coins), harvested: harvestedCount(s) };
    }
    updateHud(s, hover, screen);
    previousScreen = screen;
  }

  return { root: hud.root, update };
}
