// @ts-check
// Ground tiles (static, cached into chunks) and objects (sit on a tile, can change).

export const TILE = 16; // pixels per tile

export const T = /** @type {const} */ ({
  DEEP: 0, SHALLOW: 1, SAND: 2, GRASS: 3, MEADOW: 4, FOREST: 5, DIRT: 6,
  ROCK: 7, CLIFF: 8, SNOW: 9, ICEWALL: 10, PASS: 11, FLOOR: 12,
});

/**
 * speed: movement multiplier. climb: Climbing level needed to enter.
 * swim/wade: water behaviour. map: minimap colour.
 * @type {Array<{ name: string, speed: number, climb: number, swim?: boolean, wade?: boolean, map: string }>}
 */
export const TILE_INFO = [
  { name: 'DEEP WATER', speed: 0.45, climb: 0, swim: true, map: '#1e5fa8' },
  { name: 'SHALLOWS', speed: 0.62, climb: 0, wade: true, map: '#4aa3df' },
  { name: 'SAND', speed: 0.92, climb: 0, map: '#e3cf94' },
  { name: 'GRASS', speed: 1, climb: 0, map: '#58b847' },
  { name: 'MEADOW', speed: 1, climb: 0, map: '#7bd35a' },
  { name: 'FOREST', speed: 0.94, climb: 0, map: '#3f8f3f' },
  { name: 'TRAIL', speed: 1.15, climb: 0, map: '#a07a4f' },
  { name: 'SCREE', speed: 0.66, climb: 0, map: '#8a97a3' },
  { name: 'CLIFF', speed: 0.38, climb: 3, map: '#55606b' },
  { name: 'SNOW', speed: 0.72, climb: 0, map: '#eef5fb' },
  { name: 'ICE WALL', speed: 0.3, climb: 5, map: '#a9daf0' },
  { name: 'FROZEN PASS', speed: 0.8, climb: 0, map: '#ffbe3b' },
  { name: 'FLOOR', speed: 1, climb: 0, map: '#8b5a2b' },
];

export const O = /** @type {const} */ ({
  NONE: 0, PINE: 1, DEADFALL: 2, BUSH: 3, BUSH_TOXIC: 4, BOULDER: 5, STONES: 6,
  HERB: 7, REEDS: 8, TALLGRASS: 9, PLANE_TAIL: 10, CRATE: 11, TENT_RUIN: 12,
  STATION: 13, BEACON: 14, STUMP: 15,
});

/** @type {Record<number, { name: string, blocks: boolean }>} */
export const OBJ_INFO = {
  [O.PINE]: { name: 'PINE', blocks: true },
  [O.DEADFALL]: { name: 'DEADFALL', blocks: false },
  [O.BUSH]: { name: 'BERRY BUSH', blocks: false },
  [O.BUSH_TOXIC]: { name: 'BERRY BUSH', blocks: false },
  [O.BOULDER]: { name: 'BOULDER', blocks: true },
  [O.STONES]: { name: 'STONES', blocks: false },
  [O.HERB]: { name: 'HERBS', blocks: false },
  [O.REEDS]: { name: 'REEDS', blocks: false },
  [O.TALLGRASS]: { name: 'TALL GRASS', blocks: false },
  [O.PLANE_TAIL]: { name: 'PLANE TAIL', blocks: true },
  [O.CRATE]: { name: 'SUPPLY CRATE', blocks: true },
  [O.TENT_RUIN]: { name: 'OLD TENT', blocks: true },
  [O.STATION]: { name: 'RANGER STATION', blocks: true },
  [O.BEACON]: { name: 'SIGNAL BEACON', blocks: true },
  [O.STUMP]: { name: 'STUMP', blocks: false },
};

/** @param {number} t */
export const isWater = (t) => t === T.DEEP || t === T.SHALLOW;
