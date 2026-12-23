// @ts-check
// Overworld renderer: ground tiles cached in 16x16-tile chunk canvases,
// objects/entities y-sorted from pre-rendered sprites, then lighting + weather.
import { W as VW, H as VH, makeRect } from '../../core/draw.js';
import { T, O, TILE, isWater } from '../../world/tiles.js';
import { hash2 } from '../../world/rng.js';
import * as C from '../../sim/clock.js';
import { objAt, bushRipe, knowsNightshade, tileAt } from './game.js';

/** @typedef {import('./game.js').Game} Game */

const CH = 16; // tiles per chunk side
const CPX = CH * TILE;

/** @param {number} w @param {number} h @param {(R: (x: number, y: number, w: number, h: number, c: string) => void) => void} fn */
function mk(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const cx = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  fn((x, y, ww, hh, col) => { cx.fillStyle = col; cx.fillRect(x, y, ww, hh); });
  return c;
}

// ---------------------------------------------------------------------------
// Static sprites (anchor = bottom-centre of the tile)
// ---------------------------------------------------------------------------
function buildSprites() {
  /** @param {boolean} snowy */
  const pine = (snowy) => mk(22, 34, (R) => {
    R(5, 31, 12, 3, 'rgba(0,0,0,0.22)');
    R(10, 25, 3, 7, '#5c361a');
    R(11, 25, 1, 7, '#7a4a26');
    const tiers = [[0, 10, 10], [7, 18, 15], [14, 27, 21]];
    for (const [top, bot, maxW] of tiers) {
      for (let r = top; r < bot; r += 1) {
        const w = Math.max(2, Math.round(((r - top + 2) / (bot - top + 1)) * maxW));
        const x = 11 - Math.floor(w / 2);
        R(x, r, Math.ceil(w / 2), 1, '#2d7a4f');
        R(11, r, Math.floor(w / 2), 1, '#1f5e3b');
      }
      R(9, top + 3, 2, 1, '#3ea368');
      R(7, bot - 3, 2, 1, '#3ea368');
      if (snowy) {
        R(11 - Math.floor(maxW / 4), bot - 2, Math.floor(maxW / 2), 1, '#f2f7fb');
        R(10, top, 2, 2, '#ffffff');
      }
    }
  });
  const bush = (/** @type {string | null} */ berry) => mk(16, 14, (R) => {
    R(2, 11, 12, 3, 'rgba(0,0,0,0.2)');
    R(2, 4, 12, 8, '#2d7a4f');
    R(4, 2, 8, 4, '#3ea368');
    R(3, 5, 3, 2, '#4cb377');
    if (berry) for (const [x, y] of [[4, 6], [9, 4], [11, 8], [6, 9], [8, 7]]) R(x, y, 2, 2, berry);
  });
  return {
    pine: pine(false),
    pineSnow: pine(true),
    stump: mk(12, 8, (R) => { R(1, 5, 10, 3, 'rgba(0,0,0,0.2)'); R(2, 2, 8, 5, '#8f5a30'); R(3, 2, 6, 2, '#d4a373'); R(5, 2, 2, 1, '#a87a4f'); }),
    deadfall: mk(18, 10, (R) => {
      R(1, 7, 16, 3, 'rgba(0,0,0,0.18)');
      R(1, 4, 15, 3, '#6e4222'); R(1, 4, 15, 1, '#9c6234'); R(0, 4, 2, 3, '#d4a373');
      R(4, 1, 2, 4, '#7a4a26'); R(10, 2, 2, 3, '#7a4a26'); R(13, 6, 4, 2, '#5c361a');
    }),
    bushRipe: bush('#e63946'),
    bushToxic: bush('#9b4fd1'),
    bushPicked: bush(null),
    boulder: mk(18, 14, (R) => {
      R(2, 11, 14, 3, 'rgba(0,0,0,0.22)');
      R(3, 3, 12, 9, '#687985'); R(1, 6, 16, 6, '#5a6873'); R(4, 2, 9, 3, '#97a7b5'); R(5, 3, 4, 1, '#b9c6d1'); R(3, 10, 12, 2, '#4e5d69');
    }),
    stones: mk(14, 8, (R) => {
      R(2, 4, 4, 3, '#7b8894'); R(2, 4, 3, 1, '#a9b5c0'); R(7, 5, 3, 2, '#6b7884'); R(9, 2, 4, 3, '#8a97a3'); R(9, 2, 3, 1, '#b9c6d1');
    }),
    herb: mk(10, 12, (R) => {
      R(4, 4, 2, 8, '#3f8f3f'); R(1, 6, 4, 2, '#4cb377'); R(5, 3, 4, 2, '#4cb377'); R(2, 3, 2, 2, '#a8d8ff'); R(6, 1, 2, 2, '#ffffff'); R(1, 5, 1, 1, '#a8d8ff');
    }),
    reeds: mk(12, 16, (R) => {
      for (const [x, h] of [[2, 12], [5, 15], [8, 11], [10, 13]]) { R(x, 16 - h, 1, h, '#6b8f3a'); R(x, 16 - h, 1, 3, '#7a4a26'); }
      R(3, 9, 1, 7, '#88a94a');
    }),
    tallgrass: mk(12, 10, (R) => {
      for (const [x, h] of [[1, 6], [3, 9], [5, 7], [7, 10], [9, 6], [10, 8]]) R(x, 10 - h, 1, h, x % 3 ? '#8fd16a' : '#6fb84d');
    }),
    planeTail: mk(20, 26, (R) => {
      R(2, 22, 16, 3, 'rgba(255,255,255,0.5)');
      for (let r = 0; r < 20; r++) { const w = 4 + Math.floor(r / 2); R(6 + Math.floor((20 - r) / 5), r + 2, w, 1, '#ffbe3b'); }
      R(7, 4, 7, 4, '#e63946'); R(9, 14, 10, 2, '#e09f1f'); R(12, 8, 2, 8, '#d49a1a');
      R(3, 22, 15, 2, '#d6f5ff');
    }),
    crate: mk(14, 13, (R) => {
      R(1, 10, 12, 3, 'rgba(0,0,0,0.2)'); R(1, 2, 12, 9, '#6e431c'); R(2, 3, 10, 7, '#b87d3e'); R(2, 6, 10, 1, '#6e431c'); R(6, 3, 1, 7, '#6e431c'); R(2, 3, 10, 1, '#e0a967');
    }),
    crateOpen: mk(14, 13, (R) => {
      R(1, 10, 12, 3, 'rgba(0,0,0,0.2)'); R(1, 4, 12, 7, '#6e431c'); R(2, 5, 10, 5, '#3b2414'); R(0, 1, 13, 3, '#b87d3e');
    }),
    tent: mk(20, 16, (R) => {
      R(1, 13, 18, 3, 'rgba(0,0,0,0.2)');
      for (let r = 0; r < 12; r++) { const hw = Math.floor(r * 0.8) + 1; R(10 - hw, 2 + r, hw * 2, 1, r % 3 === 0 ? '#a8565b' : '#94484d'); }
      R(9, 8, 3, 6, '#2a1e1e'); R(4, 10, 3, 2, '#6b5d4f'); R(14, 6, 2, 3, '#6b5d4f'); R(10, 0, 1, 3, '#6e4222');
    }),
    shelter: mk(20, 18, (R) => {
      R(1, 15, 18, 3, 'rgba(0,0,0,0.22)');
      for (let r = 0; r < 13; r++) R(3 + r, 2 + r, 4, 1, r % 2 ? '#6e4222' : '#8f5a30');
      for (let r = 0; r < 13; r++) R(2, 2 + r, 1 + r, 1, r % 3 === 0 ? '#2d7a4f' : '#3f8f3f');
      R(1, 1, 3, 15, '#5c361a'); R(16, 13, 3, 3, '#5c361a');
    }),
    cache: mk(14, 18, (R) => {
      R(2, 15, 10, 3, 'rgba(0,0,0,0.2)'); R(2, 9, 2, 8, '#5c361a'); R(10, 9, 2, 8, '#5c361a');
      R(1, 2, 12, 8, '#8f5a30'); R(1, 2, 12, 2, '#b07a45'); R(0, 0, 14, 3, '#5a6873'); R(6, 5, 2, 2, '#3b2414');
    }),
    wall: mk(16, 16, (R) => {
      R(0, 13, 16, 3, 'rgba(0,0,0,0.22)');
      for (let x = 0; x < 16; x += 4) { R(x, 2, 3, 12, '#8f5a30'); R(x, 2, 1, 12, '#b07a45'); R(x + 1, 0, 1, 2, '#6e4222'); }
      R(0, 6, 16, 1, '#5c361a'); R(0, 10, 16, 1, '#5c361a');
    }),
    tripwire: mk(16, 10, (R) => {
      R(1, 2, 2, 8, '#6e4222'); R(13, 2, 2, 8, '#6e4222'); R(3, 4, 10, 1, '#d6d0c0'); R(7, 5, 2, 2, '#c0c8d0');
    }),
    firePit: mk(16, 10, (R) => {
      R(1, 7, 14, 3, 'rgba(0,0,0,0.2)'); for (const [x, y] of [[1, 5], [4, 7], [9, 7], [12, 5], [3, 3], [11, 3]]) { R(x, y, 3, 2, '#7b8894'); R(x, y, 2, 1, '#a9b5c0'); }
      R(5, 4, 6, 3, '#3a3a3a'); R(6, 4, 4, 2, '#555');
    }),
  };
}

