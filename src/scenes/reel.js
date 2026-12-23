// @ts-check
// Plays a reel vignette in the framed cutscene stage, then unlocks it.
// params: { id, then?: { scene, params } }  (no `then` => back to the album)
import { makeRect } from '../core/draw.js';
import { audio } from '../core/audio.js';
import { getReel } from '../state/reels.js';
import { announceReel, hideReelToast } from '../ui/reelToast.js';
import { VIGNETTES, makeKit } from './cutscenes/vignettes.js';

/** @param {import('../core/scenes.js').SceneContext} ctx */
function create(ctx) {
  const { g, below, listen, go, save, params, canvas } = ctx;
  const reel = getReel(params.id);
  const vig = VIGNETTES[params.id];
  if (!reel || !vig) {
    setTimeout(() => go(params.then ? params.then.scene : 'album', params.then ? params.then.params : {}), 0);
    return {};
  }
  const kit = makeKit(g, makeRect(g));
  const next = params.then;
  below.innerHTML = /* html */ `
    <div id="controls">
      <button type="button" class="btn-pixel small secondary" id="rl-replay">REPLAY</button>
      <button type="button" class="btn-pixel small" id="rl-next">${next ? 'CONTINUE' : 'BACK'}</button>
    </div>
    <div class="hint-text">REEL #${String(reel.no).padStart(2, '0')} &bull; ${reel.title} &bull; SPACE TO ${next ? 'CONTINUE' : 'GO BACK'}</div>
  `;

  let t = 0;
  let unlocked = false;
  const restart = () => { t = 0; hideReelToast(); };
  const leave = () => {
    if (!unlocked) { unlocked = true; announceReel(save, reel.id); }
    if (next) go(next.scene, next.params || {});
    else go('album');
  };
  listen(/** @type {HTMLElement} */ (document.getElementById('rl-replay')), 'click', restart);
  listen(/** @type {HTMLElement} */ (document.getElementById('rl-next')), 'click', leave);
  listen(canvas, 'click', () => { if (t >= vig.duration) leave(); });
  listen(window, 'keydown', (/** @type {KeyboardEvent} */ e) => {
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (t > 0.6) leave(); }
    if (e.code === 'Escape') leave();
  });
  // A soft two-tone sting so reels feel like moments, not menus.
  audio.tone('triangle', 330, 330, 0.5, 0.04);
  setTimeout(() => audio.tone('triangle', 440, 440, 0.6, 0.035), 300);

  return {
    update(/** @type {number} */ dt) {
      t += dt;
      if (!unlocked && t >= vig.duration - 0.8) { unlocked = true; announceReel(save, reel.id); }
    },
    render() {
      g.save();
      vig.draw(kit, Math.min(t, vig.duration + 10));
      g.restore();
    },
  };
}

/** @type {import('../core/scenes.js').SceneDef} */
export default { mode: 'framed', create };
