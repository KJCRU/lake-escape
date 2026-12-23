// @ts-check
// LAKE ESCAPE mini-game: finite side-scrolling bear chase across floating debris.
// Ported from the original standalone lake_escape.html with gameplay unchanged.
import { W, makeRect } from '../../core/draw.js';
import { audio } from '../../core/audio.js';
import { bindTap, bindHold } from '../../ui/buttons.js';
import { makeClouds, updateClouds, drawLakeBackdrop, drawLakeWater } from '../../render/scenery.js';

const WATER_Y = 178;
const COURSE_LEN = 2650;

const TEMPLATE = /* html */ `
  <div id="hud">
    <div class="hud-group">
      <div class="pixel-box prog-box">
        <div class="prog-top"><span>SHORE</span><span id="hud-pct">0%</span></div>
        <div class="prog-track">
          <div class="prog-shore"></div>
          <div id="prog-bear"></div>
          <div id="prog-player"></div>
        </div>
      </div>
      <div class="pixel-box">
        <span class="hud-label">TIME</span>
        <span class="hud-val" id="hud-time">0.0s</span>
      </div>
    </div>

    <div class="pixel-box prox-box">
      <div class="prox-top"><span>BEAR</span><span id="prox-status">SAFE</span></div>
      <div class="prox-track"><div id="prox-fill"></div></div>
    </div>

    <div class="hud-group">
      <button type="button" class="icon-btn" id="btn-mute" title="Mute">SFX:ON</button>
      <button type="button" class="icon-btn" id="btn-r" title="Restart">RST</button>
      <button type="button" class="icon-btn" id="btn-menu" title="Menu (Esc)">MENU</button>
    </div>
  </div>

  <div id="swim-alert">SWIMMING! BEAR IS FASTER!</div>

  <div class="overlay" id="start-overlay">
    <div class="card">
      <h1 class="title">LAKE ESCAPE</h1>
      <p class="subtitle">MINI-GAME &bull; REACH THE DOCK!<br/>Jump logs &amp; debris to reach the campsite across the lake before the grizzly catches you.</p>
      <div class="keys-row">
        <span><span class="key">A</span>/<span class="key">D</span> or <span class="key">&larr;</span>/<span class="key">&rarr;</span> MOVE</span>
        <span><span class="key">SPACE</span>/<span class="key">W</span>/<span class="key">&uarr;</span> JUMP &amp; CLIMB</span>
      </div>
      <button type="button" class="btn-pixel" id="btn-play">START</button>
    </div>
  </div>

  <div class="overlay hidden" id="victory-overlay">
    <div class="card" style="border-color:#3be8b0; box-shadow:0 8px 0 #050d14, inset 0 0 0 4px #1d6b58;">
      <h1 class="title" style="color:#3be8b0; text-shadow:4px 4px 0 #0b3b2c;">ESCAPED!</h1>
      <p class="subtitle">You made it to the safe dock! The bear turned back into the woods.</p>
      <div class="stats">
        <div class="stat"><div class="l">TIME</div><div class="v" id="vic-time">0.0s</div></div>
        <div class="stat"><div class="l">WATER FALLS</div><div class="v" id="vic-falls">0</div></div>
      </div>
      <div class="rpg-gains">
        <div class="rpg-gains-title">&starf; CAMP STAT GAINS &starf;</div>
        <div id="vic-rpg-list"></div>
      </div>
      <button type="button" class="btn-pixel" id="btn-play-again">PLAY AGAIN</button>
    </div>
  </div>

  <div class="overlay hidden" id="gameover-overlay">
    <div class="card">
      <h1 class="title" style="color:#ff595e; text-shadow:4px 4px 0 #4d0000;">CAUGHT!</h1>
      <p class="subtitle">The grizzly caught you before you reached the dock.</p>
      <div class="stats">
        <div class="stat"><div class="l">REACHED</div><div class="v" id="go-pct">0%</div></div>
        <div class="stat"><div class="l">TIME</div><div class="v" id="go-time">0.0s</div></div>
      </div>
      <button type="button" class="btn-pixel" id="btn-retry">TRY AGAIN</button>
    </div>
  </div>

  <div id="touch">
    <div class="touch-group">
      <button type="button" class="t-btn" id="t-left">&#9664;</button>
      <button type="button" class="t-btn" id="t-right">&#9654;</button>
    </div>
    <div class="touch-group">
      <button type="button" class="t-btn jump" id="t-jump">JUMP</button>
    </div>
  </div>
`;