// ---------------------------------------------------------------------------
// Ground tile painter (into chunk canvases)
// ---------------------------------------------------------------------------
/**
 * @param {CanvasRenderingContext2D} c
 * @param {import('../../world/generator.js').World} world
 * @param {number} tx @param {number} ty @param {number} ox @param {number} oy
 */
function paintTile(c, world, tx, ty, ox, oy) {
  const { W, H, tiles, seed } = world;
  const t = tiles[ty * W + tx];
  const R = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {string} */ col) => {
    c.fillStyle = col; c.fillRect(ox + x, oy + y, w, h);
  };
  const hh = (/** @type {number} */ k) => hash2(seed + k * 7919, tx, ty);
  const hi = (/** @type {number} */ k, /** @type {number} */ n) => Math.floor(hh(k) * n);
  const nb = (/** @type {number} */ dx, /** @type {number} */ dy) => {
    const x = tx + dx; const y = ty + dy;
    return x < 0 || y < 0 || x >= W || y >= H ? t : tiles[y * W + x];
  };

  switch (t) {
    case T.DEEP:
      R(0, 0, 16, 16, '#1e6fbf');
      if (hh(1) < 0.5) R(hi(2, 12), hi(3, 15), 4, 1, '#2a80cf');
      if (hh(4) < 0.4) R(hi(5, 13), hi(6, 15), 3, 1, '#175a9e');
      break;
    case T.SHALLOW:
      R(0, 0, 16, 16, '#3f9ad8');
      R(hi(1, 11), hi(2, 14), 5, 1, '#6cbdec');
      if (hh(3) < 0.5) R(hi(4, 14), hi(5, 14), 2, 1, '#8aa98a');
      break;
    case T.SAND:
      R(0, 0, 16, 16, '#e3cf94');
      for (let k = 0; k < 4; k++) R(hi(k, 15), hi(k + 9, 15), 1, 1, k % 2 ? '#cdb877' : '#f3e3b0');
      break;
    case T.GRASS:
      R(0, 0, 16, 16, '#58b847');
      for (let k = 0; k < 5; k++) R(hi(k, 15), hi(k + 9, 14), 1, 2, k % 2 ? '#6fcf55' : '#4aa13d');
      break;
    case T.MEADOW:
      R(0, 0, 16, 16, '#6cc24e');
      for (let k = 0; k < 3; k++) R(hi(k, 15), hi(k + 9, 14), 1, 2, '#84d665');
      for (let k = 0; k < 2; k++) R(hi(k + 20, 14), hi(k + 30, 14), 2, 2, ['#ffffff', '#fff6a1', '#ff9ec7', '#a8d8ff'][hi(k + 40, 4)]);
      break;
    case T.FOREST:
      R(0, 0, 16, 16, '#3f8f3f');
      for (let k = 0; k < 5; k++) R(hi(k, 15), hi(k + 9, 15), 2, 1, k % 2 ? '#357a35' : '#4c9e47');
      break;
    case T.DIRT:
      R(0, 0, 16, 16, '#a07a4f');
      for (let k = 0; k < 4; k++) R(hi(k, 15), hi(k + 9, 15), 2, 1, k % 2 ? '#8a6640' : '#b88d5c');
      break;
    case T.ROCK:
      R(0, 0, 16, 16, '#8a97a3');
      R(hi(1, 10), hi(2, 12), 5, 1, '#6b7884');
      R(hi(3, 12), hi(4, 12), 1, 3, '#6b7884');
      R(hi(5, 12), hi(6, 14), 3, 1, '#a9b5c0');
      break;
    case T.CLIFF:
      R(0, 0, 16, 16, '#5a6873');
      R(0, 3, 16, 1, '#8796a3'); R(0, 4, 16, 2, '#3c4650');
      R(0, 10, 16, 1, '#8796a3'); R(0, 11, 16, 2, '#3c4650');
      R(hi(1, 14), 6, 1, 4, '#46525d');
      break;
    case T.SNOW:
      R(0, 0, 16, 16, '#eef5fb');
      R(hi(1, 10), hi(2, 13), 6, 2, '#dbe8f2');
      if (hh(3) < 0.5) R(hi(4, 15), hi(5, 15), 1, 1, '#ffffff');
      break;
    case T.ICEWALL:
      R(0, 0, 16, 16, '#a9daf0');
      R(hi(1, 14), 0, 1, 16, '#e8f8ff'); R(hi(2, 14), 0, 1, 16, '#e8f8ff');
      R(hi(3, 12), hi(4, 12), 4, 1, '#7bbfdc');
      break;
    case T.PASS:
      R(0, 0, 16, 16, '#eef5fb');
      R(4, 0, 8, 16, '#f6e9bf');
      break;
    case T.FLOOR:
      R(0, 0, 16, 16, '#8b5a2b');
      R(0, 5, 16, 1, '#6e4422'); R(0, 11, 16, 1, '#6e4422');
      break;
    default:
      R(0, 0, 16, 16, '#58b847');
  }

  // Edges
  if (isWater(t)) {
    if (!isWater(nb(0, -1))) { R(0, 0, 16, 2, '#d6f5ff'); R(0, 2, 16, 1, '#8fd3f5'); }
    if (t === T.DEEP && nb(0, -1) === T.SHALLOW) R(0, 0, 16, 1, '#3f9ad8');
  } else {
    if (isWater(nb(0, 1))) R(0, 14, 16, 2, t === T.SAND ? '#c9b177' : '#5e432c');
    if (t !== T.CLIFF && nb(0, -1) === T.CLIFF) R(0, 0, 16, 3, 'rgba(0,0,0,0.18)');
  }
}

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------
/**
 * @param {CanvasRenderingContext2D} g
 * @param {Game} game
 */
