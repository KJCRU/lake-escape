// @ts-check
// REEL #01 "CRASH COVE": 6-shot cinematic opening.
// Ported from the original standalone lake_escape_intro.html with visuals unchanged.
import { W, H, makeRect } from '../../core/draw.js';
import { audio } from '../../core/audio.js';
import { announceReel, hideReelToast } from '../../ui/reelToast.js';

export const REEL_ID = 'crash_cove_01';

const WATER_Y = 178;
const SHORE_X = 338;
const CRASH_X = 236;

// Shot timing boundaries (seconds)
const T_S1 = 2.6;     // Shot 1: High-Altitude Cruise
const T_S2 = 4.4;     // Shot 2: Comic-Style Danger Zoom
const T_S3 = 6.4;     // Shot 3: Close-Up Engine Failure
const T_S4 = 8.8;     // Shot 4: Wide Dive Angle
const T_TITLE = 12.8; // Shot 6: Title reveal + Reel Saved badge

const STAGE_TEMPLATE = /* html */ `
  <div id="start-prompt">
    <button type="button" class="btn-pixel small start-big" id="btn-start">PLAY INTRO</button>
    <div class="prompt-badge">CLICK / SPACE TO WATCH WITH SOUND</div>
  </div>
`;

const BELOW_TEMPLATE = /* html */ `
  <div id="controls">
    <button type="button" class="btn-pixel small" id="btn-replay">REPLAY</button>
    <button type="button" class="btn-pixel small secondary" id="btn-sound">SFX: ON</button>
    <button type="button" class="btn-pixel small secondary" id="btn-crt">CRT: ON</button>
    <button type="button" class="btn-pixel small secondary" id="btn-menu">MENU</button>
  </div>
  <div class="hint-text">6-SHOT CINEMATIC &bull; SPACE / ENTER / CLICK TO REPLAY &bull; ESC MENU</div>
`;

// =========================================================
// PROCEDURAL WEB AUDIO (continuous engine + stings)
// =========================================================
class CinematicSFX {
  constructor() {
    /** @type {OscillatorNode | null} */ this.engineOsc = null;
    /** @type {GainNode | null} */ this.engineGain = null;
    /** @type {OscillatorNode | null} */ this.diveOsc = null;
    /** @type {GainNode | null} */ this.diveGain = null;
    /** @type {Record<string, boolean>} */ this.flags = {};
    this.lastSwimSfx = -1;
  }

  get ctx() { return audio.ctx; }
  get muted() { return audio.muted; }

  reset() {
    this.stopContinuous();
    this.flags = {};
    this.lastSwimSfx = -1;
  }

  stopContinuous() {
    try {
      if (this.engineOsc) { this.engineOsc.stop(); this.engineOsc.disconnect(); this.engineOsc = null; }
      if (this.engineGain) { this.engineGain.disconnect(); this.engineGain = null; }
      if (this.diveOsc) { this.diveOsc.stop(); this.diveOsc.disconnect(); this.diveOsc = null; }
      if (this.diveGain) { this.diveGain.disconnect(); this.diveGain = null; }
    } catch (_) {}
  }

  ensureEngine() {
    if (this.muted || !this.ctx || this.engineOsc) return;
    try {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 72;
      filter.type = 'lowpass';
      filter.frequency.value = 280;
      gain.gain.value = 0.04;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      this.engineOsc = osc;
      this.engineGain = gain;
    } catch (_) {}
  }

