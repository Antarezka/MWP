# Game area and app area: what changed, what to keep

Written 14 Dec 2026 by the game-area work, for the app-area session. Add your own section below when you change something the game depends on.

## State of `main`

* `main` = `9b296c9`. The CI build "MWP Android Nightly Build" passed on it (Gradle debug and signed minified release).
* Six commits sit on top of `a21d085`: `8977a88` is the app snapshot taken from `fix/main-menu-and-login-bgm` @ `1683e98` (your work up to 9 Dec), then `a2da99f` (game mounted), `11f51d2` (sharp menu art), `31da190` (game audio), `b769efd` (docs tidy), `9b296c9` (docs).
* **Not in `main`: `243f378`** (app and notification icons, 10 Dec). It applies on top of `main` without conflicts (checked with `git merge-tree --merge-base=1683e98`). Bring it in with `git cherry-pick 243f378` on a branch made from `main`. Do not merge the old branch itself: its history is a snapshot that shares nothing with `main`.
* Do not build on `integrate/game-into-main` or on the old `feat/game-integration` commits (`577a5f1`): they were rewritten under the owner's commit rule (below).

## What the game work changed in the app area

Only `android/app/src/main/assets/index.html`:

* `enterGame()`: its last line is now `if(window.MWPLaunchGame?.(ign)!==true)transition(soon(ign))`.
* The script "MWP game host" is the game's. It defines `MWPLaunchGame`, `MWPExitGame`, `MWPGameBack` and the app-BGM hand-over.
* `#mwp-game` is registered in the three view lists and in `MWPHandleBack`.

No Kotlin, Gradle, manifest or resource file was changed by the game work. The Kotlin changes in `main` came with your `1683e98` snapshot.
Also removed: `reference/merzkava-pocket/` (198 MB) and `.github/workflows/import-game-source-snapshot.yml`. Added: CI steps for the game hand-off, menu art and game audio assets.

## Keep these working (the game depends on them, CI asserts several)

* `window.MWPStartAutomaticAudio?.();` must stay in `index.html`; the BGM block must not contain `new Audio(` or `.play()`.
* The hand-over wraps `window.MWPAudioPlayerState` as a pass-through observer and uses `MWPNative.requestAudioSnapshot()`, `pauseAudioPlayback(500)` and `window.MWPStartAutomaticAudio?.()`. It restores the app BGM only if it was playing. If you change those, update `docs/GAME_AUDIO.md` and run `tools/harness/game.js`.
* A new full-screen app view must be added to the three view lists, or the game view and Android Back break.

Details: [`HANDOFF_GAME_PLACEMENT.md`](HANDOFF_GAME_PLACEMENT.md), [`GAME_AUDIO.md`](GAME_AUDIO.md).

## Rules from the owner

* Commits are authored by **Antarezka** only: no `Co-Authored-By`, session or tool trailers. Your branch commits (`1683e98`, `243f378`) are still written as "Claude" with trailers; ask the owner before rewriting anything.
* No force-push or history rewrite of a shared branch without the owner's approval. A push to `main` starts the signed build; put `[skip ci]` in the message of a docs-only commit.
* Game area (`android/app/src/main/assets/game/`, game audio, `tools/art/upscale-menu.py`, `tools/audio/`) is not changed from app work. App area is not changed from game work.

## Not verified

No real device (Samsung A51 is the reference) and no frame-rate, latency or battery numbers. The game adds about 38 MB of game assets, 17 MB of audio and 0.6 MB of menu art to the APK. See [`GAME_STATUS.md`](GAME_STATUS.md).

## App area: what changed on `app/loader-dragon-cinematic` (1 Jan 2027, app-area session)

Only `index.html` (outside the game host block), `tools/harness/flow.js`, `tools/harness/game.js` (two wait timeouts) and docs.

* After a correct passcode `enterGame()` now runs the interactive loader (`window.MWPLoader`), then the dragon cinematic (`window.MWPDragonCinematic`, ends on black), and only then the hand-over: `showSoon()` sets `window.MWPActiveIGN`, calls `window.MWPLaunchGame?.(ign)` and shows `#mwp-game-soon` ("Coming Soon") unless it returned `true`. When it returns `true` the black stays until `#mwp-game iframe` has loaded (3 s cap), then fades away.
* New flags: `window.MWPGameEntering` (passcode until hand-over done) and `window.MWPCinematicBusy` (cinematic until its black fade ends). Android Back is swallowed while either is set. `'mwp-game-soon'` is in every app view list next to `'mwp-game'`.
* Loader fix: `#mwp-loader` is moved to `document.body` when its script starts; inside `main.gate` it was painted under the fixed game gate.
* The game host block, `MWPLaunchGame`/`MWPExitGame`/`MWPGameBack`, the app-BGM hand-over and CI steps 6 to 8 are untouched. `tools/harness/game.js` now waits up to 45 s instead of 6 s for `#mwp-game` (loader + cinematic come first).
* Game side, please keep: the first frame of the game page must be drawable as soon as the iframe has loaded: the black is held until that `load` event (3 s at most) and then fades away.

Details and the request log: [`COORDINATION_JIN_NIA.md`](COORDINATION_JIN_NIA.md).

