// @ts-check
// Overworld game state + world queries shared by every overworld system.
import { generateWorld } from '../../world/generator.js';
import { T, O, TILE, TILE_INFO, OBJ_INFO, isWater } from '../../world/tiles.js';
import * as C from '../../sim/clock.js';
import { attributeLevels, levelFromXp, grantXp, SKILLS } from '../../state/stats.js';
import { ITEMS, STRUCTURES, FORTIFIED, FOOD_IDS } from '../../state/items.js';
import { saveRun, bytesToB64, b64ToBytes } from '../../state/run.js';
import { announceReel } from '../../ui/reelToast.js';
import { audio } from '../../core/audio.js';

/** @typedef {import('../../state/run.js').Run} Run */
/** @typedef {import('../../state/run.js').Structure} Structure */
/** @typedef {ReturnType<typeof createGame>} Game */

/** @type {import('../../world/generator.js').World | null} */
let worldCache = null;
/** Generating takes ~50ms; keep it across scene switches (e.g. Lake Escape and back). */
export function getWorld(/** @type {number} */ seed) {
  if (!worldCache || worldCache.seed !== seed) worldCache = generateWorld(seed);
  return worldCache;
}

// ---------------------------------------------------------------------------
// SFX
// ---------------------------------------------------------------------------
export const sfx = {
  chop() { audio.noise(0.05, 0.06); audio.tone('square', 180, 90, 0.06, 0.05); },
  pick() { audio.tone('square', 520, 880, 0.07, 0.04); },
  craft() { audio.tone('square', 330, 660, 0.08, 0.05); setTimeout(() => audio.tone('square', 660, 990, 0.08, 0.04), 80); },
  hurt() { audio.tone('sawtooth', 220, 80, 0.16, 0.08); },
  eat() { audio.tone('triangle', 300, 200, 0.08, 0.07); setTimeout(() => audio.tone('triangle', 320, 220, 0.08, 0.06), 110); },
  splash() { audio.noise(0.15, 0.06); },
  fire() { audio.noise(0.25, 0.05); audio.tone('triangle', 200, 600, 0.25, 0.05); },
  fizzle() { audio.noise(0.12, 0.04); audio.tone('triangle', 300, 120, 0.15, 0.04); },
  roar() { audio.tone('sawtooth', 120, 55, 0.4, 0.1); },
  howl() { audio.tone('sine', 380, 620, 0.5, 0.05); },
  honk() { audio.tone('square', 420, 300, 0.1, 0.05); setTimeout(() => audio.tone('square', 420, 300, 0.1, 0.05), 140); },
  level() { [523, 659, 784].forEach((f, i) => setTimeout(() => audio.tone('square', f, f, 0.09, 0.05), i * 90)); },
  deny() { audio.tone('square', 160, 120, 0.1, 0.05); },
  sleep() { [392, 330, 262].forEach((f, i) => setTimeout(() => audio.tone('triangle', f, f, 0.3, 0.05), i * 220)); },
  reel() { audio.tone('square', 660, 990, 0.12, 0.05); },
};

/**
 * @param {Run} run
 * @param {import('../../state/save.js').Save} save
 */
export function createGame(run, save) {
  const world = getWorld(run.seed);
  const p = run.player;
  if (p.x < 0) {
    p.x = world.pois.spawn.x * TILE + 8;
    p.y = world.pois.spawn.y * TILE + 12;
  }
  if (!run.flags.pitsAdded) {
    for (const fp of world.pois.firePits) {
      run.structures.push({ id: run.nextId++, type: 'campfire', x: fp.x, y: fp.y, lit: false, fuel: 0, natural: true });
    }
    run.flags.pitsAdded = true;
  }

  const game = {
    run,
    world,
    save,
    explored: b64ToBytes(run.explored, Math.ceil((world.W * world.H) / 8)),
    /** @type {number[]} tiles revealed since the minimap last drew */
    newlyExplored: /** @type {number[]} */ ([]),
    /** @type {Map<number, Structure>} */
    structAt: new Map(),
    /** @type {any[]} */
    wildlife: [],
    /** @type {any[]} */
    particles: [],
    /** @type {{ x: number, y: number, text: string, color: string, t: number }[]} */
    floaters: [],
    /** @type {{ text: string, color: string, t: number }[]} */
    messages: [],
    attrs: attributeLevels(run.skills),
    time: 0,
    minuteAcc: 0,
    /** 'play' | 'fishing' | 'panel' | 'ended' */
    mode: 'play',
    /** @type {any} */
    fishing: null,
    /** @type {any} */
    chop: null,
    /** @type {string | null} */
    lastCause: null,
    anim: 0,
    moving: false,
    sprinting: false,
    swimming: false,
    wading: false,
    actCd: 0,
    fade: 0,
    hurtFlash: 0,
    bearGrace: 0,
    blockMsgCd: 0,
    lastTileIdx: -1,
    /** @type {any} */
    pendingEncounter: null,
    /** @type {{ tx: number, ty: number } | null} */
    prompt: null,
    /** @type {{ id: number, t: number } | null} */
    breakArm: null,
    /** @type {any} */
    ending: null,
    weather: C.weatherOf(run.seed, C.dayOf(run.minutes)),
  };
  rebuildStructIndex(game);
  revealAround(game);
  return game;
}

