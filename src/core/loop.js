// @ts-check
/**
 * requestAnimationFrame loop with dt (seconds) capped at 50ms so a
 * backgrounded tab never produces a giant physics step.
 * @param {(dt: number) => void} tick
 */
export function startLoop(tick) {
  let last = performance.now();
  /** @param {number} now */
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    tick(dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
