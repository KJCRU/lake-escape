// @ts-check
// Modular ending checks (design §6). Each rule is a pure test over a read-only
// snapshot of the run. Add an ending = add an entry. Higher priority wins.
//
// `when`:
//   'tick'     checked every in-game minute batch (escapes reached by doing things)
//   'blizzard' checked once when the Day 14 blizzard hits
//   'death'    checked when health reaches 0 (snapshot.cause says why)
//
// Milestone reels (Dry Run, Trophy Trout, Night Owl, Bear Bluff, First Spark,
// Raccoon Tax) don't end the run; they're unlocked where they happen.

/**
 * @typedef {object} Snapshot
 * @property {number} day
 * @property {number} hour
 * @property {Record<string, number>} attrs
 * @property {Record<string, any>} flags
 * @property {number} campLevel  0 unsecured, 1 basic, 2 fortified
 * @property {boolean} nearBeacon
 * @property {boolean} atPass
 * @property {string | null} cause
 */

/**
 * @typedef {object} Ending
 * @property {string} id
 * @property {'escape' | 'death'} kind
 * @property {'tick' | 'blizzard' | 'death'} when
 * @property {number} priority
 * @property {string} title
 * @property {string} text
 * @property {string} [reel]
 * @property {(s: Snapshot) => boolean} test
 */

/** @type {Ending[]} */
export const ENDINGS = [
  {
    id: 'signal', kind: 'escape', when: 'tick', priority: 10, reel: 'the_signal',
    title: 'RESCUED', text: 'The chopper spotted your beacon on the summit.',
    test: (s) => !!s.flags.radioRepaired && s.nearBeacon && s.day === s.flags.pickupDay && s.hour >= 8 && s.hour < 16,
  },
  {
    id: 'hike_out', kind: 'escape', when: 'tick', priority: 9, reel: 'the_hike_out',
    title: 'YOU HIKED OUT', text: 'Over the frozen pass and down to the valley road.',
    test: (s) => s.atPass && s.attrs.end >= 3,
  },
  {
    id: 'bunker', kind: 'escape', when: 'blizzard', priority: 8, reel: 'the_bunker',
    title: 'YOU WEATHERED THE STORM', text: 'Your fortified camp held through the first blizzard. Searchers found you at dawn.',
    test: (s) => s.campLevel >= 2,
  },
  {
    id: 'blizzard', kind: 'death', when: 'blizzard', priority: 1, reel: 'out_in_the_cold',
    title: 'LOST IN THE BLIZZARD', text: 'Without a fortified camp, the first blizzard was too much.',
    test: () => true,
  },
  {
    id: 'caught', kind: 'death', when: 'death', priority: 5, reel: 'caught_in_the_wake',
    title: 'CAUGHT IN THE WAKE', text: 'The bear was faster in the water.',
    test: (s) => s.cause === 'bear',
  },
  {
    id: 'cold', kind: 'death', when: 'death', priority: 5, reel: 'out_in_the_cold',
    title: 'OUT IN THE COLD', text: 'The night took the last of your warmth.',
    test: (s) => s.cause === 'cold',
  },
  {
    id: 'berry', kind: 'death', when: 'death', priority: 5, reel: 'bad_berry',
    title: 'BAD BERRY', text: 'Those berries were nightshade.',
    test: (s) => s.cause === 'poison',
  },
  {
    id: 'starved', kind: 'death', when: 'death', priority: 4,
    title: 'STARVED', text: 'You ran out of food and strength.',
    test: (s) => s.cause === 'hunger',
  },
  {
    id: 'mauled', kind: 'death', when: 'death', priority: 4,
    title: 'MAULED', text: 'The wolves were too many.',
    test: (s) => s.cause === 'wolf',
  },
  {
    id: 'died', kind: 'death', when: 'death', priority: 0,
    title: 'YOU DIED', text: 'The mountain wins this time.',
    test: () => true,
  },
];

/**
 * @param {'tick' | 'blizzard' | 'death'} when
 * @param {Snapshot} snap
 * @returns {Ending | null}
 */
export function checkEndings(when, snap) {
  const rules = ENDINGS.filter((e) => e.when === when).sort((a, b) => b.priority - a.priority);
  return rules.find((e) => e.test(snap)) || null;
}

/** @param {string} id */
export function getEnding(id) {
  return ENDINGS.find((e) => e.id === id) || null;
}
