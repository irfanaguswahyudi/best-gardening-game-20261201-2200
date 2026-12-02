const ROOTS = {
  spring: 60,
  summer: 62,
  autumn: 57,
  winter: 53
};

const PENTATONIC = [0, 2, 4, 7, 9];

export function createAudio() {
  let context = null;
  let muted = false;
  let musicTimer = null;
  let musicWanted = false;
  let musicSeason = 'spring';
  let musicStep = 0;
  let nextNoteTime = 0;
  let gestureBound = false;

  const host = typeof window !== 'undefined' ? window : globalThis;

  function getContext() {
    try {
      if (context) {
        return context;
      }

      const AudioContextClass = host.AudioContext || host.webkitAudioContext;
      if (!AudioContextClass) {
        return null;
      }

      context = new AudioContextClass();
      return context;
    } catch {
      return null;
    }
  }

  function resumeContext() {
    try {
      const ctx = getContext();
      if (!ctx) {
        return;
      }

      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        const promise = ctx.resume();
        if (promise && typeof promise.catch === 'function') {
          promise.catch(() => {});
        }
      }
    } catch {
      // Audio is optional.
    }
  }

  function ensureGestureHandler() {
    if (gestureBound || typeof window === 'undefined') {
      return;
    }

    gestureBound = true;
    const resumeOnGesture = () => {
      resumeContext();
      if (musicWanted) {
        scheduleMusic();
      }
    };

    window.addEventListener('pointerdown', resumeOnGesture, {
      passive: true
    });
    window.addEventListener('keydown', resumeOnGesture, {
      passive: true
    });
    window.addEventListener('touchstart', resumeOnGesture, {
      passive: true
    });
  }

  function scheduleTone(
    frequency,
    duration = 0.16,
    type = 'sine',
    volume = 0.05,
    startTime = null
  ) {
    try {
      if (muted) {
        return;
      }

      const ctx = getContext();
      if (!ctx) {
        return;
      }

      const now = startTime === null ? ctx.currentTime : startTime;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();

      oscillator.type = type;
      oscillator.frequency.setValueAtTime(Math.max(20, frequency), now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(
        Math.max(0.0002, volume),
        now + 0.015
      );
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + Math.max(0.03, duration)
      );

      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(now);
      oscillator.stop(now + Math.max(0.04, duration) + 0.025);
    } catch {
      // Individual sound effects are best-effort.
    }
  }

  function scheduleNoise(duration = 0.35, volume = 0.035) {
    try {
      if (muted) {
        return;
      }

      const ctx = getContext();
      if (!ctx) {
        return;
      }

      const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      for (let i = 0; i < length; i += 1) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      }

      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const now = ctx.currentTime;

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, now);
      filter.frequency.exponentialRampToValueAtTime(240, now + duration);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      source.buffer = buffer;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start(now);
      source.stop(now + duration + 0.02);
    } catch {
      // Noise synthesis is optional.
    }
  }

  function playSfx(name) {
    try {
      ensureGestureHandler();
      resumeContext();

      if (muted) {
        return;
      }

      switch (name) {
        case 'plant':
          scheduleTone(125, 0.13, 'triangle', 0.055);
          scheduleTone(285, 0.16, 'sine', 0.035, (getContext()?.currentTime || 0) + 0.06);
          break;

        case 'water':
          scheduleNoise(0.38, 0.032);
          scheduleTone(280, 0.24, 'sine', 0.018);
          break;

        case 'harvest': {
          const ctx = getContext();
          const start = ctx ? ctx.currentTime : null;
          scheduleTone(261.63, 0.18, 'sine', 0.045, start);
          scheduleTone(329.63, 0.18, 'sine', 0.042, start === null ? null : start + 0.09);
          scheduleTone(392, 0.28, 'sine', 0.05, start === null ? null : start + 0.18);
          break;
        }

        case 'coin': {
          const ctx = getContext();
          const start = ctx ? ctx.currentTime : null;
          scheduleTone(880, 0.13, 'sine', 0.045, start);
          scheduleTone(1320, 0.18, 'sine', 0.04, start === null ? null : start + 0.1);
          break;
        }

        case 'error':
          scheduleTone(92, 0.24, 'sawtooth', 0.035);
          scheduleTone(78, 0.28, 'square', 0.025);
          break;

        case 'click':
          scheduleTone(540, 0.055, 'square', 0.022);
          break;

        case 'dayEnd': {
          const ctx = getContext();
          const start = ctx ? ctx.currentTime : null;
          scheduleTone(261.63, 0.38, 'sine', 0.028, start);
          scheduleTone(329.63, 0.38, 'sine', 0.025, start === null ? null : start + 0.04);
          scheduleTone(392, 0.48, 'sine', 0.026, start === null ? null : start + 0.08);
          break;
        }

        case 'bee':
          scheduleTone(145, 0.16, 'sawtooth', 0.018);
          scheduleTone(178, 0.12, 'sawtooth', 0.015);
          break;

        default:
          scheduleTone(400, 0.06, 'sine', 0.018);
          break;
      }
    } catch {
      // A failed sound must not affect gameplay.
    }
  }

  function scheduleMusicNote(time, step) {
    try {
      if (muted) {
        return;
      }

      const rootMidi = ROOTS[musicSeason] || ROOTS.spring;
      const degree = PENTATONIC[step % PENTATONIC.length];
      const octave = step % 7 === 0 ? 12 : 0;
      const frequency = 440 * Math.pow(2, (rootMidi + degree + octave - 69) / 12);
      const ctx = getContext();

      if (!ctx) {
        return;
      }

      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(frequency, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, time);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(0.018, time + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.55);

      oscillator.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(time);
      oscillator.stop(time + 0.62);
    } catch {
      // The scheduler can safely skip a note.
    }
  }

  function musicTick() {
    try {
      if (!musicWanted || muted) {
        return;
      }

      const ctx = getContext();
      if (!ctx) {
        return;
      }

      const lookAhead = 0.28;
      const interval = 60 / 58;

      while (nextNoteTime < ctx.currentTime + lookAhead) {
        scheduleMusicNote(nextNoteTime, musicStep);
        musicStep += 1;
        nextNoteTime += interval;
      }
    } catch {
      // Keep the timer alive even if a browser rejects an audio operation.
    }
  }

  function scheduleMusic() {
    try {
      if (!musicWanted) {
        return;
      }

      const ctx = getContext();
      if (!ctx) {
        return;
      }

      if (!nextNoteTime || nextNoteTime < ctx.currentTime) {
        nextNoteTime = ctx.currentTime + 0.05;
      }

      if (musicTimer === null) {
        musicTimer = setInterval(musicTick, 90);
      }

      musicTick();
    } catch {
      // Music is not required for the game.
    }
  }

  function startMusic(season = 'spring') {
    try {
      musicSeason = ROOTS[season] ? season : 'spring';
      musicWanted = true;
      ensureGestureHandler();
      resumeContext();
      scheduleMusic();
    } catch {
      // Audio autoplay restrictions are harmless.
    }
  }

  function stopMusic() {
    try {
      musicWanted = false;
      if (musicTimer !== null) {
        clearInterval(musicTimer);
        musicTimer = null;
      }
    } catch {
      musicTimer = null;
    }
  }

  function setMuted(value) {
    try {
      muted = Boolean(value);
      if (!muted && musicWanted) {
        ensureGestureHandler();
        resumeContext();
        scheduleMusic();
      }
    } catch {
      // Keep the last known mute value.
    }
  }

  const api = {
    playSfx,
    startMusic,
    stopMusic,
    setMuted
  };

  Object.defineProperty(api, 'muted', {
    enumerable: true,
    get() {
      return muted;
    },
    set(value) {
      setMuted(value);
    }
  });

  ensureGestureHandler();
  return api;
}
