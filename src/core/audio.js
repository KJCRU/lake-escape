// @ts-check
// One shared Web Audio context + chiptune primitives for every scene.
// Everything fails silently so audio problems never break gameplay.

/** @type {Set<(muted: boolean) => void>} */
const muteListeners = new Set();

export const audio = {
  /** @type {AudioContext | null} */
  ctx: null,
  muted: false,

  /** Create/resume the context. Call from a user gesture (tap/click/key). */
  init() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (_) {
      // Audio unavailable or blocked
    }
  },

  /** @param {boolean} muted */
  setMuted(muted) {
    this.muted = !!muted;
    for (const fn of muteListeners) fn(this.muted);
  },

  toggle() {
    this.setMuted(!this.muted);
    return this.muted;
  },

  /**
   * @param {(muted: boolean) => void} fn
   * @returns {() => void} unsubscribe
   */
  onMuteChange(fn) {
    muteListeners.add(fn);
    return () => { muteListeners.delete(fn); };
  },

  /**
   * Single oscillator blip with exponential pitch + volume ramps.
   * @param {OscillatorType} type
   * @param {number} f1
   * @param {number} f2
   * @param {number} dur
   * @param {number} [vol]
   */
  tone(type, f1, f2, dur, vol = 0.08) {
    if (this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f1, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, f2), now + dur);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    } catch (_) {}
  },

  /**
   * 8-bit style stepped noise burst.
   * @param {number} dur
   * @param {number} [vol]
   */
  noise(dur, vol = 0.07) {
    if (this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      let val = 0;
      for (let i = 0; i < len; i++) {
        if (i % 6 === 0) val = Math.random() > 0.5 ? 1 : -1;
        d[i] = val;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(g);
      g.connect(this.ctx.destination);
      src.start(now);
    } catch (_) {}
  },

  /** Crisp 2-note collectible chime used by the REEL SAVED toast. */
  reelChime() {
    if (this.muted || !this.ctx) return;
    try {
      const ac = this.ctx;
      const now = ac.currentTime;
      [587.33, 880.0].forEach((freq, i) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'square';
        const s = now + i * 0.1;
        osc.frequency.setValueAtTime(freq, s);
        gain.gain.setValueAtTime(0.001, s);
        gain.gain.linearRampToValueAtTime(0.055, s + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, s + 0.28);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(s);
        osc.stop(s + 0.3);
      });
    } catch (_) {}
  },
};
