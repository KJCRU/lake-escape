// @ts-check
// Overworld DOM HUD: vitals, clock, minimap, messages, action prompt,
// panels (craft / skills / journal / menu) and touch controls.
import { audio } from '../../core/audio.js';
import { TILE_INFO, O } from '../../world/tiles.js';
import * as C from '../../sim/clock.js';
import { ITEMS, RECIPES, FORTIFIED } from '../../state/items.js';
import { ATTRIBUTES, SKILLS, levelFromXp, xpForLevel, MAX_LEVEL } from '../../state/stats.js';
import { bindTap, bindHold } from '../../ui/buttons.js';
import {
  count, itemName, maxStamina, campInfo, playerTile, CAMP_LABEL, isExplored, skill, nearLitFire,
} from './game.js';
import { recipeCost, recipeLocked } from './actions.js';

/** @typedef {import('./game.js').Game} Game */

const INV_ORDER = ['wood', 'stone', 'fiber', 'berries', 'berries_toxic', 'raw_fish', 'cooked_fish', 'herbs', 'scrap', 'radio_part', 'bandage', 'torch', 'hatchet', 'rod'];

const TEMPLATE = /* html */ `
  <div id="ow-hud">
    <div class="ow-col">
      <div class="pixel-box ow-clock">
        <div class="ow-clock-top"><span id="ow-day">DAY 1</span><span id="ow-time">09:00</span></div>
        <div id="ow-season" class="ow-sub">LATE SUMMER</div>
      </div>
      <div class="pixel-box ow-bars">
        <div class="ow-bar"><span>HP</span><div class="ow-track"><div class="ow-fill" id="ow-hp" style="background:#ff595e"></div></div></div>
        <div class="ow-bar"><span>FOOD</span><div class="ow-track"><div class="ow-fill" id="ow-food" style="background:#ffbe3b"></div></div></div>
        <div class="ow-bar"><span>WARM</span><div class="ow-track"><div class="ow-fill" id="ow-warm" style="background:#ff8a3d"></div></div></div>
        <div class="ow-bar"><span>STAM</span><div class="ow-track"><div class="ow-fill" id="ow-stam" style="background:#3be8b0"></div></div></div>
      </div>
      <div id="ow-status"></div>
    </div>
    <div class="ow-col ow-right">
      <div class="hud-group">
        <button type="button" class="icon-btn" id="ow-sfx">SFX</button>
        <button type="button" class="icon-btn" id="ow-menu">MENU</button>
      </div>
      <canvas id="ow-map" width="96" height="96" title="M: toggle full map"></canvas>
    </div>
  </div>
  <div id="ow-msgs"></div>
  <div id="ow-prompt"></div>
  <div id="ow-inv"></div>
  <div id="ow-keys">E ACT &bull; SHIFT RUN &bull; C CRAFT &bull; F EAT &bull; H HEAL &bull; T TORCH &bull; Z SLEEP &bull; TAB SKILLS &bull; J JOURNAL &bull; M MAP &bull; B BREAK</div>

  <div id="ow-touch">
    <div id="ow-stick"><div id="ow-knob"></div></div>
    <div class="ow-tbtns">
      <div class="ow-trow">
        <button type="button" class="t-btn sm" id="tb-eat">EAT</button>
        <button type="button" class="t-btn sm" id="tb-heal">HEAL</button>
        <button type="button" class="t-btn sm" id="tb-torch">TORCH</button>
        <button type="button" class="t-btn sm" id="tb-sleep">SLEEP</button>
      </div>
      <div class="ow-trow">
        <button type="button" class="t-btn sm" id="tb-bag">BAG</button>
        <button type="button" class="t-btn sm" id="tb-break">BREAK</button>
        <button type="button" class="t-btn" id="tb-run">RUN</button>
        <button type="button" class="t-btn jump" id="tb-act">ACT</button>
      </div>
    </div>
  </div>

  <div class="overlay hidden" id="ow-panel">
    <div class="card ow-card">
      <div class="ow-tabs">
        <button type="button" class="icon-btn" data-tab="craft">CRAFT</button>
        <button type="button" class="icon-btn" data-tab="skills">SKILLS</button>
        <button type="button" class="icon-btn" data-tab="journal">JOURNAL</button>
        <button type="button" class="icon-btn" data-tab="menu">MENU</button>
        <button type="button" class="icon-btn ow-x" id="ow-close">&times;</button>
      </div>
      <div id="ow-panel-body"></div>
    </div>
  </div>
`;

