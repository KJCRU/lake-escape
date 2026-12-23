// @ts-check
// Pure survival math: hunger, warmth, health, poison over N game minutes.

/** @typedef {import('./clock.js').Season} Season */
/** @typedef {import('./clock.js').Weather} Weather */

const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => (v < a ? a : v > b ? b : v);

/** Ambient warmth target before any fire/shelter. */
export function ambientWarmth(/** @type {Season} */ season, /** @type {boolean} */ night, /** @type {Weather} */ weather) {
  const base = { summer: [80, 58], fall: [66, 34], frost: [44, 14], blizzard: [12, 0] }[season];
  let t = night ? base[1] : base[0];
  if (weather === 'rain') t -= 10;
  else if (weather === 'snow') t -= 12;
  else if (weather === 'blizzard') t -= 15;
  return t;
}

/**
 * @typedef {object} Vitals
 * @property {number} health  0-100
 * @property {number} hunger  0-100 (100 = full)
 * @property {number} warmth  0-100
 * @property {number} poison  minutes of poison left
 */

/**
 * @typedef {object} SurvivalEnv
 * @property {number} ambient
 * @property {boolean} fire      inside a lit fire's warmth radius
 * @property {boolean} shelter   next to a lean-to
 * @property {boolean} torch
 * @property {boolean} wet       swimming / wading
 * @property {boolean} sleeping
 * @property {number} end        Endurance attribute
 * @property {number} grt        Grit attribute
 */

/**
 * Advance vitals by `mins` game minutes. Mutates `v`.
 * @param {Vitals} v
 * @param {SurvivalEnv} env
 * @param {number} mins
 * @returns {{ damage: number, cause: string | null }}
 */
export function stepSurvival(v, env, mins) {
  let target = env.ambient + env.end * 3;
  if (env.fire) target = Math.max(target, 88);
  if (env.shelter) target += env.sleeping ? 22 : 10;
  if (env.torch) target += 12;
  if (env.wet) target -= 18;
  target = clamp(target, 0, 100);

  const rate = (12 / 60) * mins;
  v.warmth = clamp(v.warmth + clamp(target - v.warmth, -rate, rate * 1.5), 0, 100);
  v.hunger = clamp(v.hunger - ((env.sleeping ? 2.5 : 5) / 60) * mins, 0, 100);

  const grit = 1 - Math.min(0.4, env.grt * 0.05);
  let damage = 0;
  /** @type {string | null} */
  let cause = null;

  if (v.warmth < 15) {
    damage += ((2 + ((15 - v.warmth) / 15) * 8) / 60) * mins * grit;
    cause = 'cold';
  }
  if (v.hunger <= 0) {
    damage += (5 / 60) * mins * grit;
    cause = cause || 'hunger';
  }
  if (v.poison > 0) {
    const p = Math.min(v.poison, mins);
    damage += (12 / 60) * p;
    v.poison -= p;
    cause = 'poison';
  }

  if (damage > 0) {
    v.health = clamp(v.health - damage, 0, 100);
  } else if (v.hunger > 35 && v.warmth > 35) {
    v.health = clamp(v.health + ((env.sleeping ? 6 : 2) / 60) * mins * (1 + env.grt * 0.05), 0, 100);
  }
  return { damage, cause };
}
