// @ts-check
import { audio } from '../core/audio.js';
import { getReel } from '../state/reels.js';

/** @type {ReturnType<typeof setTimeout> | null} */
let timer = null;

/**
 * Unlock a reel and, if it's new, pop the corner "★ REEL SAVED" badge + chime.
 * @param {import('../state/save.js').Save} save
 * @param {string} id
 * @returns {boolean} true if newly unlocked
 */
export function announceReel(save, id) {
  if (!save.unlockReel(id)) return false;
  const el = document.getElementById('reel-toast');
  if (!el) return true;
  const reel = getReel(id);
  const kicker = el.querySelector('.reel-kicker');
  const title = el.querySelector('.reel-title');
  if (kicker) kicker.textContent = `\u2605 REEL SAVED: #${String(reel ? reel.no : 0).padStart(2, '0')}`;
  if (title) title.textContent = `\u201C${reel ? reel.title : id}\u201D`;
  el.classList.add('show');
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => el.classList.remove('show'), 3600);
  audio.reelChime();
  return true;
}

export function hideReelToast() {
  const el = document.getElementById('reel-toast');
  if (el) el.classList.remove('show');
  if (timer) clearTimeout(timer);
  timer = null;
}
