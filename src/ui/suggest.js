// @ts-check
// Suggestion box: a small IDEA button that floats over every scene. It opens a
// popover that does NOT pause the game; sending opens a pre-filled GitHub issue
// in a new tab (the player needs a free GitHub account to submit it there).
// No token lives in this static site, so nothing is posted without the player.
import { loadRun } from '../state/run.js';
import * as C from '../sim/clock.js';

const REPO = 'KJCRU/lake-escape';
const KINDS = ['Idea', 'Bug', 'Balance', 'Other'];
const MAX = 1500;

/**
 * @param {HTMLElement} host   element to mount into (the stage)
 * @param {() => string} sceneName
 */
export function mountSuggestions(host, sceneName) {
  const wrap = document.createElement('div');
  wrap.id = 'suggest';
  wrap.innerHTML = /* html */ `
    <button type="button" class="icon-btn" id="suggest-btn" title="Send a suggestion">IDEA</button>
    <form id="suggest-box" class="pixel-box" hidden>
      <div class="sg-head"><span>SUGGESTION BOX</span><button type="button" class="sg-x" aria-label="Close">&times;</button></div>
      <div class="sg-kinds">${KINDS.map((k, i) => `<label><input type="radio" name="sg-kind" value="${k}"${i ? '' : ' checked'}><span>${k.toUpperCase()}</span></label>`).join('')}</div>
      <textarea id="sg-text" maxlength="${MAX}" rows="4" placeholder="What would make the game better? (The game keeps running.)"></textarea>
      <button type="submit" class="btn-pixel small" id="sg-send">SEND VIA GITHUB &#9654;</button>
      <div class="sg-note">Opens a GitHub issue in a new tab to submit (free account).</div>
    </form>`;
  host.appendChild(wrap);

  const btn = /** @type {HTMLButtonElement} */ (wrap.querySelector('#suggest-btn'));
  const box = /** @type {HTMLFormElement} */ (wrap.querySelector('#suggest-box'));
  const text = /** @type {HTMLTextAreaElement} */ (wrap.querySelector('#sg-text'));
  const note = /** @type {HTMLElement} */ (wrap.querySelector('.sg-note'));
  const NOTE = note.textContent;

  const open = (/** @type {boolean} */ on) => {
    box.hidden = !on;
    btn.classList.toggle('on', on);
    if (on) { note.textContent = NOTE; setTimeout(() => text.focus(), 0); } else text.blur();
  };

  // Keys typed here must never reach the game (WASD, E, Esc...), and taps must not
  // fall through to the canvas or touch controls.
  for (const type of ['keydown', 'keyup', 'keypress']) {
    wrap.addEventListener(type, (e) => {
      e.stopPropagation();
      if (type === 'keydown' && /** @type {KeyboardEvent} */ (e).code === 'Escape') open(false);
    });
  }
  for (const type of ['pointerdown', 'touchstart', 'mousedown', 'click']) {
    wrap.addEventListener(type, (e) => e.stopPropagation());
  }
  btn.addEventListener('click', (e) => { e.preventDefault(); open(box.hidden); btn.blur(); });
  /** @type {HTMLElement} */ (wrap.querySelector('.sg-x')).addEventListener('click', () => open(false));

  box.addEventListener('submit', (e) => {
    e.preventDefault();
    const msg = text.value.trim();
    if (!msg) { note.textContent = 'Type something first!'; text.focus(); return; }
    const kind = /** @type {HTMLInputElement} */ (box.querySelector('input[name="sg-kind"]:checked')).value;
    window.open(issueUrl(kind, msg, contextLine(sceneName())), '_blank', 'noopener');
    text.value = '';
    note.textContent = 'Thanks! Finish submitting in the GitHub tab.';
    setTimeout(() => open(false), 2500);
  });
}

/** @param {string} scene */
function contextLine(scene) {
  const parts = [`Scene: ${scene || '?'}`];
  const run = loadRun();
  if (run) parts.push(`Run: Day ${C.dayOf(run.minutes)} ${C.formatClock(run.minutes).time}, seed ${run.seed}`);
  parts.push(`Screen: ${innerWidth}x${innerHeight}${matchMedia('(pointer: coarse)').matches ? ' (touch)' : ''}`);
  parts.push(`Browser: ${navigator.userAgent}`);
  return parts.join('\n');
}

/** @param {string} kind @param {string} msg @param {string} context */
export function issueUrl(kind, msg, context) {
  const first = msg.split('\n')[0];
  const title = `[${kind}] ${first.length > 60 ? first.slice(0, 57) + '...' : first}`;
  const q = new URLSearchParams({ template: 'suggestion.yml', title, details: msg, context });
  return `https://github.com/${REPO}/issues/new?${q}`;
}
