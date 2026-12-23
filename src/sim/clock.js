// @ts-check
// One source of truth: run.minutes (game minutes since Day 1, 00:00).
// Everything else (day, hour, season, light, grace periods) is derived here.
import { rngFor } from '../world/rng.js';

export const MIN_PER_DAY = 1440;
/** Real seconds per in-game day (4 min). Sleeping through nights => ~28 min run. */
export const REAL_SECONDS_PER_DAY = 240;
export const GAME_MIN_PER_SEC = MIN_PER_DAY / REAL_SECONDS_PER_DAY;
export const FINAL_DAY = 14;
export const START_MINUTE = 9 * 60; // Day 1, 09:00 just after the crash
/** The blizzard hits at noon on Day 14: that's when the Bunker check fires. */
export const BLIZZARD_MINUTE = (FINAL_DAY - 1) * MIN_PER_DAY + 12 * 60;

/** @typedef {'summer' | 'fall' | 'frost' | 'blizzard'} Season */
/** @typedef {'clear' | 'cloudy' | 'rain' | 'snow' | 'blizzard'} Weather */

/** @param {number} m */
export const dayOf = (m) => Math.floor(m / MIN_PER_DAY) + 1;
/** @param {number} m */
export const minuteOfDay = (m) => ((m % MIN_PER_DAY) + MIN_PER_DAY) % MIN_PER_DAY;
/** @param {number} m */
export const hourOf = (m) => minuteOfDay(m) / 60;

/** @param {number} day @returns {Season} */
export function seasonOf(day) {
  if (day >= FINAL_DAY) return 'blizzard';
  if (day >= 10) return 'frost';
  if (day >= 5) return 'fall';
  return 'summer';
}

export const SEASON_LABEL = { summer: 'LATE SUMMER', fall: 'EARLY FALL', frost: 'FIRST FROST', blizzard: 'BLIZZARD' };

/** Dawn/dusk hours shrink as the season turns. @param {number} day */
export function daylight(day) {
  return {
    summer: { dawn: 5.5, dusk: 21 },
    fall: { dawn: 6.5, dusk: 19.5 },
    frost: { dawn: 7.5, dusk: 18 },
    blizzard: { dawn: 8, dusk: 17 },
  }[seasonOf(day)];
}

/** @param {number} m */
export function isNight(m) {
  const { dawn, dusk } = daylight(dayOf(m));
  const h = hourOf(m);
  return h < dawn || h >= dusk;
}

/** 1 = full daylight, 0 = deepest night, with 1-hour twilight ramps. @param {number} m */
export function lightLevel(m) {
  const { dawn, dusk } = daylight(dayOf(m));
  const h = hourOf(m);
  if (h >= dawn + 1 && h < dusk - 1) return 1;
  if (h >= dawn - 0.5 && h < dawn + 1) return Math.max(0, (h - (dawn - 0.5)) / 1.5);
  if (h >= dusk - 1 && h < dusk + 0.5) return Math.max(0, 1 - (h - (dusk - 1)) / 1.5);
  return 0;
}

/** Minute of the next dawn strictly after m. @param {number} m */
export function nextDawn(m) {
  const day = dayOf(m);
  const today = (day - 1) * MIN_PER_DAY + Math.round(daylight(day).dawn * 60);
  if (today > m) return today;
  return day * MIN_PER_DAY + Math.round(daylight(day + 1).dawn * 60);
}

/** Design §4 grace periods. @param {number} day */
export function threats(day) {
  return {
    bears: day >= 6,
    wolves: day >= 3,
    raids: day >= 3,
    geese: day <= 6,
  };
}

/** Deterministic weather per (seed, day). @param {number} seed @param {number} day @returns {Weather} */
export function weatherOf(seed, day) {
  const season = seasonOf(day);
  if (season === 'blizzard') return 'blizzard';
  if (day === 1) return 'clear';
  const r = rngFor(seed, 'weather', day)();
  if (season === 'summer') return r < 0.6 ? 'clear' : r < 0.85 ? 'cloudy' : 'rain';
  if (season === 'fall') return r < 0.4 ? 'clear' : r < 0.7 ? 'cloudy' : 'rain';
  return r < 0.35 ? 'clear' : r < 0.62 ? 'cloudy' : 'snow';
}

/** "DAY 3  14:05" @param {number} m */
export function formatClock(m) {
  const md = minuteOfDay(m);
  const hh = String(Math.floor(md / 60)).padStart(2, '0');
  const mm = String(Math.floor(md % 60)).padStart(2, '0');
  return { day: `DAY ${dayOf(m)}`, time: `${hh}:${mm}` };
}
