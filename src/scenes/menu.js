// @ts-check
import { audio } from '../core/audio.js';
import { createBackdrop } from '../render/backdrop.js';
import { REELS } from '../state/reels.js';
import { bindMenuNav } from '../ui/menuNav.js';
import { loadRun, newRun, saveRun } from '../state/run.js';
import { randomSeed } from '../world/rng.js';
import { dayOf, formatClock } from '../sim/clock.js';

/** @param {import('../core/scenes.js').SceneContext} ctx */
function create(ctx) {
  const { g, ui, listen, go, save, setCrt } = ctx;
  const backdrop = createBackdrop(g);
  const owned = REELS.filter((r) => save.hasReel(r.id)).length;
  const run = loadRun();

  ui.innerHTML = /* html */ `
    <div class="overlay light" id="menu-overlay">
      <div class="card menu-card">
        <h1 class="title">LAKE ESCAPE</h1>
        <p class="subtitle">A mountain survival story.<br/>Survive 14 days before the blizzard.</p>
        <div class="menu-list">
          ${run ? `<button type="button" class="btn-pixel start-big" data-go="continue">CONTINUE &bull; DAY ${dayOf(run.minutes)} ${formatClock(run.minutes).time}</button>` : ''}
          <button type="button" class="btn-pixel ${run ? 'secondary' : 'start-big'}" data-go="new" id="m-new">${run ? 'NEW GAME' : 'START GAME'}</button>
          <button type="button" class="btn-pixel secondary" data-go="lakeEscape">PRACTICE: LAKE ESCAPE</button>
          <button type="button" class="btn-pixel secondary" data-go="intro">WATCH INTRO</button>
          <button type="button" class="btn-pixel secondary" data-go="album">REEL ALBUM ${owned}/${REELS.length}</button>
        </div>
        <div class="menu-toggles">
          <button type="button" class="icon-btn" id="m-sfx"></button>
          <button type="button" class="icon-btn" id="m-crt"></button>
        </div>
      </div>
    </div>
  `;

  const card = /** @type {HTMLElement} */ (ui.querySelector('.menu-card'));
  const btnSfx = /** @type {HTMLElement} */ (ui.querySelector('#m-sfx'));
  const btnCrt = /** @type {HTMLElement} */ (ui.querySelector('#m-crt'));
  const sync = () => {
    btnSfx.textContent = audio.muted ? 'SFX:OFF' : 'SFX:ON';
    btnCrt.textContent = save.settings.crt ? 'CRT:ON' : 'CRT:OFF';
  };
  sync();
  ctx.onDispose(audio.onMuteChange(sync));

  let confirmNew = false;
  for (const btn of ui.querySelectorAll('[data-go]')) {
    listen(btn, 'click', () => {
      audio.init(); // unlock audio inside the user gesture
      const target = /** @type {HTMLElement} */ (btn).dataset.go || 'menu';
      if (target === 'continue') { go('overworld'); return; }
      if (target === 'new') {
        if (run && !confirmNew) {
          confirmNew = true;
          btn.textContent = 'OVERWRITE SAVE? TAP AGAIN';
          return;
        }
        // ?seed=123 replays a specific mountain (handy for sharing a world).
        const q = Number(new URLSearchParams(location.search).get('seed'));
        saveRun(newRun(Number.isFinite(q) && q > 0 ? q >>> 0 : randomSeed()));
        go('intro', { autoplay: true, then: 'overworld' });
        return;
      }
      go(target, target === 'intro' ? { autoplay: true } : {});
    });
  }
  listen(btnSfx, 'click', () => { audio.init(); audio.toggle(); });
  listen(btnCrt, 'click', () => { setCrt(!save.settings.crt); sync(); });
  bindMenuNav(listen, card);

  return {
    update: backdrop.update,
    render: backdrop.render,
  };
}

/** @type {import('../core/scenes.js').SceneDef} */
export default { mode: 'full', create };
