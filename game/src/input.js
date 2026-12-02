import { GRID, bedIndexAt } from './layout.js';

// Bed geometry lives in layout.js; input.js only reads it, so a canvas click
// always lands on the drawn bed.
export function bedAt(x, y) {
  return bedIndexAt(x, y);
}

function canvasPoint(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  const width = rect.width || canvas.width || 1;
  const height = rect.height || canvas.height || 1;

  return {
    x: (event.clientX - rect.left) * ((canvas.width || width) / width),
    y: (event.clientY - rect.top) * ((canvas.height || height) / height)
  };
}

function setMouse(renderer, point) {
  if (!renderer || typeof renderer.setMouse !== 'function') {
    return;
  }

  try {
    if (renderer.setMouse.length >= 2) {
      renderer.setMouse(point.x, point.y);
    } else {
      renderer.setMouse(point);
    }
  } catch {
    try {
      renderer.setMouse(point);
    } catch {
      // The renderer is allowed to ignore pointer state.
    }
  }
}

function isEditableTarget(target) {
  if (!target || typeof target.matches !== 'function') {
    return false;
  }

  return target.matches(
    'input, textarea, select, button, [contenteditable="true"]'
  );
}

export function bindInput(state, canvas, renderer, audio, onAction) {
  if (!canvas || typeof onAction !== 'function') {
    return () => {};
  }

  const dispatch = (action, payload) => {
    try {
      onAction(action, payload);
    } catch {
      // Input should never take down the animation loop.
    }
  };

  const onClick = (event) => {
    const point = canvasPoint(event, canvas);
    const index = bedAt(point.x, point.y);

    if (index >= 0 && state.screen === 'play' && !state.paused) {
      dispatch('bed', index);
    }
  };

  const onMove = (event) => {
    setMouse(renderer, canvasPoint(event, canvas));
  };

  const onLeave = () => {
    if (!renderer || typeof renderer.setMouse !== 'function') {
      return;
    }

    try {
      renderer.setMouse(null);
    } catch {
      try {
        renderer.setMouse(-1, -1);
      } catch {
        // Pointer state is optional.
      }
    }
  };

  const onKeyDown = (event) => {
    const key = String(event.key || '').toLowerCase();
    const isArrow = key === 'arrowup' ||
      key === 'arrowdown' ||
      key === 'arrowleft' ||
      key === 'arrowright';
    const isSpace = key === ' ' || key === 'spacebar';

    if (isSpace || isArrow) {
      event.preventDefault();
    }

    if (isEditableTarget(event.target)) {
      return;
    }

    if (/^[1-7]$/.test(key)) {
      const tools = [
        'hoe',
        'can',
        'seeds',
        'basket',
        'shovel',
        'compost',
        'scarecrow'
      ];
      dispatch('selectTool', tools[Number(key) - 1]);
      return;
    }

    if (isSpace) {
      dispatch('endDay');
      return;
    }

    if (key === 'h') {
      dispatch('help');
      return;
    }

    if (key === 'p') {
      dispatch('pause');
      return;
    }

    if (key === 'm') {
      dispatch('mute');
      return;
    }

    if (key === 'enter') {
      if (state.screen === 'title') {
        dispatch('start');
      } else if (state.screen === 'dayEnd') {
        dispatch('resume');
      }
      return;
    }

    if (key === 's') {
      dispatch('sellAll');
      return;
    }

    if (key === 'b') {
      dispatch('buySeed', state.selectedSeed);
    }
  };

  canvas.addEventListener('click', onClick);
  canvas.addEventListener('mousemove', onMove);
  canvas.addEventListener('mouseleave', onLeave);
  window.addEventListener('keydown', onKeyDown);

  return () => {
    canvas.removeEventListener('click', onClick);
    canvas.removeEventListener('mousemove', onMove);
    canvas.removeEventListener('mouseleave', onLeave);
    window.removeEventListener('keydown', onKeyDown);
  };
}
