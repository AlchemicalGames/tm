// Seeded random numbers, so every screen can draw the same "random" result from the same seed.

/** mulberry32: a small, fast generator. Returns a function giving numbers in [0, 1). */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Turn any text into a 32-bit seed (FNV-1a). */
export function seedFromText(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** A whole number from min to max inclusive. */
export const randomInt = (random, min, max) => min + Math.floor(random() * (max - min + 1));

/** One die: 1 to `sides`. */
export const rollDie = (sides, random = Math.random) => 1 + Math.floor(random() * sides);

/** Random source for things that must not be guessable (ids, join codes). */
export function secureRandom() {
  const buffer = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buffer);
  return buffer[0] / 4294967296;
}
