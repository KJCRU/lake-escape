// @ts-check
// Everything the player can *do*: interact, craft, eat, heal, torch, sleep, fish.
import { T, O, TILE, isWater } from '../../world/tiles.js';
import * as C from '../../sim/clock.js';
import { stepSurvival, ambientWarmth } from '../../sim/survival.js';
import { ITEMS, RECIPES, FOOD_IDS, STRUCTURES } from '../../state/items.js';
import { SKILLS } from '../../state/stats.js';
import {
  objAt, tileAt, structureAt, bushRipe, skill, count, addItem, hasAll, takeAll, notify, floater,
  addXp, unlockReel, facingTile, playerTile, campInfo, nearLitFire, rebuildStructIndex, knowsNightshade,
  itemName, sfx, canEnter, inMap, foodCount, hurt, stepOutOf,
} from './game.js';

/** @typedef {import('./game.js').Game} Game */
/** @typedef {{ label: string, run: () => void }} Interaction */

const WEATHER_FIRE_PENALTY = { clear: 0, cloudy: 0.05, rain: 0.25, snow: 0.3, blizzard: 0.4 };

/** @param {Game} game @param {string} id @param {number} n */
function give(game, id, n) {
  addItem(game, id, n);
  floater(game, `+${n} ${itemName(game, id)}`, ITEMS[id] ? ITEMS[id].color : '#fff');
  sfx.pick();
}

/**
 * What would ACT do right now? (Shown as the on-screen prompt.)
 * @param {Game} game
 * @returns {Interaction | null}
 */
export function getInteraction(game) {
  // Wildlife right in front of you
  const p = game.run.player;
  for (const a of game.wildlife) {
    const d = Math.hypot(a.x - p.x, a.y - p.y);
    if (a.type === 'bear' && (a.state === 'windup' || a.state === 'charge') && d < 5 * TILE) {
      return { label: 'STAND YOUR GROUND!', run: () => bluffBear(game, a) };
    }
    if (a.type === 'wolf' && a.state === 'chase' && d < 3 * TILE) {
      return { label: 'SHOUT!', run: () => scareWolf(game, a) };
    }
    if (a.type === 'raccoon' && d < 2 * TILE && a.state !== 'flee') {
      return { label: 'SHOO!', run: () => { a.state = 'flee'; a.t = 3; addXp(game, 'animal', 2); notify(game, 'The raccoon scurries off.'); } };
    }
  }

  const f = facingTile(game);
  const here = playerTile(game);
  for (const { tx, ty } of [f, here]) {
    const it = tileInteraction(game, tx, ty);
    if (it) return it;
  }
  // Fishing: facing water from land (or the shallows)
  const ft = tileAt(game, f.tx, f.ty);
  if (isWater(ft) && !game.swimming) {
    if (count(game, 'rod')) return { label: 'FISH', run: () => startFishing(game) };
  }
  return null;
}

