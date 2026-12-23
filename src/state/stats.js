// @ts-check
// 6 core attributes + 14 skills (design §5). Only skill XP is stored;
// attributes are derived from skill levels so they can never fall out of sync.

export const ATTRIBUTES = /** @type {const} */ ([
  { id: 'str', name: 'STRENGTH', desc: 'Chopping power, building.' },
  { id: 'agi', name: 'AGILITY', desc: 'Move speed, Lake Escape run speed.' },
  { id: 'end', name: 'ENDURANCE', desc: 'Stamina pool, cold resistance.' },
  { id: 'wis', name: 'WISDOM', desc: 'Night sight, spotting danger.' },
  { id: 'ing', name: 'INGENUITY', desc: 'Unlocks recipes.' },
  { id: 'grt', name: 'GRIT', desc: 'Damage & cold resilience, recovery.' },
]);

/** @typedef {'str'|'agi'|'end'|'wis'|'ing'|'grt'} AttrId */

/** @type {ReadonlyArray<{ id: string, name: string, group: string, attrs: AttrId[], desc: string }>} */
export const SKILLS = [
  { id: 'sprinting', name: 'SPRINTING', group: 'MOVE', attrs: ['agi'], desc: 'Sprint speed, cheaper sprints.' },
  { id: 'swimming', name: 'SWIMMING', group: 'MOVE', attrs: ['end', 'agi'], desc: 'Swim speed, less drain.' },
  { id: 'climbing', name: 'CLIMBING', group: 'MOVE', attrs: ['str', 'agi'], desc: 'Lv3 cliffs, Lv5 ice walls.' },
  { id: 'stealth', name: 'STEALTH', group: 'MOVE', attrs: ['agi', 'wis'], desc: 'Wildlife notice you later.' },
  { id: 'foraging', name: 'FORAGING', group: 'GATHER', attrs: ['wis'], desc: 'Lv2 spots nightshade. Bigger yields.' },
  { id: 'fishing', name: 'FISHING', group: 'GATHER', attrs: ['wis', 'agi'], desc: 'Wider sweet spot, trophy fish.' },
  { id: 'woodcraft', name: 'WOODCRAFT', group: 'GATHER', attrs: ['str'], desc: 'Fewer chops, more wood.' },
  { id: 'tracking', name: 'TRACKING', group: 'GATHER', attrs: ['wis'], desc: 'Animals on minimap.' },
  { id: 'firemaking', name: 'FIREMAKING', group: 'CAMP', attrs: ['ing', 'wis'], desc: 'Light fires in rain, longer burns.' },
  { id: 'cooking', name: 'COOKING', group: 'CAMP', attrs: ['ing'], desc: 'Cooked food restores more.' },
  { id: 'building', name: 'BUILDING', group: 'CAMP', attrs: ['str', 'ing'], desc: 'Cheaper structures, walls.' },
  { id: 'tinkering', name: 'TINKERING', group: 'CAMP', attrs: ['ing'], desc: 'Tools, tripwires, radio repair.' },
  { id: 'firstaid', name: 'FIRST AID', group: 'CAMP', attrs: ['wis', 'grt'], desc: 'Bandages heal more, cure poison.' },
  { id: 'animal', name: 'DETERRENCE', group: 'CAMP', attrs: ['grt'], desc: 'Scare off wolves and bears.' },
];

export const MAX_LEVEL = 10;

/** @param {number} xp */
export function levelFromXp(xp) {
  return Math.min(MAX_LEVEL, Math.floor(Math.sqrt(Math.max(0, xp) / 10)));
}

/** Total XP needed to reach a level. @param {number} level */
export function xpForLevel(level) {
  return 10 * level * level;
}

/** @returns {Record<string, number>} */
export function emptySkills() {
  return Object.fromEntries(SKILLS.map((s) => [s.id, 0]));
}

/**
 * Attribute = 1 + floor(points / 2), where each skill level splits its points
 * across the attributes it's linked to.
 * @param {Record<string, number>} skillXp
 * @returns {Record<AttrId, number>}
 */
export function attributeLevels(skillXp) {
  /** @type {Record<string, number>} */
  const pts = { str: 0, agi: 0, end: 0, wis: 0, ing: 0, grt: 0 };
  for (const s of SKILLS) {
    const lvl = levelFromXp(skillXp[s.id] || 0);
    for (const a of s.attrs) pts[a] += lvl / s.attrs.length;
  }
  return /** @type {Record<AttrId, number>} */ (Object.fromEntries(
    Object.entries(pts).map(([a, p]) => [a, 1 + Math.floor(p / 2)])
  ));
}

/**
 * Add XP; returns the new level if it went up, else 0.
 * @param {Record<string, number>} skillXp
 * @param {string} id
 * @param {number} amount
 */
export function grantXp(skillXp, id, amount) {
  const before = levelFromXp(skillXp[id] || 0);
  skillXp[id] = (skillXp[id] || 0) + amount;
  const after = levelFromXp(skillXp[id]);
  return after > before ? after : 0;
}
