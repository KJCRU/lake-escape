// @ts-check
// OVERWORLD: the top-down survival game. Glues together player, wildlife,
// survival clock, endings, HUD and renderer. All state lives in the Run save,
// so leaving for Lake Escape (or reloading the page) and coming back is seamless.
import * as C from '../../sim/clock.js';
import { stepSurvival, ambientWarmth } from '../../sim/survival.js';
import { loadRun, clearRun } from '../../state/run.js';
import { checkEndings } from '../../endings/registry.js';
import { audio } from '../../core/audio.js';
import {
  createGame, updatePlayer, saveGame, snapshot, notify, addXp, unlockReel, hurt,
  nearLitFire, nearShelter, facingTile, playerTile, skill, campInfo,
} from './game.js';
import { getInteraction, craft, eat, heal, lightTorch, sleep, updateFishing, fishingAct, endFishing, breakStructure, breakTarget } from './actions.js';
import { STRUCTURES } from '../../state/items.js';
import { updateWildlife } from './wildlife.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';

/** @param {import('../../core/scenes.js').SceneContext} ctx */
function create(ctx) {
  const { g, listen, go, save, params } = ctx;
  const run = loadRun();
  if (!run) {
    setTimeout(() => go('menu'), 0);
    return {};
  }
  const game = createGame(run, save);
  const renderer = createRenderer(g, game);
  // Dev hook (localhost only) for poking at a run from the console.
  if (['localhost', '127.0.0.1'].includes(location.hostname)) /** @type {any} */ (window).__game = game;
  let lastDay = C.dayOf(run.minutes);
  let lastHour = Math.floor(run.minutes / 60);
  let wasNight = C.isNight(run.minutes);

  // ---- Actions -------------------------------------------------------------------
  function act() {
    if (game.mode === 'fishing') { fishingAct(game); return; }
    if (game.mode !== 'play' || game.actCd > 0) return;
    const it = getInteraction(game);
    if (it) {
      it.run();
      if (game.actCd <= 0) game.actCd = 0.18;
    }
  }
  function doSleep() {
    if (game.mode !== 'play') return;
    const res = sleep(game);
    if (!res.ok) return;
    game.weather = C.weatherOf(run.seed, C.dayOf(run.minutes));
    if (res.died) die();
    else if (res.blizzard) blizzard();
    else saveGame(game);
  }

  const hud = createHud(ctx, game, {
    act,
    eat: () => game.mode === 'play' && eat(game),
    heal: () => game.mode === 'play' && heal(game),
    torch: () => game.mode === 'play' && lightTorch(game),
    brk: () => game.mode === 'play' && breakStructure(game),
    sleep: doSleep,
    craft: (r) => { craft(game, r); },
    pause: (open) => {
      if (game.mode === 'ended') return;
      if (open) { if (game.fishing) endFishing(game, 'You reel in your line.'); game.mode = 'panel'; }
      else game.mode = 'play';
    },
    quit: () => { saveGame(game); go('menu'); },
    abandon: () => { clearRun(); game.mode = 'ended'; go('menu'); },
  });

  // ---- Encounter result coming back from Lake Escape -----------------------------
  const er = params.encounterResult;
  if (er) {
    game.bearGrace = 90;
    if (er.status === 'escaped') {
      addXp(game, 'sprinting', 10);
      addXp(game, 'swimming', er.waterFalls > 0 ? 8 : 2);
      notify(game, 'You lost the bear across the lake!', '#3be8b0');
      if (er.waterFalls === 0) unlockReel(game, 'dry_run');
    } else {
      hurt(game, 55, 'bear');
      notify(game, 'The bear caught you in the water...', '#ff595e');
    }
    saveGame(game);
  } else if (!run.flags.welcomed) {
    run.flags.welcomed = true;
    notify(game, 'CRASH COVE. DAY 1.', '#ffbe3b');
    notify(game, 'Salvage the plane tail in the shallows: walk up and press E.');
    notify(game, 'Survive 14 days, or find a way off the mountain. (J = journal)');
  }

  // ---- Keyboard -------------------------------------------------------------------
  const keys = { up: false, down: false, left: false, right: false, sprint: false };
  /** @type {Record<string, keyof typeof keys>} */
  const MOVE = {
    KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
  };
  listen(window, 'keydown', (/** @type {KeyboardEvent} */ e) => {
    audio.init();
    if (MOVE[e.code]) { keys[MOVE[e.code]] = true; e.preventDefault(); }
    if (e.repeat) return;
    if (e.code === 'Escape') {
      if (hud.panelOpen) hud.closePanel();
      else if (game.fishing) endFishing(game, 'You reel in your line.');
      else hud.openPanel('menu');
      return;
    }
    if (hud.panelOpen) {
      if (e.code === 'Tab' || e.code === 'KeyC' || e.code === 'KeyJ' || e.code === 'KeyI') { e.preventDefault(); hud.closePanel(); }
      return;
    }
    switch (e.code) {
      case 'KeyE': case 'Space': case 'Enter': e.preventDefault(); act(); break;
      case 'KeyC': hud.openPanel('craft'); break;
      case 'Tab': case 'KeyI': e.preventDefault(); hud.openPanel('skills'); break;
      case 'KeyJ': hud.openPanel('journal'); break;
      case 'KeyF': if (game.mode === 'play') eat(game); break;
      case 'KeyH': if (game.mode === 'play') heal(game); break;
      case 'KeyT': if (game.mode === 'play') lightTorch(game); break;
      case 'KeyZ': doSleep(); break;
      case 'KeyM': hud.toggleMap(); break;
      case 'KeyB': if (game.mode === 'play') breakStructure(game); break;
      default: break;
    }
  }, { passive: false });
  listen(window, 'keyup', (/** @type {KeyboardEvent} */ e) => {
    if (MOVE[e.code]) keys[MOVE[e.code]] = false;
  });
  listen(window, 'blur', () => { for (const k of Object.keys(keys)) /** @type {any} */ (keys)[k] = false; });
  listen(document, 'visibilitychange', () => { if (document.hidden && game.mode !== 'ended') saveGame(game); });

  // ---- Endings -------------------------------------------------------------------
  /** @param {import('../../endings/registry.js').Ending} ending */
  function endRun(ending) {
    if (game.mode === 'ended') return;
    game.mode = 'ended';
    if (game.fishing) game.fishing = null;
    const reels = [...run.reels];
    if (ending.reel && !reels.includes(ending.reel)) reels.push(ending.reel);
    const summary = {
      id: ending.id, kind: ending.kind, title: ending.title, text: ending.text,
      day: C.dayOf(run.minutes), clock: C.formatClock(run.minutes).time, seed: run.seed,
      skills: { ...run.skills }, tally: { ...run.tally }, reels,
    };
    clearRun();
    let t = 0;
    const fadeTimer = setInterval(() => { t += 0.05; game.fade = Math.min(1, t); }, 50);
    setTimeout(() => {
      clearInterval(fadeTimer);
      if (ending.reel) go('reel', { id: ending.reel, then: { scene: 'summary', params: { summary } } });
      else go('summary', { summary });
    }, 1200);
  }
  function die() {
    const e = checkEndings('death', { ...snapshot(game), cause: game.lastCause });
    if (e) endRun(e);
  }
  function blizzard() {
    const e = checkEndings('blizzard', snapshot(game));
    if (e) endRun(e);
  }

  // ---- Clock ticks (every 5 game minutes) ----------------------------------------
  /** @param {number} mins */
  function tick(mins) {
    const p = run.player;
    const day = C.dayOf(run.minutes);
    const night = C.isNight(run.minutes);

    for (const s of run.structures) {
      if (s.type === 'campfire' && s.lit) {
        s.fuel = (s.fuel || 0) - mins;
        if (s.fuel <= 0) {
          s.lit = false; s.fuel = 0;
          const { tx, ty } = playerTile(game);
          if (Math.hypot(s.x - tx, s.y - ty) < 12) notify(game, 'Your fire burned out.', '#ffbe3b');
        }
      }
    }
    if (p.torch > 0) {
      p.torch -= mins;
      if (p.torch <= 0) { p.torch = 0; notify(game, 'Your torch sputters out.'); }
    }

    const res = stepSurvival(p, {
      ambient: ambientWarmth(C.seasonOf(day), night, game.weather),
      fire: nearLitFire(game),
      shelter: nearShelter(game),
      torch: p.torch > 0,
      wet: game.swimming || game.wading,
      sleeping: false,
      end: game.attrs.end,
      grt: game.attrs.grt,
    }, mins);
    if (res.cause) {
      game.lastCause = res.cause;
      if (run.flags.nightOwl) run.flags.nightOwl.clean = false;
    }
    if (p.warmth < 20 && !run.flags.coldHint) { run.flags.coldHint = true; notify(game, "You're freezing! Get to a fire or light a torch.", '#ff595e'); }
    if (p.hunger < 20 && !run.flags.hungerHint) { run.flags.hungerHint = true; notify(game, 'Starving. Eat (F): berries, fish...', '#ffbe3b'); }

    // Night Owl milestone: a whole night away from camp without taking damage
    const { tx, ty } = playerTile(game);
    if (night && !wasNight) {
      run.flags.nightOwl = campInfo(game, tx, ty).fire ? null : { clean: true };
      if (day === 1 && !run.flags.duskHint) { run.flags.duskHint = true; notify(game, 'Night falls. A fire keeps you warm and wolves away.', '#8ecae6'); }
    }
    if (night && run.flags.nightOwl && campInfo(game, tx, ty).fire) run.flags.nightOwl.clean = false;
    if (!night && wasNight) {
      if (run.flags.nightOwl && run.flags.nightOwl.clean) unlockReel(game, 'night_owl');
      run.flags.nightOwl = null;
    }
    wasNight = night;

    if (!run.flags.duskWarn && day === 1 && C.hourOf(run.minutes) >= 17) {
      run.flags.duskWarn = true;
      notify(game, 'It will be dark soon. Light the fire pit under the rock overhang.', '#ffbe3b');
    }

    // New day
    if (day !== lastDay) {
      lastDay = day;
      game.weather = C.weatherOf(run.seed, day);
      notify(game, `DAY ${day} \u2014 ${C.SEASON_LABEL[C.seasonOf(day)]}. ${game.weather.toUpperCase()}.`, '#ffbe3b');
      if (day === 3) notify(game, 'Wolves now hunt the outer woods. Camps without walls get raided.', '#ff595e');
      if (day === 6) notify(game, 'Bears are out along rivers, trails and berry patches.', '#ff595e');
      if (day === 10) notify(game, 'First frost. Nights are brutal now.', '#8ecae6');
      if (day === C.FINAL_DAY) notify(game, 'The blizzard arrives at NOON.', '#ff595e');
    }

    // Missed chopper: try again tomorrow
    const f = run.flags;
    if (f.radioRepaired && day === f.pickupDay && C.hourOf(run.minutes) >= 16 && day < C.FINAL_DAY) {
      f.pickupDay = day + 1;
      notify(game, `A chopper circled the summit and left. Next pass: DAY ${f.pickupDay}.`, '#ffbe3b');
    }

    // Hourly autosave
    const hour = Math.floor(run.minutes / 60);
    if (hour !== lastHour) { lastHour = hour; saveGame(game); }

    if (p.health <= 0) { die(); return; }
    if (run.minutes >= C.BLIZZARD_MINUTE) { blizzard(); return; }
    const e = checkEndings('tick', snapshot(game));
    if (e) endRun(e);
  }

  // ---- Frame update --------------------------------------------------------------
  /** @param {number} dt */
  function update(dt) {
    game.time += dt;
    hud.update(dt);
    if (game.fade > 0 && game.mode !== 'ended') game.fade = Math.max(0, game.fade - dt * 0.8);
    if (game.hurtFlash > 0) game.hurtFlash -= dt;
    if (game.actCd > 0) game.actCd -= dt;
    if (game.blockMsgCd > 0) game.blockMsgCd -= dt;

    for (let i = game.floaters.length - 1; i >= 0; i--) {
      game.floaters[i].t += dt;
      if (game.floaters[i].t > 1.4) game.floaters.splice(i, 1);
    }
    for (let i = game.particles.length - 1; i >= 0; i--) {
      const pt = game.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { game.particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }

    if (game.mode !== 'play' && game.mode !== 'fishing') return;

    const t = hud.touch;
    const input = {
      dx: (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + t.dx,
      dy: (keys.down ? 1 : 0) - (keys.up ? 1 : 0) + t.dy,
      sprint: keys.sprint || t.run,
    };
    if (game.mode === 'fishing') {
      updateFishing(game, dt);
      if (Math.hypot(input.dx, input.dy) > 0.3 && game.fishing && game.fishing.phase !== 'done') endFishing(game, 'You reel in your line.');
      input.dx = 0; input.dy = 0;
    }
    updatePlayer(game, input, dt);
    updateWildlife(game, dt);

    if (game.pendingEncounter) {
      const enc = game.pendingEncounter;
      game.pendingEncounter = null;
      game.wildlife = game.wildlife.filter((a) => a.id !== enc.id);
      saveGame(game);
      go('lakeEscape', {
        encounter: {
          night: C.isNight(run.minutes),
          runMul: 1 + (game.attrs.agi - 1) * 0.03 + skill(game, 'sprinting') * 0.015,
          swimMul: 1 + skill(game, 'swimming') * 0.05,
        },
      });
      return;
    }

    const mins = dt * C.GAME_MIN_PER_SEC;
    run.minutes += mins;
    game.minuteAcc += mins;
    while (game.minuteAcc >= 5 && game.mode !== 'ended') {
      game.minuteAcc -= 5;
      tick(5);
    }
    if (run.player.health <= 0 && game.mode !== 'ended') die();

    const it = game.mode === 'play' ? getInteraction(game) : null;
    const bt = game.mode === 'play' ? breakTarget(game) : null;
    hud.setPrompt(
      game.mode === 'fishing' ? (game.fishing && game.fishing.phase === 'reel' ? 'REEL IN NOW!' : 'WAIT FOR THE BITE...') : it ? it.label : '',
      bt ? `BREAK ${STRUCTURES[bt.type].name}` : '',
    );
    game.prompt = it ? facingTile(game) : null;
  }

  function render() {
    renderer.render(game.prompt);
  }

  return {
    update,
    render,
    unmount() { if (game.mode !== 'ended') saveGame(game); },
  };
}

/** @type {import('../../core/scenes.js').SceneDef} */
export default { mode: 'full', create };