export function createRenderer(g, game) {
  const rect = makeRect(g);
  const world = game.world;
  /** @type {Map<number, HTMLCanvasElement>} */
  const chunks = new Map();
  const S = buildSprites();
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VW;
  lightCanvas.height = VH;
  const lg = /** @type {CanvasRenderingContext2D} */ (lightCanvas.getContext('2d'));
  /** @type {{ x: number, y: number, s: number, v: number }[]} */
  const drops = [];

  /** @param {number} cx @param {number} cy */
  function getChunk(cx, cy) {
    const key = cy * 1000 + cx;
    let c = chunks.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = CPX;
      c.height = CPX;
      const cg = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
      for (let y = 0; y < CH; y++) {
        for (let x = 0; x < CH; x++) {
          const tx = cx * CH + x;
          const ty = cy * CH + y;
          if (tx < world.W && ty < world.H) paintTile(cg, world, tx, ty, x * TILE, y * TILE);
        }
      }
      chunks.set(key, c);
    }
    return c;
  }

  /** Draw a cached sprite anchored at a tile's bottom-centre. */
  function spr(/** @type {HTMLCanvasElement} */ img, /** @type {number} */ wx, /** @type {number} */ wy, /** @type {number} */ camX, /** @type {number} */ camY, dx = 0) {
    g.drawImage(img, Math.round(wx - img.width / 2 - camX + dx), Math.round(wy - img.height - camY));
  }

  // ---- Dynamic sprites --------------------------------------------------------
  function drawPlayer(/** @type {number} */ sx, /** @type {number} */ sy) {
    const p = game.run.player;
    const f = Math.floor(game.anim) % 2;
    const moving = game.moving;
    const fx = Math.round(sx);
    const fy = Math.round(sy);
    if (game.swimming) {
      // Horizontal swimmer: unmistakable in water (design §2)
      g.save();
      const left = p.facing === 'left';
      g.translate(fx, fy - 6);
      if (left) g.scale(-1, 1);
      const kick = f;
      const bob = Math.round(Math.sin(game.time * 8));
      rect(-10, 1 + kick + bob, 6, 2, '#2b4c7e');
      rect(-9, 3 - kick + bob, 5, 2, '#1e3557');
      rect(-4, 0 + bob, 11, 4, '#e63946');
      rect(-2, -2 + bob, 5, 2, '#d97706');
      if (f === 0) { rect(5, -2 + bob, 6, 2, '#f97316'); rect(10, -2 + bob, 2, 2, '#fbd3a9'); }
      else { rect(4, 2 + bob, 6, 2, '#f97316'); rect(9, 3 + bob, 2, 2, '#fbd3a9'); }
      rect(6, -4 + bob, 4, 4, '#fbd3a9');
      rect(5, -6 + bob, 5, 2, '#ffbe3b');
      rect(9, -3 + bob, 1, 1, '#111');
      rect(-12, 5, 26, 1, 'rgba(214,245,255,0.8)');
      g.restore();
      return;
    }
    const wade = game.wading;
    const bob = moving && f ? -1 : 0;
    const top = fy - 18 + bob;
    rect(fx - 5, fy - 2, 10, 3, 'rgba(0,0,0,0.25)');
    // legs
    if (!wade) {
      if (p.facing === 'left' || p.facing === 'right') {
        rect(fx - 3 + (moving ? (f ? -1 : 1) : 0), fy - 6, 2, 6, '#2b4c7e');
        rect(fx + 1 - (moving ? (f ? -1 : 1) : 0), fy - 6, 2, 6, '#1e3557');
      } else {
        rect(fx - 3, fy - 6, 2, moving && f ? 5 : 6, '#2b4c7e');
        rect(fx + 1, fy - 6, 2, moving && !f ? 5 : 6, '#1e3557');
      }
    }
    // torso / jacket
    rect(fx - 4, top + 6, 8, 7, '#e63946');
    rect(fx - 4, top + 12, 8, 1, '#b82d38');
    if (p.facing === 'up') { rect(fx - 3, top + 6, 6, 6, '#d97706'); rect(fx - 3, top + 6, 6, 1, '#f59e0b'); }
    else if (p.facing === 'left') rect(fx + 2, top + 7, 3, 5, '#d97706');
    else if (p.facing === 'right') rect(fx - 5, top + 7, 3, 5, '#d97706');
    // arms
    const swing = moving ? (f ? 1 : -1) : 0;
    rect(fx - 5, top + 7 + swing, 1, 5, '#f97316');
    rect(fx + 4, top + 7 - swing, 1, 5, '#f97316');
    // head
    rect(fx - 3, top, 6, 6, '#fbd3a9');
    rect(fx - 3, top - 1, 6, 2, '#ffbe3b');
    if (p.facing === 'down') { rect(fx - 2, top + 3, 1, 1, '#111'); rect(fx + 1, top + 3, 1, 1, '#111'); }
    else if (p.facing === 'up') rect(fx - 3, top, 6, 4, '#ffbe3b');
    else if (p.facing === 'left') { rect(fx - 2, top + 3, 1, 1, '#111'); rect(fx + 1, top, 2, 4, '#ffbe3b'); }
    else { rect(fx + 1, top + 3, 1, 1, '#111'); rect(fx - 3, top, 2, 4, '#ffbe3b'); }
    // torch
    if (p.torch > 0) {
      const hx = p.facing === 'left' ? fx - 7 : fx + 5;
      rect(hx, top + 5, 2, 6, '#6e4222');
      const fl = Math.sin(game.time * 20) > 0 ? 1 : 0;
      rect(hx - 1, top + 1 - fl, 4, 4 + fl, '#ff6b1a');
      rect(hx, top + 2, 2, 2, '#ffd166');
    }
    if (wade) {
      rect(fx - 7, fy - 7, 14, 1, 'rgba(214,245,255,0.9)');
      rect(fx - 6, fy - 6, 12, 6, 'rgba(63,154,216,0.85)');
    }
  }

  /** @param {any} a @param {number} sx @param {number} sy */
  function drawAnimal(a, sx, sy) {
    const f = Math.floor(a.anim) % 2 && a.moving ? 1 : 0;
    g.save();
    g.translate(Math.round(sx), Math.round(sy));
    if (a.flip) g.scale(-1, 1);
    const water = isWater(tileAt(game, Math.floor(a.x / TILE), Math.floor(a.y / TILE)));
    if (a.type === 'raccoon') {
      rect(-6, -2, 12, 2, 'rgba(0,0,0,0.2)');
      rect(-6, -7, 10, 5, '#7b8088'); rect(-9, -8, 4, 2, '#5a5e66'); rect(-10, -7, 2, 2, '#2b2e33');
      rect(3, -9, 5, 5, '#8a8f98'); rect(4, -7, 4, 1, '#1f2126'); rect(7, -6, 2, 1, '#111');
      rect(-4 + f, -2, 2, 2, '#4a4e55'); rect(1 - f, -2, 2, 2, '#4a4e55');
    } else if (a.type === 'goose') {
      rect(-5, -2, 10, 2, 'rgba(0,0,0,0.15)');
      rect(-5, -7, 9, 5, '#f2f2f2'); rect(-5, -5, 8, 2, '#d0d4d8');
      rect(3, -13, 2, 7, '#222'); rect(3, -14, 4, 3, '#222'); rect(6, -13, 3, 1, '#ff9f1c'); rect(4, -12, 1, 1, '#fff');
      if (!water) { rect(-2 + f, -2, 1, 2, '#ff9f1c'); rect(1 - f, -2, 1, 2, '#ff9f1c'); }
      if (a.state === 'chase') rect(-1, -20, 3, 4, '#ff595e');
    } else if (a.type === 'wolf') {
      rect(-8, -2, 16, 2, 'rgba(0,0,0,0.22)');
      rect(-8, -9, 13, 6, '#7d8692'); rect(-8, -9, 13, 2, '#a3acb7'); rect(-11, -10, 4, 2, '#6b7480');
      rect(4, -12, 6, 6, '#8a939e'); rect(5, -14, 2, 2, '#6b7480'); rect(9, -9, 3, 2, '#a3acb7'); rect(8, -11, 1, 1, a.state === 'chase' ? '#ffd166' : '#111');
      if (!water) { rect(-7 + f, -3, 2, 3, '#5a636e'); rect(-3 - f, -3, 2, 3, '#5a636e'); rect(1 + f, -3, 2, 3, '#5a636e'); }
    } else if (a.type === 'bear') {
      rect(-12, -3, 24, 3, 'rgba(0,0,0,0.25)');
      const by = water ? 4 : 0;
      rect(-12, -14 + by, 18, 11, '#5c3822'); rect(-6, -16 + by, 10, 4, '#4a2c1a');
      rect(5, -15 + by, 9, 9, '#5c3822'); rect(6, -17 + by, 3, 2, '#5c3822'); rect(11, -11 + by, 4, 3, '#a47551'); rect(14, -11 + by, 1, 1, '#111');
      rect(9, -13 + by, 2, 2, a.state === 'charge' || a.state === 'windup' ? '#ff595e' : '#fff');
      if (!water) { rect(-11 + f * 2, -4, 4, 4, '#3b2416'); rect(1 - f * 2, -4, 4, 4, '#3b2416'); }
      else rect(-14, -2, 30, 1, 'rgba(214,245,255,0.8)');
      if (a.state === 'windup') { rect(0, -28, 3, 7, '#ff595e'); rect(0, -19, 3, 2, '#ff595e'); }
    }
    g.restore();
  }

  /** @param {import('../../state/run.js').Structure} s @param {number} camX @param {number} camY */
  function drawStructure(s, camX, camY) {
    const wx = s.x * TILE + 8;
    const wy = s.y * TILE + 16;
    if (s.type === 'campfire') {
      spr(S.firePit, wx, wy - 2, camX, camY);
      if (s.lit) {
        const sx = Math.round(wx - camX);
        const sy = Math.round(wy - 6 - camY);
        const fl = Math.floor(game.time * 12 + s.id) % 3;
        rect(sx - 4, sy - 8 - fl, 8, 8 + fl, '#ff6b1a');
        rect(sx - 2, sy - 11 - (fl === 1 ? 1 : 0), 4, 5, '#ff9f1c');
        rect(sx - 1, sy - 6, 3, 4, '#ffd166');
        if (Math.random() < 0.15) game.particles.push({ x: wx + (Math.random() - 0.5) * 6, y: wy - 16, vx: (Math.random() - 0.5) * 6, vy: -18, life: 0.8, c: '#ffbe3b', s: 1 });
      }
    } else {
      const img = { shelter: S.shelter, cache: S.cache, wall: S.wall, tripwire: S.tripwire }[s.type];
      if (img) spr(img, wx, wy, camX, camY);
    }
  }

  function drawStation(/** @type {number} */ camX, /** @type {number} */ camY) {
    const st = world.pois.station;
    const x = Math.round(st.x * TILE - camX);
    const y = Math.round(st.y * TILE - camY);
    rect(x - 2, y + 44, 84, 6, 'rgba(0,0,0,0.22)');
    rect(x, y + 10, 80, 38, '#8f5a30');
    for (let r = 14; r < 48; r += 6) rect(x, y + r, 80, 1, '#6e4222');
    rect(x - 4, y - 2, 88, 14, '#2f5d3a'); rect(x - 4, y - 2, 88, 3, '#3f7a4c'); rect(x - 4, y + 10, 88, 2, '#1f3f27');
    rect(x + 34, y + 28, 12, 20, '#3b2414'); rect(x + 35, y + 29, 10, 18, '#5c3a1d');
    rect(x + 8, y + 22, 14, 10, '#d6f5ff'); rect(x + 14, y + 22, 2, 10, '#6e4222'); rect(x + 58, y + 22, 14, 10, '#d6f5ff'); rect(x + 64, y + 22, 2, 10, '#6e4222');
    rect(x + 22, y + 13, 36, 8, '#e6be8a'); rect(x + 24, y + 15, 32, 4, '#3b2414');
    rect(x + 70, y - 26, 2, 26, '#8a97a3'); rect(x + 66, y - 26, 10, 2, '#8a97a3');
    if (game.run.flags.radioRepaired && Math.floor(game.time * 2) % 2) rect(x + 70, y - 29, 2, 3, '#ff595e');
  }

  function drawBeacon(/** @type {number} */ wx, /** @type {number} */ wy, /** @type {number} */ camX, /** @type {number} */ camY) {
    const x = Math.round(wx - camX);
    const y = Math.round(wy - camY);
    rect(x - 6, y - 3, 12, 3, 'rgba(0,0,0,0.2)');
    rect(x - 4, y - 6, 8, 4, '#5a6873');
    rect(x - 1, y - 30, 2, 26, '#8a97a3');
    rect(x - 3, y - 34, 6, 5, '#3c4650');
    const on = game.run.flags.radioRepaired && Math.floor(game.time * 2.5) % 2 === 0;
    rect(x - 2, y - 33, 4, 3, on ? '#ff595e' : '#6b1d1d');
  }

  function drawPass(/** @type {number} */ camX, /** @type {number} */ camY) {
    const ps = world.pois.pass;
    const x = Math.round(ps.x * TILE + 8 - camX);
    const y = Math.round(ps.y * TILE + 14 - camY);
    rect(x, y - 20, 2, 20, '#5c361a');
    const wave = Math.floor(game.time * 4) % 2;
    rect(x + 2, y - 20, 8, 5 + wave, '#ffbe3b');
  }

  // ---- Main render ------------------------------------------------------------
  /** @param {{ tx: number, ty: number } | null} target */
  function render(target) {
    const p = game.run.player;
    const mapW = world.W * TILE;
    const mapH = world.H * TILE;
    const camX = Math.round(Math.max(0, Math.min(mapW - VW, p.x - VW / 2)));
    const camY = Math.round(Math.max(0, Math.min(mapH - VH, p.y - 10 - VH / 2)));
    game.cam = { x: camX, y: camY };

    g.save();
    if (game.chop && game.chop.shake > 0) game.chop.shake -= 1 / 60;

    // Ground chunks
    const c0 = Math.floor(camX / CPX);
    const c1 = Math.floor((camX + VW) / CPX);
    const r0 = Math.floor(camY / CPX);
    const r1 = Math.floor((camY + VH) / CPX);
    for (let cy = r0; cy <= r1; cy++) {
      for (let cx = c0; cx <= c1; cx++) {
        g.drawImage(getChunk(cx, cy), cx * CPX - camX, cy * CPX - camY);
      }
    }

    // Visible tile range (+margins for tall sprites)
    const tx0 = Math.max(0, Math.floor(camX / TILE) - 1);
    const tx1 = Math.min(world.W - 1, Math.floor((camX + VW) / TILE) + 1);
    const ty0 = Math.max(0, Math.floor(camY / TILE) - 1);
    const ty1 = Math.min(world.H - 1, Math.floor((camY + VH) / TILE) + 3);

    // Water sparkle
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const t = world.tiles[ty * world.W + tx];
        if (t !== T.DEEP && t !== T.SHALLOW) continue;
        const h = hash2(world.seed, tx, ty);
        if (h < 0.3) {
          const ph = (game.time * 0.6 + h * 10) % 1;
          if (ph < 0.5) rect(tx * TILE - camX + Math.floor(h * 30) % 12, ty * TILE - camY + Math.floor(h * 97) % 13, ph < 0.25 ? 2 : 3, 1, '#d6f5ff');
        }
      }
    }

    // Y-sorted draw list
    /** @type {{ y: number, d: () => void }[]} */
    const list = [];
    const snowy = C.seasonOf(C.dayOf(game.run.minutes)) === 'frost' || C.seasonOf(C.dayOf(game.run.minutes)) === 'blizzard';
    const foraging = knowsNightshade(game);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const o = objAt(game, tx, ty);
        if (!o) continue;
        const wx = tx * TILE + 8;
        const wy = ty * TILE + 16;
        const i = ty * world.W + tx;
        let img = null;
        switch (o) {
          case O.PINE: {
            const high = world.elev[i] > 0.62;
            img = snowy || high ? S.pineSnow : S.pine;
            const shake = game.chop && game.chop.i === i && game.chop.shake > 0 ? (Math.random() < 0.5 ? -1 : 1) : 0;
            const im = img;
            list.push({ y: wy, d: () => spr(im, wx, wy, camX, camY, shake) });
            continue;
          }
          case O.STUMP: img = S.stump; break;
          case O.DEADFALL: img = S.deadfall; break;
          case O.BUSH: img = bushRipe(game, i) ? S.bushRipe : S.bushPicked; break;
          case O.BUSH_TOXIC: img = bushRipe(game, i) ? (foraging ? S.bushToxic : S.bushRipe) : S.bushPicked; break;
          case O.BOULDER: img = S.boulder; break;
          case O.STONES: img = S.stones; break;
          case O.HERB: img = S.herb; break;
          case O.REEDS: img = S.reeds; break;
          case O.TALLGRASS: img = S.tallgrass; break;
          case O.PLANE_TAIL: img = S.planeTail; break;
          case O.CRATE: img = game.run.deltas[i] && game.run.deltas[i].looted ? S.crateOpen : S.crate; break;
          case O.TENT_RUIN: img = S.tent; break;
          case O.BEACON: list.push({ y: wy, d: () => drawBeacon(wx, wy, camX, camY) }); continue;
          default: continue; // STATION drawn separately
        }
        const im = img;
        list.push({ y: wy - (o === O.STUMP || o === O.STONES || o === O.TALLGRASS ? 8 : 0), d: () => spr(im, wx, wy, camX, camY) });
      }
    }
    for (const s of game.run.structures) {
      if (s.x < tx0 - 1 || s.x > tx1 + 1 || s.y < ty0 - 1 || s.y > ty1 + 1) continue;
      list.push({ y: s.y * TILE + (s.type === 'tripwire' ? 8 : 16), d: () => drawStructure(s, camX, camY) });
    }
    const st = world.pois.station;
    if (st.x * TILE < camX + VW + 40 && st.x * TILE + 90 > camX && st.y * TILE < camY + VH + 60 && st.y * TILE + 60 > camY) {
      list.push({ y: (st.y + st.h) * TILE, d: () => drawStation(camX, camY) });
    }
    const ps = world.pois.pass;
    if (ps.y * TILE < camY + VH && Math.abs(ps.x * TILE - camX - VW / 2) < VW) list.push({ y: ps.y * TILE + 14, d: () => drawPass(camX, camY) });
    for (const a of game.wildlife) {
      if (a.x < camX - 30 || a.x > camX + VW + 30 || a.y < camY - 30 || a.y > camY + VH + 30) continue;
      list.push({ y: a.y, d: () => drawAnimal(a, a.x - camX, a.y - camY) });
    }
    list.push({ y: p.y, d: () => drawPlayer(p.x - camX, p.y - camY) });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) it.d();

    // Target marker
    if (target && game.mode === 'play') {
      const x = target.tx * TILE - camX;
      const y = target.ty * TILE - camY;
      const blink = Math.floor(game.time * 3) % 2 ? 1 : 0;
      const col = 'rgba(255,255,255,0.85)';
      rect(x - blink, y - blink, 4, 1, col); rect(x - blink, y - blink, 1, 4, col);
      rect(x + 12 + blink, y - blink, 4, 1, col); rect(x + 15 + blink, y - blink, 1, 4, col);
      rect(x - blink, y + 15 + blink, 4, 1, col); rect(x - blink, y + 12 + blink, 1, 4, col);
      rect(x + 12 + blink, y + 15 + blink, 4, 1, col); rect(x + 15 + blink, y + 12 + blink, 1, 4, col);
    }

    // Particles
    for (const pt of game.particles) rect(pt.x - camX, pt.y - camY, pt.s, pt.s, pt.c);

    // Season & weather tint
    const day = C.dayOf(game.run.minutes);
    const season = C.seasonOf(day);
    if (season === 'frost') rect(0, 0, VW, VH, 'rgba(235,245,255,0.12)');
    if (game.weather === 'rain' || game.weather === 'cloudy') rect(0, 0, VW, VH, game.weather === 'rain' ? 'rgba(40,60,90,0.16)' : 'rgba(60,70,90,0.08)');
    if (game.weather === 'blizzard') rect(0, 0, VW, VH, 'rgba(220,232,245,0.3)');

    // Dusk / dawn warmth
    const light = C.lightLevel(game.run.minutes);
    if (light > 0.05 && light < 0.95) rect(0, 0, VW, VH, `rgba(255,120,50,${(0.14 * (1 - Math.abs(light - 0.5) * 2)).toFixed(3)})`);

    // Night lighting
    const dark = (1 - light) * 0.86;
    if (dark > 0.02) {
      lg.globalCompositeOperation = 'source-over';
      lg.clearRect(0, 0, VW, VH);
      lg.fillStyle = `rgba(6,10,34,${dark.toFixed(3)})`;
      lg.fillRect(0, 0, VW, VH);
      lg.globalCompositeOperation = 'destination-out';
      const hole = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r) => {
        const gr = lg.createRadialGradient(x, y, r * 0.2, x, y, r);
        gr.addColorStop(0, 'rgba(0,0,0,1)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        lg.fillStyle = gr;
        lg.fillRect(x - r, y - r, r * 2, r * 2);
      };
      hole(p.x - camX, p.y - 10 - camY, 26 + (game.attrs.wis - 1) * 8 + (p.torch > 0 ? 62 + Math.sin(game.time * 9) * 3 : 0));
      for (const s of game.run.structures) {
        if (s.type === 'campfire' && s.lit) hole(s.x * TILE + 8 - camX, s.y * TILE + 8 - camY, 84 + Math.sin(game.time * 7 + s.id) * 4);
      }
      if (game.run.flags.radioRepaired) {
        const b = world.pois.summit;
        if (Math.floor(game.time * 2.5) % 2 === 0) hole(b.x * TILE + 8 - camX, b.y * TILE - 16 - camY, 30);
      }
      g.drawImage(lightCanvas, 0, 0);
      // Warm glow over fires
      g.globalCompositeOperation = 'lighter';
      for (const s of game.run.structures) {
        if (s.type !== 'campfire' || !s.lit) continue;
        const x = s.x * TILE + 8 - camX;
        const y = s.y * TILE + 8 - camY;
        const gr = g.createRadialGradient(x, y, 2, x, y, 46);
        gr.addColorStop(0, 'rgba(255,140,40,0.22)');
        gr.addColorStop(1, 'rgba(255,140,40,0)');
        g.fillStyle = gr;
        g.fillRect(x - 46, y - 46, 92, 92);
      }
      g.globalCompositeOperation = 'source-over';
    }

    // Weather particles (screen space)
    const want = game.weather === 'rain' ? 90 : game.weather === 'snow' ? 70 : game.weather === 'blizzard' ? 220 : 0;
    while (drops.length < want) drops.push({ x: Math.random() * VW, y: Math.random() * VH, s: Math.random(), v: 0.6 + Math.random() * 0.6 });
    drops.length = Math.min(drops.length, want);
    for (const d of drops) {
      if (game.weather === 'rain') {
        d.y += 4.2 * d.v; d.x -= 1.2 * d.v;
        rect(d.x, d.y, 1, 4, 'rgba(168,216,255,0.6)');
      } else {
        const wind = game.weather === 'blizzard' ? 3.5 : 0.4;
        d.y += 0.8 * d.v + (game.weather === 'blizzard' ? 1.2 : 0); d.x -= wind * d.v + Math.sin(game.time * 2 + d.s * 9) * 0.3;
        rect(d.x, d.y, d.s > 0.7 ? 2 : 1, d.s > 0.7 ? 2 : 1, 'rgba(255,255,255,0.9)');
      }
      if (d.y > VH) { d.y = -4; d.x = Math.random() * (VW + 60); }
      if (d.x < -4) d.x = VW + 2;
    }

    // Floating pickup text
    g.font = '8px "Press Start 2P", monospace';
    g.textAlign = 'center';
    for (const fl of game.floaters) {
      const a = Math.max(0, 1 - fl.t / 1.4);
      g.globalAlpha = a;
      g.fillStyle = '#0b1926';
      g.fillText(fl.text, Math.round(fl.x - camX) + 1, Math.round(fl.y - camY - fl.t * 14) + 1);
      g.fillStyle = fl.color;
      g.fillText(fl.text, Math.round(fl.x - camX), Math.round(fl.y - camY - fl.t * 14));
    }
    g.globalAlpha = 1;

    // Fishing bar
    const fsh = game.fishing;
    if (fsh) {
      const bx = Math.round(p.x - camX - 34);
      const by = Math.round(p.y - camY - 44);
      if (fsh.phase === 'wait') {
        const dots = '.'.repeat(1 + (Math.floor(game.time * 3) % 3));
        g.fillStyle = '#ffffff';
        g.fillText(dots, bx + 34, by + 8);
      } else if (fsh.phase === 'reel') {
        rect(bx - 2, by - 2, 72, 12, '#0b1926');
        rect(bx, by, 68, 8, '#143652');
        rect(bx + Math.round((fsh.zone.c - fsh.zone.w / 2) * 68), by, Math.max(2, Math.round(fsh.zone.w * 68)), 8, '#3be8b0');
        rect(bx + Math.round((fsh.zone.c - fsh.zone.w * 0.15) * 68), by, Math.max(1, Math.round(fsh.zone.w * 0.3 * 68)), 8, '#ffbe3b');
        rect(bx + Math.round(fsh.marker * 66), by - 3, 2, 14, '#ffffff');
        g.fillStyle = '#ff595e';
        g.fillText('!', bx + 34, by - 6);
      }
    }

    // Hurt flash + sleep fade
    if (game.hurtFlash > 0) rect(0, 0, VW, VH, `rgba(230,57,70,${Math.min(0.35, game.hurtFlash * 1.4).toFixed(2)})`);
    if (game.fade > 0) rect(0, 0, VW, VH, `rgba(0,0,0,${Math.min(1, game.fade).toFixed(2)})`);

    g.restore();
  }

  return { render };
}
