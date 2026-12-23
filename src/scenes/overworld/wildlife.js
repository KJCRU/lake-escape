// @ts-check
// Wildlife: spawned around the player by day/biome, simple state-machine AI.
// Grace periods (design §4): days 1-2 nuisance only (geese, raccoons),
// wolves + raids from day 3, bears from day 6.
import { T, TILE, isWater } from '../../world/tiles.js';
import { COVE_Y } from '../../world/generator.js';
import * as C from '../../sim/clock.js';
import { FOOD_IDS } from '../../state/items.js';
import {
  tileAt, objAt, animalCanEnter, skill, notify, addXp, hurt, count, addItem, itemName, sfx, nearLitFire,
} from './game.js';

/** @typedef {import('./game.js').Game} Game */

const SPEC = {
  raccoon: { speed: 46, detect: 6, w: 12, h: 8 },
  goose: { speed: 44, detect: 3.2, w: 10, h: 10 },
  wolf: { speed: 60, detect: 7, w: 16, h: 9 },
  bear: { speed: 72, detect: 6, w: 24, h: 14 },
};

let nextId = 1;
let spawnT = 0;

/** @param {Game} game @param {number} dt */
export function updateWildlife(game, dt) {
  const p = game.run.player;
  const day = C.dayOf(game.run.minutes);
  const night = C.isNight(game.run.minutes);
  const threat = C.threats(day);
  if (game.bearGrace > 0) game.bearGrace -= dt;

  // ---- Spawning --------------------------------------------------------------
  spawnT -= dt;
  if (spawnT <= 0) {
    spawnT = 1.2;
    const caps = {
      raccoon: night ? 3 : 1,
      goose: threat.geese ? 2 : 0,
      wolf: threat.wolves ? (night ? 3 : 1) + (day >= 9 ? 1 : 0) : 0,
      bear: threat.bears && game.bearGrace <= 0 ? (day >= 10 ? 2 : 1) : 0,
    };
    for (const type of /** @type {(keyof SPEC)[]} */ (['raccoon', 'goose', 'wolf', 'bear'])) {
      const have = game.wildlife.filter((a) => a.type === type).length;
      if (have < caps[type] && Math.random() < 0.35) trySpawn(game, type);
    }
  }

  // ---- AI ---------------------------------------------------------------------
  const stealth = 1 - Math.min(0.5, skill(game, 'stealth') * 0.06);
  const torch = p.torch > 0;
  const atFire = nearLitFire(game);

  for (let i = game.wildlife.length - 1; i >= 0; i--) {
    const a = game.wildlife[i];
    const spec = SPEC[/** @type {keyof SPEC} */ (a.type)];
    const dx = p.x - a.x;
    const dy = p.y - a.y;
    const dist = Math.hypot(dx, dy);
    a.t -= dt;
    a.cd = Math.max(0, (a.cd || 0) - dt);
    a.anim += dt * 8;

    if (dist > 36 * TILE || (a.state === 'flee' && a.t <= 0 && dist > 14 * TILE)) {
      game.wildlife.splice(i, 1);
      continue;
    }

    let detectR = spec.detect * TILE * stealth * (game.sprinting ? 1.35 : 1);
    if (a.type === 'wolf' && night) detectR *= 1.3;
    const detected = dist < detectR;
    if (!detected && dist < detectR * 1.5 && (a.type === 'wolf' || a.type === 'bear')) addXp(game, 'stealth', dt * 0.4);
    if (dist < (10 + skill(game, 'tracking') * 3) * TILE && skill(game, 'tracking') >= 1) addXp(game, 'tracking', dt * 0.05);

    let tx = 0;
    let ty = 0;
    let sp = spec.speed;

    switch (a.type) {
      case 'raccoon': {
        const hasFood = FOOD_IDS.some((id) => count(game, id));
        if (a.state !== 'flee' && torch && dist < 3 * TILE) { a.state = 'flee'; a.t = 3; }
        if (a.state === 'flee') { tx = -dx; ty = -dy; sp *= 1.2; }
        else if (hasFood && dist < 6 * TILE) {
          a.state = 'steal';
          tx = dx; ty = dy; sp *= 0.85;
          if (dist < 10) {
            const ids = FOOD_IDS.filter((id) => count(game, id));
            const id = ids[Math.floor(Math.random() * ids.length)];
            addItem(game, id, -1);
            notify(game, `A raccoon swiped your ${itemName(game, id)}!`, '#ffbe3b');
            sfx.deny();
            a.state = 'flee';
            a.t = 4;
          }
        } else wander(a, dt);
        break;
      }
      case 'goose': {
        if (a.state === 'chase') {
          tx = dx; ty = dy; sp *= 1.05;
          if (dist < 10 && a.cd <= 0) { hurt(game, 3, 'goose'); a.cd = 1.6; a.pecks = (a.pecks || 0) + 1; sfx.honk(); }
          if (a.t <= 0 || (a.pecks || 0) >= 3 || dist > 7 * TILE) { a.state = 'calm'; a.t = 8; }
        } else if (detected && a.state !== 'calm') {
          a.state = 'chase'; a.t = 5; a.pecks = 0; sfx.honk();
          notify(game, 'HONK! An angry goose!', '#ffbe3b');
        } else {
          wander(a, dt);
          if (a.state === 'calm' && a.t <= 0) a.state = 'wander';
        }
        break;
      }
      case 'wolf': {
        const afraid = (torch && dist < 3.5 * TILE) || atFire;
        if (a.state !== 'flee' && afraid && dist < 6 * TILE) { a.state = 'flee'; a.t = 3; }
        if (a.state === 'flee') {
          tx = -dx; ty = -dy;
          if (a.t <= 0 && !afraid) a.state = 'wander';
        } else if (a.state === 'chase') {
          tx = dx; ty = dy;
          if (dist < 12 && a.cd <= 0) { hurt(game, 9, 'wolf'); a.cd = 1.3; }
          if (dist > 15 * TILE) a.state = 'wander';
        } else if (detected) {
          a.state = 'chase';
          sfx.howl();
          notify(game, 'A wolf has your scent!', '#ff595e');
        } else wander(a, dt);
        break;
      }
      case 'bear': {
        if (a.state === 'flee') { tx = -dx; ty = -dy; sp *= 0.9; }
        else if (a.state === 'windup') {
          if (a.t <= 0) {
            if (torch && Math.random() < 0.35) { a.state = 'flee'; a.t = 5; notify(game, 'The bear flinches from your torch and lumbers off.', '#3be8b0'); }
            else { a.state = 'charge'; a.t = 12; }
          }
        } else if (a.state === 'charge') {
          tx = dx; ty = dy; sp *= a.speedBoost || 1;
          if (dist < 14 && !game.pendingEncounter) {
            game.pendingEncounter = { type: 'bear', id: a.id };
          }
          if (dist > 13 * TILE || a.t <= 0) { a.state = 'wander'; a.t = 3; }
        } else if (detected) {
          a.state = 'windup';
          a.t = 0.9;
          sfx.roar();
          notify(game, 'A GRIZZLY! Run, or stand your ground (ACT)!', '#ff595e');
        } else wander(a, dt);
        break;
      }
    }

    // Move
    if (a.state === 'wander' || a.state === 'calm') { tx = a.dx; ty = a.dy; sp *= 0.35; }
    const len = Math.hypot(tx, ty);
    if (len > 0.01 && a.state !== 'windup') {
      const vx = (tx / len) * sp * dt;
      const vy = (ty / len) * sp * dt;
      const swim = a.type === 'goose' || a.type === 'bear';
      if (animalCanEnter(game, Math.floor((a.x + vx) / TILE), Math.floor(a.y / TILE), swim)) a.x += vx;
      else if (a.state === 'wander') a.dx = -a.dx;
      if (animalCanEnter(game, Math.floor(a.x / TILE), Math.floor((a.y + vy) / TILE), swim)) a.y += vy;
      else if (a.state === 'wander') a.dy = -a.dy;
      if (Math.abs(vx) > 0.01) a.flip = vx < 0;
      a.moving = true;
    } else a.moving = false;
  }
}

