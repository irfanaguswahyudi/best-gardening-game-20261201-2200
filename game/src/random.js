const UINT32_RANGE = 4294967296;
const MULBERRY_INCREMENT = 0x6d2b79f5;

export function hashSeed(str) {
  const text = String(str);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function normalizeSeed(seed) {
  if (typeof seed === "string") return hashSeed(seed);
  if (typeof seed === "number" && Number.isFinite(seed)) return seed >>> 0;
  return hashSeed(String(seed ?? 0));
}

function mix(state) {
  let value = state >>> 0;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return ((value ^ (value >>> 14)) >>> 0) / UINT32_RANGE;
}

export function mulberry32(seed = 0) {
  let state = normalizeSeed(seed);
  return function next() {
    state = (state + MULBERRY_INCREMENT) >>> 0;
    return mix(state);
  };
}

export function makeRng(seed = 0) {
  let state = normalizeSeed(seed);

  function next() {
    state = (state + MULBERRY_INCREMENT) >>> 0;
    return mix(state);
  }

  function int(min, max) {
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max < min) {
      throw new RangeError("RNG bounds must be safe integers with min <= max.");
    }
    const width = max - min + 1;
    if (width > UINT32_RANGE) {
      throw new RangeError("RNG integer ranges cannot exceed 2^32 values.");
    }
    return min + Math.floor(next() * width);
  }

  function pick(arr) {
    if (!Array.isArray(arr)) {
      throw new TypeError("RNG pick expects an array.");
    }
    if (arr.length === 0) {
      throw new RangeError("RNG pick cannot choose from an empty array.");
    }
    return arr[int(0, arr.length - 1)];
  }

  function chance(p) {
    if (!Number.isFinite(p) || p < 0 || p > 1) {
      throw new RangeError("RNG probability must be between 0 and 1.");
    }
    return next() < p;
  }

  // Save this value, then pass it to makeRng to continue the same sequence.
  function getState() {
    return state >>> 0;
  }

  return { next, int, pick, chance, getState };
}
