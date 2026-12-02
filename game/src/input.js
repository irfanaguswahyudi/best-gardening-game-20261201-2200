// input.js — mouse + keyboard for Embun Pagi.
//
// This module wires the canvas and the window to the game's action
// dispatcher. It owns no game state of its own: it reads the UI state
// object (which screen is showing, whether the game is paused, which seed
// is selected) and reports every gesture as an (action, arg) pair to
// dispatch(). The dispatcher — not this file — decides what an action does.
//
// Bed clicks resolve through the shared bed grid in layout.js, so the
// clickable area and the drawn beds can never drift apart. A click that
// lands outside every bed is dropped silently, before anything else is
// even read, so stray clicks cost nothing.
//
// Coordinates come from the pointer's client position minus the canvas
// rectangle, for clicks and hover alike — the same subtraction the canvas
// itself uses to place what it draws, so a click always lands where the
// player sees it land.
//
// Keys:
//   1..7   select the tool in that toolbar slot
//   Space  end the day (from any screen)
//   H      help,  P pause,  M mute,  S sell all,  B buy the selected seed
//   Enter  start from the title screen
//   Arrows scroll nothing: the page is a fixed canvas, so their default
//     is prevented, exactly like Space.

import { bedIndexAt } from './layout.js';
import { TOOL_LIST } from './garden-utils.js';

// Number keys follow the toolbar order: the Nth slot is the Nth tool.
const KEY_TOOLS = {};
for (const tool of TOOL_LIST) {
  KEY_TOOLS[tool.key] = tool.id;
}

// Which bed (0..15) a canvas point falls on, or -1 outside the garden.
export function bedAt(x, y) {
  return bedIndexAt(x, y);
}

// ui        the live UI state object ({ screen, paused, selectedSeed })
// canvas    the <canvas> the game renders into
// renderer  the object with setMouse(point | null) for the hover state
// _unused   reserved slot, kept for the caller's calling convention
// dispatch  (action, arg) => void, the game's action dispatcher
export function bindInput(ui, canvas, renderer, _unused, dispatch) {
  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function onClick(event) {
    const { x, y } = canvasPoint(event);
    const bed = bedAt(x, y);
    if (!(bed >= 0)) return;
    if (ui.screen !== 'play') return;
    if (ui.paused) return;
    dispatch('bed', bed);
  }

  function onMouseMove(event) {
    const { x, y } = canvasPoint(event);
    renderer.setMouse({ x, y });
  }

  function onMouseLeave() {
    renderer.setMouse(null);
  }

  function onKeyDown(event) {
    const key = event.key;
    if (key >= '1' && key <= '7') {
      dispatch('selectTool', KEY_TOOLS[key]);
      return;
    }
    const lower = typeof key === 'string' ? key.toLowerCase() : '';
    if (lower === ' ' || key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
      event.preventDefault();
      if (lower === ' ') dispatch('endDay');
      return;
    }
    if (lower === 'h') {
      dispatch('help');
      return;
    }
    if (lower === 'p') {
      dispatch('pause');
      return;
    }
    if (lower === 'm') {
      dispatch('mute');
      return;
    }
    if (lower === 's') {
      dispatch('sellAll');
      return;
    }
    if (lower === 'b') {
      dispatch('buySeed', ui.selectedSeed);
      return;
    }
    if (key === 'Enter' && ui.screen === 'title') {
      dispatch('start');
    }
    // Anything else (Escape, Tab, digits beyond the toolbar) is
    // deliberately ignored: the game has no binding for it.
  }

  canvas.addEventListener('click', onClick);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mouseleave', onMouseLeave);
  window.addEventListener('keydown', onKeyDown);

  // Detach everything again (called when the game is torn down).
  return () => {
    canvas.removeEventListener('click', onClick);
    canvas.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mouseleave', onMouseLeave);
    window.removeEventListener('keydown', onKeyDown);
  };
}
