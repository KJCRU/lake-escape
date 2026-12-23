// @ts-check
// Seeded world: fixed Crash Cove at the bottom, procedural mountain above it in
// elevation rings (lower timber -> mid trails -> ridges -> snow peaks).
// Same seed + GEN_VERSION => identical world on every device.
import { T, O, isWater } from './tiles.js';
import { hash32, rngFor, randInt } from './rng.js';
import { fbm, valueNoise } from './noise.js';
import { stampCove, COVE_W, COVE_H } from './crashCove.js';

export const MAP_W = 128;
export const MAP_H = 144;
export const COVE_X = 44;
export const COVE_Y = MAP_H - COVE_H; // 112

/**
 * @typedef {{ x: number, y: number }} Pt
 * @typedef {object} World
 * @property {number} seed
 * @property {number} W
 * @property {number} H
 * @property {Uint8Array} tiles
 * @property {Uint8Array} obj
 * @property {Float32Array} elev
 * @property {{
 *   spawn: Pt, gate: Pt, planeTail: Pt, firePits: Pt[],
 *   station: { x: number, y: number, w: number, h: number, door: Pt },
 *   camps: Pt[], crates: Pt[], summit: Pt, pass: Pt, streams: Pt[][], trails: Pt[]
 * }} pois
 */

const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => (v < a ? a : v > b ? b : v);