  /** @param {number} t */
  update(t) {
    if (this.muted || !this.ctx) return;

    if (t < T_S4) {
      this.ensureEngine();
      if (this.engineOsc && this.engineGain) {
        try {
          const now = this.ctx.currentTime;
          if (t < T_S1) {
            // Smooth cruise hum
            this.engineOsc.frequency.setTargetAtTime(72 + Math.sin(t * 36) * 2.5, now, 0.04);
            this.engineGain.gain.setTargetAtTime(0.04, now, 0.05);
          } else if (t < T_S3) {
            // Coughing & sputtering engine
            const sputter = Math.sin(t * 30) > 0.1 ? 1 : 0.12;
            const f = Math.max(36, 68 - (t - T_S1) * 9 + Math.random() * 6);
            this.engineOsc.frequency.setTargetAtTime(f, now, 0.03);
            this.engineGain.gain.setTargetAtTime(0.048 * sputter, now, 0.02);
          } else {
            // Dying prop + diving wind whistle
            const dp = (t - T_S3) / (T_S4 - T_S3);
            this.engineOsc.frequency.setTargetAtTime(Math.max(26, 46 - dp * 16), now, 0.04);
            this.engineGain.gain.setTargetAtTime(0.026 * (1 - dp * 0.35), now, 0.04);
            if (!this.diveOsc) {
              const dOsc = this.ctx.createOscillator();
              const dGain = this.ctx.createGain();
              dOsc.type = 'sine';
              dOsc.frequency.setValueAtTime(620, now);
              dOsc.frequency.exponentialRampToValueAtTime(160, now + 2.3);
              dGain.gain.setValueAtTime(0.001, now);
              dGain.gain.linearRampToValueAtTime(0.05, now + 0.35);
              dGain.gain.linearRampToValueAtTime(0.06, now + 2.25);
              dOsc.connect(dGain);
              dGain.connect(this.ctx.destination);
              dOsc.start();
              this.diveOsc = dOsc;
              this.diveGain = dGain;
            }
          }
        } catch (_) {}
      }
    } else {
      this.stopContinuous();
    }

    if (t >= T_S1 && !this.flags.zoom) {
      this.flags.zoom = true;
      this.playZoomSting();
    }
    if (t >= T_S4 && !this.flags.impact) {
      this.flags.impact = true;
      this.playImpact();
    }
    if (t >= 11.4 && t < 12.6) {
      this.playSwimStroke(t);
    }
    if (t >= T_TITLE && !this.flags.title) {
      this.flags.title = true;
      this.playTitleChord();
    }
  }

  playZoomSting() {
    if (this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.32);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    } catch (_) {}
  }

  playImpact() {
    if (this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const thud = this.ctx.createOscillator();
      const tGain = this.ctx.createGain();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(130, now);
      thud.frequency.exponentialRampToValueAtTime(28, now + 0.45);
      tGain.gain.setValueAtTime(0.24, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      thud.connect(tGain);
      tGain.connect(this.ctx.destination);
      thud.start(now);
      thud.stop(now + 0.5);

      const len = Math.floor(this.ctx.sampleRate * 0.95);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(950, now);
      filter.frequency.exponentialRampToValueAtTime(240, now + 0.9);
      filter.Q.value = 0.65;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.2, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.ctx.destination);
      src.start(now);
    } catch (_) {}
  }

  /** @param {number} t */
  playSwimStroke(t) {
    if (this.muted || !this.ctx || t - this.lastSwimSfx < 0.27) return;
    this.lastSwimSfx = t;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(295, now + 0.06);
      gain.gain.setValueAtTime(0.032, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    } catch (_) {}
  }

  playTitleChord() {
    if (this.muted || !this.ctx) return;
    try {
      const ac = this.ctx;
      const now = ac.currentTime;
      [261.63, 392.0, 523.25, 659.25].forEach((freq, i) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'triangle';
        const s = now + i * 0.09;
        osc.frequency.setValueAtTime(freq, s);
        gain.gain.setValueAtTime(0.001, s);
        gain.gain.linearRampToValueAtTime(0.075, s + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, s + 1.2);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(s);
        osc.stop(s + 1.25);
      });
    } catch (_) {}
  }
}

