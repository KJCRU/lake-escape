// @ts-check
// Run-end card: how the run ended, how far you got, what you learned.
import { audio } from '../core/audio.js';
import { createBackdrop } from '../render/backdrop.js';
import { getReel, REELS } from '../state/reels.js';
import { SKILLS, levelFromXp } from '../state/stats.js';
import { newRun, saveRun } from '../state/run.js';
import { randomSeed } from '../world/rng.js';
import { bindMenuNav } from '../ui/menuNav.js';

/** @param {import('../core/scenes.js').SceneContext} ctx */
function create(ctx) {
  const { g, ui, listen, go, save, params } = ctx;
  const s = params.summary;
  if (!s) {
    setTimeout(() => go('menu'), 0);
    return {};
  }
  const backdrop = createBackdrop(g);
  const win = s.kind === 'escape';
  const skills = SKILLS.map((k) => ({ name: k.name, xp: s.skills[k.id] || 0, lvl: levelFromXp(s.skills[k.id] || 0) }))
    .filter((k) => k.xp > 0)
    .sort((a, b) => b.xp - a.xp)
    .slice(0, 6);
  const reels = (s.reels || []).map((/** @type {string} */ id) => getReel(id)).filter(Boolean);
  const owned = REELS.filter((r) => save.hasReel(r.id)).length;

  ui.innerHTML = /* html */ `
    <div class="overlay light">
      <div class="card summary-card">
        <h1 class="title" style="color:${win ? '#3be8b0' : '#ff595e'}">${s.title}</h1>
        <p class="subtitle">${s.text}</p>
        <div class="stats">
          <div class="stat"><div class="l">DAY</div><div class="v">${s.day}</div></div>
          <div class="stat"><div class="l">TIME</div><div class="v">${s.clock}</div></div>
          <div class="stat"><div class="l">RESULT</div><div class="v">${win ? 'ESCAPED' : 'LOST'}</div></div>
        </div>
        <div class="summary-cols">
          <div><h3>SKILLS</h3>${skills.length ? skills.map((k) => `<div class="rpg-row"><span>${k.name}</span><span>LV ${k.lvl}</span></div>`).join('') : '<div class="rpg-row"><span>NONE YET</span><span></span></div>'}</div>
          <div><h3>REELS THIS RUN</h3>${reels.length ? reels.map((/** @type {any} */ r) => `<div class="rpg-row"><span>#${String(r.no).padStart(2, '0')} ${r.title}</span><span>\u2605</span></div>`).join('') : '<div class="rpg-row"><span>NONE</span><span></span></div>'}
            <div class="rpg-row dim"><span>ALBUM</span><span>${owned}/${REELS.length}</span></div></div>
        </div>
        <div class="menu-list row">
          <button type="button" class="btn-pixel" id="sm-new">NEW RUN</button>
          <button type="button" class="btn-pixel secondary" id="sm-menu">MENU</button>
        </div>
        <p class="ow-hint" style="text-align:center">SEED ${s.seed}</p>
      </div>
    </div>`;

  listen(/** @type {HTMLElement} */ (ui.querySelector('#sm-new')), 'click', () => {
    audio.init();
    saveRun(newRun(randomSeed()));
    go('overworld');
  });
  listen(/** @type {HTMLElement} */ (ui.querySelector('#sm-menu')), 'click', () => go('menu'));
  bindMenuNav(listen, /** @type {HTMLElement} */ (ui.querySelector('.summary-card')));

  return { update: backdrop.update, render: backdrop.render };
}

/** @type {import('../core/scenes.js').SceneDef} */
export default { mode: 'full', create };
