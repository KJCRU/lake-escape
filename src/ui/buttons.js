// @ts-check
import { audio } from '../core/audio.js';

/** @typedef {import('../core/scenes.js').SceneContext['listen']} ListenFn */

/**
 * Reliable tap/click for action buttons: fires once on touch devices
 * (no ghost click 300ms later) and normally on mouse.
 * @param {ListenFn} listen
 * @param {HTMLElement | null} el
 * @param {(e: Event) => void} handler
 */
export function bindTap(listen, el, handler) {
  if (!el) return;
  let touched = false;
  listen(el, 'touchstart', (/** @type {Event} */ e) => {
    touched = true;
    handler(e);
    setTimeout(() => { touched = false; }, 350);
  }, { passive: false });
  listen(el, 'click', (/** @type {Event} */ e) => {
    if (touched) return;
    handler(e);
  });
}

/**
 * Press-and-hold button (touch + mouse) for on-screen controls.
 * @param {ListenFn} listen
 * @param {HTMLElement | null} el
 * @param {() => void} down
 * @param {() => void} up
 */
export function bindHold(listen, el, down, up) {
  if (!el) return;
  const onDown = (/** @type {Event} */ e) => {
    e.preventDefault();
    audio.init();
    el.classList.add('pressed');
    down();
  };
  const onUp = (/** @type {Event} */ e) => {
    e.preventDefault();
    el.classList.remove('pressed');
    up();
  };
  listen(el, 'touchstart', onDown, { passive: false });
  listen(el, 'touchend', onUp, { passive: false });
  listen(el, 'touchcancel', onUp, { passive: false });
  listen(el, 'mousedown', onDown);
  listen(el, 'mouseup', onUp);
  listen(el, 'mouseleave', onUp);
}
