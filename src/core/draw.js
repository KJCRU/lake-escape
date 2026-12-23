// @ts-check
// Internal pixel resolution shared by every scene (crisp 16:9 pixel art).
export const W = 448;
export const H = 252;

/**
 * Returns a pixel-snapped rect helper bound to a 2D context.
 * @param {CanvasRenderingContext2D} g
 */
export function makeRect(g) {
  return function rect(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {string} */ color) {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
}

/** @typedef {ReturnType<typeof makeRect>} RectFn */