// ---------------------------------------------------------------------------
// World queries
// ---------------------------------------------------------------------------
/** @param {Game} game @param {number} tx @param {number} ty */
export function inMap(game, tx, ty) {
  return tx >= 0 && ty >= 0 && tx < game.world.W && ty < game.world.H;
}

/** @param {Game} game @param {number} tx @param {number} ty */
export function tileAt(game, tx, ty) {
  return inMap(game, tx, ty) ? game.world.tiles[ty * game.world.W + tx] : -1;
}

/** Object on a tile after this run's changes (chopped, looted...). @param {Game} game @param {number} tx @param {number} ty */
export function objAt(game, tx, ty) {
  if (!inMap(game, tx, ty)) return O.NONE;
  const i = ty * game.world.W + tx;
  const base = game.world.obj[i];
  if (!base) return O.NONE;
  const d = game.run.deltas[i];
  if (d && d.gone) return base === O.PINE ? O.STUMP : O.NONE;
  return base;
}

/** @param {Game} game @param {number} i */
export function bushRipe(game, i) {
  const d = game.run.deltas[i];
  return !d || d.day == null || C.dayOf(game.run.minutes) - d.day >= 2;
}

/** @param {Game} game */
export function rebuildStructIndex(game) {
  game.structAt.clear();
  for (const s of game.run.structures) game.structAt.set(s.y * game.world.W + s.x, s);
}

/** @param {Game} game @param {number} tx @param {number} ty */
export function structureAt(game, tx, ty) {
  return inMap(game, tx, ty) ? game.structAt.get(ty * game.world.W + tx) || null : null;
}

/** @param {Game} game @param {string} id */
export function skill(game, id) {
  return levelFromXp(game.run.skills[id] || 0);
}

/** Can the player stand on this tile? @param {Game} game @param {number} tx @param {number} ty */
export function canEnter(game, tx, ty) {
  const t = tileAt(game, tx, ty);
  if (t < 0) return false;
  if (TILE_INFO[t].climb > skill(game, 'climbing')) return false;
  const o = objAt(game, tx, ty);
  if (o && OBJ_INFO[o].blocks) return false;
  const s = structureAt(game, tx, ty);
  if (s && STRUCTURES[s.type].blocks) return false;
  return true;
}

/** Can a ground animal walk here? (no swimming, no cliffs) */
export function animalCanEnter(/** @type {Game} */ game, /** @type {number} */ tx, /** @type {number} */ ty, swim = false) {
  const t = tileAt(game, tx, ty);
  if (t < 0 || t === T.CLIFF || t === T.ICEWALL) return false;
  if (t === T.DEEP && !swim) return false;
  const o = objAt(game, tx, ty);
  if (o && OBJ_INFO[o].blocks) return false;
  const s = structureAt(game, tx, ty);
  if (s && STRUCTURES[s.type].blocks) return false;
  return true;
}

/** Player's current tile. @param {Game} game */
export function playerTile(game) {
  const p = game.run.player;
  return { tx: Math.floor(p.x / TILE), ty: Math.floor((p.y - 2) / TILE) };
}

/** Tile the player is facing. @param {Game} game */
export function facingTile(game) {
  const p = game.run.player;
  const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[p.facing] || [0, 1];
  return { tx: Math.floor((p.x + d[0] * 12) / TILE), ty: Math.floor((p.y - 3 + d[1] * 12) / TILE) };
}

// ---------------------------------------------------------------------------
// Inventory, XP, messages
// ---------------------------------------------------------------------------
/** @param {Game} game @param {string} id */
export const count = (game, id) => game.run.inv[id] || 0;