/** @param {Game} game @param {number} tx @param {number} ty @returns {Interaction | null} */
function tileInteraction(game, tx, ty) {
  if (!inMap(game, tx, ty)) return null;
  const i = ty * game.world.W + tx;
  const s = structureAt(game, tx, ty);
  if (s) return structureInteraction(game, s);

  const st = game.world.pois.station;
  const atStation = (tx >= st.x && tx < st.x + st.w && ty >= st.y && ty < st.y + st.h) || (tx === st.door.x && ty === st.door.y);
  if (atStation) return { label: 'USE RADIO', run: () => useRadio(game) };

  const o = objAt(game, tx, ty);
  const deltas = game.run.deltas;
  switch (o) {
    case O.PINE:
      return {
        label: count(game, 'hatchet') ? 'CHOP PINE' : 'PINE (NEED HATCHET)',
        run: () => chopTree(game, i),
      };
    case O.DEADFALL:
      return {
        label: 'GATHER STICKS',
        run: () => {
          const d = deltas[i] || (deltas[i] = { uses: 0 });
          d.uses = (d.uses || 0) + 1;
          if (d.uses >= 3) d.gone = true;
          give(game, 'wood', 1);
          addXp(game, 'woodcraft', 2);
        },
      };
    case O.BUSH:
    case O.BUSH_TOXIC: {
      const toxic = o === O.BUSH_TOXIC;
      const known = toxic && knowsNightshade(game);
      if (!bushRipe(game, i)) return { label: 'BUSH (PICKED)', run: () => notify(game, 'Picked clean. Regrows in about 2 days.') };
      return {
        label: known ? 'PICK NIGHTSHADE' : 'PICK BERRIES',
        run: () => {
          deltas[i] = { day: C.dayOf(game.run.minutes) };
          give(game, toxic ? 'berries_toxic' : 'berries', 2 + Math.floor(skill(game, 'foraging') / 3));
          addXp(game, 'foraging', 3);
          if (toxic && !known && skill(game, 'foraging') >= 1) notify(game, 'These berries look... slightly off?', '#c9a0ff');
        },
      };
    }
    case O.STONES:
      return { label: 'TAKE STONES', run: () => { deltas[i] = { gone: true }; give(game, 'stone', 2); addXp(game, 'foraging', 1); } };
    case O.HERB:
      return { label: 'PICK HERBS', run: () => { deltas[i] = { gone: true }; give(game, 'herbs', 1 + (skill(game, 'foraging') >= 3 ? 1 : 0)); addXp(game, 'foraging', 3); } };
    case O.REEDS:
    case O.TALLGRASS:
      return { label: 'CUT FIBER', run: () => { deltas[i] = { gone: true }; give(game, 'fiber', 1 + (skill(game, 'foraging') >= 2 ? 1 : 0)); addXp(game, 'foraging', 1); } };
    case O.BOULDER:
      return { label: 'BOULDER', run: () => notify(game, 'Too big to move. Look for loose STONES.') };
    case O.PLANE_TAIL:
      return { label: game.run.flags.planeLooted ? 'WRECK (EMPTY)' : 'SALVAGE WRECK', run: () => salvagePlane(game) };
    case O.CRATE:
      return { label: deltas[i] && deltas[i].looted ? 'CRATE (EMPTY)' : 'OPEN CRATE', run: () => openCrate(game, i) };
    case O.TENT_RUIN:
      return {
        label: 'SEARCH TENT',
        run: () => {
          if (deltas[i] && deltas[i].looted) { notify(game, 'Nothing else here.'); return; }
          deltas[i] = { looted: true };
          give(game, 'fiber', 3);
          notify(game, 'Torn canvas. Someone left in a hurry.');
        },
      };
    case O.BEACON:
      return { label: 'SIGNAL BEACON', run: () => beaconInfo(game) };
    default:
      return null;
  }
}

/** @param {Game} game @param {import('../../state/run.js').Structure} s @returns {Interaction} */
function structureInteraction(game, s) {
  switch (s.type) {
    case 'campfire': {
      if (!s.lit) return { label: count(game, 'wood') ? 'LIGHT FIRE (1 WOOD)' : 'FIRE PIT (NEED WOOD)', run: () => lightFire(game, s) };
      if (count(game, 'raw_fish')) return { label: 'COOK FISH', run: () => cook(game) };
      if (count(game, 'wood')) return { label: `ADD WOOD (${Math.round((s.fuel || 0) / 60)}H LEFT)`, run: () => fuelFire(game, s) };
      return { label: `FIRE (${Math.round((s.fuel || 0) / 60)}H LEFT)`, run: () => notify(game, 'Bring WOOD to keep it burning.') };
    }
    case 'cache': {
      const store = s.store || (s.store = {});
      const stored = FOOD_IDS.reduce((n, id) => n + (store[id] || 0), 0);
      if (foodCount(game)) {
        return {
          label: 'STORE FOOD',
          run: () => {
            for (const id of FOOD_IDS) { store[id] = (store[id] || 0) + count(game, id); addItem(game, id, -count(game, id)); }
            notify(game, 'Food stored in the cache.');
            sfx.pick();
          },
        };
      }
      return {
        label: `TAKE FOOD (${stored})`,
        run: () => {
          for (const id of FOOD_IDS) { addItem(game, id, store[id] || 0); store[id] = 0; }
          if (stored) sfx.pick();
          notify(game, stored ? `Took ${stored} food.` : 'The cache is empty.');
        },
      };
    }
    case 'shelter':
      return { label: 'LEAN-TO', run: () => notify(game, 'Sleep beside it (Z) for a warmer night.') };
    case 'wall':
      return { label: 'PALISADE', run: () => notify(game, `Walls around this camp: ${campInfo(game, s.x, s.y).walls}`) };
    default:
      return { label: 'TRIPWIRE', run: () => notify(game, 'Strung and ready.') };
  }
}

