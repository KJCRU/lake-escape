// @ts-check
// Scrolling mountain-lake scenery (from the Lake Escape mini-game), shared by
// the mini-game and the menu backdrop. `scroll` values are parallax-scaled camX.
import { W, H } from '../core/draw.js';

/** @typedef {import('../core/draw.js').RectFn} RectFn */
/** @typedef {{ x: number, y: number, w: number, h: number, s: number }} Cloud */

/** @returns {Cloud[]} */
export function makeClouds() {
  return [
    { x: 30, y: 24, w: 58, h: 13, s: 5.5 },
    { x: 145, y: 38, w: 72, h: 16, s: 3.8 },
    { x: 265, y: 20, w: 52, h: 12, s: 6.2 },
    { x: 375, y: 34, w: 66, h: 15, s: 4.5 },
    { x: 440, y: 50, w: 56, h: 13, s: 5.0 },
  ];
}

/**
 * @param {Cloud[]} clouds
 * @param {number} dt
 */
export function updateClouds(clouds, dt) {
  for (const c of clouds) {
    c.x -= c.s * dt;
    if (c.x + c.w < -10) c.x = W + 20;
  }
}

/** @param {RectFn} rect */
export function drawSkyBands(rect) {
  const bands = [
    { y: 0, h: 34, c: '#5cc2ff' },
    { y: 34, h: 38, c: '#74d1ff' },
    { y: 72, h: 42, c: '#92ddff' },
    { y: 114, h: 64, c: '#b8ebff' },
  ];
  for (const b of bands) rect(0, b.y, W, b.h, b.c);
  for (const y of [32, 70, 112]) {
    for (let x = 0; x < W; x += 4) {
      rect(x, y, 2, 2, y === 32 ? '#74d1ff' : (y === 70 ? '#92ddff' : '#b8ebff'));
    }
  }
}

/**
 * @param {RectFn} rect
 * @param {Cloud[]} clouds
 */
export function drawClouds(rect, clouds) {
  for (const c of clouds) {
    rect(c.x, c.y + 4, c.w, c.h - 4, '#d9f2ff');
    rect(c.x + 6, c.y, c.w - 12, c.h - 2, '#f2fbff');
    rect(c.x + 14, c.y - 6, c.w - 28, 10, '#ffffff');
    rect(c.x + 2, c.y + c.h - 3, c.w - 4, 3, '#c3e7fa');
  }
}

/**
 * @param {RectFn} rect
 * @param {number} scroll
 * @param {number} baseY
 * @param {string} bodyC
 * @param {string} snowC
 * @param {string} shadeC
 * @param {number} step
 * @param {number} maxH
 */
export function drawMtnLayer(rect, scroll, baseY, bodyC, snowC, shadeC, step, maxH) {
  const start = Math.floor(scroll / step) - 1;
  for (let i = start; i < start + Math.ceil(W / step) + 3; i++) {
    const seed = Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1;
    const px = Math.round(i * step - scroll);
    const h = Math.round(maxH * (0.62 + seed * 0.48));
    const half = Math.round(step * 0.72);
    for (let row = 0; row < h; row += 2) {
      const rw = Math.round((row / h) * half);
      const isSnow = row < h * 0.36;
      rect(px - rw, baseY - h + row, rw, 2, isSnow ? snowC : bodyC);
      rect(px, baseY - h + row, rw, 2, isSnow ? shadeC : '#3c5670');
    }
  }
}

/**
 * @param {RectFn} rect
 * @param {number} scroll
 * @param {number} baseY
 * @param {string} c
 * @param {number} step
 * @param {number} maxH
 */
export function drawPines(rect, scroll, baseY, c, step, maxH) {
  rect(0, baseY - 6, W, 8, c);
  const start = Math.floor(scroll / step) - 1;
  for (let i = start; i < start + Math.ceil(W / step) + 3; i++) {
    const seed = Math.abs(Math.sin(i * 78.233) * 19341.1) % 1;
    const px = Math.round(i * step - scroll);
    const h = Math.round(maxH * (0.65 + seed * 0.55));
    for (let r = 0; r < h; r += 2) {
      const rw = Math.max(1, Math.round((r / h) * 7));
      rect(px - rw, baseY - h + r, rw * 2, 2, c);
    }
  }
}

