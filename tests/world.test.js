import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, MAP_W, MAP_H } from '../src/world/generator.js';
import { COVE_MAP, COVE_W, COVE_H } from '../src/world/crashCove.js';
import { T, O, TILE_INFO, OBJ_INFO } from '../src/world/tiles.js';
import { mulberry32, hash32 } from '../src/world/rng.js';

test('mulberry32 is deterministic', () => {
  const a = mulberry32(42), b = mulberry32(42);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
  assert.notEqual(hash32(1, 'x'), hash32(2, 'x'));
});

test('crash cove map is a clean 40x32 grid', () => {
  assert.equal(COVE_MAP.length, COVE_H);
  COVE_MAP.forEach((row, i) => assert.equal(row.length, COVE_W, `row ${i}: "${row}"`));
});

test('same seed => identical world; different seed => different world', () => {
  const a = generateWorld(1234), b = generateWorld(1234), c = generateWorld(999);
  assert.deepEqual(a.tiles, b.tiles);
  assert.deepEqual(a.obj, b.obj);
  assert.deepEqual(a.pois.summit, b.pois.summit);
  assert.notDeepEqual(a.tiles, c.tiles);
});

test('crash cove is identical across seeds', () => {
  const a = generateWorld(1), b = generateWorld(2);
  assert.deepEqual(a.pois.spawn, b.pois.spawn);
  assert.deepEqual(a.pois.planeTail, b.pois.planeTail);
  for (let y = 112; y < MAP_H; y++) for (let x = 44; x < 84; x++) {
    const i = y * MAP_W + x;
    assert.equal(a.tiles[i], b.tiles[i]);
  }
});

/** Walkable BFS with a given climbing level (swimming allowed). */
function reach(w, climb) {
  const seen = new Uint8Array(w.W * w.H);
  const q = [w.pois.spawn.y * w.W + w.pois.spawn.x];
  seen[q[0]] = 1;
  while (q.length) {
    const i = q.pop();
    const x = i % w.W, y = (i / w.W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w.W || ny >= w.H) continue;
      const j = ny * w.W + nx;
      if (seen[j]) continue;
      const o = w.obj[j];
      if (o && OBJ_INFO[o].blocks) continue;
      if (TILE_INFO[w.tiles[j]].climb > climb) continue;
      seen[j] = 1;
      q.push(j);
    }
  }
  return (p) => !!seen[p.y * w.W + p.x];
}

for (const seed of [1, 7, 42, 2026, 31337, 123456789]) {
  test(`seed ${seed}: key POIs reachable without climbing; pass needs Climbing 5`, () => {
    const w = generateWorld(seed);
    const r0 = reach(w, 0);
    assert.ok(r0(w.pois.station.door), 'station door');
    assert.ok(r0({ x: w.pois.summit.x, y: w.pois.summit.y + 1 }), 'summit');
    for (const c of w.pois.camps) assert.ok(r0({ x: c.x, y: c.y + 1 }), `camp ${c.x},${c.y}`);
    assert.equal(w.pois.camps.length, 3);
    assert.ok(!r0(w.pois.pass), 'pass blocked at climbing 0');
    assert.ok(reach(w, 5)(w.pois.pass), 'pass reachable at climbing 5');
    assert.equal(w.obj[w.pois.summit.y * w.W + w.pois.summit.x], O.BEACON);
    assert.equal(w.tiles[w.pois.pass.x], T.PASS);
  });
}

test('generation is fast enough for phones', () => {
  const t0 = performance.now();
  generateWorld(77);
  assert.ok(performance.now() - t0 < 400);
});