// ---------------------------------------------------------------------------
// Specific actions
// ---------------------------------------------------------------------------
/** @param {Game} game @param {number} i */
function chopTree(game, i) {
  if (!count(game, 'hatchet')) {
    notify(game, 'You need a HATCHET. Check the plane wreck in the shallows.', '#ffbe3b');
    sfx.deny();
    return;
  }
  const need = Math.max(1, 5 - Math.floor(skill(game, 'woodcraft') / 2) - (game.attrs.str - 1));
  if (!game.chop || game.chop.i !== i) game.chop = { i, hits: 0 };
  game.chop.hits++;
  game.chop.shake = 0.15;
  sfx.chop();
  if (game.chop.hits >= need) {
    game.run.deltas[i] = { gone: true };
    game.chop = null;
    give(game, 'wood', 2 + (skill(game, 'woodcraft') >= 3 ? 1 : 0));
    addXp(game, 'woodcraft', 5);
    game.run.tally.chopped++;
  }
}

/** @param {Game} game */
function salvagePlane(game) {
  if (game.run.flags.planeLooted) { notify(game, 'Nothing left in the wreck.'); return; }
  game.run.flags.planeLooted = true;
  addItem(game, 'hatchet', 1);
  addItem(game, 'scrap', 2);
  addItem(game, 'bandage', 2);
  floater(game, '+HATCHET', '#d9dee3');
  notify(game, 'Salvaged: HATCHET, 2 SCRAP, 2 BANDAGES.', '#3be8b0');
  notify(game, 'Chop pines for WOOD. Build a fire before dark.');
  sfx.craft();
}

/** @param {Game} game @param {number} i */
function openCrate(game, i) {
  const d = game.run.deltas[i];
  if (d && d.looted) { notify(game, 'Empty.'); return; }
  game.run.deltas[i] = { looted: true };
  addItem(game, 'radio_part', 1);
  addItem(game, 'scrap', 1);
  floater(game, '+RADIO PART', '#ffbe3b');
  notify(game, `Found a RADIO PART! (${count(game, 'radio_part') + (game.run.flags.radioRepaired ? 3 : 0)}/3)`, '#ffbe3b');
  sfx.craft();
}

/** @param {Game} game */
function useRadio(game) {
  const f = game.run.flags;
  if (f.radioRepaired) {
    notify(game, `Radio: "Chopper to the SUMMIT BEACON, DAY ${f.pickupDay}, 08:00-16:00."`, '#3be8b0');
    return;
  }
  const parts = count(game, 'radio_part');
  const tink = skill(game, 'tinkering');
  if (parts < 3 || tink < 2) {
    notify(game, `The radio is smashed. Needs 3 RADIO PARTS (${parts}/3) and TINKERING 2 (${tink}).`, '#ffbe3b');
    if (!f.radioSeen) { f.radioSeen = true; notify(game, 'Abandoned camps on the mountain might have parts.'); }
    return;
  }
  addItem(game, 'radio_part', -3);
  f.radioRepaired = true;
  const day = C.dayOf(game.run.minutes);
  f.pickupDay = Math.min(C.FINAL_DAY, day + 2);
  addXp(game, 'tinkering', 20);
  sfx.craft();
  notify(game, 'The radio crackles to life!', '#3be8b0');
  notify(game, `"We'll send a chopper to the SUMMIT BEACON, DAY ${f.pickupDay}, 08:00-16:00."`, '#3be8b0');
}

/** @param {Game} game */
function beaconInfo(game) {
  const f = game.run.flags;
  if (!f.radioRepaired) notify(game, 'A dead signal beacon. The Ranger Station radio could wake it.');
  else notify(game, `Beacon blinking. Pickup: DAY ${f.pickupDay}, 08:00-16:00. Stay close.`, '#3be8b0');
}