/**
 * Grassy far shoreline with wildflowers and pebbles.
 * @param {RectFn} rect
 * @param {number} camX
 * @param {number} waterY
 */
export function drawShoreline(rect, camX, waterY) {
  rect(0, waterY - 11, W, 9, '#58b847');
  rect(0, waterY - 11, W, 2, '#7be055');
  rect(0, waterY - 4, W, 4, '#5e432c');
  rect(0, waterY - 2, W, 2, '#422f1e');

  const flowerStart = Math.floor((camX * 0.45) / 14) - 1;
  for (let i = flowerStart; i < flowerStart + Math.ceil(W / 14) + 3; i++) {
    const seed = Math.abs(Math.sin(i * 41.73) * 9182.3) % 1;
    const fx = Math.round(i * 14 - camX * 0.45);
    if (seed > 0.35) {
      const fy = waterY - 10 + (i % 4);
      rect(fx, fy, 2, 2, seed > 0.68 ? '#fff6a1' : '#ffffff');
    }
    if (seed < 0.25) {
      rect(fx, waterY - 5, 7, 4, '#6b655e');
      rect(fx + 1, waterY - 5, 4, 2, '#918980');
    }
  }
}

/**
 * Full sky-to-shoreline backdrop at a given camera position.
 * @param {RectFn} rect
 * @param {Cloud[]} clouds
 * @param {number} camX
 * @param {number} waterY
 */
export function drawLakeBackdrop(rect, clouds, camX, waterY) {
  drawSkyBands(rect);
  drawClouds(rect, clouds);
  drawMtnLayer(rect, camX * 0.06, waterY - 28, '#5f7e9c', '#ffffff', '#b8d7f0', 88, 96);
  drawMtnLayer(rect, camX * 0.14, waterY - 19, '#486682', '#e8f4fc', '#8cb0cc', 74, 70);
  drawPines(rect, camX * 0.24, waterY - 16, '#2d7a4f', 14, 34);
  drawPines(rect, camX * 0.36, waterY - 10, '#1f5e3b', 11, 24);
  drawShoreline(rect, camX, waterY);
}

/**
 * Sparkling lake water drawn over everything below waterY.
 * @param {RectFn} rect
 * @param {number} camX
 * @param {number} time
 * @param {number} waterY
 */
export function drawLakeWater(rect, camX, time, waterY) {
  rect(0, waterY, W, H - waterY, 'rgba(30, 126, 204, 0.82)');
  rect(0, waterY + 26, W, H - (waterY + 26), 'rgba(20, 96, 173, 0.88)');
  rect(0, waterY + 62, W, H - (waterY + 62), 'rgba(13, 71, 138, 0.92)');

  for (let x = 0; x < W; x += 6) {
    const wave = Math.round(Math.sin((x + camX) * 0.08 + time * 5) * 1.4);
    rect(x, waterY + wave, 6, 2, '#d6f5ff');
    if ((x + Math.floor(time * 28)) % 24 < 6) {
      rect(x, waterY + wave + 2, 4, 2, '#7ad7ff');
    }
  }

  for (let i = 0; i < 42; i++) {
    const rx = ((i * 29 - camX * 0.75 + time * (6 + (i % 4) * 2)) % (W + 24) + W + 24) % (W + 24) - 12;
    const ry = waterY + 8 + ((i * 19) % (H - waterY - 14));
    const twinkle = Math.sin(time * 4 + i * 1.7) > 0.3;
    if (twinkle) {
      rect(rx, ry, i % 3 === 0 ? 4 : 2, 2, i % 2 === 0 ? '#ffffff' : '#8ce4ff');
    } else {
      rect(rx, ry, 6 + (i % 3) * 3, 2, 'rgba(155, 229, 255, 0.35)');
    }
  }
}