/** @param {any} a @param {number} dt */
function wander(a, dt) {
  if (a.state !== 'calm') a.state = 'wander';
  a.wt = (a.wt || 0) - dt;
  if (a.wt <= 0) {
    a.wt = 1 + Math.random() * 2.5;
    const ang = Math.random() * Math.PI * 2;
    const idle = Math.random() < 0.3;
    a.dx = idle ? 0 : Math.cos(ang);
    a.dy = idle ? 0 : Math.sin(ang);
  }
}

/** @param {Game} game @param {keyof SPEC} type */
function trySpawn(game, type) {
  const p = game.run.player;
  for (let k = 0; k < 10; k++) {
    const ang = Math.random() * Math.PI * 2;
    const r = (16 + Math.random() * 8) * TILE;
    const x = p.x + Math.cos(ang) * r;
    const y = p.y + Math.sin(ang) * r;
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    const t = tileAt(game, tx, ty);
    if (t < 0 || !animalCanEnter(game, tx, ty, type === 'goose')) continue;
    const e = game.world.elev[ty * game.world.W + tx];
    let ok = false;
    if (type === 'raccoon') ok = t === T.GRASS || t === T.FOREST || t === T.MEADOW || t === T.DIRT;
    else if (type === 'goose') ok = (t === T.SAND || t === T.SHALLOW || isWater(t)) && e < 0.4;
    else if (type === 'wolf') ok = ty < COVE_Y - 2 && (t === T.FOREST || t === T.GRASS || t === T.ROCK || t === T.MEADOW);
    else if (type === 'bear') ok = ty < COVE_Y - 2 && e < 0.64 && (t === T.SHALLOW || t === T.DIRT || nearBush(game, tx, ty));
    if (!ok) continue;
    game.wildlife.push({ id: nextId++, type, x, y, state: 'wander', t: 0, dx: 0, dy: 0, anim: Math.random() * 4, flip: false, cd: 0 });
    return;
  }
}

/** @param {Game} game @param {number} tx @param {number} ty */
function nearBush(game, tx, ty) {
  for (let y = ty - 2; y <= ty + 2; y++) for (let x = tx - 2; x <= tx + 2; x++) {
    const o = objAt(game, x, y);
    if (o === 3 || o === 4) return true;
  }
  return false;
}