/** @param {Game} game @param {import('../../state/run.js').Structure} s */
function lightFire(game, s) {
  if (!count(game, 'wood')) { notify(game, 'You need WOOD to light a fire.', '#ffbe3b'); sfx.deny(); return; }
  addItem(game, 'wood', -1);
  const fm = skill(game, 'firemaking');
  const chance = 0.55 + fm * 0.06 + (game.attrs.ing - 1) * 0.03 - WEATHER_FIRE_PENALTY[game.weather];
  if (Math.random() < chance) {
    s.lit = true;
    s.fuel = 180 + fm * 30;
    addXp(game, 'firemaking', 8);
    sfx.fire();
    notify(game, 'The fire catches!', '#ffbe3b');
    if (game.weather === 'rain' || game.weather === 'snow' || game.weather === 'blizzard') unlockReel(game, 'first_spark');
  } else {
    addXp(game, 'firemaking', 2);
    sfx.fizzle();
    notify(game, game.weather === 'rain' || game.weather === 'snow' ? 'The damp tinder hisses out. Try again.' : 'The spark died. Try again.');
  }
}

/** @param {Game} game @param {import('../../state/run.js').Structure} s */
function fuelFire(game, s) {
  addItem(game, 'wood', -1);
  s.fuel = Math.min(720, (s.fuel || 0) + 120 + skill(game, 'firemaking') * 10);
  addXp(game, 'firemaking', 1);
  sfx.fire();
  floater(game, `FIRE ${Math.round(s.fuel / 60)}H`, '#ffbe3b');
}

/** @param {Game} game */
function cook(game) {
  addItem(game, 'raw_fish', -1);
  addItem(game, 'cooked_fish', 1);
  addXp(game, 'cooking', 4);
  floater(game, '+COOKED FISH', ITEMS.cooked_fish.color);
  sfx.pick();
}

/** @param {Game} game @param {any} bear */
function bluffBear(game, bear) {
  if (game.actCd > 0) return;
  game.actCd = 1.2;
  const torch = game.run.player.torch > 0;
  const chance = 0.22 + skill(game, 'animal') * 0.08 + (game.attrs.grt - 1) * 0.05 + (torch ? 0.25 : 0);
  if (Math.random() < chance) {
    bear.state = 'flee';
    bear.t = 6;
    addXp(game, 'animal', 14);
    notify(game, 'You stand tall and roar back. The bear turns away!', '#3be8b0');
    sfx.roar();
    unlockReel(game, 'bear_bluff');
  } else {
    addXp(game, 'animal', 3);
    bear.speedBoost = 1.08;
    notify(game, 'It keeps coming! RUN!', '#ff595e');
    sfx.deny();
  }
}

/** @param {Game} game @param {any} wolf */
function scareWolf(game, wolf) {
  if (game.actCd > 0) return;
  game.actCd = 1;
  const chance = 0.45 + skill(game, 'animal') * 0.08 + (game.run.player.torch > 0 ? 0.3 : 0);
  if (Math.random() < chance) {
    wolf.state = 'flee';
    wolf.t = 5;
    addXp(game, 'animal', 5);
    notify(game, 'The wolf backs off.');
  } else {
    addXp(game, 'animal', 1);
    notify(game, 'It snarls and holds its ground.', '#ff595e');
  }
}

// ---------------------------------------------------------------------------
// Crafting & building
// ---------------------------------------------------------------------------
/** @param {Game} game @param {import('../../state/items.js').Recipe} r */
export function recipeCost(game, r) {
  if (!r.build || !r.cost.wood) return r.cost;
  const cut = Math.floor(skill(game, 'building') / 3);
  return { ...r.cost, wood: Math.max(1, r.cost.wood - cut) };
}

/** @param {Game} game @param {import('../../state/items.js').Recipe} r */
export function recipeLocked(game, r) {
  if (!r.req) return null;
  const have = r.req.skill ? skill(game, r.req.skill) : /** @type {any} */ (game.attrs)[r.req.attr || 'ing'];
  if (have >= r.req.level) return null;
  const name = r.req.skill ? (SKILLS.find((s) => s.id === r.req?.skill)?.name || r.req.skill) : (r.req.attr || '').toUpperCase();
  return `NEEDS ${name} ${r.req.level}`;
}

