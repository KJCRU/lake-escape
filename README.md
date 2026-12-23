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

To test on your phone over Wi-Fi, use `--bind 0.0.0.0` and open `http://<your-pc-ip>:5173/`.

## Tests

```sh
npm test        # = node --test "tests/**/*.test.js"  (Node 20+)
```

## Layout

```
index.html                 shell: stage canvas, overlay layer, reel toast
css/                       main (shell/cards/buttons), lake-escape, cutscene, menu
src/main.js                boot: save, settings, scene registry, loop, service worker
src/core/                  audio (shared chiptune), draw (W/H, rect), loop, scenes (manager)
src/render/                scenery (mountains/pines/lake), backdrop (menu vista)
src/state/                 save (localStorage meta + migration), reels (album catalog)
src/ui/                    buttons (tap/hold), reelToast, menuNav
src/scenes/                menu, album, cutscenes/crashCove, minigames/lakeEscape
sw.js, manifest.webmanifest  offline + install to home screen
```

### Adding a scene
Create a module that default-exports `{ mode: 'full' | 'framed', create(ctx) }` returning
`{ update(dt), render() }`, then register it in `src/main.js` (and add its file to `SHELL` in `sw.js`).
Use `ctx.listen(...)` / `ctx.onDispose(...)` for any listeners so they're cleaned up on scene change.

### Adding a reel
Add an entry to `src/state/reels.js` (never rename a shipped `id`), set `scene` once it's playable,
and call `announceReel(save, id)` when the player first sees it.

## Deploy (GitHub Pages)

Push to GitHub, then Settings → Pages → *Deploy from a branch* → `main` / `(root)`.
All paths are relative, so it works under `https://<user>.github.io/<repo>/`.
When you add or remove files, update `SHELL` in `sw.js` and bump `CACHE`.

## Credits
Font: [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) by CodeMan38, SIL Open Font License (`assets/fonts/OFL.txt`).