/** @param {Game} game @param {string} id @param {number} n */
export function addItem(game, id, n = 1) {
  game.run.inv[id] = Math.max(0, (game.run.inv[id] || 0) + n);
  if (!game.run.inv[id]) delete game.run.inv[id];
}

/** @param {Game} game @param {Record<string, number>} cost */
export function hasAll(game, cost) {
  return Object.entries(cost).every(([k, n]) => count(game, k) >= n);
}

/** @param {Game} game @param {Record<string, number>} cost */
export function takeAll(game, cost) {
  for (const [k, n] of Object.entries(cost)) addItem(game, k, -n);
}

/** Can the player tell nightshade from berries? @param {Game} game */
export const knowsNightshade = (game) => skill(game, 'foraging') >= 2;

/** Display name, hiding nightshade from the untrained. @param {Game} game @param {string} id */
export function itemName(game, id) {
  if (id === 'berries_toxic' && !knowsNightshade(game)) return ITEMS.berries.name;
  return ITEMS[id] ? ITEMS[id].name : id.toUpperCase();
}

/** @param {Game} game */
export function foodCount(game) {
  return FOOD_IDS.reduce((n, id) => n + count(game, id), 0);
}

/** @param {Game} game @param {string} text @param {string} [color] */
export function notify(game, text, color = '#ffffff') {
  game.messages.push({ text, color, t: 0 });
  if (game.messages.length > 5) game.messages.shift();
}

/** Floating "+2 WOOD" text at the player. @param {Game} game @param {string} text @param {string} [color] */
export function floater(game, text, color = '#ffffff') {
  const p = game.run.player;
  game.floaters.push({ x: p.x, y: p.y - 22 - game.floaters.length * 7, text, color, t: 0 });
}

/** @param {Game} game @param {string} id @param {number} amount */
export function addXp(game, id, amount) {
  const lvl = grantXp(game.run.skills, id, amount);
  if (lvl) {
    const before = game.attrs;
    game.attrs = attributeLevels(game.run.skills);
    const sk = SKILLS.find((s) => s.id === id);
    notify(game, `\u2605 ${sk ? sk.name : id} LV ${lvl}!`, '#3be8b0');
    for (const [a, v] of Object.entries(game.attrs)) {
      if (v > /** @type {any} */ (before)[a]) notify(game, `\u25B2 ${a.toUpperCase()} ${v}`, '#ffbe3b');
    }
    sfx.level();
  }
}

/** Unlock a milestone reel mid-run (toast + remember for the run summary). @param {Game} game @param {string} reelId */
export function unlockReel(game, reelId) {
  if (!game.run.reels.includes(reelId)) game.run.reels.push(reelId);
  announceReel(game.save, reelId);
}

/** @param {Game} game @param {number} amount @param {string} cause */
export function hurt(game, amount, cause) {
  const p = game.run.player;
  const grit = 1 - Math.min(0.35, (game.attrs.grt - 1) * 0.05);
  const dmg = amount * grit;
  p.health = Math.max(0, p.health - dmg);
  game.lastCause = cause;
  game.run.tally.damage += dmg;
  game.hurtFlash = 0.25;
  if (game.run.flags.nightOwl) game.run.flags.nightOwl.clean = false;
  sfx.hurt();
}

// ---------------------------------------------------------------------------
// Camp & fire
// ---------------------------------------------------------------------------
/**
 * Camp security around the campfire nearest (tx, ty).
 * 0 = unsecured, 1 = basic (fire + lean-to), 2 = fortified (+ cache, 6 palisades, tripwire).
 * @param {Game} game @param {number} tx @param {number} ty
 */
export function campInfo(game, tx, ty) {
  /** @type {Structure | null} */
  let fire = null;
  let bd = Infinity;
  for (const s of game.run.structures) {
    if (s.type !== 'campfire') continue;
    const d = Math.hypot(s.x - tx, s.y - ty);
    if (d <= FORTIFIED.radius + 1 && d < bd) { bd = d; fire = s; }
  }
  const info = { fire, level: 0, shelter: 0, cache: 0, walls: 0, tripwire: 0 };
  if (!fire) return info;
  for (const s of game.run.structures) {
    if (Math.hypot(s.x - fire.x, s.y - fire.y) > FORTIFIED.radius) continue;
    if (s.type === 'shelter') info.shelter++;
    else if (s.type === 'cache') info.cache++;
    else if (s.type === 'wall') info.walls++;
    else if (s.type === 'tripwire') info.tripwire++;
  }
  if (info.shelter) info.level = 1;
  if (info.shelter && info.cache && info.walls >= FORTIFIED.walls && info.tripwire) info.level = 2;
  return info;
}