/** @param {Game} game @param {import('../../state/items.js').Recipe} r @returns {boolean} crafted */
export function craft(game, r) {
  if (recipeLocked(game, r)) { sfx.deny(); return false; }
  if (r.once && count(game, r.id)) { notify(game, `You already have a ${r.name}.`); return false; }
  const cost = recipeCost(game, r);
  if (!hasAll(game, cost)) { notify(game, 'Not enough materials.', '#ffbe3b'); sfx.deny(); return false; }

  if (r.build) {
    const { tx, ty } = facingTile(game);
    const t = tileAt(game, tx, ty);
    const o = objAt(game, tx, ty);
    const here = playerTile(game);
    const minorObj = o === O.NONE || o === O.TALLGRASS || o === O.STUMP || o === O.REEDS;
    const okTile = t >= 0 && !isWater(t) && t !== T.CLIFF && t !== T.ICEWALL && t !== T.PASS && t !== T.FLOOR;
    if (!okTile || !minorObj || structureAt(game, tx, ty) || (tx === here.tx && ty === here.ty)) {
      notify(game, 'Face an open patch of ground to build.', '#ffbe3b');
      sfx.deny();
      return false;
    }
    if (STRUCTURES[r.build].blocks && !stepOutOf(game, tx, ty)) {
      notify(game, "No room to step back. Move and try again.", '#ffbe3b');
      sfx.deny();
      return false;
    }
    if (o !== O.NONE) game.run.deltas[ty * game.world.W + tx] = { gone: true };
    takeAll(game, cost);
    game.run.structures.push({
      id: game.run.nextId++, type: /** @type {any} */ (r.build), x: tx, y: ty, paid: { ...cost },
      ...(r.build === 'campfire' ? { lit: false, fuel: 0 } : {}),
      ...(r.build === 'cache' ? { store: {} } : {}),
    });
    rebuildStructIndex(game);
    game.run.tally.built++;
    const camp = campInfo(game, tx, ty);
    notify(game, `Built ${r.name}.${camp.fire ? ` Camp: ${['UNSECURED', 'BASIC', 'FORTIFIED'][camp.level]}` : ''}`, '#3be8b0');
  } else {
    takeAll(game, cost);
    for (const [k, n] of Object.entries(r.gives || {})) addItem(game, k, n);
    notify(game, `Made ${r.name}.`, '#3be8b0');
  }
  addXp(game, r.skill, r.xp);
  sfx.craft();
  return true;
}

// ---------------------------------------------------------------------------
// Break (deconstruct) a structure for half its materials back
// ---------------------------------------------------------------------------
/** Structure you'd break: the one you're facing, else the one underfoot (tripwires). @param {Game} game */
export function breakTarget(game) {
  const f = facingTile(game);
  const h = playerTile(game);
  const s = structureAt(game, f.tx, f.ty) || structureAt(game, h.tx, h.ty);
  return s && !s.natural ? s : null;
}

/** Materials returned for breaking `s`: half of what was paid, rounded up. @param {any} s */
export function breakRefund(s) {
  const recipe = RECIPES.find((r) => r.build === s.type);
  const paid = s.paid || (recipe ? recipe.cost : {});
  /** @type {Record<string, number>} */
  const out = {};
  for (const [k, n] of Object.entries(paid)) if (n > 0) out[k] = Math.ceil(n / 2);
  return out;
}

/** Press once to arm, again within 2s to break. @param {Game} game */
export function breakStructure(game) {
  const s = breakTarget(game);
  if (!s) {
    const f = facingTile(game);
    const pit = structureAt(game, f.tx, f.ty);
    notify(game, pit && pit.natural ? "This old stone fire pit won't budge." : 'Face something you built to break it.');
    return;
  }
  const name = STRUCTURES[s.type].name;
  const refund = breakRefund(s);
  const list = Object.entries(refund).map(([k, n]) => `${n} ${itemName(game, k)}`).join(', ');
  if (!game.breakArm || game.breakArm.id !== s.id || game.time - game.breakArm.t > 2) {
    game.breakArm = { id: s.id, t: game.time };
    notify(game, `Break ${name}? Press B again (get back ${list || 'nothing'}).`, '#ffbe3b');
    return;
  }
  game.breakArm = null;
  game.run.structures = game.run.structures.filter((x) => x !== s);
  rebuildStructIndex(game);
  for (const [k, n] of Object.entries(refund)) addItem(game, k, n);
  let extra = '';
  if (s.type === 'cache' && s.store) {
    const back = FOOD_IDS.reduce((n, id) => n + (s.store[id] || 0), 0);
    for (const id of FOOD_IDS) addItem(game, id, s.store[id] || 0);
    if (back) extra = ` Recovered ${back} stored food.`;
  }
  floater(game, list ? `+${list}` : 'BROKEN', '#ffbe3b');
  notify(game, `Broke the ${name}.${extra}`);
  sfx.chop();
}

