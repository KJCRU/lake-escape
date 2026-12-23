// @ts-check
// Short, nearly silent pixel cutscenes for every reel except the intro (design §6).
// Each vignette = { duration, draw(k, t) } using a shared drawing kit.
import { W, H } from '../../core/draw.js';
import { hash2 } from '../../world/rng.js';

/** @typedef {ReturnType<typeof makeKit>} Kit */

/**
 * @param {CanvasRenderingContext2D} g
 * @param {(x: number, y: number, w: number, h: number, c: string) => void} rect
 */
export function makeKit(g, rect) {
  const SKY = {
    day: ['#5cc2ff', '#74d1ff', '#92ddff', '#b8ebff'],
    dawn: ['#5e8fd6', '#8fb6ea', '#f2c49b', '#ffdcaa'],
    dusk: ['#3a2f6b', '#7a3f78', '#e0705a', '#ffb36b'],
    night: ['#070b24', '#0e1538', '#16204a', '#1e2b5c'],
    storm: ['#56636f', '#677480', '#7a8691', '#8e99a3'],
    snow: ['#9fb4c8', '#b4c6d6', '#c8d6e2', '#dde6ee'],
  };
  const k = {
    g,
    rect,
    /** @param {keyof typeof SKY} mode */
    sky(mode, alpha = 1) {
      const c = SKY[mode];
      g.globalAlpha = alpha;
      rect(0, 0, W, 40, c[0]); rect(0, 40, W, 42, c[1]); rect(0, 82, W, 48, c[2]); rect(0, 130, W, H - 130, c[3]);
      for (const y of [38, 80, 128]) for (let x = 0; x < W; x += 4) rect(x, y, 2, 2, c[y === 38 ? 1 : y === 80 ? 2 : 3]);
      g.globalAlpha = 1;
    },
    /** @param {number} t */
    stars(t) {
      for (let i = 0; i < 40; i++) {
        const x = Math.floor(hash2(3, i, 0) * W);
        const y = Math.floor(hash2(3, i, 1) * 120);
        if (Math.sin(t * 3 + i) > -0.3) rect(x, y, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1, '#ffffff');
      }
    },
    moon(/** @type {number} */ x, /** @type {number} */ y) {
      rect(x - 6, y - 8, 12, 16, '#f2f0d8'); rect(x - 8, y - 6, 16, 12, '#f2f0d8'); rect(x - 2, y - 4, 3, 3, '#d8d5b8'); rect(x + 3, y + 2, 2, 2, '#d8d5b8');
    },
    /** @param {number} baseY @param {string} body @param {string} snow @param {string} shade @param {number} step @param {number} maxH @param {number} seed */
    mountains(baseY, body, snow, shade, step, maxH, seed) {
      for (let i = -1; i < Math.ceil(W / step) + 2; i++) {
        const h = Math.round(maxH * (0.6 + hash2(seed, i, 0) * 0.45));
        const px = i * step + 18;
        const half = Math.round(step * 0.72);
        for (let row = 0; row < h; row += 2) {
          const rw = Math.round((row / h) * half);
          const isSnow = row < h * 0.36;
          rect(px - rw, baseY - h + row, rw, 2, isSnow ? snow : body);
          rect(px, baseY - h + row, rw, 2, isSnow ? shade : '#3c5670');
        }
      }
    },
    /** @param {number} baseY @param {string} c @param {number} step @param {number} maxH @param {number} seed */
    pines(baseY, c, step, maxH, seed) {
      rect(0, baseY - 5, W, 7, c);
      for (let i = -1; i < Math.ceil(W / step) + 2; i++) {
        const h = Math.round(maxH * (0.6 + hash2(seed, i, 1) * 0.55));
        const px = i * step + 4;
        for (let r = 0; r < h; r += 2) {
          const rw = Math.max(1, Math.round((r / h) * 6));
          rect(px - rw, baseY - h + r, rw * 2, 2, c);
        }
      }
    },
    ground(/** @type {number} */ y, /** @type {string} */ c, /** @type {string} */ top) {
      rect(0, y, W, H - y, c); rect(0, y, W, 3, top);
    },
    lake(/** @type {number} */ y, /** @type {number} */ t, x0 = 0, x1 = W) {
      rect(x0, y, x1 - x0, H - y, '#1e7ecc'); rect(x0, y + 26, x1 - x0, H - y - 26, '#1460ad'); rect(x0, y + 56, x1 - x0, H - y - 56, '#0d478a');
      for (let x = x0; x < x1; x += 6) rect(x, y + Math.round(Math.sin(x * 0.08 + t * 5) * 1.4), 6, 2, '#d6f5ff');
      for (let i = 0; i < 24; i++) {
        const rx = x0 + ((i * 37 + Math.floor(t * (5 + (i % 3)))) % Math.max(1, x1 - x0 - 6));
        if (Math.sin(t * 4 + i) > 0.3) rect(rx, y + 10 + ((i * 19) % (H - y - 14)), 2, 2, '#8ce4ff');
      }
    },

    /**
     * Side-view survivor at 2x. pose: stand | walk | swim | lie | sit | wave | kneel | arms | eat | sway
     * @param {number} x feet x @param {number} y feet y @param {string} pose @param {number} t
     */
    runner(x, y, pose, t, flip = false, s = 2) {
      const f = Math.floor(t * 8) % 2;
      g.save();
      g.translate(Math.round(x), Math.round(y));
      if (flip) g.scale(-1, 1);
      g.scale(s, s);
      if (pose === 'swim') {
        const kick = f;
        rect(-10, -4 + kick, 6, 2, '#2b4c7e'); rect(-9, -2 - kick, 5, 2, '#1e3557'); rect(-4, -5, 11, 4, '#e63946');
        rect(-2, -7, 5, 2, '#d97706');
        if (f) { rect(5, -7, 6, 2, '#f97316'); rect(10, -7, 2, 2, '#fbd3a9'); } else { rect(4, -3, 6, 2, '#f97316'); rect(9, -2, 2, 2, '#fbd3a9'); }
        rect(6, -9, 4, 4, '#fbd3a9'); rect(5, -11, 5, 2, '#ffbe3b'); rect(9, -8, 1, 1, '#111');
        g.restore();
        return;
      }
      if (pose === 'lie') {
        rect(-9, -3, 6, 3, '#2b4c7e'); rect(-3, -4, 8, 4, '#e63946'); rect(5, -4, 4, 4, '#fbd3a9'); rect(5, -5, 4, 1, '#ffbe3b'); rect(7, -3, 1, 1, '#111');
        g.restore();
        return;
      }
      if (pose === 'sway') g.rotate(Math.sin(t * 6) * 0.18);
      const sit = pose === 'sit' || pose === 'kneel';
      const by = sit ? 5 : 0;
      if (pose === 'sit') { rect(-1, -3, 6, 2, '#2b4c7e'); rect(4, -3, 2, 3, '#1e3557'); }
      else if (pose === 'kneel') { rect(-1, -4, 2, 4, '#2b4c7e'); rect(1, -2, 5, 2, '#1e3557'); }
      else if (pose === 'walk') { rect(f ? -1 : 1, -6, 2, 6, '#2b4c7e'); rect(f ? 2 : 0, -6, 2, 6, '#1e3557'); }
      else { rect(0, -6, 2, 6, '#2b4c7e'); rect(3, -6, 2, 6, '#1e3557'); }
      rect(-2, -12 + by, 2, 5, '#d97706');
      rect(0, -12 + by, 5, 6, '#e63946');
      if (pose === 'wave' || pose === 'arms') {
        const up = pose === 'arms' || f;
        rect(4, up ? -18 + by : -15 + by, 2, up ? 6 : 4, '#f97316');
        if (pose === 'arms') rect(-2, -18 + by, 2, 6, '#f97316');
      } else if (pose === 'eat') {
        rect(3, -11 + by, 2, 3, '#f97316'); rect(4, -14 + by, 2, 3, '#f97316'); rect(5, -14 + by, 2, 2, '#e63946');
      } else {
        rect(1 + (pose === 'walk' ? f : 0), -11 + by, 2, 4, '#f97316');
      }
      rect(0, -16 + by, 5, 4, '#fbd3a9'); rect(-1, -17 + by, 6, 2, '#ffbe3b'); rect(3, -14 + by, 1, 1, '#111');
      g.restore();
    },

    /** pose: walk | swim | skid | flee  @param {number} x @param {number} y @param {string} pose @param {number} t */
    bear(x, y, pose, t, flip = false, s = 2) {
      const f = Math.floor(t * 9) % 2;
      g.save();
      g.translate(Math.round(x), Math.round(y));
      if (flip) g.scale(-1, 1);
      g.scale(s, s);
      if (pose === 'swim') {
        rect(-14, -8, 20, 8, '#5c3822'); rect(4, -11, 10, 9, '#5c3822'); rect(5, -13, 3, 2, '#5c3822'); rect(11, -8, 4, 3, '#a47551'); rect(14, -8, 1, 1, '#111'); rect(9, -10, 2, 2, '#fff');
        rect(-16, -1, 34, 1, 'rgba(214,245,255,0.9)');
      } else {
        const lean = pose === 'skid' ? -2 : 0;
        rect(-12, -14 + lean, 18, 10, '#5c3822'); rect(-6, -16 + lean, 10, 4, '#4a2c1a');
        rect(5, -15 + lean, 9, 9, '#5c3822'); rect(6, -17 + lean, 3, 2, '#5c3822'); rect(11, -11 + lean, 4, 3, '#a47551'); rect(14, -11 + lean, 1, 1, '#111');
        rect(9, -13 + lean, 2, 2, '#fff');
        if (pose === 'skid') { rect(-11, -4, 4, 4, '#3b2416'); rect(1, -4, 6, 4, '#3b2416'); }
        else { rect(-11 + f * 2, -4, 4, 4, '#3b2416'); rect(1 - f * 2, -4, 4, 4, '#3b2416'); }
        if (pose !== 'flee') { rect(11, -7 + lean, 4, 2, '#7f1d1d'); }
      }
      g.restore();
    },

    raccoon(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ t, flip = false, carry = '', s = 2) {
      const f = Math.floor(t * 10) % 2;
      g.save();
      g.translate(Math.round(x), Math.round(y));
      if (flip) g.scale(-1, 1);
      g.scale(s, s);
      rect(-6, -7, 10, 5, '#7b8088'); rect(-10, -8, 4, 2, '#5a5e66'); rect(-11, -7, 2, 2, '#2b2e33'); rect(-8, -8, 1, 2, '#2b2e33');
      rect(3, -9, 5, 5, '#8a8f98'); rect(4, -7, 4, 1, '#1f2126'); rect(7, -6, 2, 1, '#111');
      rect(-4 + f, -2, 2, 2, '#4a4e55'); rect(1 - f, -2, 2, 2, '#4a4e55');
      if (carry) rect(7, -6, 4, 3, carry);
      g.restore();
    },

    fire(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ t, sc = 1) {
      const fl = Math.floor(t * 12) % 3;
      rect(x - 10 * sc, y - 3, 20 * sc, 4, '#4e5d69');
      rect(x - 7 * sc, y - 5, 14 * sc, 3, '#5c361a');
      rect(x - 6 * sc, y - 5 - (14 + fl) * sc, 12 * sc, (14 + fl) * sc, '#ff6b1a');
      rect(x - 3 * sc, y - 5 - (18 + (fl === 1 ? 2 : 0)) * sc, 6 * sc, 8 * sc, '#ff9f1c');
      rect(x - 2 * sc, y - 5 - 8 * sc, 5 * sc, 6 * sc, '#ffd166');
    },
    glow(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {number} */ a) {
      const gr = g.createRadialGradient(x, y, 2, x, y, r);
      gr.addColorStop(0, `rgba(255,150,60,${a})`);
      gr.addColorStop(1, 'rgba(255,150,60,0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    },
    tent(/** @type {number} */ x, /** @type {number} */ y) {
      for (let r = 0; r < 28; r += 2) { const hw = Math.round(r * 0.9); rect(x - hw, y - 28 + r, hw * 2, 2, r % 4 ? '#c92a35' : '#e63946'); }
      rect(x - 5, y - 14, 10, 14, '#1f2937');
    },
    walls(/** @type {number} */ x0, /** @type {number} */ x1, /** @type {number} */ y) {
      for (let x = x0; x < x1; x += 8) { rect(x, y - 30, 6, 30, '#8f5a30'); rect(x, y - 30, 2, 30, '#b07a45'); rect(x + 2, y - 34, 2, 4, '#6e4222'); }
      rect(x0, y - 22, x1 - x0, 2, '#5c361a'); rect(x0, y - 10, x1 - x0, 2, '#5c361a');
    },
    cache(/** @type {number} */ x, /** @type {number} */ y) {
      rect(x - 10, y - 18, 4, 18, '#5c361a'); rect(x + 6, y - 18, 4, 18, '#5c361a');
      rect(x - 14, y - 34, 28, 16, '#8f5a30'); rect(x - 14, y - 34, 28, 3, '#b07a45'); rect(x - 16, y - 37, 32, 4, '#5a6873');
    },
    /** @param {number} t @param {number} n @param {number} wind */
    snow(t, n, wind = 0.5) {
      for (let i = 0; i < n; i++) {
        const sp = 18 + (i % 7) * 6;
        const x = ((hash2(9, i, 0) * W * 1.5 - t * wind * sp * 2) % (W + 40) + W + 40) % (W + 40) - 20;
        const y = (hash2(9, i, 1) * H + t * sp) % H;
        rect(x, y, i % 4 ? 2 : 3, i % 4 ? 2 : 3, '#ffffff');
      }
    },
    /** @param {number} t @param {number} n */
    rain(t, n) {
      for (let i = 0; i < n; i++) {
        const x = ((hash2(7, i, 0) * W * 1.3 - t * 60) % (W + 30) + W + 30) % (W + 30);
        const y = (hash2(7, i, 1) * H + t * 260) % H;
        rect(x, y, 1, 6, 'rgba(168,216,255,0.7)');
      }
    },
    heli(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ t) {
      x = Math.round(x); y = Math.round(y);
      rect(x - 22, y - 8, 36, 16, '#e63946'); rect(x - 22, y - 8, 36, 4, '#ff6b6b'); rect(x + 6, y - 6, 10, 8, '#7dd3fc');
      rect(x - 48, y - 4, 28, 5, '#c92a35'); rect(x - 52, y - 12, 5, 12, '#c92a35');
      rect(x - 20, y + 10, 30, 2, '#334155'); rect(x - 16, y + 8, 2, 3, '#334155'); rect(x + 4, y + 8, 2, 3, '#334155');
      rect(x - 3, y - 12, 4, 4, '#334155');
      const bw = Math.floor(t * 30) % 2 ? 64 : 40;
      rect(x - 1 - bw / 2, y - 14, bw, 2, 'rgba(220,230,240,0.9)');
      if (Math.floor(t * 30) % 2) rect(x - 55, y - 14, 6, 6, 'rgba(220,230,240,0.8)');
    },
    beacon(/** @type {number} */ x, /** @type {number} */ y, /** @type {boolean} */ on) {
      rect(x - 8, y - 8, 16, 8, '#5a6873'); rect(x - 2, y - 60, 4, 54, '#8a97a3'); rect(x - 6, y - 68, 12, 9, '#3c4650'); rect(x - 4, y - 66, 8, 5, on ? '#ff595e' : '#6b1d1d');
    },
    bush(/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ berry) {
      rect(x - 16, y - 18, 32, 18, '#2d7a4f'); rect(x - 11, y - 24, 22, 8, '#3ea368');
      for (const [bx, byy] of [[-10, -12], [4, -16], [9, -8], [-3, -6], [0, -19]]) rect(x + bx, y + byy, 4, 4, berry);
    },
    log(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w) {
      rect(x, y, w, 10, '#5c361a'); rect(x + 1, y + 1, w - 2, 3, '#9c6234'); rect(x, y + 1, 4, 8, '#d4a373');
    },
    dock(/** @type {number} */ x, /** @type {number} */ y) {
      rect(x, y, W - x, 6, '#8b5a2b'); rect(x, y, W - x, 2, '#c28a52');
      for (let px = x + 4; px < W; px += 14) rect(px, y + 6, 5, 30, '#5c3a1d');
    },
    owl(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ t) {
      rect(x - 6, y - 14, 12, 14, '#7a5a3a'); rect(x - 5, y - 18, 10, 6, '#8f6a45'); rect(x - 5, y - 20, 2, 3, '#7a5a3a'); rect(x + 3, y - 20, 2, 3, '#7a5a3a');
      const blink = Math.floor(t * 1.3) % 4 === 0;
      rect(x - 4, y - 16, 3, blink ? 1 : 3, '#ffd166'); rect(x + 1, y - 16, 3, blink ? 1 : 3, '#ffd166');
      rect(x - 1, y - 13, 2, 2, '#e09f3e'); rect(x - 3, y - 9, 6, 6, '#a88a64');
    },
    /** Title card that drops in at `t0`. */
    title(/** @type {string} */ text, /** @type {string} */ sub, /** @type {number} */ t, /** @type {number} */ t0) {
      if (t < t0) return;
      const p = Math.min(1, (t - t0) / 0.7);
      const y = Math.round(54 - (1 - p) * 20);
      g.save();
      g.globalAlpha = p;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '20px "Press Start 2P", monospace';
      g.fillStyle = '#3b1d00';
      g.fillText(text, W / 2 + 2, y + 2);
      g.fillStyle = '#ffbe3b';
      g.fillText(text, W / 2, y);
      if (sub && t > t0 + 0.5) {
        g.font = '8px "Press Start 2P", monospace';
        g.fillStyle = '#0c1f33';
        g.fillText(sub, W / 2 + 1, y + 23);
        g.fillStyle = '#ffffff';
        g.fillText(sub, W / 2, y + 22);
      }
      g.restore();
    },
    fade(/** @type {number} */ a, color = '0,0,0') {
      if (a > 0) rect(0, 0, W, H, `rgba(${color},${Math.min(1, a).toFixed(3)})`);
    },
  };
  return k;
}

const clamp01 = (/** @type {number} */ v) => Math.max(0, Math.min(1, v));
const lerp = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ p) => a + (b - a) * clamp01(p);

/** @type {Record<string, { duration: number, draw: (k: Kit, t: number) => void }>} */
export const VIGNETTES = {
  the_bunker: {
    duration: 7.5,
    draw(k, t) {
      const dawn = clamp01((t - 4.2) / 1.5);
      k.sky('night'); k.sky('dawn', dawn);
      if (dawn < 1) k.stars(t);
      k.mountains(170, '#5f7e9c', '#ffffff', '#b8d7f0', 80, 90, 1);
      k.ground(178, '#dfe9f2', '#ffffff');
      k.glow(226, 170, 90, 0.35 * (1 - dawn * 0.6));
      k.walls(110, 340, 182);
      k.tent(280, 182);
      k.fire(226, 182, t, 1);
      k.runner(200, 182, 'sit', t);
      k.snow(t, Math.round(lerp(180, 20, dawn)), lerp(3.5, 0.3, dawn));
      k.title('THE BUNKER', 'THE STORM BROKE. THE WALLS HELD.', t, 5.2);
    },
  },
  the_signal: {
    duration: 8,
    draw(k, t) {
      k.sky('day');
      k.mountains(200, '#7d93a8', '#ffffff', '#c8dcec', 90, 70, 4);
      k.ground(196, '#eef5fb', '#ffffff');
      for (let i = 0; i < 6; i++) k.rect(60 + i * 60, 196 - (i % 2) * 4, 30, 4, '#dbe8f2');
      k.beacon(170, 196, Math.floor(t * 3) % 2 === 0);
      const hx = lerp(560, 260, t / 3.6);
      const hy = lerp(40, 92, (t - 2) / 2);
      const lift = clamp01((t - 4.8) / 1.6);
      if (t > 4.2) k.rect(hx - 4, hy + 10, 2, lerp(0, 196 - hy - 40, (t - 4.2) / 0.6) * (1 - lift * 0.9), '#e6be8a');
      k.runner(lerp(230, hx - 4, lift), lerp(196, hy + 46, lift), t < 4.8 ? 'wave' : 'arms', t);
      k.heli(t > 6.4 ? hx + (t - 6.4) * 120 : hx, t > 6.4 ? hy - (t - 6.4) * 30 : hy, t);
      k.snow(t, 25, 0.8);
      k.title('THE SIGNAL', 'SOMEONE WAS LISTENING.', t, 6);
    },
  },
  the_hike_out: {
    duration: 7.5,
    draw(k, t) {
      k.sky('dawn');
      k.rect(360, 120 - t * 4, 30, 30, '#ffe2a8'); k.rect(356, 124 - t * 4, 38, 22, '#ffe2a8');
      k.mountains(160, '#6e7fa0', '#f4f4ff', '#c7cde8', 70, 60, 7);
      k.rect(0, 160, 448, 92, '#4b6a5a');
      for (let i = 0; i < 9; i++) k.rect(250 + i * 18, 196 + (i % 3) * 6, 2, 2, Math.sin(t * 4 + i) > 0 ? '#ffd166' : '#ffb03a');
      k.rect(230, 210, 218, 2, '#8a7a6a');
      for (let x = 0; x < 300; x += 2) k.rect(x, 168 + Math.round(Math.abs(Math.sin(x * 0.02)) * 10 + x * 0.02), 2, 90, '#eef5fb');
      const rx = lerp(30, 270, t / 5.5);
      k.runner(rx, 168 + Math.abs(Math.sin(rx * 0.02)) * 10 + rx * 0.02, 'walk', t);
      k.snow(t, 20, 0.4);
      k.title('THE HIKE OUT', 'DOWN THE FAR SIDE, TOWARD THE ROAD.', t, 5.6);
    },
  },
  caught_in_the_wake: {
    duration: 6.5,
    draw(k, t) {
      const hit = t > 3.4;
      const sh = hit && t < 3.9 ? Math.round((Math.random() - 0.5) * 6) : 0;
      k.g.save();
      k.g.translate(sh, sh);
      k.sky('day');
      k.mountains(160, '#5f7e9c', '#ffffff', '#b8d7f0', 80, 80, 2);
      k.pines(166, '#2d7a4f', 12, 30, 3);
      k.lake(170, t);
      const px = lerp(230, 260, t / 3.4);
      const bx = lerp(40, 236, Math.pow(clamp01(t / 3.4), 1.4));
      if (!hit) k.runner(px, 176, 'swim', t);
      k.bear(hit ? 250 : bx, 178, 'swim', t);
      if (hit) for (let i = 0; i < 22; i++) k.rect(250 + Math.sin(i * 7) * (t - 3.4) * 40, 170 - Math.abs(Math.cos(i * 3)) * (t - 3.4) * 50 + (t - 3.4) ** 2 * 80, 3, 3, i % 2 ? '#ffffff' : '#7dd3fc');
      k.g.restore();
      k.fade((t - 4) / 1.2, '10,30,60');
      k.title('CAUGHT IN THE WAKE', 'BEARS SWIM FASTER THAN YOU.', t, 4.8);
    },
  },
  out_in_the_cold: {
    duration: 7,
    draw(k, t) {
      k.sky('night');
      k.stars(t);
      k.mountains(160, '#3c4f66', '#c8d6e2', '#8fa3b8', 80, 80, 5);
      k.ground(176 - t * 2, '#cfdbe6', '#f2f7fb');
      k.rect(218, 168, 20, 6, '#3a3a3a');
      for (let i = 0; i < 5; i++) k.rect(224 + Math.sin(t * 2 + i) * 4, 160 - ((t * 14 + i * 9) % 40), 3, 3, 'rgba(160,170,180,0.6)');
      const shiver = Math.floor(t * 20) % 2;
      k.runner(198 + shiver, 176 - t * 2, 'sit', t);
      k.snow(t, 90, 1.5);
      k.fade((t - 3.6) / 2, '220,235,250');
      k.title('OUT IN THE COLD', 'THE FIRE WENT OUT FIRST.', t, 5);
    },
  },
  bad_berry: {
    duration: 6.5,
    draw(k, t) {
      k.sky('day');
      k.mountains(160, '#5f7e9c', '#ffffff', '#b8d7f0', 80, 80, 6);
      k.pines(168, '#2d7a4f', 12, 30, 8);
      k.ground(176, '#58b847', '#7be055');
      k.bush(190, 190, '#e63946');
      const pose = t < 1.8 ? 'eat' : t < 3.4 ? 'sway' : 'lie';
      k.runner(240, 190, pose, t);
      if (t > 1.8) {
        const a = clamp01((t - 1.8) / 2.5) * 0.35;
        for (let i = 0; i < 6; i++) {
          k.g.globalAlpha = a;
          k.rect(0, ((i * 50 + t * 40) % 260) - 10, 448, 10, i % 2 ? '#7a3fa0' : '#3fa05a');
        }
        k.g.globalAlpha = 1;
      }
      k.title('BAD BERRY', 'NOT EVERYTHING RED IS SAFE.', t, 4.4);
    },
  },
  raccoon_tax: {
    duration: 7,
    draw(k, t) {
      k.sky('night');
      k.stars(t);
      k.moon(380, 40);
      k.mountains(160, '#2c3d55', '#9fb4c8', '#6f86a0', 80, 80, 9);
      k.ground(176, '#2f5a3a', '#3f7a4c');
      k.tent(150, 186);
      for (let i = 0; i < 3; i++) {
        const z = (t * 0.8 + i * 0.33) % 1;
        k.g.font = '8px "Press Start 2P", monospace';
        k.g.fillStyle = `rgba(255,255,255,${(1 - z).toFixed(2)})`;
        k.g.fillText('Z', 160 + z * 20, 150 - z * 30);
      }
      k.cache(300, 190);
      const loot = ['#e09f3e', '#e63946', '#9cc9e0'];
      for (let i = 0; i < 3; i++) {
        const tt = t - i * 1.1;
        if (tt < 0) continue;
        const x = tt < 1 ? lerp(470, 300, tt) : lerp(300, -40, (tt - 1.4) / 3);
        k.raccoon(x, 192 + i * 4, t, tt >= 1.4, tt >= 1.2 ? loot[i] : '');
      }
      k.title('RACCOON TAX', 'THEY ALWAYS COLLECT.', t, 5.2);
    },
  },
  dry_run: {
    duration: 7,
    draw(k, t) {
      k.sky('day');
      k.mountains(160, '#5f7e9c', '#ffffff', '#b8d7f0', 80, 80, 10);
      k.pines(166, '#2d7a4f', 12, 30, 11);
      k.lake(172, t);
      const logs = [20, 96, 168, 240, 312];
      for (const x of logs) k.log(x, 168, 54);
      k.dock(370, 164);
      const hops = [47, 123, 195, 267, 339, 400];
      const seg = Math.min(hops.length - 2, Math.floor(t / 0.8));
      const p = clamp01((t - seg * 0.8) / 0.8);
      const done = t > (hops.length - 1) * 0.8;
      const x = done ? 400 : lerp(hops[seg], hops[seg + 1], p);
      const y = done ? 164 : 168 - Math.sin(p * Math.PI) * 40;
      k.runner(x, y, done ? 'arms' : 'walk', t);
      k.bear(44, 168, t > 1.5 ? 'flee' : 'walk', t, t > 2.5);
      k.title('DRY RUN', 'NOT A DROP.', t, 5);
    },
  },
  trophy_trout: {
    duration: 7,
    draw(k, t) {
      k.sky('day');
      k.mountains(150, '#5f7e9c', '#ffffff', '#b8d7f0', 80, 80, 12);
      k.lake(170, t, 0, 320);
      k.ground(166, '#58b847', '#7be055');
      k.rect(0, 170, 320, 82, '#1e7ecc');
      k.lake(170, t, 0, 320);
      k.rect(320, 166, 128, 86, '#5e432c'); k.rect(316, 162, 132, 6, '#58b847');
      const struggle = t > 1.4 && t < 3.2 ? Math.round(Math.sin(t * 30) * 2) : 0;
      k.runner(350, 162, t < 3.2 ? 'stand' : 'arms', t, true);
      const tipX = 318 + struggle;
      const tipY = 120;
      k.g.strokeStyle = '#d4a373'; k.g.lineWidth = 2;
      k.g.beginPath(); k.g.moveTo(340, 140); k.g.lineTo(tipX, tipY); k.g.stroke();
      const fp = clamp01((t - 3.2) / 0.9);
      const fx = t < 3.2 ? 250 + struggle * 3 : lerp(250, 336, fp);
      const fy = t < 3.2 ? 190 : 190 - Math.sin(fp * Math.PI) * 80 - fp * 50;
      k.g.strokeStyle = '#e8e8e8'; k.g.lineWidth = 1;
      k.g.beginPath(); k.g.moveTo(tipX, tipY); k.g.lineTo(fx, fy); k.g.stroke();
      if (t > 3.2) {
        k.rect(fx - 18, fy - 6, 36, 12, '#7aa0b8'); k.rect(fx - 16, fy - 2, 32, 3, '#e87a8a'); k.rect(fx + 14, fy - 3, 3, 3, '#111');
        k.rect(fx - 26, fy - 8, 8, 16, '#6a90a8');
        for (let i = 0; i < 8; i++) if (Math.sin(t * 9 + i) > 0.4) k.rect(fx + Math.cos(i) * 30, fy + Math.sin(i * 2) * 20, 2, 2, '#ffffff');
      } else {
        for (let i = 0; i < 4; i++) k.rect(244 + i * 4 + struggle, 172, 3, 2, '#ffffff');
      }
      k.title('TROPHY TROUT', 'THE BIG ONE.', t, 5);
    },
  },
  night_owl: {
    duration: 7.5,
    draw(k, t) {
      const dawn = clamp01((t - 4.5) / 1.5);
      k.sky('night'); k.sky('dawn', dawn);
      if (dawn < 1) k.stars(t);
      k.moon(90, 40 + t * 3);
      k.mountains(160, '#24354d', '#8fa3b8', '#5f7690', 80, 80, 13);
      k.pines(176, '#123522', 10, 60, 14);
      k.ground(176, '#1d3a26', '#2a5236');
      k.rect(96, 110, 40, 4, '#3b2414');
      k.owl(126, 110, t);
      k.runner(lerp(180, 420, t / 6.5), 196, 'walk', t);
      k.title('NIGHT OWL', 'A WHOLE NIGHT OUT THERE. NOT A SCRATCH.', t, 5.6);
    },
  },
  bear_bluff: {
    duration: 7,
    draw(k, t) {
      k.sky('day');
      k.mountains(160, '#5f7e9c', '#ffffff', '#b8d7f0', 80, 80, 15);
      k.pines(168, '#2d7a4f', 12, 34, 16);
      k.ground(176, '#58b847', '#7be055');
      k.rect(0, 188, 448, 14, '#a07a4f');
      const skidT = 2;
      let bx; let pose = 'walk'; let flip = true;
      if (t < skidT) bx = lerp(470, 270, t / skidT);
      else if (t < 2.9) { bx = 270 - (t - skidT) * 12; pose = 'skid'; }
      else { bx = 259 + (t - 2.9) * 110; pose = 'flee'; flip = false; }
      if (pose === 'skid') for (let i = 0; i < 8; i++) k.rect(bx + 10 + i * 5, 196 - ((t * 40 + i * 7) % 14), 4, 4, 'rgba(200,170,120,0.8)');
      k.bear(bx, 198, pose, t, flip);
      k.runner(170, 198, t > 1.2 ? 'arms' : 'stand', t);
      if (t > 1.2) { k.rect(184, 152, 3, 14, '#6e4222'); k.fire(185, 156, t, 0.4); }
      k.title('BEAR BLUFF', 'STAND TALL. BE LOUD.', t, 4.8);
    },
  },
  first_spark: {
    duration: 7,
    draw(k, t) {
      k.sky('storm');
      k.mountains(160, '#4c5d70', '#c8d6e2', '#90a3b5', 80, 80, 17);
      k.pines(170, '#1f4a33', 12, 34, 18);
      k.ground(178, '#3f6a3f', '#4c7e4c');
      const lit = t > 3.2;
      if (lit) k.glow(228, 176, 70 + Math.sin(t * 8) * 4, 0.4);
      k.rect(214, 178, 28, 4, '#4e5d69');
      if (lit) k.fire(228, 182, t, clamp01((t - 3.2) / 1.2) * 0.9 + 0.1);
      else if (t > 1) for (let i = 0; i < 5; i++) if (Math.random() < 0.5) k.rect(222 + Math.random() * 12, 170 + Math.random() * 8, 2, 2, '#ffd166');
      k.runner(196, 182, 'kneel', t);
      k.rain(t, 120);
      k.title('FIRST SPARK', 'FIRE, IN THE WORST WEATHER.', t, 4.8);
    },
  },
};
