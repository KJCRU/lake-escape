// @ts-check
// Meta save: survives across runs (unlocked reels + settings).
// Run-state (stats, day clock, world deltas) will get its own key later.

export const META_KEY = 'lake_escape.meta.v1';
/** Key used by the original standalone lake_escape_intro.html (array of reel ids). */
export const LEGACY_REELS_KEY = 'lake_escape_reels_v1';

/**
 * @typedef {object} Settings
 * @property {boolean} muted
 * @property {boolean} crt
 */

/**
 * @typedef {object} Meta
 * @property {1} version
 * @property {Record<string, number | null>} reels  reel id -> first-seen epoch ms (null = migrated, unknown)
 * @property {Settings} settings
 */

/** @returns {Meta} */
function defaultMeta() {
  return { version: 1, reels: {}, settings: { muted: false, crt: true } };
}

/** @returns {Storage | null} */
function browserStorage() {
  try {
    const s = globalThis.localStorage;
    const probe = '__lake_escape_probe';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch (_) {
    return null; // private mode / disabled storage: fall back to memory only
  }
}

/**
 * Coerce whatever was stored into a valid Meta, keeping what we recognise.
 * @param {any} raw
 * @returns {Meta}
 */
function normalize(raw) {
  const m = defaultMeta();
  if (!raw || typeof raw !== 'object') return m;
  if (raw.reels && typeof raw.reels === 'object' && !Array.isArray(raw.reels)) {
    for (const [id, at] of Object.entries(raw.reels)) {
      m.reels[id] = typeof at === 'number' ? at : null;
    }
  }
  if (raw.settings && typeof raw.settings === 'object') {
    if (typeof raw.settings.muted === 'boolean') m.settings.muted = raw.settings.muted;
    if (typeof raw.settings.crt === 'boolean') m.settings.crt = raw.settings.crt;
  }
  return m;
}

/**
 * @param {Storage | null} [storage] Injected for tests; defaults to localStorage.
 */
export function createSave(storage = browserStorage()) {
  /** @returns {Meta} */
  function load() {
    if (!storage) return defaultMeta();
    try {
      const raw = storage.getItem(META_KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch (_) {
      return defaultMeta(); // corrupt JSON: start fresh rather than crash
    }
    // First launch on this version: import the old intro page's reel list.
    const m = defaultMeta();
    try {
      const legacy = storage.getItem(LEGACY_REELS_KEY);
      const ids = legacy ? JSON.parse(legacy) : null;
      if (Array.isArray(ids)) {
        for (const id of ids) if (typeof id === 'string') m.reels[id] = null;
      }
    } catch (_) {}
    return m;
  }

  let meta = load();

  /** @returns {boolean} true if written to storage */
  function persist() {
    if (!storage) return false;
    try {
      storage.setItem(META_KEY, JSON.stringify(meta));
      return true;
    } catch (_) {
      return false;
    }
  }

  return {
    /** @returns {Settings} */
    get settings() { return { ...meta.settings }; },

    /**
     * @template {keyof Settings} K
     * @param {K} key
     * @param {Settings[K]} value
     */
    setSetting(key, value) {
      meta.settings[key] = value;
      persist();
    },

    /** @param {string} id */
    hasReel(id) { return Object.prototype.hasOwnProperty.call(meta.reels, id); },

    /** @returns {string[]} */
    reelIds() { return Object.keys(meta.reels); },

    /**
     * Unlock a reel. Returns true only the first time (tracked in memory even if
     * storage is unavailable, so the toast shows once per session, not every view).
     * @param {string} id
     * @param {number} [now]
     */
    unlockReel(id, now = Date.now()) {
      if (this.hasReel(id)) return false;
      meta.reels[id] = now;
      persist();
      return true;
    },

    resetReels() {
      meta.reels = {};
      persist();
    },
  };
}

/** @typedef {ReturnType<typeof createSave>} Save */
