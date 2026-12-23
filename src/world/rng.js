// @ts-check
// Deterministic randomness. Every generated thing derives its own stream from
// (worldSeed, GEN_VERSION, ...keys) so adding a feature never reshuffles the map.

/** Bump whenever generation output changes, so old saves/rooms can detect a mismatch. */
export const GEN_VERSION = 1;

/** @param {number} seed */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a over the string forms of the parts, then a murmur finalizer. */
export function hash32(/** @type {Array<string | number>} */ ...parts) {
  let h = 2166136261 >>> 0;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= 0xff;
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** @typedef {() => number} Rng */

/**
 * @param {number} seed
 * @param {Array<string | number>} keys
 * @returns {Rng}
 */
export function rngFor(seed, ...keys) {
  return mulberry32(hash32(seed, GEN_VERSION, ...keys));
}

export function randomSeed() {
  return (Math.random() * 4294967296) >>> 0;
}

/** @param {Rng} rng @param {number} lo @param {number} hi inclusive */
export function randInt(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

/**
 * @template T
 * @param {Rng} rng
 * @param {T[]} arr
 * @returns {T}
 */
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

/**
 * Cheap integer hash -> [0,1) for per-tile decoration (no allocation).
 * @param {number} seed @param {number} x @param {number} y
 */
export function hash2(seed, x, y) {
  let h = (seed ^ Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
