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