/** @param {import('../../core/scenes.js').SceneContext} ctx */
function create(ctx) {
  const { g, canvas, ui, below, listen, go, save, setCrt, params } = ctx;
  ui.innerHTML = STAGE_TEMPLATE;
  below.innerHTML = BELOW_TEMPLATE;
  const rect = makeRect(g);
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));

  const startPromptEl = $('start-prompt');
  const btnSound = $('btn-sound');
  const btnCrt = $('btn-crt');

  const sfx = new CinematicSFX();
  ctx.onDispose(() => sfx.stopContinuous());

  // =========================================================
  // STATE & PARTICLES
  // =========================================================
  let started = false;
  let elapsed = 0;
  let worldTime = 0;
  let shake = 0;
  let impactFlash = 0;
  let freezeTimer = 0;
  /** @type {any[]} */ let smoke = [];
  /** @type {any[]} */ let sparks = [];
  /** @type {any[]} */ let splashes = [];
  /** @type {any[]} */ let ripples = [];
  let spawnedImpact = false;
  let spawnedEmerge = false;
  let checkedReel = false;

  const clouds = [
    { x: 20, y: 24, w: 66, h: 15, s: 14 },
    { x: 145, y: 46, w: 78, h: 17, s: 10 },
    { x: 268, y: 20, w: 58, h: 13, s: 16 },
    { x: 376, y: 38, w: 70, h: 15, s: 12 },
  ];

  function restartCutscene() {
    audio.init();
    sfx.reset();
    started = true;
    startPromptEl.classList.add('hidden');
    hideReelToast();
    elapsed = 0;
    shake = 0;
    impactFlash = 0;
    freezeTimer = 0;
    smoke = [];
    sparks = [];
    splashes = [];
    ripples = [];
    spawnedImpact = false;
    spawnedEmerge = false;
    checkedReel = false;
  }

  const syncSound = () => { btnSound.textContent = audio.muted ? 'SFX: OFF' : 'SFX: ON'; };
  const syncCrt = () => { btnCrt.textContent = save.settings.crt ? 'CRT: ON' : 'CRT: OFF'; };
  syncSound();
  syncCrt();
  ctx.onDispose(audio.onMuteChange((muted) => {
    if (muted) sfx.stopContinuous();
    syncSound();
  }));

  listen($('btn-start'), 'click', (/** @type {Event} */ e) => { e.stopPropagation(); restartCutscene(); });
  listen($('btn-replay'), 'click', (/** @type {Event} */ e) => { e.stopPropagation(); restartCutscene(); });
  listen(canvas, 'click', () => { if (params.then && checkedReel) go(params.then); else if (!params.then) restartCutscene(); });
  listen(btnSound, 'click', (/** @type {Event} */ e) => {
    e.stopPropagation();
    audio.init();
    audio.toggle();
  });
  listen(btnCrt, 'click', (/** @type {Event} */ e) => {
    e.stopPropagation();
    setCrt(!save.settings.crt);
    syncCrt();
  });
  // `then` = this intro opens a new run: MENU becomes SKIP / BEGIN and leads into the game.
  const then = params.then || null;
  const btnMenu = $('btn-menu');
  const proceed = () => { sfx.stopContinuous(); go(then || 'menu'); };
  if (then) {
    btnMenu.textContent = 'SKIP \u25B6';
    btnMenu.classList.remove('secondary');
    const hint = /** @type {HTMLElement | null} */ (below.querySelector('.hint-text'));
    if (hint) hint.innerHTML = 'SPACE / ENTER TO BEGIN WHEN READY &bull; ESC TO SKIP';
  }
  listen(btnMenu, 'click', (/** @type {Event} */ e) => { e.stopPropagation(); proceed(); });
  listen(window, 'keydown', (/** @type {KeyboardEvent} */ e) => {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (then && checkedReel) proceed();
      else if (!then) restartCutscene();
    } else if (e.code === 'Escape') {
      proceed();
    }
  });

  // =========================================================
  // PARTICLE SPAWNERS
  // =========================================================
  function spawnSmoke(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ vx, /** @type {number} */ vy, size = 4, dark = true) {
    smoke.push({
      x, y, vx, vy, s: size,
      life: 0.75 + Math.random() * 0.45,
      maxLife: 1.0,
      c: dark ? '#262b33' : '#64748b',
    });
  }

  function spawnSpark(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ vx, /** @type {number} */ vy) {
    sparks.push({
      x, y, vx, vy,
      life: 0.25 + Math.random() * 0.22,
      c: Math.random() > 0.45 ? '#ffd166' : '#ff6b1a',
    });
  }

  function spawnSplash(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ count, power = 1) {
    for (let i = 0; i < count; i++) {
      const sp = (Math.random() - 0.5) * 2;
      splashes.push({
        x: x + sp * 10,
        y: y - Math.random() * 2,
        vx: sp * (36 + Math.random() * 48) * power,
        vy: (-52 - Math.random() * 82) * power,
        s: Math.random() > 0.4 ? 2 : 3,
        life: 0.55 + Math.random() * 0.45,
        c: Math.random() > 0.35 ? '#f0fbff' : '#7dd3fc',
      });
    }
  }

  function spawnRipple(/** @type {number} */ x) {
    ripples.push({ x, r: 6, life: 1.4, maxLife: 1.4 });
  }

  // =========================================================
  // UPDATE
  // =========================================================
  function update(/** @type {number} */ dt) {
    worldTime += dt;

    // Impact freeze-frame
    if (freezeTimer > 0) {
      freezeTimer -= dt;
      impactFlash = Math.max(0, impactFlash - dt * 5);
      return;
    }

    if (shake > 0) shake = Math.max(0, shake - dt);
    if (impactFlash > 0) impactFlash = Math.max(0, impactFlash - dt * 4);

    for (const c of clouds) {
      c.x -= c.s * dt;
      if (c.x + c.w < -16) c.x = W + 20;
    }

    for (let i = smoke.length - 1; i >= 0; i--) {
      const p = smoke[i];
      p.life -= dt;
      if (p.life <= 0) { smoke.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.s += dt * 7;
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life -= dt;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      p.vy += 120 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = splashes.length - 1; i >= 0; i--) {
      const p = splashes[i];
      p.life -= dt;
      if (p.life <= 0) { splashes.splice(i, 1); continue; }
      p.vy += 220 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.life -= dt;
      if (r.life <= 0) { ripples.splice(i, 1); continue; }
      r.r += 34 * dt;
    }

    if (!started) return;

    elapsed += dt;
    sfx.update(elapsed);

    if (elapsed >= T_S1 && elapsed < T_S2) {
      shake = Math.max(shake, 0.08);
      if (Math.random() < dt * 22) {
        spawnSmoke(255, 118, -50 - Math.random() * 40, -18 - Math.random() * 20, 6, true);
      }
    } else if (elapsed >= T_S2 && elapsed < T_S3) {
      shake = Math.max(shake, 0.12);
      if (Math.random() < dt * 32) {
        spawnSmoke(292, 124, -70 - Math.random() * 50, -28 - Math.random() * 25, 9, Math.random() > 0.25);
      }
      if (Math.random() < dt * 28) {
        spawnSpark(302, 124, -60 - Math.random() * 80, (Math.random() - 0.5) * 90);
      }
    } else if (elapsed >= T_S3 && elapsed < T_S4) {
      const p = (elapsed - T_S3) / (T_S4 - T_S3);
      const px = 42 + p * (CRASH_X - 42);
      const py = 16 + (p * p) * (WATER_Y - 12);
      if (Math.random() < dt * 30) {
        spawnSmoke(px - 6, py - 6, -12, -16, 4, true);
      }
    } else if (elapsed >= T_S4 && !spawnedImpact) {
      spawnedImpact = true;
      freezeTimer = 0.09;
      impactFlash = 1.0;
      shake = 0.5;
      spawnSplash(CRASH_X, WATER_Y, 48, 1.45);
      spawnRipple(CRASH_X);
      setTimeout(() => spawnRipple(CRASH_X), 180);
      setTimeout(() => spawnRipple(CRASH_X), 380);
    } else if (elapsed >= 10.8 && !spawnedEmerge) {
      spawnedEmerge = true;
      spawnSplash(CRASH_X + 20, WATER_Y, 16, 0.7);
      spawnRipple(CRASH_X + 20);
    }

    if (elapsed >= 11.4 && elapsed < 12.6 && Math.random() < dt * 11) {
      const sp = (elapsed - 11.4) / 1.2;
      const sx = CRASH_X + 20 + sp * (SHORE_X - (CRASH_X + 20));
      spawnSplash(sx, WATER_Y, 1, 0.35);
    }

    // Collectible "REEL SAVED" badge on first view
    if (elapsed >= T_TITLE + 0.55 && !checkedReel) {
      checkedReel = true;
      if (then) { btnMenu.textContent = 'BEGIN \u25B6'; btnMenu.classList.add('ready'); }
      announceReel(save, REEL_ID);
    }
  }

  // =========================================================
  // PIXEL ART DRAWING HELPERS
  // =========================================================
  function drawSkyBands() {
    rect(0, 0, W, 38, '#5cc2ff');
    rect(0, 38, W, 42, '#74d1ff');
    rect(0, 80, W, 48, '#92ddff');
    rect(0, 128, W, 124, '#b8ebff');
    for (const y of [36, 78, 126]) {
      for (let x = 0; x < W; x += 4) {
        rect(x, y, 2, 2, y === 36 ? '#74d1ff' : (y === 78 ? '#92ddff' : '#b8ebff'));
      }
    }
  }

  function drawClouds(scrollScale = 1) {
    for (const c of clouds) {
      const cx = ((c.x * scrollScale) % (W + 100) + W + 100) % (W + 100) - 50;
      rect(cx, c.y + 4, c.w, c.h - 4, '#d9f2ff');
      rect(cx + 6, c.y, c.w - 12, c.h - 2, '#f2fbff');
      rect(cx + 14, c.y - 6, c.w - 28, 10, '#ffffff');
      rect(cx + 2, c.y + c.h - 3, c.w - 4, 3, '#c3e7fa');
    }
  }

  /**
   * @param {number} baseY @param {string} bodyC @param {string} darkC @param {string} snowC
   * @param {string} shadeC @param {number} step @param {number} maxH @param {number} seedOff
   */
  function drawMtnLayer(baseY, bodyC, darkC, snowC, shadeC, step, maxH, seedOff) {
    for (let i = -1; i < Math.ceil(W / step) + 2; i++) {
      const seed = Math.abs(Math.sin((i + seedOff) * 12.9898) * 43758.5) % 1;
      const px = i * step + 18;
      const h = Math.round(maxH * (0.6 + seed * 0.45));
      const half = Math.round(step * 0.72);
      for (let row = 0; row < h; row += 2) {
        const rw = Math.round((row / h) * half);
        const isSnow = row < h * 0.36;
        rect(px - rw, baseY - h + row, rw, 2, isSnow ? snowC : bodyC);
        rect(px, baseY - h + row, rw, 2, isSnow ? shadeC : darkC);
      }
    }
  }

  /** @param {number} baseY @param {string} c @param {number} step @param {number} maxH @param {number} seedOff */
  function drawPines(baseY, c, step, maxH, seedOff) {
    rect(0, baseY - 5, W, 7, c);
    for (let i = -1; i < Math.ceil(W / step) + 2; i++) {
      const seed = Math.abs(Math.sin((i + seedOff) * 78.233) * 19341.1) % 1;
      const px = i * step + 4;
      const h = Math.round(maxH * (0.6 + seed * 0.55));
      for (let r = 0; r < h; r += 2) {
        const rw = Math.max(1, Math.round((r / h) * 6));
        rect(px - rw, baseY - h + r, rw * 2, 2, c);
      }
    }
  }

  /** @param {number} x @param {number} y @param {number} scale @param {number} angle @param {'fast' | 'stall'} propMode */
  function drawYellowBushPlane(x, y, scale, angle, propMode = 'fast') {
    g.save();
    g.translate(Math.round(x), Math.round(y));
    g.rotate(angle);
    g.scale(scale, scale);

    rect(-22, -11, 8, 11, '#ffbe3b');
    rect(-21, -11, 6, 3, '#e63946');
    rect(-17, -4, 34, 9, '#ffbe3b');
    rect(-17, 1, 34, 4, '#e09f1f');
    rect(-16, -1, 32, 2, '#e63946');
    rect(-1, -7, 10, 4, '#1e3a5f');
    rect(1, -6, 4, 2, '#7dd3fc');
    rect(-7, -9, 18, 3, '#ffd166');
    rect(-5, -9, 14, 1, '#fff3b0');
    rect(-5, 6, 16, 2, '#475569');
    rect(-2, 4, 2, 3, '#334155');
    rect(7, 4, 2, 3, '#334155');
    rect(15, -4, 4, 8, '#334155');

    if (propMode === 'fast') {
      if (Math.floor(worldTime * 42) % 2 === 0) {
        rect(19, -11, 2, 22, 'rgba(241,245,249,0.9)');
      } else {
        rect(19, -7, 2, 14, '#ffffff');
      }
    } else if (propMode === 'stall') {
      if (Math.floor(worldTime * 11) % 3 !== 0) {
        rect(19, -9, 2, 18, '#cbd5e1');
      } else {
        rect(19, -2, 3, 5, '#1e293b');
      }
    }
    g.restore();
  }

  /** @param {number} cx @param {number} cy */
  function drawComicSpeedLines(cx, cy, color = '#ffffff', alpha = 0.72) {
    g.save();
    g.strokeStyle = color;
    g.globalAlpha = alpha;
    g.lineWidth = 2;
    const rays = 24;
    const spin = Math.floor(worldTime * 18) * 0.08;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + spin;
      const r1 = 86 + (i % 3) * 14;
      const r2 = 260;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      g.stroke();
    }
    g.restore();
  }

  function drawCrashCoveLandscape() {
    drawSkyBands();
    drawClouds(0.45);
    drawMtnLayer(WATER_Y - 26, '#5f7e9c', '#3c5670', '#ffffff', '#b8d7f0', 76, 98, 1.3);
    drawMtnLayer(WATER_Y - 18, '#486682', '#31495e', '#e8f4fc', '#8cb0cc', 64, 72, 2.7);
    drawPines(WATER_Y - 15, '#2d7a4f', 12, 34, 4.1);
    drawPines(WATER_Y - 9, '#1f5e3b', 9, 24, 7.3);

    rect(0, WATER_Y - 10, W, 8, '#58b847');
    rect(0, WATER_Y - 10, W, 2, '#7be055');
    rect(0, WATER_Y - 3, W, 3, '#5e432c');
    for (let i = 0; i < 36; i++) {
      rect((i * 13) % W, WATER_Y - 9 + (i % 3), 2, 2, i % 3 === 0 ? '#fff6a1' : '#ffffff');
    }

    // Right-hand Crash Cove shoreline
    rect(SHORE_X, WATER_Y - 10, W - SHORE_X, 90, '#5e432c');
    rect(SHORE_X - 6, WATER_Y - 4, 12, 86, '#4d3623');
    rect(SHORE_X - 2, WATER_Y - 12, W - SHORE_X + 2, 6, '#58b847');
    rect(SHORE_X - 2, WATER_Y - 12, W - SHORE_X + 2, 2, '#7be055');
    for (let i = 0; i < 9; i++) {
      rect(SHORE_X + 8 + i * 11, WATER_Y - 11 + (i % 3), 2, 2, i % 2 === 0 ? '#fff6a1' : '#ffffff');
    }

    // Berry bush
    rect(348, WATER_Y - 21, 14, 10, '#2d7a4f');
    rect(350, WATER_Y - 24, 10, 4, '#3ea368');
    rect(351, WATER_Y - 19, 2, 2, '#e63946');
    rect(357, WATER_Y - 17, 2, 2, '#e63946');
    rect(355, WATER_Y - 22, 2, 2, '#ff6b6b');

    // Deadfall pine log
    rect(368, WATER_Y - 15, 28, 5, '#6e4222');
    rect(369, WATER_Y - 15, 26, 2, '#9c6234');
    rect(366, WATER_Y - 14, 4, 4, '#d4a373');

    // Rock overhang
    rect(396, WATER_Y - 28, 52, 18, '#5a6873');
    rect(388, WATER_Y - 36, 60, 12, '#70808d');
    rect(390, WATER_Y - 38, 58, 3, '#97a7b5');
    rect(400, WATER_Y - 18, 38, 8, '#2c353d');
  }

  function drawWater() {
    rect(0, WATER_Y, SHORE_X, H - WATER_Y, 'rgba(30, 126, 204, 0.85)');
    rect(0, WATER_Y + 26, SHORE_X, H - (WATER_Y + 26), 'rgba(20, 96, 173, 0.9)');
    rect(0, WATER_Y + 56, SHORE_X, H - (WATER_Y + 56), 'rgba(13, 71, 138, 0.94)');

    for (let x = 0; x < SHORE_X; x += 6) {
      const wv = Math.round(Math.sin(x * 0.08 + worldTime * 5) * 1.4);
      rect(x, WATER_Y + wv, 6, 2, '#d6f5ff');
      if ((x + Math.floor(worldTime * 26)) % 24 < 6) {
        rect(x, WATER_Y + wv + 2, 4, 2, '#7ad7ff');
      }
    }

    for (const r of ripples) {
      const a = Math.max(0, r.life / r.maxLife);
      g.fillStyle = `rgba(224, 247, 255, ${a.toFixed(2)})`;
      g.fillRect(Math.round(r.x - r.r), WATER_Y + 1, Math.round(r.r * 2), 2);
      g.fillRect(Math.round(r.x - r.r * 0.7), WATER_Y + 5, Math.round(r.r * 1.4), 1);
    }

    for (let i = 0; i < 34; i++) {
      const rx = (i * 29 + Math.floor(worldTime * (4 + (i % 3)))) % (SHORE_X - 10);
      const ry = WATER_Y + 8 + ((i * 19) % (H - WATER_Y - 14));
      if (Math.sin(worldTime * 4 + i * 1.7) > 0.35) {
        rect(rx, ry, i % 3 === 0 ? 4 : 2, 2, i % 2 === 0 ? '#ffffff' : '#8ce4ff');
      }
    }
  }

  function drawParticles() {
    for (const s of smoke) {
      g.globalAlpha = Math.max(0, s.life / s.maxLife);
      rect(s.x, s.y, s.s, s.s, s.c);
    }
    g.globalAlpha = 1;
    for (const sp of sparks) rect(sp.x, sp.y, 2, 2, sp.c);
    for (const p of splashes) rect(p.x, p.y, p.s, p.s, p.c);
  }

  /** @param {number} t */
  function drawSurvivor(t) {
    if (t < 10.8) return;
    const f = Math.floor(worldTime * 10) % 2;
    if (t < 11.4) {
      const p = (t - 10.8) / 0.6;
      const sx = CRASH_X + 20;
      const sy = WATER_Y - 12 + (1 - p) * 10 + Math.sin(t * 14) * 1.5;
      rect(sx, sy + 5, 5, 6, '#e63946');
      rect(sx, sy + 1, 5, 4, '#fbd3a9');
      rect(sx - 1, sy - 1, 6, 2, '#ffbe3b');
      rect(sx + 3, sy + 2, 1, 1, '#111');
    } else if (t < 12.6) {
      // Slim horizontal swimming pose rightward to Crash Cove
      const p = (t - 11.4) / 1.2;
      const sx = Math.round(CRASH_X + 20 + p * (SHORE_X - (CRASH_X + 22)));
      const sy = Math.round(WATER_Y - 11 + Math.sin(t * 10) * 1.2);
      const kick = f === 0 ? 0 : 1;
      rect(sx - 8, sy + 5 + kick, 6, 2, '#2b4c7e');
      rect(sx - 7, sy + 7 - kick, 5, 2, '#1e3557');
      rect(sx - 2, sy + 5, 11, 4, '#e63946');
      rect(sx + 1, sy + 3, 5, 2, '#d97706');
      if (f === 0) {
        rect(sx + 7, sy + 3, 6, 2, '#f97316');
        rect(sx + 12, sy + 3, 2, 2, '#fbd3a9');
      } else {
        rect(sx + 6, sy + 7, 6, 2, '#f97316');
        rect(sx + 11, sy + 8, 2, 2, '#fbd3a9');
      }
      rect(sx + 8, sy + 1, 4, 4, '#fbd3a9');
      rect(sx + 7, sy - 1, 5, 2, '#ffbe3b');
      rect(sx + 11, sy + 2, 1, 1, '#111');
    } else {
      // Standing on Crash Cove shoreline looking back at the tail fin
      const sx = SHORE_X + 18;
      const sy = WATER_Y - 28;
      rect(sx, sy + 12, 2, 6, '#2b4c7e');
      rect(sx + 3, sy + 12, 2, 6, '#1e3557');
      rect(sx, sy + 6, 5, 6, '#e63946');
      rect(sx - 2, sy + 7, 2, 5, '#d97706');
      rect(sx + 1, sy + 2, 4, 4, '#fbd3a9');
      rect(sx, sy, 5, 2, '#ffbe3b');
      rect(sx + 1, sy + 3, 1, 1, '#111');
    }
  }

  // =========================================================
  // 6-SHOT CINEMATIC RENDERER
  // =========================================================
  function render() {
    g.save();
    if (shake > 0) {
      const mag = shake > 0.25 ? 6 : 2;
      g.translate(
        Math.round((Math.random() - 0.5) * mag),
        Math.round((Math.random() - 0.5) * mag)
      );
    }

    const t = started ? elapsed : 0;

    if (t < T_S1) {
      drawSkyBands();
      drawMtnLayer(244, '#5f7e9c', '#3c5670', '#ffffff', '#b8d7f0', 92, 118, 1.5);
      drawClouds(1.8);
      const bob = Math.sin(worldTime * 4) * 4;
      drawYellowBushPlane(224, 122 + bob, 2.35, 0, 'fast');
    } else if (t < T_S2) {
      drawSkyBands();
      drawComicSpeedLines(224, 126, '#ffffff', 0.72);
      drawComicSpeedLines(224, 126, '#ffbe3b', 0.36);
      const zp = (t - T_S1) / (T_S2 - T_S1);
      const sc = 2.6 + zp * 1.4;
      const jitter = Math.sin(worldTime * 42) * 3;
      drawParticles();
      drawYellowBushPlane(210 + jitter, 128, sc, 0.06, 'stall');
      if (Math.sin(worldTime * 22) > 0.2) {
        g.fillStyle = 'rgba(230, 57, 70, 0.16)';
        g.fillRect(0, 0, W, H);
      }
    } else if (t < T_S3) {
      rect(0, 0, W, H, '#1e3a5f');
      drawComicSpeedLines(280, 126, '#ff9f1c', 0.28);
      drawParticles();
      drawYellowBushPlane(188, 130 + Math.sin(worldTime * 50) * 2, 5.2, 0.16, 'stall');
    } else if (t < T_S4) {
      drawCrashCoveLandscape();
      drawParticles();
      const p = (t - T_S3) / (T_S4 - T_S3);
      const px = 42 + p * (CRASH_X - 42);
      const py = 16 + (p * p) * (WATER_Y - 12);
      drawYellowBushPlane(px, py, 1.0, 0.48 + p * 0.62, 'stall');
      drawWater();
    } else {
      drawCrashCoveLandscape();
      g.save();
      g.translate(CRASH_X, WATER_Y + 4);
      g.rotate(-0.42);
      rect(-4, -19, 12, 19, '#ffbe3b');
      rect(-4, -19, 12, 5, '#e63946');
      rect(4, -21, 4, 14, '#ffbe3b');
      g.restore();

      drawSurvivor(t);
      drawWater();
      drawParticles();

      if (t >= T_TITLE) {
        const p = Math.min(1, (t - T_TITLE) / 0.85);
        const dropY = Math.round(58 - (1 - p) * 24);
        g.save();
        g.globalAlpha = p;
        g.font = 'bold 28px "Press Start 2P", monospace';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#3b1d00';
        g.fillText('LAKE ESCAPE', W / 2 + 3, dropY + 3);
        g.fillStyle = '#ffbe3b';
        g.fillText('LAKE ESCAPE', W / 2, dropY);
        if (t >= T_TITLE + 0.5) {
          g.font = '9px "Press Start 2P", monospace';
          g.fillStyle = '#0c1f33';
          g.fillText('CRASH COVE  \u2022  DAY 1', W / 2 + 1, dropY + 27);
          g.fillStyle = '#ffffff';
          g.fillText('CRASH COVE  \u2022  DAY 1', W / 2, dropY + 26);
        }
        g.restore();
      }
    }

    if (impactFlash > 0) {
      g.fillStyle = `rgba(255, 255, 255, ${impactFlash.toFixed(2)})`;
      g.fillRect(0, 0, W, H);
    }

    g.restore();
  }

  // Coming from a menu click, the audio context is already unlocked: start right away.
  if (params.autoplay) restartCutscene();

  return { update, render };
}

/** @type {import('../../core/scenes.js').SceneDef} */
export default { mode: 'framed', create };
