// @ts-check
// Cutscene Album catalog (from GAME_DESIGN.md §6).
// `scene` = the scene that plays the reel (album replays).

/**
 * @typedef {object} Reel
 * @property {string} id      Stable save id. Never rename once shipped.
 * @property {number} no      Album number
 * @property {string} title
 * @property {'story' | 'death' | 'milestone'} category
 * @property {string} hint    Shown while locked
 * @property {string} [scene] Scene that plays it
 * @property {Record<string, any>} [params]
 */

export const REEL_CATEGORIES = /** @type {const} */ ([
  { id: 'story', label: 'OPENING & ENDINGS' },
  { id: 'death', label: 'WAYS TO GO' },
  { id: 'milestone', label: 'MILESTONES' },
]);

/** @type {Reel[]} */
export const REELS = [
  { id: 'crash_cove_01', no: 1, title: 'CRASH COVE', category: 'story', hint: 'Where it all begins.', scene: 'intro', params: { autoplay: true } },
  { id: 'the_bunker', no: 2, title: 'THE BUNKER', category: 'story', hint: 'Ride out Day 14 behind strong walls.', scene: 'reel', params: { id: 'the_bunker' } },
  { id: 'the_signal', no: 3, title: 'THE SIGNAL', category: 'story', hint: 'Someone up there is listening.', scene: 'reel', params: { id: 'the_signal' } },
  { id: 'the_hike_out', no: 4, title: 'THE HIKE OUT', category: 'story', hint: 'There is a way through the pass.', scene: 'reel', params: { id: 'the_hike_out' } },

  { id: 'caught_in_the_wake', no: 5, title: 'CAUGHT IN THE WAKE', category: 'death', hint: 'Bears swim faster than you.', scene: 'reel', params: { id: 'caught_in_the_wake' } },
  { id: 'out_in_the_cold', no: 6, title: 'OUT IN THE COLD', category: 'death', hint: 'Nights get colder.', scene: 'reel', params: { id: 'out_in_the_cold' } },
  { id: 'bad_berry', no: 7, title: 'BAD BERRY', category: 'death', hint: 'Not everything red is safe.', scene: 'reel', params: { id: 'bad_berry' } },
  { id: 'raccoon_tax', no: 8, title: 'RACCOON TAX', category: 'death', hint: 'Guard your stash.', scene: 'reel', params: { id: 'raccoon_tax' } },

  { id: 'dry_run', no: 9, title: 'DRY RUN', category: 'milestone', hint: 'Cross the lake without getting wet.', scene: 'reel', params: { id: 'dry_run' } },
  { id: 'trophy_trout', no: 10, title: 'TROPHY TROUT', category: 'milestone', hint: 'The big one is out there.', scene: 'reel', params: { id: 'trophy_trout' } },
  { id: 'night_owl', no: 11, title: 'NIGHT OWL', category: 'milestone', hint: 'A whole night away from camp, unhurt.', scene: 'reel', params: { id: 'night_owl' } },
  { id: 'bear_bluff', no: 12, title: 'BEAR BLUFF', category: 'milestone', hint: 'Stand your ground.', scene: 'reel', params: { id: 'bear_bluff' } },
  { id: 'first_spark', no: 13, title: 'FIRST SPARK', category: 'milestone', hint: 'Fire, in the worst weather.', scene: 'reel', params: { id: 'first_spark' } },
];

/** @param {string} id */
export function getReel(id) {
  return REELS.find((r) => r.id === id);
}
