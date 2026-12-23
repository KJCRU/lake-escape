// @ts-check
// Cutscene Album: every reel in the catalog, unlocked ones replayable.
import { audio } from '../core/audio.js';
import { createBackdrop } from '../render/backdrop.js';
import { REELS, REEL_CATEGORIES, getReel } from '../state/reels.js';
import { bindMenuNav } from '../ui/menuNav.js';

/** @param {string} s */
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] || c));

/** @param {import('../core/scenes.js').SceneContext} ctx */
function create(ctx) {
  const { g, ui, listen, go, save } = ctx;
  const backdrop = createBackdrop(g);

  function renderList() {
    const owned = REELS.filter((r) => save.hasReel(r.id)).length;
    const sections = REEL_CATEGORIES.map((cat) => {
      const rows = REELS.filter((r) => r.category === cat.id).map((r) => {
        const no = `#${String(r.no).padStart(2, '0')}`;
        if (save.hasReel(r.id)) {
          const watch = r.scene
            ? `<button type="button" class="icon-btn" data-reel="${esc(r.id)}">WATCH</button>`
            : '';
          return `<li class="reel-row unlocked"><span class="reel-no">${no}</span><span class="reel-name">${esc(r.title)}</span>${watch}</li>`;
        }
        const tag = r.scene ? '' : '<span class="reel-tag">SOON</span>';
        return `<li class="reel-row locked"><span class="reel-no">${no}</span><span class="reel-name">???<small>${esc(r.hint)}</small></span>${tag}</li>`;
      }).join('');
      return `<h2 class="reel-cat">${cat.label}</h2><ul class="reel-list">${rows}</ul>`;
    }).join('');

    ui.innerHTML = /* html */ `
      <div class="overlay" id="album-overlay">
        <div class="card album-card">
          <h1 class="title">REEL ALBUM</h1>
          <p class="subtitle">&starf; ${owned} / ${REELS.length} REELS SAVED</p>
          ${sections}
          <div class="album-actions">
            <button type="button" class="btn-pixel" id="album-back">BACK</button>
            <button type="button" class="icon-btn danger" id="album-reset">RESET ALBUM</button>
          </div>
        </div>
      </div>
    `;

    for (const btn of ui.querySelectorAll('[data-reel]')) {
      listen(btn, 'click', () => {
        const reel = getReel(/** @type {HTMLElement} */ (btn).dataset.reel || '');
        if (!reel || !reel.scene) return;
        audio.init();
        go(reel.scene, reel.params || {});
      });
    }
    listen(/** @type {HTMLElement} */ (ui.querySelector('#album-back')), 'click', () => go('menu'));

    // Two-step reset (no blocking confirm() dialog).
    const resetBtn = /** @type {HTMLElement} */ (ui.querySelector('#album-reset'));
    let armed = false;
    listen(resetBtn, 'click', () => {
      if (!armed) {
        armed = true;
        resetBtn.textContent = 'TAP AGAIN TO ERASE';
        setTimeout(() => {
          if (resetBtn.isConnected) { armed = false; resetBtn.textContent = 'RESET ALBUM'; }
        }, 2500);
        return;
      }
      save.resetReels();
      renderList();
    });
  }

  renderList();
  bindMenuNav(listen, ui); // bound once: `ui` persists while the list re-renders
  listen(window, 'keydown', (/** @type {KeyboardEvent} */ e) => { if (e.code === 'Escape') go('menu'); });

  return {
    update: backdrop.update,
    render: backdrop.render,
  };
}

/** @type {import('../core/scenes.js').SceneDef} */
export default { mode: 'full', create };
