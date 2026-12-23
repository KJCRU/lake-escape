// @ts-check
// Run save: everything about the current 14-day attempt. Cleared when the run ends.
import { GEN_VERSION } from '../world/rng.js';
import { START_MINUTE } from '../sim/clock.js';
import { emptySkills } from './stats.js';

export const RUN_KEY = 'lake_escape.run.v1';

/**
 * @typedef {object} Structure
 * @property {number} id
 * @property {'campfire'|'shelter'|'cache'|'wall'|'tripwire'} type
 * @property {number} x  tile
 * @property {number} y  tile
 * @property {boolean} [lit]
 * @property {number} [fuel]   game minutes of burn left
 * @property {boolean} [natural]
 * @property {Record<string, number>} [store]
 */

/**
 * @typedef {object} Run
 * @property {1} v
 * @property {number} genVersion
 * @property {number} seed
 * @property {number} minutes
 * @property {{ x: number, y: number, facing: string, health: number, hunger: number, warmth: number, stamina: number, poison: number, torch: number }} player
 * @property {Record<string, number>} skills
 * @property {Record<string, number>} inv
 * @property {Record<string, any>} deltas   tile index -> object change
 * @property {Structure[]} structures
 * @property {number} nextId
 * @property {string} explored  base64 bitset
 * @property {Record<string, any>} flags
 * @property {Record<string, number>} tally
 * @property {string[]} reels   reels unlocked during this run
 */

/** @param {number} seed @returns {Run} */
export function newRun(seed) {
  return {
    v: 1,
    genVersion: GEN_VERSION,
    seed,
    minutes: START_MINUTE,
    player: { x: -1, y: -1, facing: 'up', health: 100, hunger: 80, warmth: 75, stamina: 100, poison: 0, torch: 0 },
    skills: emptySkills(),
    inv: {},
    deltas: {},
    structures: [],
    nextId: 1,
    explored: '',
    flags: { planeLooted: false, radioRepaired: false, pickupDay: 0 },
    tally: { chopped: 0, fish: 0, nights: 0, built: 0, damage: 0 },
    reels: [],
  };
}

/** @returns {Storage | null} */
function storage() {
  try { return globalThis.localStorage; } catch (_) { return null; }
}

/** @param {Run} run */
export function saveRun(run, s = storage()) {
  try { if (s) s.setItem(RUN_KEY, JSON.stringify(run)); } catch (_) {}
}

/** @returns {Run | null} */
export function loadRun(s = storage()) {
  try {
    const raw = s && s.getItem(RUN_KEY);
    if (!raw) return null;
    const run = JSON.parse(raw);
    if (!run || run.v !== 1 || run.genVersion !== GEN_VERSION) return null;
    return run;
  } catch (_) {
    return null;
  }
}

export function clearRun(s = storage()) {
  try { if (s) s.removeItem(RUN_KEY); } catch (_) {}
}

/** @param {Uint8Array} bytes */
export function bytesToB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

/** @param {string} b64 @param {number} len */
export function b64ToBytes(b64, len) {
  const out = new Uint8Array(len);
  if (!b64) return out;
  try {
    const s = atob(b64);
    for (let i = 0; i < Math.min(len, s.length); i++) out[i] = s.charCodeAt(i);
  } catch (_) {}
  return out;
}