export const CAMP_LABEL = ['UNSECURED', 'BASIC CAMP', 'FORTIFIED'];

/** Is the player inside a lit fire's warmth? @param {Game} game */
export function nearLitFire(game, px = game.run.player.x, py = game.run.player.y) {
  const r = (3 + skill(game, 'firemaking') * 0.25) * TILE;
  for (const s of game.run.structures) {
    if (s.type === 'campfire' && s.lit && Math.hypot(s.x * TILE + 8 - px, s.y * TILE + 10 - py) < r) return true;
  }
  return false;
}

/** @param {Game} game */
export function nearShelter(game) {
  const { tx, ty } = playerTile(game);
  return game.run.structures.some((s) => s.type === 'shelter' && Math.abs(s.x - tx) <= 1 && Math.abs(s.y - ty) <= 1);
}

// ---------------------------------------------------------------------------
// Exploration (fog of war for the minimap)
// ---------------------------------------------------------------------------
/** @param {Game} game */
export function revealAround(game) {
  const { tx, ty } = playerTile(game);
  const r = 7 + game.attrs.wis;
  const W = game.world.W;
  for (let y = ty - r; y <= ty + r; y++) {
    for (let x = tx - r; x <= tx + r; x++) {
      if (!inMap(game, x, y) || (x - tx) ** 2 + (y - ty) ** 2 > r * r) continue;
      const i = y * W + x;
      if (!(game.explored[i >> 3] & (1 << (i & 7)))) {
        game.explored[i >> 3] |= 1 << (i & 7);
        game.newlyExplored.push(i);
      }
    }
  }
}

/** @param {Game} game @param {number} i */
export const isExplored = (game, i) => !!(game.explored[i >> 3] & (1 << (i & 7)));

// ---------------------------------------------------------------------------
// Movement
// ---------------------------------------------------------------------------
/**
 * @param {Game} game
 * @param {{ dx: number, dy: number, sprint: boolean }} input
 * @param {number} dt
 */
export function updatePlayer(game, input, dt) {
  const p = game.run.player;
  const maxSt = maxStamina(game);
  let { dx, dy } = input;
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  game.moving = len > 0.15;

  const { tx, ty } = playerTile(game);
  const t = tileAt(game, tx, ty);
  game.swimming = t === T.DEEP;
  game.wading = t === T.SHALLOW;

  if (game.moving) {
    if (Math.abs(dx) > Math.abs(dy)) p.facing = dx > 0 ? 'right' : 'left';
    else p.facing = dy > 0 ? 'down' : 'up';
  }

  let speed = 50 * (1 + (game.attrs.agi - 1) * 0.04) * (t >= 0 ? TILE_INFO[t].speed : 1);
  if (game.swimming) speed *= 1 + skill(game, 'swimming') * 0.06;
  if (p.hunger <= 0) speed *= 0.8;

  game.sprinting = false;
  if (game.moving && input.sprint && !game.swimming && p.stamina > 1) {
    game.sprinting = true;
    speed *= 1.55 + skill(game, 'sprinting') * 0.03;
    p.stamina = Math.max(0, p.stamina - dt * (16 - skill(game, 'sprinting') * 0.8));
    addXp(game, 'sprinting', dt * 0.5);
  } else if (game.swimming) {
    p.stamina = Math.max(0, p.stamina - dt * Math.max(1.5, 5 - skill(game, 'swimming') * 0.35) * (game.moving ? 1 : 0.6));
    if (game.moving) addXp(game, 'swimming', dt * 0.9);
    if (p.stamina <= 0) {
      p.health = Math.max(0, p.health - dt * 4);
      game.lastCause = 'drown';
      if (game.blockMsgCd <= 0) { notify(game, 'EXHAUSTED! Get out of the water!', '#ff595e'); game.blockMsgCd = 3; }
    }
  } else {
    p.stamina = Math.min(maxSt, p.stamina + dt * (game.moving ? 9 : 14));
  }

  if (game.moving) {
    const nx = p.x + dx * speed * dt;
    const ny = p.y + dy * speed * dt;
    if (boxFree(game, nx, p.y)) p.x = nx;
    else blockedHint(game, nx, p.y);
    if (boxFree(game, p.x, ny)) p.y = ny;
    else blockedHint(game, p.x, ny);
    game.anim += dt * (game.sprinting ? 12 : 8);
  }

  // XP for climbing terrain, once per tile entered
  const now = playerTile(game);
  const idx = now.ty * game.world.W + now.tx;
  if (idx !== game.lastTileIdx) {
    game.lastTileIdx = idx;
    const nt = tileAt(game, now.tx, now.ty);
    if (nt === T.ROCK) addXp(game, 'climbing', 0.6);
    else if (nt === T.CLIFF) addXp(game, 'climbing', 3);
    else if (nt === T.ICEWALL) addXp(game, 'climbing', 4);
    if ((nt === T.DEEP || nt === T.SHALLOW) && t !== T.DEEP && t !== T.SHALLOW) sfx.splash();
    revealAround(game);
  }
}

