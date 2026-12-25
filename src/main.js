// @ts-check
import { audio } from './core/audio.js';
import { startLoop } from './core/loop.js';
import { createSceneManager } from './core/scenes.js';
import { createSave } from './state/save.js';
import { mountSuggestions } from './ui/suggest.js';
import menu from './scenes/menu.js';
import album from './scenes/album.js';
import intro from './scenes/cutscenes/crashCove.js';
import lakeEscape from './scenes/minigames/lakeEscape.js';
import overworld from './scenes/overworld/index.js';
import reel from './scenes/reel.js';
import summary from './scenes/summary.js';

const registry = { menu, album, intro, lakeEscape, overworld, reel, summary };

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { alpha: false }));
const ui = /** @type {HTMLElement} */ (document.getElementById('scene-ui'));
const below = /** @type {HTMLElement} */ (document.getElementById('below-stage'));
const scanlines = /** @type {HTMLElement} */ (document.getElementById('scanlines'));

const save = createSave();

// Persisted settings
audio.setMuted(save.settings.muted);
audio.onMuteChange((m) => save.setSetting('muted', m));
/** @param {boolean} on */
function setCrt(on) {
  save.setSetting('crt', on);
  scanlines.classList.toggle('off', !on);
}
setCrt(save.settings.crt);

// Canvas text (title cards) needs the pixel font loaded before first draw.
try {
  await document.fonts.load('10px "Press Start 2P"');
} catch (_) {}

const scenes = createSceneManager({ registry, base: { canvas, g, ui, below, save, setCrt } });

// ?scene=lakeEscape jumps straight into a scene (handy for testing on a phone).
const requested = new URLSearchParams(location.search).get('scene');
scenes.go(requested && requested in registry ? requested : 'menu');

// IDEA button: floats over every scene and opens a pre-filled GitHub issue.
mountSuggestions(/** @type {HTMLElement} */ (document.getElementById('stage')), () => scenes.name);

startLoop((dt) => {
  if (document.body.dataset.scene !== scenes.name) document.body.dataset.scene = scenes.name;
  scenes.update(dt);
  scenes.render();
});

// Offline / home-screen install. Skipped on localhost so dev edits are never cached.
const isLocal = ['localhost', '127.0.0.1', ''].includes(location.hostname);
if ('serviceWorker' in navigator && !isLocal) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
