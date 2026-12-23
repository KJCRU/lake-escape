import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSave, META_KEY, LEGACY_REELS_KEY } from '../src/state/save.js';
import { REELS } from '../src/state/reels.js';

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); },
    dump: () => Object.fromEntries(data),
  };
}

test('fresh save has defaults and no reels', () => {
  const save = createSave(memoryStorage());
  assert.deepEqual(save.settings, { muted: false, crt: true });
  assert.deepEqual(save.reelIds(), []);
});

test('unlockReel returns true once, then false; persists', () => {
  const store = memoryStorage();
  const save = createSave(store);
  assert.equal(save.unlockReel('crash_cove_01', 123), true);
  assert.equal(save.unlockReel('crash_cove_01', 456), false);
  const reloaded = createSave(store);
  assert.equal(reloaded.hasReel('crash_cove_01'), true);
  assert.equal(JSON.parse(store.dump()[META_KEY]).reels.crash_cove_01, 123);
});

test('migrates reels from the old standalone intro page key', () => {
  const store = memoryStorage({ [LEGACY_REELS_KEY]: JSON.stringify(['crash_cove_01', 42]) });
  const save = createSave(store);
  assert.deepEqual(save.reelIds(), ['crash_cove_01']);
  assert.equal(save.unlockReel('crash_cove_01'), false);
});

test('without storage, unlock still only reports new once (no repeat toasts)', () => {
  const save = createSave(null);
  assert.equal(save.unlockReel('crash_cove_01'), true);
  assert.equal(save.unlockReel('crash_cove_01'), false);
});

test('storage that throws on write does not crash', () => {
  const store = memoryStorage();
  store.setItem = () => { throw new Error('QuotaExceeded'); };
  const save = createSave(store);
  assert.equal(save.unlockReel('x'), true);
  save.setSetting('muted', true);
  assert.equal(save.settings.muted, true);
});

test('corrupt JSON falls back to defaults', () => {
  const save = createSave(memoryStorage({ [META_KEY]: '{not json' }));
  assert.deepEqual(save.reelIds(), []);
});

test('settings persist and resetReels clears only reels', () => {
  const store = memoryStorage();
  const save = createSave(store);
  save.setSetting('crt', false);
  save.unlockReel('a');
  save.resetReels();
  const reloaded = createSave(store);
  assert.equal(reloaded.settings.crt, false);
  assert.deepEqual(reloaded.reelIds(), []);
});

test('reel catalog ids and numbers are unique', () => {
  assert.equal(new Set(REELS.map((r) => r.id)).size, REELS.length);
  assert.equal(new Set(REELS.map((r) => r.no)).size, REELS.length);
});