/** @param {import('../../core/scenes.js').SceneContext} ctx */
function create(ctx) {
  const { g, ui, listen, go } = ctx;
  ui.innerHTML = TEMPLATE;
  const rect = makeRect(g);
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (ui.querySelector('#' + id));

  // Encounter mode: launched by a bear charge in the overworld. Same game, but the
  // result is handed back to the run instead of replaying.
  /** @type {{ night?: boolean, runMul?: number, swimMul?: number } | null} */
  const enc = ctx.params.encounter || null;
  const runMul = enc ? enc.runMul || 1 : 1;
  const swimMul = enc ? enc.swimMul || 1 : 1;
  if (enc) {
    $('btn-r').style.display = 'none';
    $('btn-menu').style.display = 'none';
    const startCard = /** @type {HTMLElement} */ ($('start-overlay').querySelector('.card'));
    /** @type {HTMLElement} */ (startCard.querySelector('.title')).textContent = 'A BEAR!';
    /** @type {HTMLElement} */ (startCard.querySelector('.subtitle')).innerHTML =
      'It burst out of the trees!<br/>Your only chance: across the lake. Stay on the logs; it swims faster than you.';
    $('btn-play').textContent = 'RUN!';
    $('btn-play-again').textContent = 'CONTINUE';
    $('btn-retry').textContent = 'CONTINUE';
    /** @type {HTMLElement} */ ($('gameover-overlay').querySelector('.subtitle')).textContent = 'The bear dragged you down in the shallows. You crawl away, badly hurt...';
  }
  let finished = false;
  function finish() {
    if (finished) return;
    finished = true;
    go('overworld', { encounterResult: { status: state === 'victory' ? 'escaped' : 'caught', waterFalls } });
  }

  // =========================================================
  // SFX (built on the shared chiptune primitives)
  // =========================================================
  let lastRoar = 0;
  const sfx = {
    jump() { audio.tone('square', 220, 560, 0.11, 0.06); },
    land() { audio.tone('triangle', 140, 60, 0.06, 0.09); },
    splash() { audio.noise(0.18, 0.08); },
    swimStroke() { audio.noise(0.09, 0.045); audio.tone('square', 160, 260, 0.06, 0.03); },
    climb() { audio.tone('square', 200, 440, 0.09, 0.055); },
    roar(force = false) {
      if (audio.muted || !audio.ctx) return;
      const now = audio.ctx.currentTime;
      if (!force && now - lastRoar < 2.6) return;
      lastRoar = now;
      audio.tone('sawtooth', 120, 58, 0.34, 0.09);
    },
    gameOver() {
      if (audio.muted || !audio.ctx) return;
      this.roar(true);
      setTimeout(() => audio.tone('square', 240, 180, 0.14, 0.07), 90);
      setTimeout(() => audio.tone('square', 180, 120, 0.18, 0.07), 220);
      setTimeout(() => audio.tone('square', 120, 70, 0.28, 0.08), 380);
    },
    victory() {
      if (audio.muted || !audio.ctx) return;
      const notes = [
        { f: 523.25, t: 0, d: 0.11 },
        { f: 659.25, t: 110, d: 0.11 },
        { f: 783.99, t: 220, d: 0.12 },
        { f: 1046.5, t: 340, d: 0.34 },
      ];
      for (const n of notes) {
        setTimeout(() => audio.tone('square', n.f, n.f * 1.01, n.d, 0.07), n.t);
      }
    },
  };

  // =========================================================
  // UI ELEMENTS
  // =========================================================
  const el = {
    pct: $('hud-pct'),
    time: $('hud-time'),
    progBear: $('prog-bear'),
    progPlayer: $('prog-player'),
    proxFill: $('prox-fill'),
    proxStatus: $('prox-status'),
    swimAlert: $('swim-alert'),
    startOverlay: $('start-overlay'),
    victoryOverlay: $('victory-overlay'),
    overOverlay: $('gameover-overlay'),
    vicTime: $('vic-time'),
    vicFalls: $('vic-falls'),
    vicRpgList: $('vic-rpg-list'),
    goPct: $('go-pct'),
    goTime: $('go-time'),
    btnMute: $('btn-mute'),
    touch: $('touch'),
  };

  // =========================================================
  // GAME STATE (Finite Mini-Game Level)
  // =========================================================
  /** @type {'start' | 'playing' | 'victory' | 'gameover'} */
  let state = 'start';
  let time = 0;
  let runTime = 0;
  let waterFalls = 0;
  let camX = 0;
  let shake = 0;
  let startX = 104;
  let goalDockX = COURSE_LEN;
  let nextPlatX = 0;
  /** @type {any[]} */
  let platforms = [];
  /** @type {any[]} */
  let particles = [];
  const clouds = makeClouds();
  let bearRetreating = false;

  const player = {
    x: 96, y: 120,
    w: 8, h: 18,
    vx: 0, vy: 0,
    grounded: false,
    inWater: false,
    coyote: 0,
    jumpBuf: 0,
    swimCd: 0,
    anim: 0,
    facing: 1,
    /** @type {any} */
    plat: null,
  };

  const bear = {
    x: -24, y: 118,
    w: 32, h: 20,
    vx: 85, vy: 0,
    inWater: false,
    anim: 0,
    splashT: 0,
  };

  // =========================================================
  // INPUT
  // =========================================================
  const keys = { left: false, right: false, jump: false, jumpJust: false };

  function hitJump() {
    if (!keys.jump) keys.jumpJust = true;
    keys.jump = true;
  }

  const handleStartTrigger = (/** @type {Event} */ e) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    audio.init();
    startGame();
  };

  bindTap(listen, $('btn-play'), handleStartTrigger);
  bindTap(listen, $('btn-play-again'), (e) => (enc ? (e.preventDefault(), finish()) : handleStartTrigger(e)));
  bindTap(listen, $('btn-retry'), (e) => (enc ? (e.preventDefault(), finish()) : handleStartTrigger(e)));
  bindTap(listen, $('btn-r'), handleStartTrigger);
  bindTap(listen, $('btn-menu'), (e) => { e.preventDefault(); go('menu'); });
  bindTap(listen, el.btnMute, (e) => {
    if (e) e.preventDefault();
    audio.init();
    audio.toggle();
  });
  const syncMute = () => { el.btnMute.textContent = audio.muted ? 'SFX:OFF' : 'SFX:ON'; };
  syncMute();
  ctx.onDispose(audio.onMuteChange(syncMute));

  listen(window, 'keydown', (/** @type {KeyboardEvent} */ e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space', 'Enter'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'Escape') { if (!enc) go('menu'); return; }
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Enter') {
      audio.init();
      if (state === 'start' || state === 'gameover' || state === 'victory') {
        if (enc && state !== 'start') finish();
        else startGame();
        return;
      }
      if (e.code !== 'Enter') hitJump();
    }
    if (e.code === 'KeyR' && state !== 'start' && !enc) {
      audio.init();
      startGame();
    }
  }, { passive: false });

  listen(window, 'keyup', (/** @type {KeyboardEvent} */ e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') keys.jump = false;
  });

  bindHold(listen, $('t-left'), () => { keys.left = true; }, () => { keys.left = false; });
  bindHold(listen, $('t-right'), () => { keys.right = true; }, () => { keys.right = false; });
  bindHold(listen, $('t-jump'), () => hitJump(), () => { keys.jump = false; });

  // =========================================================
  // WORLD GENERATION
  // =========================================================
  function spawnSplash(/** @type {number} */ x, /** @type {number} */ y, count = 8, power = 1) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y,
        vx: (Math.random() - 0.5) * 70 * power,
        vy: (-35 - Math.random() * 65) * power,
        life: 0.3 + Math.random() * 0.25,
        c: Math.random() > 0.35 ? '#e8fbff' : '#7dd3fc',
        s: Math.random() > 0.5 ? 2 : 1,
      });
    }
  }

  function makePlatform(/** @type {number} */ x, /** @type {string | null} */ forced = null) {
    // Difficulty scales smoothly from 0 -> 1 across the finite lake course
    const diff = Math.max(0, Math.min(1, x / COURSE_LEN));
    const list = ['log', 'log', 'short_log', 'crate', 'rock', 'barrel'];
    const type = forced || list[Math.floor(Math.random() * list.length)];
    let w = 64, h = 11, offY = -3, amp = 1.4;
    if (type === 'log') { w = 58 + Math.floor(Math.random() * 28); h = 11; offY = -3; amp = 1.4; }
    else if (type === 'short_log') { w = 34 + Math.floor(Math.random() * 14); h = 11; offY = -3; amp = 1.7; }
    else if (type === 'crate') { w = 22; h = 16; offY = -8; amp = 1.8; }
    else if (type === 'rock') { w = 38 + Math.floor(Math.random() * 18); h = 18; offY = -9; amp = 0.2; }
    else if (type === 'barrel') { w = 20; h = 14; offY = -6; amp = 2.0; }

    const plat = {
      x: Math.round(x),
      w, h, type,
      baseOffY: offY,
      amp,
      phase: Math.random() * Math.PI * 2,
      dip: 0, dipV: 0,
      y: WATER_Y + offY,
    };

    const minGap = 24 + diff * 14;
    const maxGap = 52 + diff * 22;
    nextPlatX = plat.x + plat.w + Math.round(minGap + Math.random() * (maxGap - minGap));
    return plat;
  }

  function resetWorld() {
    runTime = 0;
    waterFalls = 0;
    bearRetreating = false;
    platforms = [];
    particles = [];
    shake = 0;
    keys.left = false;
    keys.right = false;
    keys.jump = false;
    keys.jumpJust = false;

    // Build finite level (~2650px course leading to the Safe Dock)
    const p0 = makePlatform(-40, 'log');
    p0.w = 110; p0.baseOffY = -6; p0.amp = 0.4;
    const p1 = makePlatform(94, 'log');
    p1.w = 88;
    platforms.push(p0, p1);
    nextPlatX = p1.x + p1.w + 34;

    while (nextPlatX < COURSE_LEN - 70) {
      platforms.push(makePlatform(nextPlatX));
    }

    goalDockX = nextPlatX + 18;
    platforms.push({
      x: goalDockX,
      w: 260,
      h: 32,
      type: 'dock',
      baseOffY: -12,
      amp: 0,
      phase: 0,
      dip: 0,
      dipV: 0,
      y: WATER_Y - 12,
    });

    player.x = 104;
    startX = 104;
    player.y = WATER_Y + p1.baseOffY - player.h;
    player.vx = 0; player.vy = 0;
    player.grounded = true;
    player.inWater = false;
    player.coyote = 0; player.jumpBuf = 0; player.swimCd = 0;
    player.facing = 1; player.plat = p1;

    bear.x = 18;
    bear.y = WATER_Y - 24;
    bear.vx = 78; bear.inWater = false;

    camX = player.x - W * 0.48;
    updateHUD(100);
  }

  function startGame() {
    resetWorld();
    state = 'playing';
    el.startOverlay.classList.add('hidden');
    el.victoryOverlay.classList.add('hidden');
    el.overOverlay.classList.add('hidden');
    el.touch.classList.add('active');
    sfx.roar(true);
  }

  function triggerVictory() {
    if (state === 'victory') return;
    state = 'victory';
    bearRetreating = true;
    sfx.victory();
    el.touch.classList.remove('active');
    el.swimAlert.classList.remove('show');

    el.vicTime.textContent = `${runTime.toFixed(1)}s`;
    el.vicFalls.textContent = waterFalls === 0 ? '0 (DRY!)' : `${waterFalls}`;

    const gains = [];
    if (enc) {
      gains.push(['SPRINTING XP', '+10']);
      gains.push(['SWIMMING XP', waterFalls > 0 ? '+8' : '+2']);
      if (waterFalls === 0) gains.push(['REEL', 'DRY RUN']);
    } else {
      gains.push(['AGILITY', waterFalls === 0 ? '+3 (Dry Run Bonus)' : '+2']);
      if (waterFalls > 0) gains.push(['SWIMMING', '+2']);
      gains.push(['ENDURANCE', '+1']);
    }

    el.vicRpgList.innerHTML = gains
      .map(([label, val]) => `<div class="rpg-row"><span>${label}</span><span>${val}</span></div>`)
      .join('');

    el.victoryOverlay.classList.remove('hidden');
  }

  function gameOver() {
    if (state === 'gameover') return;
    state = 'gameover';
    sfx.gameOver();
    shake = 0.25;
    el.touch.classList.remove('active');
    el.swimAlert.classList.remove('show');
    const pct = Math.max(0, Math.min(99, Math.round(((player.x - startX) / (goalDockX - startX)) * 100)));
    el.goPct.textContent = `${pct}%`;
    el.goTime.textContent = `${runTime.toFixed(1)}s`;
    el.overOverlay.classList.remove('hidden');
  }

  // =========================================================
  // UPDATE (Crisp retro platformer physics)
  // =========================================================
  function update(/** @type {number} */ dt) {
    time += dt;
    if (shake > 0) shake = Math.max(0, shake - dt);

    updateClouds(clouds, dt);

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (const p of platforms) {
      if (p.type === 'dock') {
        p.y = WATER_Y + p.baseOffY;
        continue;
      }
      const bob = Math.sin(time * 2.5 + p.phase) * p.amp;
      p.dipV += (-85 * p.dip - 9 * p.dipV) * dt;
      p.dip += p.dipV * dt;
      p.y = WATER_Y + p.baseOffY + bob + p.dip;
    }

    // Victory celebration animation
    if (state === 'victory') {
      player.anim += dt * 10;
      player.y = WATER_Y - 12 - player.h - Math.abs(Math.sin(time * 9)) * 7;
      if (bearRetreating) {
        bear.x -= 48 * dt;
        bear.inWater = true;
        bear.y = WATER_Y - 12 + Math.sin(time * 10) * 1.4;
        bear.anim += dt * 12;
        if (Math.random() < dt * 8) spawnSplash(bear.x + 12, WATER_Y, 1, 0.45);
      }
      return;
    }

    if (state !== 'playing') {
      player.anim += dt * 5;
      bear.anim += dt * 6;
      return;
    }

    runTime += dt;

    // Jump buffer
    if (keys.jumpJust) { player.jumpBuf = 0.14; keys.jumpJust = false; }
    else if (player.jumpBuf > 0) player.jumpBuf -= dt;

    // Horizontal speed (player is noticeably slower swimming!)
    const runBase = 96 * runMul;
    const runFast = 122 * runMul;
    const swimBase = 34 * swimMul;
    const swimFast = 54 * swimMul;

    if (!player.inWater) {
      let tvx = runBase;
      if (keys.right) { tvx = runFast; player.facing = 1; }
      else if (keys.left) { tvx = 30; player.facing = -1; }
      else { player.facing = 1; }
      player.vx += (tvx - player.vx) * Math.min(1, (player.grounded ? 14 : 9) * dt);
    } else {
      let tvx = swimBase;
      if (keys.right) { tvx = swimFast; player.facing = 1; }
      else if (keys.left) { tvx = -14; player.facing = -1; }
      else { player.facing = 1; }
      player.vx += (tvx - player.vx) * Math.min(1, 6 * dt);
    }

    const prevBottom = player.y + player.h;
    const wasWater = player.inWater;

    if (!player.inWater) {
      player.vy += 540 * dt;
      if (!keys.jump && player.vy < -90) player.vy += 420 * dt;
      player.vy = Math.min(player.vy, 280);
    } else {
      const targetY = WATER_Y - 6;
      player.vy += ((targetY - player.y) * 16 - player.vy * 8) * dt;

      if (player.swimCd > 0) player.swimCd -= dt;
      if (player.jumpBuf > 0 && player.swimCd <= 0) {
        player.vy = -175;
        player.jumpBuf = 0;
        player.swimCd = 0.24;
        player.inWater = false;
        sfx.swimStroke();
        spawnSplash(player.x + 6, WATER_Y, 6, 0.7);
      }
    }

    if (player.grounded) player.coyote = 0.12;
    else if (player.coyote > 0) player.coyote -= dt;

    if (player.jumpBuf > 0 && player.coyote > 0 && !player.inWater) {
      player.vy = -205;
      player.grounded = false;
      player.coyote = 0;
      player.jumpBuf = 0;
      if (player.plat) player.plat.dipV += 36;
      sfx.jump();
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Collision with logs / debris + generous climb-out when swimming
    let landed = false;
    for (const p of platforms) {
      const hitX = (player.x + player.w - 2 > p.x) && (player.x + 2 < p.x + p.w);
      if (hitX && player.vy >= 0 && prevBottom <= p.y + 8 && player.y + player.h >= p.y) {
        player.y = p.y - player.h;
        if (!player.grounded) {
          p.dipV += Math.min(75, Math.abs(player.vy) * 0.35);
          sfx.land();
        }
        player.vy = 0;
        player.grounded = true;
        player.inWater = false;
        player.plat = p;
        landed = true;
        break;
      }

      // Climb back up onto log from water
      const nearLeft = (player.x + player.w >= p.x - 7) && (player.x + player.w <= p.x + 12);
      const nearTop = (player.y + player.h >= p.y - 6) && (player.y <= WATER_Y + 6);
      if (nearLeft && nearTop && (player.inWater || !player.grounded) && (keys.jump || keys.right || player.jumpBuf > 0)) {
        player.x = p.x + 2;
        player.y = p.y - player.h;
        player.vy = -25;
        player.grounded = true;
        player.inWater = false;
        player.jumpBuf = 0;
        player.plat = p;
        p.dipV += 32;
        sfx.climb();
        spawnSplash(p.x, WATER_Y, 5, 0.5);
        landed = true;
        break;
      }
    }

    if (!landed) {
      player.grounded = false;
      player.plat = null;
    }

    // Enter water
    if (!player.grounded && player.y + player.h > WATER_Y + 5) {
      player.inWater = true;
      if (!wasWater && player.vy > 35) {
        waterFalls += 1;
        sfx.splash();
        spawnSplash(player.x + 6, WATER_Y, 10, 1.0);
        shake = 0.08;
      }
    } else if (player.grounded) {
      player.inWater = false;
    }

    // Reach the Safe Dock!
    if (player.x + player.w >= goalDockX + 10) {
      triggerVictory();
      return;
    }

    if (player.inWater && Math.random() < dt * 7) {
      spawnSplash(player.x + 4, WATER_Y, 1, 0.35);
    }

    player.anim += dt * (player.inWater ? 11 : (player.grounded ? 11 : 6));

    // =========================================================
    // BEAR AI (Fast on logs & MUCH faster swimming than player!)
    // =========================================================
    const prog = Math.max(0, Math.min(1, (player.x - startX) / (goalDockX - startX)));
    const bearLand = 94 + prog * 18;
    const bearSwim = 82 + prog * 12; // player only swims at max 54!
    const bTargetVx = bear.inWater ? bearSwim : bearLand;
    bear.vx += (bTargetVx - bear.vx) * Math.min(1, 5 * dt);
    bear.x += bear.vx * dt;

    // Detect which platform the bear is currently on
    let bPlat = null;
    const bFootX = bear.x + bear.w * 0.5;
    for (const p of platforms) {
      if (bFootX >= p.x && bFootX <= p.x + p.w) {
        bPlat = p;
        break;
      }
    }

    if (bPlat) {
      const ty = bPlat.y - bear.h + 2;
      if (bear.inWater) {
        bear.inWater = false;
        spawnSplash(bear.x + 16, WATER_Y, 7, 0.7);
      }
      bear.y += (ty - bear.y) * Math.min(1, 14 * dt);
      bear.anim += dt * 12;
      bPlat.dipV += 7 * dt;
    } else {
      const ty = WATER_Y - 12 + Math.sin(time * 9) * 1.2;
      if (!bear.inWater) {
        bear.inWater = true;
        spawnSplash(bear.x + 16, WATER_Y, 8, 0.8);
      }
      bear.y += (ty - bear.y) * Math.min(1, 8 * dt);
      bear.anim += dt * 14;
      bear.splashT -= dt;
      if (bear.splashT <= 0) {
        bear.splashT = 0.1;
        spawnSplash(bear.x + 24, WATER_Y, 2, 0.45);
      }
    }

    if (bear.x < player.x - 185) bear.x = player.x - 185;

    const gap = player.x - (bear.x + bear.w - 6);
    if (gap < 45) sfx.roar(false);
    if (gap <= 2) { gameOver(); return; }

    // Keep runner anchored near the middle of the screen (~48%)
    const targetCam = Math.min(goalDockX - W * 0.62, player.x - W * 0.48);
    camX += (targetCam - camX) * Math.min(1, 8 * dt);
    updateHUD(gap);
  }

  function updateHUD(/** @type {number} */ gap) {
    const span = Math.max(1, goalDockX - startX);
    const pPct = Math.max(0, Math.min(100, ((player.x - startX) / span) * 100));
    const bPct = Math.max(0, Math.min(100, ((bear.x - startX) / span) * 100));

    el.pct.textContent = `${Math.round(pPct)}%`;
    el.time.textContent = `${runTime.toFixed(1)}s`;
    el.progPlayer.style.left = `${Math.max(4, Math.min(96, pPct))}%`;
    el.progBear.style.left = `${Math.max(2, Math.min(94, bPct))}%`;

    el.swimAlert.classList.toggle('show', state === 'playing' && player.inWater);

    const pct = Math.max(6, Math.min(100, (1 - gap / 160) * 100));
    el.proxFill.style.width = `${pct}%`;
    el.proxStatus.classList.remove('warn', 'danger');
    if (pct > 72) {
      el.proxFill.style.background = '#ff4d4f';
      el.proxStatus.textContent = 'CLOSE!';
      el.proxStatus.classList.add('danger');
    } else if (pct > 44) {
      el.proxFill.style.background = '#ffbe3b';
      el.proxStatus.textContent = 'NEAR';
      el.proxStatus.classList.add('warn');
    } else {
      el.proxFill.style.background = '#3be8b0';
      el.proxStatus.textContent = 'SAFE';
    }
  }

  // =========================================================
  // PIXEL ART RENDERER
  // =========================================================
  function drawPlatform(/** @type {any} */ p) {
    const sx = Math.round(p.x - camX);
    const sy = Math.round(p.y);
    if (sx + p.w < -20 || sx > W + 20) return;

    rect(sx + 2, WATER_Y + 1, p.w - 4, 3, '#0e4766');

    if (p.type === 'log' || p.type === 'short_log') {
      rect(sx, sy, p.w, p.h, '#5c361a');
      rect(sx + 1, sy + 1, p.w - 2, 3, '#9c6234');
      rect(sx + 1, sy + p.h - 3, p.w - 2, 2, '#3b200d');
      rect(sx, sy + 1, 4, p.h - 2, '#d4a373');
      rect(sx + 1, sy + 3, 2, p.h - 6, '#8f5a30');
      for (let bx = 10; bx < p.w - 6; bx += 12) {
        rect(sx + bx, sy + 5, 5, 2, '#3b200d');
      }
    } else if (p.type === 'crate') {
      rect(sx, sy, p.w, p.h, '#6e431c');
      rect(sx + 2, sy + 2, p.w - 4, p.h - 4, '#b87d3e');
      rect(sx + 2, sy + 7, p.w - 4, 2, '#6e431c');
      rect(sx + 10, sy + 2, 2, p.h - 4, '#6e431c');
      rect(sx + 2, sy + 2, p.w - 4, 2, '#e0a967');
    } else if (p.type === 'rock') {
      rect(sx + 4, sy, p.w - 8, p.h, '#687985');
      rect(sx, sy + 5, p.w, p.h - 5, '#4e5d69');
      rect(sx + 4, sy, p.w - 8, 4, '#4c9e47');
      rect(sx + 6, sy + 1, p.w - 14, 2, '#73c96b');
    } else if (p.type === 'barrel') {
      rect(sx, sy, p.w, p.h, '#b84a27');
      rect(sx + 2, sy + 1, p.w - 4, 3, '#e06e43');
      rect(sx + 4, sy, 2, p.h, '#334155');
      rect(sx + p.w - 6, sy, 2, p.h, '#334155');
    } else if (p.type === 'dock') {
      // Wooden pier extending into the lake
      rect(sx, sy + 1, 76, 6, '#8b5a2b');
      rect(sx, sy + 1, 76, 2, '#c28a52');
      for (let px = 4; px < 72; px += 14) {
        rect(sx + px, sy + 7, 5, 22, '#5c3a1d');
        rect(sx + px + 1, sy + 7, 2, 22, '#784d28');
      }
      // Solid grassy/dirt ending shoreline
      const shX = sx + 74;
      rect(shX, sy - 2, p.w - 74, 48, '#5e432c');
      rect(shX, sy - 4, p.w - 74, 7, '#58b847');
      rect(shX, sy - 4, p.w - 74, 2, '#7be055');

      // "SAFE!" wooden signpost
      rect(shX + 10, sy - 22, 3, 20, '#5c3a1d');
      rect(shX + 2, sy - 20, 22, 9, '#d4a373');
      rect(shX + 3, sy - 19, 20, 7, '#e6be8a');
      rect(shX + 5, sy - 17, 16, 3, '#3b200d');

      // Glowing campfire
      const cfX = shX + 38;
      rect(cfX - 5, sy - 3, 12, 3, '#4e5d69');
      rect(cfX - 3, sy - 5, 8, 2, '#5c361a');
      const fl = Math.sin(time * 16) > 0 ? 1 : 0;
      rect(cfX - 2, sy - 11 - fl, 6, 6 + fl, '#ff6b1a');
      rect(cfX - 1, sy - 9, 4, 4, '#ffd166');

      // Pitched camping tent
      const tX = shX + 58;
      for (let row = 0; row < 20; row += 2) {
        const half = Math.round((row / 20) * 18);
        rect(tX + 18 - half, sy - 22 + row, half * 2, 2, row % 4 === 0 ? '#e63946' : '#c92a35');
      }
      rect(tX + 15, sy - 12, 6, 10, '#1f2937');
    }
  }

  function drawPlayer() {
    const sx = Math.round(player.x - camX);
    const sy = Math.round(player.y);
    const frame = Math.floor(player.anim) % 2;

    g.save();
    if (player.inWater) {
      // SLIM HORIZONTAL SWIMMING SPRITE
      const kick = frame === 0 ? 0 : 1;
      const bob = Math.sin(time * 10) * 1;
      const px = sx - 4;
      const py = Math.round(sy + 5 + bob);

      rect(px - 6, py + 4 + kick, 6, 2, '#2b4c7e');
      rect(px - 5, py + 6 - kick, 5, 2, '#1e3557');
      rect(px, py + 4, 11, 4, '#e63946');
      rect(px + 2, py + 2, 5, 2, '#d97706');

      if (frame === 0) {
        rect(px + 9, py + 2, 6, 2, '#f97316');
        rect(px + 14, py + 2, 2, 2, '#fbd3a9');
      } else {
        rect(px + 8, py + 6, 6, 2, '#f97316');
        rect(px + 13, py + 7, 2, 2, '#fbd3a9');
      }

      rect(px + 10, py, 4, 4, '#fbd3a9');
      rect(px + 9, py - 2, 5, 2, '#ffbe3b');
      rect(px + 13, py + 1, 1, 1, '#111');
    } else {
      // SLIM UPRIGHT PLATFORMER SPRITE
      if (player.facing < 0) {
        g.translate(sx + player.w, sy);
        g.scale(-1, 1);
      } else {
        g.translate(sx, sy);
      }

      const bob = player.grounded ? (frame === 0 ? 0 : -1) : 0;
      rect(0, 7 + bob, 2, 5, '#d97706');
      if (!player.grounded) {
        rect(2, 12, 2, 5, '#2b4c7e');
        rect(5, 11, 2, 4, '#1e3557');
      } else if (frame === 0) {
        rect(2, 12, 2, 6, '#2b4c7e');
        rect(5, 12, 2, 5, '#1e3557');
      } else {
        rect(1, 12, 2, 5, '#1e3557');
        rect(6, 12, 2, 6, '#2b4c7e');
      }
      rect(2, 6 + bob, 4, 6, '#e63946');
      rect(3 + (frame === 0 ? 1 : -1), 7 + bob, 2, 4, '#f97316');
      rect(2, 2 + bob, 4, 4, '#fbd3a9');
      rect(1, 0 + bob, 5, 2, '#ffbe3b');
      rect(5, 3 + bob, 1, 1, '#111');
    }
    g.restore();
  }

  function drawBear() {
    const sx = Math.round(bear.x - camX);
    const sy = Math.round(bear.y);
    const f = Math.floor(bear.anim) % 2;

    if (bear.inWater) {
      const bob = Math.sin(time * 9) * 1;
      rect(sx + 2, sy + 7 + bob, 22, 10, '#5c3822');
      rect(sx + 10, sy + 4 + bob, 12, 6, '#4a2c1a');
      rect(sx + 22, sy + 5 + bob, 10, 9, '#5c3822');
      rect(sx + 23, sy + 3 + bob, 3, 2, '#5c3822');
      rect(sx + 29, sy + 8 + bob, 5, 4, '#a47551');
      rect(sx + 33, sy + 8 + bob, 2, 2, '#111');
      rect(sx + 27, sy + 6 + bob, 2, 2, '#fff');
      rect(sx + 27, sy + 7 + bob, 1, 1, '#111');
      rect(sx + (f === 0 ? 22 : 18), sy + 13 + bob, 6, 4, '#6e452b');
    } else {
      const bounce = f === 0 ? 0 : -2;
      rect(sx + 2, sy + 5 + bounce, 22, 11, '#5c3822');
      rect(sx + 10, sy + 2 + bounce, 12, 5, '#4a2c1a');
      rect(sx + (f === 0 ? 2 : 5), sy + 14 + bounce, 5, 6, '#3b2416');
      rect(sx + (f === 0 ? 17 : 14), sy + 14 + bounce, 5, 6, '#3b2416');
      rect(sx + 21, sy + 3 + bounce, 10, 10, '#5c3822');
      rect(sx + 22, sy + 1 + bounce, 3, 2, '#5c3822');
      rect(sx + 28, sy + 7 + bounce, 5, 4, '#a47551');
      rect(sx + 32, sy + 7 + bounce, 2, 2, '#111');
      rect(sx + 26, sy + 5 + bounce, 2, 2, '#fff');
      rect(sx + 26, sy + 6 + bounce, 1, 1, '#111');
      if (player.x - (bear.x + bear.w) < 48) {
        rect(sx + 28, sy + 11 + bounce, 5, 3, '#7f1d1d');
        rect(sx + 29, sy + 11 + bounce, 1, 1, '#fff');
        rect(sx + 31, sy + 11 + bounce, 1, 1, '#fff');
      }
    }
  }

  function render() {
    g.save();
    if (shake > 0) {
      g.translate(Math.round((Math.random() - 0.5) * 6), Math.round((Math.random() - 0.5) * 6));
    }
    drawLakeBackdrop(rect, clouds, camX, WATER_Y);
    for (const p of platforms) drawPlatform(p);
    drawBear();
    drawPlayer();
    drawLakeWater(rect, camX, time, WATER_Y);
    for (const p of particles) rect(p.x - camX, p.y, p.s, p.s, p.c);
    if (enc && enc.night) rect(0, 0, g.canvas.width, g.canvas.height, 'rgba(8,12,40,0.5)');
    g.restore();
  }

  resetWorld();
  return { update, render };
}

/** @type {import('../../core/scenes.js').SceneDef} */
export default { mode: 'full', create };
