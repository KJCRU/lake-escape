// @ts-check
// Slowly panning lake vista used behind menu screens.
import { makeRect } from '../core/draw.js';
import { makeClouds, updateClouds, drawLakeBackdrop, drawLakeWater } from './scenery.js';

const WATER_Y = 178;

/** @param {CanvasRenderingContext2D} g */
export function createBackdrop(g) {
  const rect = makeRect(g);
  const clouds = makeClouds();
  let time = 0;
  let camX = 0;
  return {
    /** @param {number} dt */
    update(dt) {
      time += dt;
      camX += dt * 16;
      updateClouds(clouds, dt);
    },
    render() {
      drawLakeBackdrop(rect, clouds, camX, WATER_Y);
      drawLakeWater(rect, camX, time, WATER_Y);
    },
  };
}