/** @param {number} seed @returns {World} */
export function generateWorld(seed) {
  const W = MAP_W;
  const H = MAP_H;
  const N = W * H;
  const tiles = new Uint8Array(N);
  const obj = new Uint8Array(N);
  const elev = new Float32Array(N);
  const idx = (/** @type {number} */ x, /** @type {number} */ y) => y * W + x;
  const inMap = (/** @type {number} */ x, /** @type {number} */ y) => x >= 0 && y >= 0 && x < W && y < H;

  const sE = hash32(seed, 'elev');
  const sM = hash32(seed, 'moist');
  const sP = hash32(seed, 'pond');
  const sC = hash32(seed, 'cliff');
  const sS = hash32(seed, 'shore');
  const deco = rngFor(seed, 'deco');
  const place = rngFor(seed, 'place');

  const shoreY = (/** @type {number} */ x) => 127 + Math.floor(valueNoise(sS, x / 9, 0.5) * 4);

  // ---- Elevation + terrain -------------------------------------------------
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = idx(x, y);
      const base = clamp(1 - y / 124, 0, 1);
      const e = clamp(base * 0.88 + (fbm(sE, x / 20, y / 20, 4) - 0.5) * 0.34 + 0.04, 0, 1);
      elev[i] = e;
      const shore = shoreY(x);
      if (y >= shore) {
        tiles[i] = y >= shore + 2 ? T.DEEP : T.SHALLOW;
        continue;
      }
      if (y >= shore - 2 && e < 0.22) {
        tiles[i] = T.SAND;
        if (deco() < 0.12) obj[i] = O.REEDS;
        continue;
      }
      const m = fbm(sM, x / 14, y / 14, 3);
      const r = deco();
      if (e < 0.36) {
        // Lower timber & ponds
        const pond = fbm(sP, x / 10, y / 10, 3);
        if (pond > 0.7 && y < 118) {
          tiles[i] = pond > 0.75 ? T.DEEP : T.SHALLOW;
        } else if (m > 0.5) {
          tiles[i] = T.FOREST;
          if (r < 0.46) obj[i] = O.PINE;
          else if (r < 0.48) obj[i] = O.DEADFALL;
          else if (r < 0.51) obj[i] = O.TALLGRASS;
          else if (r < 0.525) obj[i] = O.BUSH;
        } else {
          tiles[i] = m < 0.36 ? T.MEADOW : T.GRASS;
          if (r < 0.08) obj[i] = O.PINE;
          else if (r < 0.11) obj[i] = O.BUSH;
          else if (r < 0.125) obj[i] = O.STONES;
          else if (r < 0.18) obj[i] = O.TALLGRASS;
        }
      } else if (e < 0.62) {
        // Mid-elevation trails & clearings
        if (m > 0.56) {
          tiles[i] = T.FOREST;
          if (r < 0.38) obj[i] = O.PINE;
          else if (r < 0.4) obj[i] = O.DEADFALL;
        } else {
          tiles[i] = m < 0.4 ? T.MEADOW : T.GRASS;
          if (r < 0.06) obj[i] = O.PINE;
          else if (r < 0.1) obj[i] = O.BUSH;
          else if (r < 0.125) obj[i] = O.STONES;
          else if (r < 0.135) obj[i] = O.BOULDER;
          else if (r < 0.17) obj[i] = O.TALLGRASS;
        }
      } else if (e < 0.8) {
        // Upper ridges: scree with a cliff band along one contour
        const gap = valueNoise(sC, x / 5, 0.5);
        tiles[i] = (e > 0.7 && e < 0.735 && gap < 0.8) ? T.CLIFF : T.ROCK;
        if (tiles[i] === T.ROCK) {
          if (r < 0.05) obj[i] = O.PINE;
          else if (r < 0.12) obj[i] = O.BOULDER;
          else if (r < 0.155) obj[i] = O.HERB;
          else if (r < 0.19) obj[i] = O.STONES;
        }
      } else {
        tiles[i] = T.SNOW;
        if (r < 0.05) obj[i] = O.BOULDER;
        else if (r < 0.06) obj[i] = O.HERB;
      }
    }
  }

  // Wild bushes: about a third are toxic look-alikes.
  for (let i = 0; i < N; i++) {
    if (obj[i] === O.BUSH && deco() < 0.35) obj[i] = O.BUSH_TOXIC;
  }

  // Reeds along pond edges
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = idx(x, y);
      if (isWater(tiles[i]) || obj[i] !== O.NONE || tiles[i] === T.ROCK || tiles[i] === T.SNOW) continue;
      if ((isWater(tiles[i - 1]) || isWater(tiles[i + 1]) || isWater(tiles[i - W]) || isWater(tiles[i + W])) && deco() < 0.22) {
        obj[i] = O.REEDS;
      }
    }
  }

  // ---- Streams: from the ridges down to the lake ----------------------------
  /** @type {Pt[][]} */
  const streams = [];
  const sr = rngFor(seed, 'streams');
  for (let s = 0; s < 2; s++) {
    let x = s === 0 ? randInt(sr, 8, 38) : randInt(sr, 90, 120);
    let y = randInt(sr, 38, 50);
    /** @type {Pt[]} */
    const path = [];
    let guard = 0;
    while (y < shoreY(x) && guard++ < 600) {
      const i = idx(x, y);
      if (tiles[i] !== T.DEEP) tiles[i] = T.SHALLOW;
      obj[i] = O.NONE;
      path.push({ x, y });
      // keep streams out of the cove
      const inCoveBand = y > COVE_Y - 8 && x >= COVE_X - 2 && x <= COVE_X + COVE_W + 1;
      if (inCoveBand) x += x < COVE_X + COVE_W / 2 ? -1 : 1;
      else if (sr() < 0.62) y += 1;
      else x += valueNoise(sC, x / 6, y / 6) < 0.5 ? -1 : 1;
      x = clamp(x, 1, W - 2);
    }
    streams.push(path);
  }

  // ---- Crash Cove -----------------------------------------------------------
  const cove = stampCove({ W, tiles, obj }, COVE_X, COVE_Y);
  const gate = { x: COVE_X + 19, y: COVE_Y - 1 };
  for (let y = gate.y - 4; y <= gate.y; y++) {
    for (let x = gate.x - 4; x <= gate.x + 5; x++) {
      const i = idx(x, y);
      obj[i] = O.NONE;
      if (isWater(tiles[i]) || tiles[i] === T.CLIFF) tiles[i] = T.GRASS;
    }
  }

  /** Clear a rectangle for a point of interest. */
  function clearArea(/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ tile) {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        if (!inMap(x, y)) continue;
        const i = idx(x, y);
        obj[i] = O.NONE;
        if (tile >= 0) tiles[i] = tile;
        else if (isWater(tiles[i]) || tiles[i] === T.CLIFF) tiles[i] = T.GRASS;
      }
    }
  }

  const farFrom = (/** @type {Pt} */ p, /** @type {Pt[]} */ others, /** @type {number} */ d) =>
    others.every((o) => Math.hypot(o.x - p.x, o.y - p.y) >= d);

  // ---- Ranger Station (mid-elevation, random) -------------------------------
  let st = { x: 60, y: 60 };
  for (let tries = 0; tries < 400; tries++) {
    const x = randInt(place, 12, W - 18);
    const y = randInt(place, 46, 76);
    const e = elev[idx(x + 2, y + 1)];
    if (e > 0.4 && e < 0.62 && !isWater(tiles[idx(x + 2, y + 3)])) { st = { x, y }; break; }
  }
  clearArea(st.x - 1, st.y - 1, 7, 6, -1);
  for (let y = st.y; y < st.y + 3; y++) for (let x = st.x; x < st.x + 5; x++) { tiles[idx(x, y)] = T.FLOOR; obj[idx(x, y)] = O.STATION; }
  const station = { x: st.x, y: st.y, w: 5, h: 3, door: { x: st.x + 2, y: st.y + 3 } };
  tiles[idx(station.door.x, station.door.y)] = T.DIRT;

  // ---- Abandoned camps (radio parts) ----------------------------------------
  /** @type {Pt[]} */
  const camps = [];
  /** @type {Pt[]} */
  const crates = [];
  /** @type {Pt[]} */
  const firePits = [cove.firePit];
  for (let tries = 0; tries < 2000 && camps.length < 3; tries++) {
    const p = { x: randInt(place, 8, W - 9), y: randInt(place, 58, 104) };
    const e = elev[idx(p.x, p.y)];
    if (e > 0.55 || isWater(tiles[idx(p.x, p.y)])) continue;
    if (!farFrom(p, [...camps, { x: station.x + 2, y: station.y + 1 }, gate], 22)) continue;
    camps.push(p);
    clearArea(p.x - 2, p.y - 2, 5, 5, -1);
    for (let y = p.y - 1; y <= p.y + 1; y++) for (let x = p.x - 1; x <= p.x + 1; x++) tiles[idx(x, y)] = T.DIRT;
    obj[idx(p.x - 1, p.y - 1)] = O.TENT_RUIN;
    obj[idx(p.x + 1, p.y - 1)] = O.CRATE;
    crates.push({ x: p.x + 1, y: p.y - 1 });
    firePits.push({ x: p.x, y: p.y + 1 });
  }

  // ---- Summit Rendezvous ----------------------------------------------------
  let summit = { x: 64, y: 8 };
  let best = -1;
  for (let tries = 0; tries < 300; tries++) {
    const x = randInt(place, 10, W - 11);
    const y = randInt(place, 5, 14);
    const e = elev[idx(x, y)];
    if (e > best) { best = e; summit = { x, y }; }
  }
  clearArea(summit.x - 2, summit.y - 2, 5, 5, T.SNOW);
  obj[idx(summit.x, summit.y)] = O.BEACON;

  // ---- Frozen Pass (top edge, behind an ice wall) ---------------------------
  let passX = randInt(place, 16, W - 17);
  if (Math.abs(passX - summit.x) < 20) passX = summit.x < W / 2 ? summit.x + 30 : summit.x - 30;
  for (let x = 0; x < W; x++) {
    tiles[idx(x, 0)] = T.ICEWALL; obj[idx(x, 0)] = O.NONE;
    tiles[idx(x, 1)] = T.ICEWALL; obj[idx(x, 1)] = O.NONE;
  }
  for (let x = passX - 1; x <= passX + 1; x++) tiles[idx(x, 0)] = T.PASS;
  const pass = { x: passX, y: 0 };

  // ---- Trails (guarantee every POI is reachable on foot) ---------------------
  /** @type {Pt[]} */
  const trails = [];
  const tr = rngFor(seed, 'trails');
  function carve(/** @type {Pt} */ a, /** @type {Pt} */ b) {
    let x = a.x;
    let y = a.y;
    let guard = 0;
    while ((x !== b.x || y !== b.y) && guard++ < 2000) {
      const dx = Math.sign(b.x - x);
      const dy = Math.sign(b.y - y);
      if (tr() < 0.72) {
        if (dx !== 0 && (dy === 0 || tr() < Math.abs(b.x - x) / (Math.abs(b.x - x) + Math.abs(b.y - y)))) x += dx;
        else y += dy;
      } else if (dy !== 0) {
        x += tr() < 0.5 ? -1 : 1;
      } else {
        y += tr() < 0.5 ? -1 : 1;
      }
      x = clamp(x, 1, W - 2);
      y = clamp(y, 2, COVE_Y - 1);
      const i = idx(x, y);
      if (obj[i] === O.STATION || obj[i] === O.BEACON || obj[i] === O.CRATE || obj[i] === O.TENT_RUIN) continue;
      obj[i] = O.NONE;
      const t = tiles[i];
      if (t === T.DEEP) tiles[i] = T.SHALLOW;
      else if (t === T.CLIFF || t === T.ICEWALL) tiles[i] = T.ROCK;
      else if (t !== T.SHALLOW && t !== T.ROCK && t !== T.SNOW && t !== T.FLOOR) tiles[i] = T.DIRT;
      trails.push({ x, y });
    }
  }
  carve(gate, station.door);
  carve({ x: station.door.x, y: station.y - 1 }, { x: summit.x, y: summit.y + 1 });
  for (const c of camps) {
    const target = Math.hypot(c.x - gate.x, c.y - gate.y) < Math.hypot(c.x - station.door.x, c.y - station.door.y) ? gate : station.door;
    carve({ x: c.x, y: c.y + 2 }, target);
  }

  return {
    seed, W, H, tiles, obj, elev,
    pois: {
      spawn: cove.spawn, gate, planeTail: cove.planeTail, firePits, station,
      camps, crates, summit, pass, streams, trails,
    },
  };
}
