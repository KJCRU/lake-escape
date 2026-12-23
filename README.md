# Lake Escape

Top-down mountain survival game with retro pixel-art mini-games and collectible cutscenes ("Reels").
Design brief: [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

**Zero build step.** Plain HTML + native ES modules + JSDoc (`// @ts-check`). No dependencies.

## Run locally

ES modules don't load from `file://`, so serve the folder:

```sh
python -m http.server 5173 --bind 127.0.0.1
# then open http://127.0.0.1:5173/
```

Jump straight into a scene with `?scene=`: `?scene=lakeEscape`, `?scene=intro`, `?scene=album`.
Start a specific mountain with `?seed=12345` (then START / NEW GAME).

On localhost the live run is exposed as `window.__game` for poking at from the console.

## How to play

Survive 14 in-game days (about 4 real minutes each; sleeping skips nights) before the blizzard at
noon on Day 14, or escape early. Controls: **WASD/arrows** move, **Shift** sprint, **E/Space** interact,
**C** craft, **F** eat, **H** heal, **T** torch, **Z** sleep, **Tab** skills, **J** journal, **M** map,
**Esc** menu. On a phone you get a joystick plus buttons.

Three endings, tracked in the journal:
- **The Signal**: collect 3 radio parts from abandoned camps, reach Tinkering 2, repair the radio
  at the ranger station, then be at the summit beacon on pickup day between 08:00 and 16:00.
- **The Hike Out**: train Climbing to 5 for the ice wall, have Endurance 3, and reach the pass flag.
- **The Bunker**: be in a fortified camp at the blizzard (fire, lean-to, cache, 6 palisades and a
  tripwire, all within 5 tiles of the fire).

Bears (from Day 6) charge into the Lake Escape mini-game; the result comes back into the run.

To test on your phone over Wi-Fi, use `--bind 0.0.0.0` and open `http://<your-pc-ip>:5173/`.

## Tests

```sh
npm test        # = node --test "tests/**/*.test.js"  (Node 20+)
```

## Layout

```
index.html                 shell: stage canvas, overlay layer, reel toast
css/                       main (shell/cards/buttons), lake-escape, cutscene, menu, overworld
src/main.js                boot: save, settings, scene registry, loop, service worker
src/core/                  audio (shared chiptune), draw (W/H, rect), loop, scenes (manager)
src/render/                scenery (mountains/pines/lake), backdrop (menu vista)
src/world/                 rng (Mulberry32), noise, tiles, crashCove (fixed start), generator
src/sim/                   clock (days/seasons/weather/threats), survival (hunger/warmth/poison)
src/state/                 save (meta: reels, settings), run (the live run), stats, items/recipes, reels
src/endings/               registry of pure ending rules
src/ui/                    buttons (tap/hold), reelToast, menuNav
src/scenes/                menu, album, reel (vignette player), summary
src/scenes/overworld/      index (scene), game (state + helpers), actions, wildlife, render, hud
src/scenes/cutscenes/      crashCove (intro), vignettes (the other 12 reels)
src/scenes/minigames/      lakeEscape (practice + bear-encounter mode)
sw.js, manifest.webmanifest  offline + install to home screen
```

### Adding a scene
Create a module that default-exports `{ mode: 'full' | 'framed', create(ctx) }` returning
`{ update(dt), render() }`, then register it in `src/main.js` (and add its file to `SHELL` in `sw.js`).
Use `ctx.listen(...)` / `ctx.onDispose(...)` for any listeners so they're cleaned up on scene change.

### Adding a reel
Add an entry to `src/state/reels.js` (never rename a shipped `id`), add a vignette to
`src/scenes/cutscenes/vignettes.js`, and unlock it in play with `unlockReel(game, id)`.

### Adding an ending
Add a rule to `src/endings/registry.js`: `{ id, kind, when, priority, reel, title, text, test(snapshot) }`.

## Deploy (GitHub Pages)

Push to GitHub, then Settings → Pages → *Deploy from a branch* → `main` / `(root)`.
All paths are relative, so it works under `https://<user>.github.io/<repo>/`.
When you add or remove files, update `SHELL` in `sw.js` and bump `CACHE`.

## Credits
Font: [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) by CodeMan38, SIL Open Font License (`assets/fonts/OFL.txt`).
