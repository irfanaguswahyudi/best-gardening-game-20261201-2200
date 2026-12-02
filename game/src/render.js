import { WIDTH, HEIGHT, GARDEN, clamp, number, money, titleCase, countOf, TOOL_LIST, toolKind, currentSeason, getCrop, growthDays, seedPrice, harvestPrice, progressOf, ripeDayFor } from "./garden-utils.js";
import { seasonForDay } from "./config.js";
import { marketPrice } from "./orders.js";
import { mulberry32 } from "./random.js";
import { createEffects } from "./effects.js";
import { GRID, bedIndexAt } from "./layout.js";
import { rounded, ellipse, line, leaf, flower, droplet, heart, drawCrop, drawCan, drawBee, drawBug } from "./plants.js";
import { createHud } from "./hud.js";

export { drawCrop } from "./plants.js";

export function createRenderer(canvas, state, callbacks = {}) {
  const ctx = canvas.getContext("2d");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const host = canvas.parentElement;
  const rng = mulberry32(0x454d4255);
  const effects = createEffects();
  const flashes = Array(16).fill(0);
  const dirt = Array.from({ length: 16 }, () =>
    Array.from({ length: 15 }, () => ({ x: rng() * 132 + 8, y: rng() * 73 + 24, r: rng() * 1.4 + 0.6 })));
  const flyers = Array.from({ length: 10 }, () => ({
    phase: rng() * Math.PI * 2, speed: 0.45 + rng() * 0.5,
    x: 350 + rng() * 580, y: 190 + rng() * 330
  }));
  // Morning dew: fixed glint spots on the lawn so the "Embun Pagi" identity
  // survives contact-sheet reduction (bottom strip + left lawn margin).
  const dewSpots = Array.from({ length: 22 }, (_, i) => i < 16
    ? { x: 262 + rng() * 756, y: 646 + rng() * 26 }
    : { x: 256 + rng() * 48, y: 200 + rng() * 420 });
  let current = state;
  let mouse = { x: 640, y: 648, inside: false, down: false };
  let previousTime = null;
  let time = 0;
  let dropClock = 0;
  let trailClock = 0;
  let destroyed = false;

  const hud = createHud(host, state, callbacks);
  function setMouse(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    mouse.x = x;
    mouse.y = y;
    mouse.inside = x >= GARDEN.x && x <= GARDEN.x + GARDEN.w &&
      y >= GARDEN.y && y < GARDEN.y + GARDEN.h;
  }

  function pointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    setMouse((event.clientX - rect.left) * WIDTH / rect.width,
      (event.clientY - rect.top) * HEIGHT / rect.height);
  }
  function pointerLeave() { mouse.inside = false; mouse.down = false; }
  function pointerDown(event) {
    pointerMove(event);
    mouse.down = event.button === 0 && !current.paused && (current.screen || "play") === "play";
  }
  function pointerUp() { mouse.down = false; }
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerleave", pointerLeave);
  canvas.addEventListener("pointerdown", pointerDown);
  window.addEventListener("pointerup", pointerUp);
  window.addEventListener("blur", pointerLeave);

  function drawSky(s) {
    const season = currentSeason(s);
    const weather = String(s.weather?.type || "sunny").toLowerCase();
    const wet = /rain|storm/.test(weather);
    const skies = [["#9ccdc8", "#e7e5bd"], ["#82c5d5", "#f5e5b1"],
      ["#b7bcc6", "#ebcfad"], ["#a8c1d0", "#e2e8df"]];
    const gradient = ctx.createLinearGradient(0, 64, 0, 290);
    gradient.addColorStop(0, wet ? "#839ca8" : skies[season][0]);
    gradient.addColorStop(1, wet ? "#c0cbc3" : skies[season][1]);
    ctx.fillStyle = gradient;
    ctx.fillRect(250, 64, 780, 616);
    if (!/storm|rain|snow/.test(weather)) {
      ellipse(ctx, 928, 112, 28, 28, "#fff1ad");
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5 + time * 0.04;
        line(ctx, [[928 + Math.cos(a) * 35, 112 + Math.sin(a) * 35],
          [928 + Math.cos(a) * 42, 112 + Math.sin(a) * 42]], "#fff1ad99", 2);
      }
    }
    for (let i = 0; i < (wet ? 7 : 4); i++) {
      const x = 270 + ((i * 197 + time * (wet ? 11 : 4)) % 840);
      const y = 102 + i % 3 * 22;
      const color = wet ? "#afbec1" : "#f8f1ddbb";
      ellipse(ctx, x, y, 37, 11, color);
      ellipse(ctx, x - 17, y - 5, 21, 15, color);
      ellipse(ctx, x + 12, y - 9, 25, 18, color);
    }
    ctx.beginPath();
    ctx.moveTo(250, 214);
    ctx.bezierCurveTo(390, 144, 484, 220, 620, 186);
    ctx.bezierCurveTo(792, 147, 897, 204, 1030, 172);
    ctx.lineTo(1030, 680);
    ctx.lineTo(250, 680);
    ctx.fillStyle = ["#90aa73", "#97ad71", "#b19b6b", "#b5c1ab"][season];
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(250, 254);
    ctx.quadraticCurveTo(615, 190, 1030, 237);
    ctx.lineTo(1030, 680);
    ctx.lineTo(250, 680);
    ctx.fillStyle = ["#adc18a", "#b5be80", "#c7ac7c", "#c8d0b6"][season];
    ctx.fill();
    for (const spot of dewSpots) ellipse(ctx, spot.x, spot.y, 2.2, 1.6, "#ffffffcc");
    for (let i = 0; i < 23; i++) {
      const x = 263 + i * 34;
      line(ctx, [[x, 156], [x, 183]], "#d9c8a0", 4);
    }
    line(ctx, [[250, 166], [1030, 166]], "#e6d6ae", 4);
    if (wet || /snow/.test(weather)) {
      for (let i = 0; i < 75; i++) {
        const x = 252 + ((i * 113.7 - time * 70) % 778 + 778) % 778;
        const y = 65 + ((i * 61.3 + time * (wet ? 430 : 48)) % 613);
        if (wet) line(ctx, [[x, y], [x - 4, y + 12]], "#c9e6ef99", 1.2);
        else ellipse(ctx, x, y, 1.7, 1.7, "#fff9e5cc");
      }
    }
    ctx.fillStyle = "#304d42";
    ctx.font = "700 13px system-ui, sans-serif";
    ctx.fillText("YOUR GARDEN", 272, 91);
    ctx.font = "11px system-ui, sans-serif";
    const tool = TOOL_LIST.find(t => t.id === s.selectedTool);
    const seed = getCrop(s.selectedSeed);
    // Decision-first subtitle: tool + crop + grow time + the ACTUAL sale
    // price (marketPrice, seasonal) + a conditional forecast. Seed cost
    // lives on the seed-shop buy button, not here. A forecast that crosses
    // a season boundary says so — growth slows out of season.
    const ripe = seed ? ripeDayFor(seed, s.day) : 0;
    const inSeason = seed ? seed.season === seasonForDay(s.day).id : true;
    const ripeSeasonId = seed && ripe !== null ? seasonForDay(ripe - 1).id : seasonForDay(s.day).id;
    // A forecast that crosses a season boundary states the consequence in
    // one short clause: the new season, slower growth, and the sale price
    // there (pumpkin: 27 in autumn, 9 in winter). The subtitle forecast is
    // for a NEW planting; the bed tooltip carries the hovered plant's own
    // dated forecast. A planting that cannot mature before year-end says
    // so instead of a fake date.
    const crosses = seed && ripe !== null && ripeSeasonId !== seasonForDay(s.day).id
      ? ` · → ${titleCase(ripeSeasonId)} · slows · sells ${money(marketPrice(seed.id, ripeSeasonId))} 🪙 each`
      : "";
    // No planting advice once the year is complete — the festival report is
    // the story then, not the next planting.
    const forecast = seed && s.dayPhase !== "complete"
      ? (ripe === null ? " · cannot mature before year-end" : ` · new planting → est. Day ${ripe} (daily watering)${crosses}`)
      : "";
    const seedInfo = seed
      ? ` · ${seed.name} — ${number(seed.growDays ?? growthDays(seed))}d to grow · sells ${money(harvestPrice(seed, s))} 🪙 each ${inSeason ? "in season" : "out of season"}${forecast}`
      : "";
    ctx.fillText(`${tool?.name || titleCase(s.selectedTool || "Choose a tool")}${seedInfo}`, 272, 111, 760);
  }

  function drawBed(bed, index, hover) {
    const x = GRID.x + index % 4 * (GRID.w + GRID.gx);
    const y = GRID.y + Math.floor(index / 4) * (GRID.h + GRID.gy);
    const crop = getCrop(bed.cropId);
    rounded(ctx, x, y + 5, GRID.w, GRID.h, 11);
    ctx.fillStyle = "#6c503a";
    ctx.fill();
    rounded(ctx, x, y, GRID.w, GRID.h, 11);
    ctx.fillStyle = bed.tilled ? "#896247" : "#8e8251";
    ctx.fill();
    if (bed.tilled) {
      for (let row = 0; row < 4; row++) {
        line(ctx, [[x + 9, y + 31 + row * 17], [x + GRID.w - 9, y + 31 + row * 17]], "#775139", 3);
      }
    }
    rounded(ctx, x + 2, y + 2, GRID.w - 4, GRID.h - 4, 9);
    ctx.fillStyle = `rgba(68, 127, 149, ${clamp(number(bed.water), 0, 100) / 100 * 0.25})`;
    ctx.fill();
    dirt[index].forEach(dot => ellipse(ctx, x + dot.x, y + dot.y, dot.r, dot.r * 0.6, "#b18a60"));
    if (crop) drawCrop(ctx, x + 74, y + 57, 61, crop, bed.stage);
    // Harvest payoff: the last harvest's "+N crop" pill floats over its bed
    // until the next harvest, so the reward moment stays on screen.
    const last = current.lastHarvest;
    if (last && last.bedIndex === index) {
      const harvestedCrop = getCrop(last.cropId);
      const label = `+${number(last.qty)} ${harvestedCrop ? harvestedCrop.name : "Harvest"}`;
      ctx.font = "bold 11px system-ui, sans-serif";
      const labelWidth = ctx.measureText(label).width;
      const pillX = x + (GRID.w - labelWidth - 18) / 2;
      const pillY = y - 4;
      rounded(ctx, pillX, pillY - 11, labelWidth + 18, 16, 8);
      ctx.fillStyle = "#f6d576";
      ctx.fill();
      ctx.strokeStyle = "#7a5a1e";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#4a3410";
      ctx.fillText(label, pillX + 9, pillY + 1);
    }
    else if (!bed.tilled) {
      for (let i = 0; i < 4; i++) {
        const sx = x + 25 + i * 31;
        line(ctx, [[sx, y + 71], [sx - 3, y + 62], [sx, y + 66], [sx + 5, y + 59]], "#70864d", 2);
      }
    }
    ctx.fillStyle = "#fff0d4";
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.fillText(crop?.name || (bed.tilled ? "Ready to plant" : "Hoe first"), x + 9, y + 16, 110);
    ctx.font = "9px system-ui, sans-serif";
    ctx.fillStyle = "#e0cdb0";
    ctx.fillText(String(index + 1).padStart(2, "0"), x + 127, y + 15);
    rounded(ctx, x + 9, y + 91, 66, 5, 2);
    ctx.fillStyle = "#503e32";
    ctx.fill();
    if (number(bed.water) > 0) {
      rounded(ctx, x + 9, y + 91, Math.max(1, clamp(number(bed.water), 0, 100) * 0.66), 5, 2);
      ctx.fillStyle = number(bed.water) < 35 ? "#d6a768" : "#84bdc5";
      ctx.fill();
    }
    ctx.fillStyle = "#e4ceb0";
    ctx.fillText(`S ${Math.round(number(bed.soil))}%`, x + 82, y + 96);
    if (crop) {
      const progress = progressOf(bed, crop);
      ctx.beginPath();
      ctx.arc(x + 132, y + 84, 9, 0, Math.PI * 2);
      ctx.strokeStyle = "#523e32";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + 132, y + 84, 9, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
      ctx.strokeStyle = number(bed.stage) >= 5 ? "#f6d576" : "#b5c77e";
      ctx.stroke();
      ctx.fillStyle = "#ffedc5";
      ctx.textAlign = "center";
      ctx.font = "9px system-ui, sans-serif";
      ctx.fillText(number(bed.stage) >= 5 ? "✓" : String(clamp(number(bed.stage), 0, 5)), x + 132, y + 87);
      ctx.textAlign = "left";
      if (number(bed.water) < 35 && number(bed.stage) < 5) droplet(ctx, x + 111, y + 31, 5);
      if (bed.pest) drawBug(ctx, x + 131, y + 35);
      if (bed.beeBonus) drawBee(ctx, x + 18, y + 35, 0.7, time);
    }
    if (hover === index || flashes[index] > 0) {
      rounded(ctx, x - 2, y - 2, GRID.w + 4, GRID.h + 4, 12);
      ctx.strokeStyle = hover === index ? "#fff0ad" : `rgba(255, 226, 138, ${flashes[index] / 0.45})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  function drawScarecrow(x, y, flip) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flip ? -1 : 1, 1);
    ellipse(ctx, 0, 40, 18, 5, "#52613b33");
    line(ctx, [[0, -7], [0, 40]], "#8b6845", 5);
    line(ctx, [[-20, 0], [21, -3]], "#9b7750", 5);
    ctx.beginPath();
    ctx.moveTo(-12, -7);
    ctx.lineTo(12, -7);
    ctx.lineTo(17, 19);
    ctx.lineTo(-14, 17);
    ctx.closePath();
    ctx.fillStyle = "#7a9d8b";
    ctx.fill();
    ellipse(ctx, 0, -18, 11, 12, "#dcb988");
    ellipse(ctx, 0, -29, 18, 4, "#987e4c");
    rounded(ctx, -9, -40, 18, 12, 4);
    ctx.fillStyle = "#b0965d";
    ctx.fill();
    ellipse(ctx, -4, -20, 1.2, 1.6, "#554738");
    ellipse(ctx, 4, -20, 1.2, 1.6, "#554738");
    line(ctx, [[-3, -13], [0, -11], [4, -13]], "#87634a", 1);
    ctx.restore();
  }

  function drawWildlife(s, trail) {
    const bees = Math.min(flyers.length, 2 + countOf(s.bees));
    for (let i = 0; i < bees; i++) {
      const bee = flyers[i];
      const x = clamp(bee.x + Math.sin(time * bee.speed + bee.phase) * 72, 270, 1010);
      const y = bee.y + Math.sin(time * 1.2 + bee.phase) * 20;
      if (trail) effects.spawnBeeTrail(x - 7, y + 2);
      drawBee(ctx, x, y, 0.75, time + bee.phase);
    }
    for (let i = 0; i < 3; i++) {
      const x = 335 + i * 228 + Math.sin(time * 0.7 + i * 2) * 30;
      const y = 139 + Math.sin(time + i) * 15;
      const wing = 3 + Math.abs(Math.sin(time * 9 + i)) * 5;
      const color = ["#f1d49e", "#d4b3ca", "#f0ae84"][i];
      ellipse(ctx, x - 4, y, wing, 5, color, -0.5);
      ellipse(ctx, x + 4, y, wing, 5, color, 0.5);
      line(ctx, [[x, y - 4], [x, y + 5]], "#6c7050", 1.5);
    }
  }

  function render(nextState = current) {
    if (destroyed) return;
    current = nextState;
    const now = performance.now();
    const rawDt = previousTime === null ? 0 : clamp((now - previousTime) / 1000, 0, 0.05);
    previousTime = now;
    const dt = current.paused ? 0 : rawDt;
    const screen = current.screen || "play";
    time += dt;
    const active = screen === "play" && !current.paused;
    const hover = mouse.inside && active ? bedIndexAt(mouse.x, mouse.y) : -1;
    for (let i = 0; i < flashes.length; i++) flashes[i] = Math.max(0, flashes[i] - dt);
    const selected = TOOL_LIST.find(tool => tool.id === current.selectedTool) || current.selectedTool;
    const watering = active && toolKind(selected) === "can" && mouse.inside;
    const canX = clamp(mouse.x + 27, 278, 1000);
    const canY = clamp(mouse.y + 25, 108, 654);
    const tilt = watering ? (mouse.down ? -0.65 : -0.35) : 0.1;
    if (watering) {
      dropClock += dt;
      if (dropClock >= 0.045) {
        const spoutX = canX + (-47 * Math.cos(tilt) + 20 * Math.sin(tilt)) * 0.73;
        const spoutY = canY + (-47 * Math.sin(tilt) - 20 * Math.cos(tilt)) * 0.73;
        effects.spawnDroplets(spoutX, spoutY, mouse.down ? 4 : 2);
        dropClock %= 0.045;
      }
    } else dropClock = 0;
    trailClock += dt;
    const trail = trailClock >= 0.17;
    if (trail) trailClock %= 0.17;
    effects.update(dt);

    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = "#233d36";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = "#29483d";
    ctx.fillRect(0, 64, 250, 616);
    ctx.fillRect(1030, 64, 250, 616);
    ctx.save();
    ctx.beginPath();
    ctx.rect(GARDEN.x, GARDEN.y, GARDEN.w, GARDEN.h);
    ctx.clip();
    drawSky(current);
    const beds = current.beds || [];
    for (let i = 0; i < 16; i++) drawBed(beds[i] || {}, i, hover);
    const scarecrows = Math.min(4, countOf(current.scarecrows));
    for (let i = 0; i < scarecrows; i++) {
      drawScarecrow(i % 2 ? 1000 : 282, 326 + Math.floor(i / 2) * 204, i % 2 === 1);
    }
    drawWildlife(current, trail);
    effects.draw(ctx);
    drawCan(ctx, canX, canY, 0.73, tilt, watering && mouse.down);
    ctx.restore();
    ctx.fillStyle = "#1e352f";
    ctx.fillRect(0, 680, WIDTH, 40);
    hud.update(current, hover, screen);
  }

  function flashBed(index) {
    if (!Number.isInteger(index) || index < 0 || index >= 16) return;
    flashes[index] = 0.45;
    const x = GRID.x + index % 4 * (GRID.w + GRID.gx) + GRID.w / 2;
    const y = GRID.y + Math.floor(index / 4) * (GRID.h + GRID.gy) + GRID.h / 2;
    effects.burst(x, y, "#ffe39b", 14);
  }

  function resize() {
    if (canvas.width !== WIDTH) canvas.width = WIDTH;
    if (canvas.height !== HEIGHT) canvas.height = HEIGHT;
  }

  function destroy() {
    destroyed = true;
    canvas.removeEventListener("pointermove", pointerMove);
    canvas.removeEventListener("pointerleave", pointerLeave);
    canvas.removeEventListener("pointerdown", pointerDown);
    window.removeEventListener("pointerup", pointerUp);
    window.removeEventListener("blur", pointerLeave);
    hud.root.remove();
  }

  return { render, drawCrop, setMouse, flashBed, resize, destroy };
}
