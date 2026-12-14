# MWP

MWP is the application shell that contains the RPG experience under its existing **Game** menu.

## Navigation specification

See [Application & Game Navigation Flow](docs/APP_MENU_FLOW.md) for the intended application and game menu hierarchy.

**Important placement rule:** Character Customization is available only through **Game → Game Main Menu → New Game**. It is not a standalone Game Main Menu item. **Continue** loads an existing character without opening Character Customization.

The navigation document is a design specification, not a claim that every screen or flow is already implemented.

## Layout of the repository

| Path | What |
|---|---|
| `android/` | Android WebView app (Kotlin shell + `assets/index.html` app UI). **App area**: Homepage, menus, settings, app BGM, login gate. |
| `android/app/src/main/assets/game/` | **Game area**: the RPG (game main menu and everything after the Game Login Gate), its own audio engine, art and data. See its [README](android/app/src/main/assets/game/README.md). |
| `game/character/` | MWP's own character asset kit (separate from the game above; not wired into it yet). |
| `docs/` | Design and hand-off documents (below). |
| `tools/harness/` | Headless-Chromium test suites for the WebView UI and the game; `tools/art/`, `tools/audio/` rebuild icons, menu art and game audio from sources. |
| `.github/workflows/mwp-android.yml` | CI. Builds only on push to `main` or a manual run; it also asserts the app/game contracts (see the hand-off doc). |

## Documents

| Document | About |
|---|---|
| [`docs/APP_MENU_FLOW.md`](docs/APP_MENU_FLOW.md) | Application and game menu hierarchy (design specification). |
| [`docs/HANDOFF_GAME_PLACEMENT.md`](docs/HANDOFF_GAME_PLACEMENT.md) | Where and how the game plugs into the app, WebView constraints, session/save API, CI strings that must stay. |
| [`docs/GAME_AUDIO.md`](docs/GAME_AUDIO.md) | The game's Web Audio engine (no CRIWARE), asset pipeline, hand-over with the app BGM, JP/CN/KR reference notes. |
| [`docs/GAME_MENU_ART.md`](docs/GAME_MENU_ART.md) | Game main menu screen fit (9:16 base, 9:19.5, 9:20) and the 2x art / device-pixel rendering. |
| [`docs/GAME_STATUS.md`](docs/GAME_STATUS.md) | Game progress: what is done and how it is checked, what is not verified, owner decisions, open work. |
| [`docs/COORDINATION_GAME_APP.md`](docs/COORDINATION_GAME_APP.md) | What the game work changed in the app area, what the app work must keep, state of `main`, commit rules. |

## Two areas, two owners of the work

* **App area** (Homepage, app menus and their flow, app BGM / vinyl, login gate): do not change it from game work.
* **Game area** (everything from `enterGame()` on, in-game audio): do not change it from app work.
The only shared seam is `enterGame()` → `window.MWPLaunchGame` / `MWPExitGame` / `MWPGameBack` and the app-BGM hand-over in the "MWP game host" script of `assets/index.html`.

## Working rules

* Commits are authored by **Antarezka** only. No `Co-Authored-By`, session or tool trailers, and no other contributor names.
* Do not rewrite or force-push `main` or another shared branch without the owner's approval. A push to `main` starts the signed Android build.
* Secrets and signing material are never committed; keep the rules in `.gitignore`.
* This repository is the only place for game and app work. Documents about the older Merzkava-Pocket repository are not kept here.