/** @param {Game} game */
export function maxStamina(game) {
  return 100 + (game.attrs.end - 1) * 10;
}

/** Corners of the feet hitbox (8x6) at a position. */
const feetPts = (/** @type {number} */ x, /** @type {number} */ y) => [[x - 4, y - 6], [x + 3, y - 6], [x - 4, y - 1], [x + 3, y - 1]];

/** Tile indices the player's feet currently overlap. @param {Game} game */
export function feetTiles(game) {
  const p = game.run.player;
  return new Set(feetPts(p.x, p.y).map(([px, py]) => Math.floor(py / TILE) * game.world.W + Math.floor(px / TILE)));
}

/**
 * Make sure the player's feet are clear of tile (tx, ty), nudging them straight
 * back (away from where they face) if needed. Returns false if there's no room.
 * @param {Game} game @param {number} tx @param {number} ty
 */
export function stepOutOf(game, tx, ty) {
  if (!feetTiles(game).has(ty * game.world.W + tx)) return true;
  const p = game.run.player;
  let { x, y } = p;
  if (p.facing === 'up') y = (ty + 1) * TILE + 6;
  else if (p.facing === 'down') y = ty * TILE;
  else if (p.facing === 'left') x = (tx + 1) * TILE + 4;
  else x = tx * TILE - 4;
  const clear = feetPts(x, y).every(([px, py]) => {
    const ax = Math.floor(px / TILE);
    const ay = Math.floor(py / TILE);
    return !(ax === tx && ay === ty) && canEnter(game, ax, ay);
  });
  if (!clear) return false;
  p.x = x;
  p.y = y;
  return true;
}

/**
 * Feet hitbox is clear at (x, y)? Tiles the feet already overlap never block,
 * so the player can always step out of something (e.g. a wall built underfoot).
 * @param {Game} game @param {number} x @param {number} y
 */
function boxFree(game, x, y) {
  const here = feetTiles(game);
  return feetPts(x, y).every(([px, py]) => {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    return canEnter(game, tx, ty) || here.has(ty * game.world.W + tx);
  });
}

/** Explain why the player can't go somewhere (cliffs). */
function blockedHint(/** @type {Game} */ game, /** @type {number} */ x, /** @type {number} */ y) {
  if (game.blockMsgCd > 0) return;
  const t = tileAt(game, Math.floor(x / TILE), Math.floor((y - 3) / TILE));
  if (t === T.CLIFF || t === T.ICEWALL) {
    const need = TILE_INFO[t].climb;
    notify(game, `${TILE_INFO[t].name}: needs CLIMBING ${need} (you: ${skill(game, 'climbing')})`, '#ffbe3b');
    game.blockMsgCd = 4;
  }
}

// ---------------------------------------------------------------------------
// Saving & ending snapshot
// ---------------------------------------------------------------------------
/** @param {Game} game */
export function saveGame(game) {
  game.run.explored = bytesToB64(game.explored);
  saveRun(game.run);
}

/** @param {Game} game @returns {import('../../endings/registry.js').Snapshot} */
export function snapshot(game) {
  const m = game.run.minutes;
  const { tx, ty } = playerTile(game);
  const s = game.world.pois.summit;
  return {
    day: C.dayOf(m),
    hour: C.hourOf(m),
    attrs: game.attrs,
    flags: game.run.flags,
    campLevel: campInfo(game, tx, ty).level,
    nearBeacon: Math.hypot(tx - s.x, ty - s.y) <= 3,
    atPass: tileAt(game, tx, ty) === T.PASS,
    cause: game.lastCause,
  };
}

export { isWater };
