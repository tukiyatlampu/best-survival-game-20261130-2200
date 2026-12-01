export function mulberry32(seed) {
  let state = seed >>> 0;

  return function () {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngRange(rng, min, max) {
  return min + (max - min) * rng();
}

// Integer bounds are inclusive; reversed bounds are accepted.
export function rngInt(rng, min, max) {
  const low = Math.ceil(Math.min(min, max));
  const high = Math.floor(Math.max(min, max));
  if (high < low) {
    throw new RangeError('The requested range contains no integers.');
  }
  return low + Math.floor(rng() * (high - low + 1));
}

export function rngPick(rng, arr) {
  return arr.length === 0 ? undefined : arr[rngInt(rng, 0, arr.length - 1)];
}

export function hashSeed(str) {
  const text = String(str);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  return hash >>> 0;
}