// ---------------------------------------------------------------------------
// Eat / heal / torch
// ---------------------------------------------------------------------------
/** @param {Game} game */
export function eat(game) {
  const p = game.run.player;
  if (p.hunger >= 97) { notify(game, "You're full."); return; }
  const known = knowsNightshade(game);
  /** @type {string | null} */
  let pickId = null;
  if (count(game, 'cooked_fish')) pickId = 'cooked_fish';
  else if (count(game, 'berries') || (!known && count(game, 'berries_toxic'))) {
    const safe = count(game, 'berries');
    const bad = known ? 0 : count(game, 'berries_toxic');
    pickId = Math.random() * (safe + bad) < bad ? 'berries_toxic' : 'berries';
  } else if (count(game, 'raw_fish')) pickId = 'raw_fish';
  if (!pickId) {
    notify(game, known && count(game, 'berries_toxic') ? 'Only NIGHTSHADE left. Not worth dying for.' : 'No food! Pick berries or catch fish.', '#ffbe3b');
    sfx.deny();
    return;
  }
  const it = ITEMS[pickId];
  addItem(game, pickId, -1);
  const bonus = pickId === 'cooked_fish' ? skill(game, 'cooking') * 3 : 0;
  p.hunger = Math.min(100, p.hunger + (it.food || 0) + bonus);
  if (it.heal) p.health = Math.min(100, p.health + it.heal + skill(game, 'cooking'));
  if (it.toxic) {
    p.poison += 160;
    notify(game, 'Those berries tasted... wrong. Your stomach twists.', '#c9a0ff');
  } else if (pickId === 'raw_fish') {
    notify(game, 'Raw fish. Edible, barely. Cook it at a fire next time.');
  }
  floater(game, `-1 ${itemName(game, pickId === 'berries_toxic' && !known ? 'berries' : pickId)}`, it.color);
  sfx.eat();
}

/** @param {Game} game */
export function heal(game) {
  const p = game.run.player;
  if (!count(game, 'bandage')) { notify(game, 'No bandages. Craft them from HERBS + FIBER.', '#ffbe3b'); sfx.deny(); return; }
  addItem(game, 'bandage', -1);
  const fa = skill(game, 'firstaid');
  p.health = Math.min(100, p.health + 20 + fa * 5);
  if (fa >= 2 && p.poison > 0) { p.poison = 0; notify(game, 'You treat the poisoning.', '#3be8b0'); }
  addXp(game, 'firstaid', 5);
  floater(game, `+${20 + fa * 5} HP`, '#3be8b0');
  sfx.pick();
}

/** @param {Game} game */
export function lightTorch(game) {
  const p = game.run.player;
  if (p.torch > 0) { notify(game, `Torch already lit (${Math.ceil(p.torch / 60)}h).`); return; }
  if (!count(game, 'torch')) { notify(game, 'No torches. Craft one: 1 WOOD + 1 FIBER.', '#ffbe3b'); sfx.deny(); return; }
  addItem(game, 'torch', -1);
  p.torch = 120 + (game.attrs.ing - 1) * 15;
  sfx.fire();
  notify(game, 'Torch lit.', '#ffbe3b');
}

// ---------------------------------------------------------------------------
// Sleep: fast-forward with camp-security raid rolls (design §4)
// ---------------------------------------------------------------------------
/**
 * @param {Game} game
 * @returns {{ ok: boolean, died?: boolean, blizzard?: boolean }}
 */