/**
 * @param {import('../../core/scenes.js').SceneContext} ctx
 * @param {Game} game
 * @param {{
 *   act: () => void, eat: () => void, heal: () => void, torch: () => void, sleep: () => void, brk: () => void,
 *   craft: (r: import('../../state/items.js').Recipe) => void, quit: () => void, abandon: () => void,
 *   pause: (open: boolean) => void,
 * }} h
 */
export function createHud(ctx, game, h) {
  const { ui, listen } = ctx;
  ui.innerHTML = TEMPLATE;
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (ui.querySelector('#' + id));
  const el = {
    day: $('ow-day'), time: $('ow-time'), season: $('ow-season'),
    hp: $('ow-hp'), food: $('ow-food'), warm: $('ow-warm'), stam: $('ow-stam'),
    status: $('ow-status'), msgs: $('ow-msgs'), prompt: $('ow-prompt'), inv: $('ow-inv'),
    panel: $('ow-panel'), body: $('ow-panel-body'), sfx: $('ow-sfx'),
    map: /** @type {HTMLCanvasElement} */ ($('ow-map')),
    stick: $('ow-stick'), knob: $('ow-knob'), act: $('tb-act'),
  };
  const mapG = /** @type {CanvasRenderingContext2D} */ (el.map.getContext('2d'));
  // Full-resolution map (1px per tile) is drawn offscreen, then shown either as a
  // zoomed window around the player or as the whole mountain (M / tap).
  const full = document.createElement('canvas');
  full.width = game.world.W;
  full.height = game.world.H;
  const fullG = /** @type {CanvasRenderingContext2D} */ (full.getContext('2d'));
  let mapWhole = false;
  const setMapMode = (/** @type {boolean} */ whole) => {
    mapWhole = whole;
    el.map.width = whole ? game.world.W : 96;
    el.map.height = whole ? game.world.H : 96;
    el.map.classList.toggle('whole', whole);
    mapT = 0;
  };
  el.map.style.pointerEvents = 'auto';
  listen(el.map, 'click', () => setMapMode(!mapWhole));
  const W = game.world.W;
  const H = game.world.H;
  const mapBase = mapG.createImageData(W, H);
  const hex = (/** @type {string} */ s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
  const tileRGB = TILE_INFO.map((t) => hex(t.map));
  function paintMapTile(/** @type {number} */ i) {
    let rgb = tileRGB[game.world.tiles[i]];
    const o = game.world.obj[i];
    if (o === O.PINE) rgb = [31, 94, 59];
    const k = i * 4;
    mapBase.data[k] = rgb[0]; mapBase.data[k + 1] = rgb[1]; mapBase.data[k + 2] = rgb[2]; mapBase.data[k + 3] = 255;
  }
  for (let i = 0; i < W * H; i++) {
    if (isExplored(game, i)) paintMapTile(i);
    else { const k = i * 4; mapBase.data[k] = 11; mapBase.data[k + 1] = 25; mapBase.data[k + 2] = 38; mapBase.data[k + 3] = 255; }
  }
  game.newlyExplored.length = 0;

  // ---- Buttons -------------------------------------------------------------------
  const syncSfx = () => { el.sfx.textContent = audio.muted ? 'SFX:OFF' : 'SFX:ON'; };
  syncSfx();
  ctx.onDispose(audio.onMuteChange(syncSfx));
  bindTap(listen, el.sfx, (e) => { e.preventDefault(); audio.init(); audio.toggle(); });
  bindTap(listen, $('ow-menu'), (e) => { e.preventDefault(); openPanel('menu'); });
  bindTap(listen, $('ow-close'), (e) => { e.preventDefault(); closePanel(); });
  for (const b of ui.querySelectorAll('[data-tab]')) {
    bindTap(listen, /** @type {HTMLElement} */ (b), (e) => { e.preventDefault(); openPanel(/** @type {HTMLElement} */ (b).dataset.tab || 'craft'); });
  }

  // ---- Touch controls ----------------------------------------------------------------
  const touch = { dx: 0, dy: 0, run: false };
  bindTap(listen, el.act, (e) => { e.preventDefault(); audio.init(); h.act(); });
  bindTap(listen, $('tb-eat'), (e) => { e.preventDefault(); h.eat(); });
  bindTap(listen, $('tb-heal'), (e) => { e.preventDefault(); h.heal(); });
  bindTap(listen, $('tb-torch'), (e) => { e.preventDefault(); h.torch(); });
  bindTap(listen, $('tb-sleep'), (e) => { e.preventDefault(); h.sleep(); });
  bindTap(listen, $('tb-bag'), (e) => { e.preventDefault(); openPanel('craft'); });
  bindTap(listen, $('tb-break'), (e) => { e.preventDefault(); h.brk(); });
  bindHold(listen, $('tb-run'), () => { touch.run = true; }, () => { touch.run = false; });

  /** @type {number | null} */
  let stickId = null;
  const stickMove = (/** @type {Touch} */ t) => {
    const r = el.stick.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let dx = (t.clientX - cx) / (r.width / 2);
    let dy = (t.clientY - cy) / (r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    touch.dx = Math.abs(dx) < 0.18 ? 0 : dx;
    touch.dy = Math.abs(dy) < 0.18 ? 0 : dy;
    el.knob.style.transform = `translate(${dx * 28}px, ${dy * 28}px)`;
  };
  const stickEnd = () => { stickId = null; touch.dx = 0; touch.dy = 0; el.knob.style.transform = ''; };
  listen(el.stick, 'touchstart', (/** @type {TouchEvent} */ e) => {
    e.preventDefault(); audio.init();
    const t = e.changedTouches[0]; stickId = t.identifier; stickMove(t);
  }, { passive: false });
  listen(el.stick, 'touchmove', (/** @type {TouchEvent} */ e) => {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) if (t.identifier === stickId) stickMove(t);
  }, { passive: false });
  listen(el.stick, 'touchend', (/** @type {TouchEvent} */ e) => {
    for (const t of Array.from(e.changedTouches)) if (t.identifier === stickId) stickEnd();
  });
  listen(el.stick, 'touchcancel', stickEnd);

  // ---- Panel -----------------------------------------------------------------------------
  let panelTab = '';
  /** @param {string} tab */
  function openPanel(tab) {
    panelTab = tab;
    el.panel.classList.remove('hidden');
    for (const b of ui.querySelectorAll('[data-tab]')) b.classList.toggle('on', /** @type {HTMLElement} */ (b).dataset.tab === tab);
    renderPanel();
    h.pause(true);
  }
  function closePanel() {
    if (!panelTab) return;
    panelTab = '';
    el.panel.classList.add('hidden');
    h.pause(false);
  }
  const chip = (/** @type {string} */ id, /** @type {number} */ n) => {
    const ok = count(game, id) >= n;
    return `<span class="ow-chip ${ok ? 'ok' : 'no'}">${n} ${itemName(game, id)} <small>(${count(game, id)})</small></span>`;
  };

  function renderPanel() {
    const b = el.body;
    if (panelTab === 'craft') {
      const { tx, ty } = playerTile(game);
      const camp = campInfo(game, tx, ty);
      b.innerHTML = `
        <p class="ow-hint">Build items are placed on the tile you're facing. ${camp.fire ? `Camp here: <b>${CAMP_LABEL[camp.level]}</b> (lean-to ${camp.shelter ? '\u2713' : '\u2717'}, cache ${camp.cache ? '\u2713' : '\u2717'}, palisades ${camp.walls}/${FORTIFIED.walls}, tripwire ${camp.tripwire ? '\u2713' : '\u2717'})` : 'No campfire nearby.'}</p>
        ${RECIPES.map((r, i) => {
          const lock = recipeLocked(game, r);
          const cost = recipeCost(game, r);
          const can = !lock && Object.entries(cost).every(([k, n]) => count(game, k) >= n);
          return `<div class="ow-recipe ${lock ? 'locked' : ''}">
            <div class="ow-r-main"><b>${r.name}</b><small>${r.desc}</small>
              <div>${lock ? `<span class="ow-chip no">${lock}</span>` : Object.entries(cost).map(([k, n]) => chip(k, n)).join('')}</div></div>
            <button type="button" class="icon-btn" data-craft="${i}" ${can ? '' : 'disabled'}>${r.build ? 'BUILD' : 'MAKE'}</button>
          </div>`;
        }).join('')}`;
      for (const btn of b.querySelectorAll('[data-craft]')) {
        bindTap(listen, /** @type {HTMLElement} */ (btn), (e) => {
          e.preventDefault();
          const r = RECIPES[Number(/** @type {HTMLElement} */ (btn).dataset.craft)];
          if (r.build) closePanel();
          h.craft(r);
          if (!r.build) renderPanel();
        });
      }
    } else if (panelTab === 'skills') {
      b.innerHTML = `
        <div class="ow-attrs">${ATTRIBUTES.map((a) => `<div class="ow-attr" title="${a.desc}"><span>${a.id.toUpperCase()}</span><b>${/** @type {any} */ (game.attrs)[a.id]}</b><small>${a.desc}</small></div>`).join('')}</div>
        <div class="ow-skills">${SKILLS.map((s) => {
          const xp = game.run.skills[s.id] || 0;
          const lvl = levelFromXp(xp);
          const lo = xpForLevel(lvl);
          const hi = xpForLevel(lvl + 1);
          const pct = lvl >= MAX_LEVEL ? 100 : Math.round(((xp - lo) / (hi - lo)) * 100);
          return `<div class="ow-skill"><div class="ow-s-top"><span>${s.name}</span><b>LV ${lvl}</b></div>
            <div class="ow-track"><div class="ow-fill" style="width:${pct}%;background:#3be8b0"></div></div>
            <small>${s.attrs.map((a) => a.toUpperCase()).join('/')} &middot; ${s.desc}</small></div>`;
        }).join('')}</div>`;
    } else if (panelTab === 'journal') {
      const f = game.run.flags;
      const parts = count(game, 'radio_part') + (f.radioRepaired ? 3 : 0);
      const day = C.dayOf(game.run.minutes);
      const done = (/** @type {boolean} */ v) => (v ? '<span class="ow-ok">\u2713</span>' : '<span class="ow-no">\u25CB</span>');
      const { tx, ty } = playerTile(game);
      const camp = campInfo(game, tx, ty);
      b.innerHTML = `
        <p class="ow-hint">DAY ${day} of ${C.FINAL_DAY}. The blizzard hits at noon on DAY ${C.FINAL_DAY}. Find a way off the mountain, or dig in.</p>
        <div class="ow-route"><h3>THE SIGNAL</h3>
          <div>${done(parts >= 3)} Find 3 RADIO PARTS at abandoned camps (${Math.min(3, parts)}/3)</div>
          <div>${done(skill(game, 'tinkering') >= 2)} TINKERING 2 (craft torches, rods...)</div>
          <div>${done(!!f.radioRepaired)} Repair the radio at the RANGER STATION</div>
          <div>${done(false)} Be at the SUMMIT BEACON ${f.radioRepaired ? `on DAY ${f.pickupDay}, 08:00-16:00` : 'when the chopper comes'}</div></div>
        <div class="ow-route"><h3>THE HIKE OUT</h3>
          <div>${done(skill(game, 'climbing') >= 3)} CLIMBING 3 to scale cliffs (scramble on scree to train)</div>
          <div>${done(skill(game, 'climbing') >= 5)} CLIMBING 5 to scale the ICE WALL at the top</div>
          <div>${done(game.attrs.end >= 3)} ENDURANCE 3 (swimming builds it)</div>
          <div>${done(false)} Reach the FROZEN PASS flag at the top edge</div></div>
        <div class="ow-route"><h3>THE BUNKER</h3>
          <div>${done(!!camp.fire)} A campfire ${done(camp.shelter > 0)} lean-to ${done(camp.cache > 0)} food cache</div>
          <div>${done(camp.walls >= FORTIFIED.walls)} ${FORTIFIED.walls} palisades (${camp.walls}) ${done(camp.tripwire > 0)} tripwire, all within ${FORTIFIED.radius} tiles of the fire</div>
          <div>${done(false)} Be inside it at noon, DAY ${C.FINAL_DAY}</div></div>
        <p class="ow-hint">Threats: DAYS 1-2 geese &amp; raccoons. DAY 3+ wolves and night raids. DAY 6+ bears. Torches and fires keep wolves away.</p>
        <p class="ow-hint">SEED ${game.run.seed}</p>`;
    } else if (panelTab === 'menu') {
      b.innerHTML = `
        <div class="ow-menu">
          <button type="button" class="btn-pixel small" id="pm-resume">RESUME</button>
          <button type="button" class="btn-pixel small secondary" id="pm-quit">SAVE &amp; QUIT TO MENU</button>
          <button type="button" class="icon-btn danger" id="pm-abandon">ABANDON RUN</button>
        </div>
        <p class="ow-hint">The game autosaves every in-game hour.</p>`;
      bindTap(listen, /** @type {HTMLElement} */ (b.querySelector('#pm-resume')), (e) => { e.preventDefault(); closePanel(); });
      bindTap(listen, /** @type {HTMLElement} */ (b.querySelector('#pm-quit')), (e) => { e.preventDefault(); h.quit(); });
      const ab = /** @type {HTMLElement} */ (b.querySelector('#pm-abandon'));
      let armed = false;
      bindTap(listen, ab, (e) => {
        e.preventDefault();
        if (!armed) { armed = true; ab.textContent = 'TAP AGAIN: RUN IS LOST'; return; }
        h.abandon();
      });
    }
  }

  // ---- Per-frame-ish updates ------------------------------------------------------------
  let lastPrompt = '';
  let lastInv = '';
  let lastStatus = '';
  let mapT = 0;
  let uiT = 0;

  /** @param {string} label @param {string} [brk] secondary "[B] BREAK ..." hint */
  function setPrompt(label, brk = '') {
    const key = label + '|' + brk;
    if (key === lastPrompt) return;
    lastPrompt = key;
    el.prompt.innerHTML = (label ? `[E] ${escapeHtml(label)}` : '') + (brk ? `<small>[B] ${escapeHtml(brk)}</small>` : '');
    el.prompt.classList.toggle('show', !!(label || brk));
    el.act.classList.toggle('ready', !!label);
  }

  /** @param {number} dt */
  function update(dt) {
    // Messages
    for (const m of game.messages) m.t += dt;
    while (game.messages.length && game.messages[0].t > 6) game.messages.shift();

    uiT -= dt;
    if (uiT <= 0) {
      uiT = 0.1;
      const p = game.run.player;
      const clk = C.formatClock(game.run.minutes);
      const day = C.dayOf(game.run.minutes);
      el.day.textContent = clk.day;
      el.time.textContent = clk.time;
      el.season.textContent = `${C.SEASON_LABEL[C.seasonOf(day)]} \u00B7 ${game.weather.toUpperCase()}`;
      el.hp.style.width = `${p.health}%`;
      el.food.style.width = `${p.hunger}%`;
      el.warm.style.width = `${p.warmth}%`;
      el.stam.style.width = `${(p.stamina / maxStamina(game)) * 100}%`;
      el.hp.parentElement?.parentElement?.classList.toggle('low', p.health < 30);
      el.food.parentElement?.parentElement?.classList.toggle('low', p.hunger < 20);
      el.warm.parentElement?.parentElement?.classList.toggle('low', p.warmth < 20);

      const { tx, ty } = playerTile(game);
      const camp = campInfo(game, tx, ty);
      const st = [];
      if (C.isNight(game.run.minutes)) st.push('<span style="color:#8ecae6">NIGHT</span>');
      if (p.poison > 0) st.push('<span style="color:#c9a0ff">POISONED</span>');
      if (game.swimming || game.wading) st.push('<span style="color:#7dd3fc">WET</span>');
      if (p.torch > 0) st.push(`<span style="color:#ffbe3b">TORCH ${Math.ceil(p.torch / 60)}H</span>`);
      if (nearLitFire(game)) st.push('<span style="color:#ff8a3d">WARM FIRE</span>');
      if (camp.fire) st.push(`<span style="color:${['#ff595e', '#ffbe3b', '#3be8b0'][camp.level]}">${CAMP_LABEL[camp.level]}</span>`);
      if (game.run.flags.radioRepaired) st.push(`<span style="color:#3be8b0">PICKUP DAY ${game.run.flags.pickupDay}</span>`);
      if (day >= 12) st.push(`<span style="color:#ff595e">BLIZZARD IN ${C.FINAL_DAY - day}D</span>`);
      const sHtml = st.join('');
      if (sHtml !== lastStatus) { lastStatus = sHtml; el.status.innerHTML = sHtml; }

      const invHtml = INV_ORDER.filter((id) => count(game, id) > 0).map((id) => {
        const show = id === 'berries_toxic' && itemName(game, id) === ITEMS.berries.name ? 'berries' : id;
        return `<span class="ow-item"><i style="background:${ITEMS[show].color}"></i>${itemName(game, id)} ${ITEMS[id].tool ? '' : count(game, id)}</span>`;
      }).join('') || '<span class="ow-item dim">EMPTY HANDS</span>';
      if (invHtml !== lastInv) { lastInv = invHtml; el.inv.innerHTML = invHtml; }

      el.msgs.innerHTML = game.messages.map((m) => `<div style="color:${m.color};opacity:${Math.max(0, Math.min(1, 6 - m.t)).toFixed(2)}">${escapeHtml(m.text)}</div>`).join('');
    }

    // Minimap
    mapT -= dt;
    if (mapT <= 0) {
      mapT = 0.25;
      for (const i of game.newlyExplored) paintMapTile(i);
      game.newlyExplored.length = 0;
      fullG.putImageData(mapBase, 0, 0);
      const pois = game.world.pois;
      const known = (/** @type {{x:number,y:number}} */ pt) => isExplored(game, pt.y * W + pt.x);
      const dot = (/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ c, s = 3) => { fullG.fillStyle = c; fullG.fillRect(x - (s >> 1), y - (s >> 1), s, s); };
      if (known(pois.station)) dot(pois.station.x + 2, pois.station.y + 1, '#ffbe3b', 5);
      for (const c of pois.camps) if (known(c)) dot(c.x, c.y, '#e63946', 3);
      if (known(pois.summit)) dot(pois.summit.x, pois.summit.y, game.run.flags.radioRepaired ? '#ff595e' : '#ffffff', 4);
      if (known(pois.pass)) dot(pois.pass.x, 1, '#ffbe3b', 4);
      for (const s of game.run.structures) if (s.type === 'campfire' && !s.natural) dot(s.x, s.y, '#ff8a3d', 2);
      if (skill(game, 'tracking') >= 1) {
        const r = 10 + skill(game, 'tracking') * 4;
        const { tx, ty } = playerTile(game);
        for (const a of game.wildlife) {
          const ax = Math.floor(a.x / 16); const ay = Math.floor(a.y / 16);
          if (Math.hypot(ax - tx, ay - ty) > r) continue;
          dot(ax, ay, a.type === 'bear' ? '#ff595e' : a.type === 'wolf' ? '#c0c8d0' : '#a47551', a.type === 'bear' ? 3 : 2);
        }
      }
      const { tx, ty } = playerTile(game);
      if (Math.floor(game.time * 4) % 2 === 0) dot(tx, ty, '#ffffff', 3);
      else dot(tx, ty, '#e63946', 3);
      mapG.imageSmoothingEnabled = false;
      if (mapWhole) mapG.drawImage(full, 0, 0);
      else {
        mapG.fillStyle = '#0b1926';
        mapG.fillRect(0, 0, 96, 96);
        mapG.drawImage(full, tx - 24, ty - 24, 48, 48, 0, 0, 96, 96);
      }
    }
  }

  return {
    update,
    setPrompt,
    openPanel,
    closePanel,
    get panelOpen() { return !!panelTab; },
    toggleMap() { setMapMode(!mapWhole); },
    touch,
    refreshPanel() { if (panelTab) renderPanel(); },
  };
}

/** @param {string} s */
function escapeHtml(s) {
  return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] || c));
}
