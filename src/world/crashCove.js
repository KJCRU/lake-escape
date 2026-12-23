// @ts-check
// CRASH COVE: the fixed, hand-built starter zone. Identical on every run.
// 40 x 32 tiles, stamped at the bottom-centre of the map. The only dry exit is
// the treeline/rock gate at the top (columns 18-21).
import { T, O } from './tiles.js';

export const COVE_W = 40;
export const COVE_H = 32;

// Legend:
//  ~ deep water   - shallows   . sand   , grass   ' meadow   : trail
//  ^ pine (forest floor)   # boulder   R scree   o stones   d deadfall
//  b berry bush (always safe)   r reeds   g tall grass
//  P plane tail (in shallows)   F natural fire pit   S spawn point
export const COVE_MAP = [
  "^^^^^^^^^^^^^^^^##::::##^^^^^^^^^^^^^^^^",
  "^^^^^^^^^^^^^^^#,,::::,,#^^^^^^^^^^^^^^^",
  "^^^^^^^,,,,,,,,,,,::,,,,,,,,,,^^^^^^^^^^",
  "^^^^^,,,,dd,,,,,,,::,,,,,,,,,,,,,^^^^^^^",
  "^^^^,,,ddd,,,,'',,::,,,,,,b,,,,,,,^^^^^^",
  "^^^,,,,dd,,,,''',,::,,,,,,,b,,,,,,,^^^^^",
  "^^,,g,,,,,,,,,,,,,:::,,,,,,,,,,,,,,,^^^^",
  "^^,,,,,,o,,,,,,,,,,::,,,,RRRRRR,,,,,,^^^",
  "^,,,,,,,,,,,,,,,,,,,::,,,R####R,,,g,,,^^",
  "^,,,g,,,,,,,,,,,,,,,,:,,RRF,,RR,,,,,,,,^",
  "^,,,,,,,,,,,,,,,,,,,,::,,,,,,,,,,,,,,,,^",
  "^^,,,,,,,,,,,,,,,,,,,,:,,,,,,,,,,,o,,,^^",
  "^^,,,,,,,,,,,,,,,,,,,,::,,,,,,,,,,,,,,^^",
  "^^^,,,,,,,,,,,,,,,,,,,,:,,,,,,,,,,,,,^^^",
  "#^^,,,,,,,,,,,,,,,,,,,,::,,,,,,,,,,,^^^#",
  "##^,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,^##",
  "##,,,,,r,,,,,,,,,,,,,,,,,,,,,,,,,r,,,,##",
  "#.....r.......................r........#",
  "#......................................#",
  "-...................S..................-",
  "---------....................-----------",
  "--------------P-------------------------",
  "~~~~~-----------------------------~~~~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~--------~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
];

/** @type {Record<string, [number, number]>} char -> [tile, object] */
const LEGEND = {
  '~': [T.DEEP, O.NONE],
  '-': [T.SHALLOW, O.NONE],
  '.': [T.SAND, O.NONE],
  ',': [T.GRASS, O.NONE],
  "'": [T.MEADOW, O.NONE],
  ':': [T.DIRT, O.NONE],
  '^': [T.FOREST, O.PINE],
  '#': [T.GRASS, O.BOULDER],
  'R': [T.ROCK, O.NONE],
  'o': [T.GRASS, O.STONES],
  'd': [T.FOREST, O.DEADFALL],
  'b': [T.MEADOW, O.BUSH],
  'r': [T.SAND, O.REEDS],
  'g': [T.GRASS, O.TALLGRASS],
  'P': [T.SHALLOW, O.PLANE_TAIL],
  'F': [T.DIRT, O.NONE],
  'S': [T.SAND, O.NONE],
};

/**
 * Stamp the cove into the map arrays.
 * @param {{ W: number, tiles: Uint8Array, obj: Uint8Array }} map
 * @param {number} x0
 * @param {number} y0
 */
export function stampCove(map, x0, y0) {
  /** @type {{ spawn: {x:number,y:number}, firePit: {x:number,y:number}, planeTail: {x:number,y:number} }} */
  const marks = { spawn: { x: 0, y: 0 }, firePit: { x: 0, y: 0 }, planeTail: { x: 0, y: 0 } };
  for (let r = 0; r < COVE_H; r++) {
    const row = COVE_MAP[r];
    for (let c = 0; c < COVE_W; c++) {
      const ch = row[c] || '~';
      const [tile, obj] = LEGEND[ch] || LEGEND['~'];
      const i = (y0 + r) * map.W + (x0 + c);
      map.tiles[i] = tile;
      map.obj[i] = obj;
      if (ch === 'S') marks.spawn = { x: x0 + c, y: y0 + r };
      if (ch === 'F') marks.firePit = { x: x0 + c, y: y0 + r };
      if (ch === 'P') marks.planeTail = { x: x0 + c, y: y0 + r };
    }
  }
  return marks;
}
