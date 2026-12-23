import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/sim/clock.js';
import { stepSurvival, ambientWarmth } from '../src/sim/survival.js';
import { levelFromXp, attributeLevels, grantXp, emptySkills, SKILLS } from '../src/state/stats.js';
import { checkEndings } from '../src/endings/registry.js';

test('clock derivations', () => {
  assert.equal(C.dayOf(0), 1);
  assert.equal(C.dayOf(1440), 2);
  assert.equal(C.formatClock(C.START_MINUTE).time, '09:00');
  assert.equal(C.seasonOf(4), 'summer');
  assert.equal(C.seasonOf(5), 'fall');
  assert.equal(C.seasonOf(10), 'frost');
  assert.equal(C.seasonOf(14), 'blizzard');
  assert.equal(C.isNight(12 * 60), false);
  assert.equal(C.isNight(23 * 60), true);
  assert.equal(C.lightLevel(12 * 60), 1);
  assert.equal(C.lightLevel(2 * 60), 0);
  const d = C.nextDawn(23 * 60);
  assert.equal(C.dayOf(d), 2);
  assert.ok(C.nextDawn(C.START_MINUTE) > C.START_MINUTE);
  assert.equal(C.threats(2).bears, false);
  assert.equal(C.threats(6).bears, true);
  assert.equal(C.weatherOf(5, 3), C.weatherOf(5, 3));
  assert.equal(C.weatherOf(5, 14), 'blizzard');
});

test('14-day run fits the ~30 min target with nights slept', () => {
  // Awake from dawn to dusk each day, sleeping through every night.
  let awakeMinutes = 0;
  for (let d = 1; d < 14; d++) {
    const { dawn, dusk } = C.daylight(d);
    awakeMinutes += (dusk - dawn) * 60;
  }
  const realMin = awakeMinutes / C.GAME_MIN_PER_SEC / 60;
  assert.ok(realMin > 20 && realMin < 40, `real minutes ${realMin.toFixed(1)}`);
});

const env = (o = {}) => ({ ambient: 60, fire: false, shelter: false, torch: false, wet: false, sleeping: false, end: 1, grt: 1, ...o });

test('cold night without fire hurts; fire keeps you warm', () => {
  const v = { health: 100, hunger: 80, warmth: 50, poison: 0 };
  let cause = null;
  for (let i = 0; i < 10; i++) cause = stepSurvival(v, env({ ambient: ambientWarmth('frost', true, 'snow') }), 60).cause || cause;
  assert.equal(cause, 'cold');
  assert.ok(v.health < 60);
  const w = { health: 100, hunger: 80, warmth: 50, poison: 0 };
  for (let i = 0; i < 10; i++) stepSurvival(w, env({ ambient: 0, fire: true }), 60);
  assert.ok(w.warmth > 80);
  assert.equal(w.health, 100);
});

test('poison and starvation report their cause', () => {
  const v = { health: 100, hunger: 80, warmth: 70, poison: 120 };
  assert.equal(stepSurvival(v, env(), 60).cause, 'poison');
  const s = { health: 100, hunger: 0, warmth: 70, poison: 0 };
  assert.equal(stepSurvival(s, env(), 60).cause, 'hunger');
});

test('skills and derived attributes', () => {
  assert.equal(levelFromXp(0), 0);
  assert.equal(levelFromXp(10), 1);
  assert.equal(levelFromXp(99999), 10);
  const sk = emptySkills();
  assert.equal(Object.keys(sk).length, 14);
  assert.equal(SKILLS.length + 6, 20);
  assert.deepEqual(attributeLevels(sk), { str: 1, agi: 1, end: 1, wis: 1, ing: 1, grt: 1 });
  assert.equal(grantXp(sk, 'woodcraft', 40), 2);
  assert.equal(grantXp(sk, 'woodcraft', 1), 0);
  assert.equal(attributeLevels(sk).str, 2);
});

const snap = (o = {}) => ({ day: 5, hour: 12, attrs: { end: 1 }, flags: {}, campLevel: 0, nearBeacon: false, atPass: false, cause: null, ...o });

test('ending rules', () => {
  assert.equal(checkEndings('tick', snap()), null);
  assert.equal(checkEndings('tick', snap({ atPass: true, attrs: { end: 3 } })).id, 'hike_out');
  assert.equal(checkEndings('tick', snap({ atPass: true, attrs: { end: 2 } })), null);
  assert.equal(checkEndings('tick', snap({ nearBeacon: true, flags: { radioRepaired: true, pickupDay: 5 } })).id, 'signal');
  assert.equal(checkEndings('tick', snap({ nearBeacon: true, hour: 20, flags: { radioRepaired: true, pickupDay: 5 } })), null);
  assert.equal(checkEndings('blizzard', snap({ campLevel: 2 })).id, 'bunker');
  assert.equal(checkEndings('blizzard', snap({ campLevel: 1 })).id, 'blizzard');
  assert.equal(checkEndings('death', snap({ cause: 'bear' })).reel, 'caught_in_the_wake');
  assert.equal(checkEndings('death', snap({ cause: 'poison' })).reel, 'bad_berry');
  assert.equal(checkEndings('death', snap({ cause: 'goose' })).id, 'died');
});
