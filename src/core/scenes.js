// @ts-check
/**
 * Scene manager. A scene module default-exports a SceneDef:
 *   { mode: 'full' | 'framed', create(ctx) => { update?(dt), render?(), unmount?() } }
 *
 * `mode` picks the page layout: 'full' = canvas covers the viewport (gameplay),
 * 'framed' = bordered 16:9 stage with a control bar under it (cutscenes).
 *
 * Every listener registered through ctx.listen / ctx.onDispose is removed
 * automatically when the scene is left, so scenes never leak window handlers.
 */

/**
 * @typedef {object} SceneInstance
 * @property {(dt: number) => void} [update]
 * @property {() => void} [render]
 * @property {() => void} [unmount]
 */

/**
 * @typedef {object} SceneContext
 * @property {HTMLCanvasElement} canvas
 * @property {CanvasRenderingContext2D} g
 * @property {HTMLElement} ui     Overlay layer on top of the canvas (inside the stage)
 * @property {HTMLElement} below  Bar under the stage ('framed' mode only)
 * @property {import('../state/save.js').Save} save
 * @property {(on: boolean) => void} setCrt
 * @property {Record<string, any>} params
 * @property {(name: string, params?: Record<string, any>) => void} go
 * @property {(target: EventTarget, type: string, fn: any, opts?: AddEventListenerOptions | boolean) => void} listen
 * @property {(fn: () => void) => void} onDispose
 */

/**
 * @typedef {object} SceneDef
 * @property {'full' | 'framed'} mode
 * @property {(ctx: SceneContext) => SceneInstance} create
 */

/**
 * @param {object} opts
 * @param {Record<string, SceneDef>} opts.registry
 * @param {Omit<SceneContext, 'params' | 'go' | 'listen' | 'onDispose'>} opts.base
 */
export function createSceneManager({ registry, base }) {
  /** @type {SceneInstance | null} */
  let current = null;
  let currentName = '';
  /** @type {Array<() => void>} */
  let disposers = [];

  /**
   * @param {string} name
   * @param {Record<string, any>} [params]
   */
  function go(name, params = {}) {
    const def = registry[name];
    if (!def) throw new Error(`Unknown scene: ${name}`);

    if (current && current.unmount) current.unmount();
    for (const d of disposers) d();
    disposers = [];
    base.ui.innerHTML = '';
    base.below.innerHTML = '';

    document.body.dataset.mode = def.mode;
    const { g } = base;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.imageSmoothingEnabled = false;

    currentName = name;
    current = def.create({
      ...base,
      params,
      go,
      listen(target, type, fn, opts) {
        target.addEventListener(type, fn, opts);
        disposers.push(() => target.removeEventListener(type, fn, opts));
      },
      onDispose(fn) {
        disposers.push(fn);
      },
    });
  }

  return {
    go,
    /** @param {number} dt */
    update(dt) { if (current && current.update) current.update(dt); },
    render() { if (current && current.render) current.render(); },
    get name() { return currentName; },
  };
}
