// @ts-check
/**
 * Arrow-key / WASD focus movement between the buttons of a menu card.
 * Enter/Space then activate the focused <button> natively.
 * @param {import('../core/scenes.js').SceneContext['listen']} listen
 * @param {HTMLElement} root
 */
export function bindMenuNav(listen, root) {
  const buttons = () => /** @type {HTMLButtonElement[]} */ (Array.from(root.querySelectorAll('button:not([disabled])')));
  listen(window, 'keydown', (/** @type {KeyboardEvent} */ e) => {
    const dir = { ArrowDown: 1, KeyS: 1, ArrowUp: -1, KeyW: -1 }[e.code];
    if (!dir) return;
    e.preventDefault();
    const list = buttons();
    if (!list.length) return;
    const i = list.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
    const next = i < 0 ? 0 : (i + dir + list.length) % list.length;
    list[next].focus();
  });
  const first = buttons()[0];
  if (first) first.focus({ preventScroll: true });
}