export function sleep(game) {
  const p = game.run.player;
  if (game.swimming || game.wading) { notify(game, "You can't sleep in the water."); return { ok: false }; }
  const danger = game.wildlife.some((a) => (a.type === 'wolf' || a.type === 'bear') && Math.hypot(a.x - p.x, a.y - p.y) < 9 * TILE);
  if (danger) { notify(game, "You can't sleep with danger this close.", '#ff595e'); sfx.deny(); return { ok: false }; }

  const run = game.run;
  const start = run.minutes;
  // Night: sleep to dawn. Day: a 4h nap. Never sleep through the chopper.
  const night = C.isNight(start);
  let end = night ? C.nextDawn(start) : start + 240;
  const f = run.flags;
  const pickupAt = f.radioRepaired ? (f.pickupDay - 1) * C.MIN_PER_DAY + 8 * 60 : -1;
  const wakeForChopper = pickupAt > start && pickupAt < end;
  if (wakeForChopper) end = pickupAt;
  const { tx, ty } = playerTile(game);
  const camp = campInfo(game, tx, ty);
  const shelter = run.structures.some((s) => s.type === 'shelter' && Math.hypot(s.x - tx, s.y - ty) <= 2);
  const threats = C.threats(C.dayOf(start));
  const hp0 = p.health;

  // One raid roll per night's sleep
  let raidAt = -1;
  if (night && threats.raids) {
    const odds = [0.5, 0.2, 0][camp.level];
    if (Math.random() < odds) raidAt = start + (end - start) * (0.3 + Math.random() * 0.5);
  }

  let died = false;
  let blizzard = false;
  /** @type {string[]} */
  const report = [];
  let woke = false;
  for (let t = start; t < end; t += 30) {
    const step = Math.min(30, end - t);
    run.minutes = t + step;
    for (const s of run.structures) {
      if (s.type === 'campfire' && s.lit) {
        s.fuel = (s.fuel || 0) - step;
        if (s.fuel <= 0) { s.lit = false; s.fuel = 0; }
      }
    }
    const res = stepSurvival(p, {
      ambient: ambientWarmth(C.seasonOf(C.dayOf(run.minutes)), C.isNight(run.minutes), C.weatherOf(run.seed, C.dayOf(run.minutes))),
      fire: nearLitFire(game),
      shelter,
      torch: false,
      wet: false,
      sleeping: true,
      end: game.attrs.end,
      grt: game.attrs.grt,
    }, step);
    if (res.cause) game.lastCause = res.cause;

    if (raidAt >= 0 && run.minutes >= raidAt) {
      raidAt = -1;
      if (camp.tripwire) {
        report.push('Your tripwire rattled in the night. Something fled.');
        addXp(game, 'tinkering', 4);
      } else if (C.dayOf(start) >= 5 && camp.level === 0 && Math.random() < 0.45) {
        hurt(game, 24, 'wolf');
        report.push('WOLVES! You woke to teeth and fought them off.');
        woke = true;
      } else {
        let stolen = 0;
        for (const id of FOOD_IDS) {
          while (count(game, id) && stolen < 4) { addItem(game, id, -1); stolen++; }
        }
        if (camp.level === 0 && camp.cache) {
          for (const s of run.structures) {
            if (s.type !== 'cache' || !s.store) continue;
            for (const id of FOOD_IDS) { const n = Math.min(s.store[id] || 0, 4); s.store[id] = (s.store[id] || 0) - n; stolen += n; }
          }
        }
        report.push(stolen ? `Raccoons raided camp and stole ${stolen} food!` : 'Raccoons rummaged through camp but found no food.');
        if (stolen >= 2) unlockReel(game, 'raccoon_tax');
      }
    }
    if (p.health <= 0) { died = true; break; }
    if (run.minutes >= C.BLIZZARD_MINUTE && start < C.BLIZZARD_MINUTE) { blizzard = true; break; }
    if (woke) break;
  }

  if (run.flags.nightOwl) run.flags.nightOwl.clean = false;
  if (night) run.tally.nights++;
  game.fade = 1.4;
  sfx.sleep();
  const hrs = Math.round((run.minutes - start) / 60);
  const gained = Math.round(p.health - hp0);
  notify(game, `You slept ${hrs}h. ${C.formatClock(run.minutes).time}${gained > 0 ? `  +${gained} HP` : gained < 0 ? `  ${gained} HP` : ''}`, '#8ecae6');
  if (wakeForChopper && !died) notify(game, 'You wake to the distant thump of rotor blades! Get to the SUMMIT BEACON!', '#3be8b0');
  syncPickup(game);
  for (const r of report) notify(game, r, '#ffbe3b');
  if (!camp.fire && night) notify(game, 'Tip: sleep by a fire + lean-to to stay warm and safe.', '#8ecae6');
  return { ok: true, died, blizzard };
}

