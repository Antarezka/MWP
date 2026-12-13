# MWP game (Merzkava RPG) - game area

Everything the player sees from the **Game Main Menu** onward. Served by the app's WebViewAssetLoader from `assets/game/`; started lazily by `enterGame()` after the Game Login Gate (host script "MWP game host" in `../index.html`).

## Layout

| Path | What |
|---|---|
| `index.html` | iframe document with its own CSP (`default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self' data:` ...), no blob/media/worker. |
| `boot.js` | Reads identity from the parent (`MWPActivePlayerId`, `MWPSessionRole`), loads the profile, builds the storage, `import("./src/index.js")`, exposes `window.MWPGame = { back, flush, fadeOut, setSuspended, destroy }`. |
| `mwp-storage.js` | localStorage-shaped adapter over the vault: sync cache, write-through `saveGameData` (debounced 1.5 s, serialized, retry), flush on exit/hide. Vault shape `gameSave = { schema:1, ..., game:{ v:1, kv:{...} } }`. |
| `src/` | Game code (ES modules, no bundler): engine, combat, UI, art, data, `game-audio.js` + `audio/` (own Web Audio engine). |
| `game-art/`, `game-data/` | Images (menu art is 2x, see `docs/GAME_MENU_ART.md`) and JSON data (`beats.json` ...). |
| `audio/` | BGM chunks + two cues + `manifest.json`, built by `tools/audio/make-game-audio.py` (see `docs/GAME_AUDIO.md`). |

## Provenance

Game code, art and data were taken from `Antarezka/Merzkava-Pocket`, branch `rpg/wip-v15`, commit `f03e6c9` (`review-apk/web/src/game/`, `web/public/game-art`, `game-data`), and then adapted for MWP. Files that differ from upstream on purpose:

* new: `boot.js`, `mwp-storage.js`, `src/art/mouth.js` (jaw animation), `src/audio/*`, `audio/`, 2x menu art (`tools/art/menu-src` at the repo root keeps the 1x originals);
* changed: `src/index.js` (full-bleed menu in 8 stretchable frame pieces, jaw canvas, menu BGM start, `fadeOut`), `src/game.css` (`.gmm*`), `src/game-audio.js` (rewritten, CRIWARE removed), `index.html`.

Game development continues in this repository; the Merzkava-Pocket commit above is only where the first import came from. Comments in the game code that name `docs/rpg/...` refer to design documents of that older repository (also kept in the Claude Project "Offline Games"); they are not copied here.

## Contract with the app host

Host (app area) -> game: `MWPGame.back()` (true = handled, at the menu root it opens the "Leave Game Mode?" prompt), `flush()`, `setSuspended(on)` (hidden / Floating Control), `fadeOut(ms)`, `destroy()`.
Game -> host: `parent.MWPExitGame()`, `parent.MWPCallNative(...)` (profile and save only), `parent.MWPActivePlayerId`, `parent.MWPSessionRole`.
The game never touches `localStorage`, `IndexedDB`, `<audio>`, workers or blob URLs (CI asserts it).

## Tests

`tools/harness/`: `game.js` (hand-off), `menu-art.js`, `audio-assets.js` (Node only, in CI), `audio-game.js`, `menu-shots.js`, `mouth-check.js` (Chromium). See `tools/harness/README.md`.
