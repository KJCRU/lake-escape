// @ts-check
// Items, recipes and buildable structures.

/** @type {Record<string, { name: string, color: string, food?: number, heal?: number, toxic?: boolean, tool?: boolean, key?: boolean }>} */
export const ITEMS = {
  wood: { name: 'WOOD', color: '#b07a45' },
  stone: { name: 'STONE', color: '#a9b5c0' },
  fiber: { name: 'FIBER', color: '#9bd36a' },
  berries: { name: 'BERRIES', color: '#e63946', food: 12 },
  berries_toxic: { name: 'NIGHTSHADE', color: '#9b4fd1', food: 6, toxic: true },
  raw_fish: { name: 'RAW FISH', color: '#9cc9e0', food: 16 },
  cooked_fish: { name: 'COOKED FISH', color: '#e09f3e', food: 38, heal: 6 },
  herbs: { name: 'HERBS', color: '#7ad1a0' },
  scrap: { name: 'SCRAP', color: '#c0c8d0' },
  radio_part: { name: 'RADIO PART', color: '#ffbe3b', key: true },
  bandage: { name: 'BANDAGE', color: '#ffffff' },
  torch: { name: 'TORCH', color: '#ff8a3d' },
  hatchet: { name: 'HATCHET', color: '#d9dee3', tool: true },
  rod: { name: 'FISHING ROD', color: '#d4a373', tool: true },
};

/** Food a raccoon (or raid) can steal. */
export const FOOD_IDS = ['cooked_fish', 'raw_fish', 'berries', 'berries_toxic'];

/**
 * @typedef {object} Recipe
 * @property {string} id
 * @property {string} name
 * @property {Record<string, number>} cost
 * @property {Record<string, number>} [gives]
 * @property {string} [build]     structure type placed in front of the player
 * @property {string} skill       skill that earns XP
 * @property {number} xp
 * @property {{ skill?: string, attr?: string, level: number }} [req]
 * @property {boolean} [once]
 * @property {string} desc
 */

/** @type {Recipe[]} */
export const RECIPES = [
  { id: 'torch', name: 'TORCH', cost: { wood: 1, fiber: 1 }, gives: { torch: 1 }, skill: 'tinkering', xp: 4, desc: 'Press T: 2h light + warmth. Wolves keep away.' },
  { id: 'campfire', name: 'CAMPFIRE', cost: { wood: 3, stone: 3 }, build: 'campfire', skill: 'building', xp: 6, desc: 'Warmth, light and cooking. Feed it wood.' },
  { id: 'shelter', name: 'LEAN-TO', cost: { wood: 6, fiber: 2 }, build: 'shelter', skill: 'building', xp: 10, desc: 'Fire + lean-to = BASIC camp. Warmer sleep.' },
  { id: 'rod', name: 'FISHING ROD', cost: { wood: 2, fiber: 2, scrap: 1 }, gives: { rod: 1 }, skill: 'tinkering', xp: 6, once: true, desc: 'Fish from any shore.' },
  { id: 'bandage', name: 'BANDAGE', cost: { herbs: 1, fiber: 1 }, gives: { bandage: 1 }, skill: 'firstaid', xp: 3, desc: 'Press H to heal. FIRST AID 2 cures poison.' },
  { id: 'cache', name: 'FOOD CACHE', cost: { wood: 5, stone: 3 }, build: 'cache', skill: 'building', xp: 8, req: { attr: 'ing', level: 2 }, desc: 'Stores food out of raccoon reach.' },
  { id: 'wall', name: 'PALISADE', cost: { wood: 3 }, build: 'wall', skill: 'building', xp: 4, req: { skill: 'building', level: 1 }, desc: 'FORTIFIED camp needs 6 around the fire.' },
  { id: 'tripwire', name: 'TRIPWIRE', cost: { fiber: 2, scrap: 1 }, build: 'tripwire', skill: 'tinkering', xp: 6, req: { skill: 'tinkering', level: 2 }, desc: 'Rattles to scare off night raids.' },
];

export const STRUCTURES = {
  campfire: { name: 'CAMPFIRE', blocks: true },
  shelter: { name: 'LEAN-TO', blocks: true },
  cache: { name: 'FOOD CACHE', blocks: true },
  wall: { name: 'PALISADE', blocks: true },
  tripwire: { name: 'TRIPWIRE', blocks: false },
};

/** Fortified camp requirements around a fire (design §4 Camp Security). */
export const FORTIFIED = { walls: 6, radius: 5 };
