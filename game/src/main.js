import {
  createWorld,
  advanceDay,
  plantSeed,
  waterBed,
  hoeBed,
  harvestBed,
  buySeed,
  sellAllHarvest,
  applyCompost,
  placeScarecrow,
  buyGreenhouse,
  buyIrrigation,
  buyBeehive,
  shovelBed,
  computeObjectives
} from './world.js';
import { fulfilOrder } from './orders.js';
import { seasonForDay } from './config.js';
import { createRenderer } from './render.js';
import { createEffects } from './effects.js';
import { createAudio } from './audio.js';
import { bindInput } from './input.js';
import { applyShot, runAutopilot, SHOTS } from './shots.js';

const DEFAULT_SEED = 20261201;
const TOOLS = [
  'hoe',
  'can',
  'seeds',
  'basket',
  'shovel',
  'compost',
  'scarecrow'
];

const params = new URLSearchParams(window.location.search);
const requestedSeed = Number(params.get('seed'));
const seed = Number.isFinite(requestedSeed) ? requestedSeed : DEFAULT_SEED;
const shotName = params.get('shot') || '';

if (params.get('autopilot') === '1') {
  const result = runAutopilot(seed);
  document.body.textContent = JSON.stringify(result);
} else {
  const canvas = document.getElementById('game');
  const state = createWorld(seed);
  state.seed = seed;

  if (shotName) {
    applyShot(state, shotName, createShotRng(seed));
  } else {
    state.screen = 'title';
  }

  const audio = createAudio();
  const effects = createEffects();
  let renderer = null;
  let dayEndTimer = null;

  function createShotRng(value) {
    let current = Math.abs(Number(value) || DEFAULT_SEED) >>> 0;
    return () => {
      current = (current * 1664525 + 1013904223) >>> 0;
      return current / 4294967296;
    };
  }

  function replaceState(fresh) {
    for (const key of Object.keys(state)) {
      delete state[key];
    }
    Object.assign(state, fresh);
    state.seed = seed;
  }

  function syncObjectives() {
    try {
      const objectives = computeObjectives(state);
      if (objectives !== undefined) {
        state.objectives = objectives;
      }
    } catch {
      // Objective rendering is allowed to use the current state directly.
    }
  }

  function callWorld(fn, ...args) {
    try {
      const value = fn(state, ...args);
      return {
        ok: value !== false,
        value
      };
    } catch {
      return {
        ok: false,
        value: null
      };
    }
  }

  function triggerEffects(kind, index) {
    try {
      if (!effects) {
        return;
      }

      if (typeof effects.bed === 'function') {
        effects.bed(index, kind, state);
      } else if (typeof effects.burst === 'function') {
        effects.burst(index, kind);
      } else if (typeof effects.spawn === 'function') {
        effects.spawn(kind, index);
      } else if (typeof effects.emit === 'function') {
        effects.emit(kind, index);
      }
    } catch {
      // Effects are decorative.
    }
  }

  function flashBed(index) {
    try {
      if (renderer && typeof renderer.flashBed === 'function') {
        renderer.flashBed(index);
      }
    } catch {
      // Flashing is optional.
    }
  }

  function bedAction(index) {
    if (state.screen !== 'play' || state.paused) {
      return;
    }

    const tool = state.selectedTool || 'hoe';
    let result = { ok: false, value: null };
    let sound = 'error';
    let effect = tool;

    switch (tool) {
      case 'hoe':
        result = callWorld(hoeBed, index);
        sound = 'click';
        break;

      case 'can':
      case 'water':
        result = callWorld(waterBed, index);
        sound = 'water';
        effect = 'water';
        break;

      case 'seeds':
      case 'seed':
        result = callWorld(plantSeed, index, state.selectedSeed);
        sound = 'plant';
        effect = 'plant';
        break;

      case 'basket':
      case 'harvest':
        result = callWorld(harvestBed, index);
        sound = 'harvest';
        effect = 'harvest';
        break;

      case 'shovel':
        result = callWorld(shovelBed, index);
        sound = 'click';
        effect = 'shovel';
        break;

      case 'compost':
        result = callWorld(applyCompost, index);
        sound = 'click';
        effect = 'compost';
        break;

      case 'scarecrow':
        result = callWorld(placeScarecrow, index);
        sound = 'click';
        effect = 'scarecrow';
        break;

      default:
        result = { ok: false, value: null };
        break;
    }

    audio.playSfx(result.ok ? sound : 'error');
    if (result.ok) {
      // The harvest payoff stays visible: a gold "+N crop" pill floats over
      // the bed until the next harvest (the staged harvest shot uses it).
      if (effect === 'harvest' && result.qty > 0) {
        state.lastHarvest = { bedIndex: index, cropId: result.cropId, qty: result.qty };
      }
      triggerEffects(effect, index);
      flashBed(index);
      syncObjectives();
    }
  }

  function showDayEnd() {
    state.dayEndOverlay = true;
    state.overlay = 'dayEnd';
    state.screen = 'dayEnd';

    if (dayEndTimer !== null) {
      clearTimeout(dayEndTimer);
    }

    dayEndTimer = setTimeout(() => {
      if (state.screen === 'dayEnd') {
        state.dayEndOverlay = false;
        state.overlay = null;
        state.screen = 'play';
      }
    }, 1500);
  }

  function endDay() {
    if (state.screen !== 'play' || state.paused) {
      return;
    }

    const result = callWorld(advanceDay);
    if (!result.ok) {
      audio.playSfx('error');
      return;
    }

    syncObjectives();
    audio.playSfx('dayEnd');

    // advanceDay sets dayPhase 'complete' when day 27 (the 28th day) resolves.
    const isYearEnd = state.dayPhase === 'complete';

    if (isYearEnd) {
      state.yearEndOverlay = true;
      state.overlay = 'yearEnd';
      state.screen = 'yearEnd';
    } else {
      showDayEnd();
    }
  }

  function handleAction(action, payload) {
    // Renderer buttons use short names; keyboard/input uses long names.
    const alias = {
      tool: 'selectTool',
      seed: 'selectSeed',
      buy: 'buySeed',
      sell: 'sellAll',
      fulfil: 'fulfilOrder',
      end: 'endDay',
      next: 'nextDay',
    };
    action = alias[action] || action;
    switch (action) {
      case 'bed':
        bedAction(Number(payload));
        break;

      case 'endDay':
        endDay();
        break;

      case 'fulfilOrder': {
        const orderId = payload && typeof payload === 'object'
          ? payload.id ?? payload.orderId ?? payload
          : payload;
        const result = callWorld(fulfilOrder, orderId);
        audio.playSfx(result.ok ? 'coin' : 'error');
        syncObjectives();
        break;
      }

      case 'sellAll': {
        const result = callWorld(sellAllHarvest);
        audio.playSfx(result.ok ? 'coin' : 'error');
        syncObjectives();
        break;
      }

      case 'greenhouse': {
        const result = callWorld(buyGreenhouse);
        audio.playSfx(result.ok ? 'coin' : 'error');
        break;
      }

      case 'irrigation': {
        const result = callWorld(buyIrrigation);
        audio.playSfx(result.ok ? 'coin' : 'error');
        break;
      }

      case 'beehive': {
        const result = callWorld(buyBeehive);
        audio.playSfx(result.ok ? 'coin' : 'error');
        break;
      }

      case 'buySeed': {
        const selected = payload && typeof payload === 'object'
          ? payload.seed ?? payload.crop ?? payload.id
          : payload;
        const crop = selected || state.selectedSeed;
        const result = callWorld(buySeed, crop, 1);
        audio.playSfx(result.ok ? 'coin' : 'error');
        break;
      }

      case 'selectTool': {
        const tool = payload && typeof payload === 'object'
          ? payload.tool ?? payload.id
          : payload;
        if (TOOLS.includes(tool)) {
          state.selectedTool = tool;
          audio.playSfx('click');
        }
        break;
      }

      case 'selectSeed': {
        const seedName = payload && typeof payload === 'object'
          ? payload.seed ?? payload.crop ?? payload.id
          : payload;
        if (seedName) {
          state.selectedSeed = seedName;
          audio.playSfx('click');
        }
        break;
      }

      case 'start':
        state.screen = 'play';
        state.overlay = null;
        audio.startMusic(seasonForDay(state.day).id);
        audio.playSfx('click');
        break;

      case 'nextDay':
        state.screen = 'play';
        state.overlay = null;
        state.dayEndOverlay = false;
        audio.playSfx('click');
        break;

      case 'closeHelp':
        state.screen = 'play';
        state.help = false;
        state.helpVisible = false;
        audio.playSfx('click');
        break;

      case 'resume':
        state.screen = 'play';
        state.overlay = null;
        state.dayEndOverlay = false;
        audio.playSfx('click');
        break;

      case 'pause':
        state.paused = !state.paused;
        audio.playSfx('click');
        break;

      case 'mute':
        state.muted = !Boolean(state.muted);
        audio.setMuted(state.muted);
        if (!state.muted) {
          audio.playSfx('click');
        }
        break;

      case 'help':
        state.help = !Boolean(state.help);
        state.helpVisible = state.help;
        audio.playSfx('click');
        break;

      case 'restart':
        replaceState(createWorld(seed));
        state.screen = 'title';
        state.overlay = null;
        state.paused = false;
        audio.stopMusic();
        audio.playSfx('click');
        break;

      default:
        break;
    }
  }

  const dispatcher = (action, payload) => handleAction(action, payload);
  dispatcher.onAction = dispatcher;
  dispatcher.dispatch = dispatcher;

  // render.js looks up callbacks by NAME (callbacks.selectTool, .endDay, ...),
  // so hand it a named object, not the bare dispatcher function.
  const rendererCallbacks = {};
  const callbackNames = {
    tool: ['onSelectTool', 'onToolSelect', 'onTool', 'selectTool'],
    seed: ['onSelectSeed', 'onSeedSelect', 'onSeed', 'selectSeed'],
    buy: ['onBuySeed', 'onBuy', 'buySeed'],
    sell: ['onSellAll', 'onSell', 'sellAllHarvest', 'sellAll'],
    fulfil: ['onFulfilOrder', 'onFulfillOrder', 'onFulfil', 'fulfilOrder'],
    start: ['onStart', 'onStartGame', 'startGame', 'start'],
    next: ['onNextDay', 'onContinue', 'nextDay', 'next'],
    restart: ['onPlayAgain', 'onRestart', 'playAgain', 'restart'],
    pause: ['onPause', 'onTogglePause', 'togglePause', 'pause'],
    mute: ['onMute', 'onToggleMute', 'toggleMute', 'mute'],
    help: ['onHelp', 'onToggleHelp', 'toggleHelp', 'help'],
    beehive: ['onBuyBeehive', 'onBeehive', 'buyBeehive', 'beehive'],
    closeHelp: ['onCloseHelp', 'closeHelp'],
    end: ['onEndDay', 'endDay', 'end'],
  };
  for (const [action, names] of Object.entries(callbackNames)) {
    for (const name of names) {
      rendererCallbacks[name] = (...args) => dispatcher(action, ...args);
    }
  }

  renderer = createRenderer(canvas, state, rendererCallbacks);
  bindInput(state, canvas, renderer, audio, dispatcher);
  // Deterministic staging: park the pointer over the staged bed so the held
  // tool is shown mid-action in screenshots (?shot= only).
  if (shotName && state.shotMouse && renderer && typeof renderer.setMouse === 'function') {
    renderer.setMouse(state.shotMouse.x, state.shotMouse.y);
  }

  audio.setMuted(Boolean(state.muted));

  window.__game = { state };

  let lastTime = performance.now();

  function frame(now) {
    const delta = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    try {
      if (effects && typeof effects.update === 'function') {
        effects.update(delta, state);
      }
    } catch {
      // Continue rendering if an effect expires unexpectedly.
    }

    try {
      if (renderer && typeof renderer.render === 'function') {
        renderer.render(state);
      }
    } catch {
      // Keep the game loop alive without logging noisy errors.
    }

    window.requestAnimationFrame(frame);
  }

  window.requestAnimationFrame(frame);

  if (shotName && SHOTS.includes(shotName)) {
    audio.startMusic(seasonForDay(state.day).id);
  }
}