/**
 * If the pickup window passed (asleep or not), the radio reschedules for the
 * next window still to come, as long as there's a day left before the blizzard.
 * @param {Game} game
 */
export function syncPickup(game) {
  const f = game.run.flags;
  if (!f.radioRepaired) return;
  const day = C.dayOf(game.run.minutes);
  const hour = C.hourOf(game.run.minutes);
  const missed = day > f.pickupDay || (day === f.pickupDay && hour >= 16);
  if (!missed) return;
  const next = hour < 8 ? day : day + 1;
  if (next > C.FINAL_DAY) {
    if (!f.lastPickupMissed) { f.lastPickupMissed = true; notify(game, 'The radio is silent. No more choppers before the storm.', '#ff595e'); }
    return;
  }
  f.pickupDay = next;
  notify(game, `You missed the chopper. Radio: "We'll try again DAY ${next}, 08:00-16:00."`, '#ffbe3b');
}

// ---------------------------------------------------------------------------
// Fishing mini-game (sweet-spot timing)
// ---------------------------------------------------------------------------
/** @param {Game} game */
export function startFishing(game) {
  const night = C.isNight(game.run.minutes);
  const w = (0.14 + skill(game, 'fishing') * 0.025 + (game.attrs.wis - 1) * 0.01) * (night ? 0.8 : 1);
  game.fishing = {
    phase: 'wait',
    t: 1 + Math.random() * 2.5,
    marker: 0,
    dir: 1,
    speed: 1.1 + Math.random() * 0.5,
    zone: { c: 0.2 + Math.random() * 0.6, w },
    result: '',
  };
  game.mode = 'fishing';
  notify(game, 'Line in the water... wait for the bite, then press ACT in the green.');
}

/** @param {Game} game @param {number} dt */
export function updateFishing(game, dt) {
  const f = game.fishing;
  if (!f) return;
  f.t -= dt;
  if (f.phase === 'wait' && f.t <= 0) { f.phase = 'reel'; f.t = 3.2; sfx.pick(); }
  else if (f.phase === 'reel') {
    f.marker += f.dir * f.speed * dt;
    if (f.marker > 1) { f.marker = 1; f.dir = -1; }
    if (f.marker < 0) { f.marker = 0; f.dir = 1; }
    if (f.t <= 0) endFishing(game, 'It got away...');
  } else if (f.phase === 'done' && f.t <= 0) {
    game.fishing = null;
    game.mode = 'play';
  }
}

/** ACT while fishing. @param {Game} game */
export function fishingAct(game) {
  const f = game.fishing;
  if (!f) return;
  if (f.phase === 'wait') { endFishing(game, 'Too early! You spooked it.'); return; }
  if (f.phase !== 'reel') return;
  const d = Math.abs(f.marker - f.zone.c);
  if (d > f.zone.w / 2) { endFishing(game, 'Missed! It got away.'); return; }
  const perfect = d < f.zone.w * 0.15;
  const lvl = skill(game, 'fishing');
  if (perfect && lvl >= 3 && Math.random() < 0.3) {
    addItem(game, 'raw_fish', 3);
    addXp(game, 'fishing', 15);
    floater(game, 'TROPHY TROUT!', '#ffbe3b');
    unlockReel(game, 'trophy_trout');
    endFishing(game, 'A TROPHY TROUT! It feeds you for days.');
  } else {
    const n = perfect ? 2 : 1;
    addItem(game, 'raw_fish', n);
    addXp(game, 'fishing', perfect ? 9 : 6);
    floater(game, `+${n} RAW FISH`, ITEMS.raw_fish.color);
    endFishing(game, perfect ? 'Perfect catch!' : 'Caught a fish!');
  }
  game.run.tally.fish++;
  sfx.pick();
}

/** @param {Game} game @param {string} msg */
export function endFishing(game, msg) {
  if (!game.fishing) return;
  game.fishing.phase = 'done';
  game.fishing.t = 0.6;
  game.fishing.result = msg;
  notify(game, msg);
}

export { canEnter, hurt };
