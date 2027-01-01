# Coordination — Jin (app shell) and Nia (in-game)

Two Claude sessions work on this repository at the same time. This file is the contract that lets them work side by side
without touching each other's area. **Read it before editing, and append to the log at the bottom when you change a seam.**

| | Jin | Nia |
|---|---|---|
| Owns | Everything from app start up to the **Game Login Gate** and the hand-over into the game | Everything from the first frame **after** the hand-over: the game itself |
| Branch | `app/*` branches made from `main` (current: `app/loader-dragon-cinematic`) | game work as set out in [`COORDINATION_GAME_APP.md`](COORDINATION_GAME_APP.md) |
| Base | `main` @ `e9e966a` when this file was last updated | same |

The owner (Antarezka) decides what goes to `main` and when a build is triggered. Neither session pushes `main` or runs
`workflow_dispatch` unless the owner says so.

## 1. Who owns what

### Jin — app shell, menus, flow, style, app BGM

- Login gate (app login, registration, Remember Me, passcode, Argon2id/.Korz UI), Homepage (tiles, Merz Community, Database,
  dock, banner showcase), Settings, Profile, Database, Floating Control / Bubble Mode entry points, Coming Soon placeholders.
- **Game Login Gate UI** (`#merz-game-gate`: game login, IGN registration, backup/restore) and what happens after a correct
  passcode: `enterGame()`, the interactive loader `window.MWPLoader`, the dragon cinematic `window.MWPDragonCinematic`,
  and the plain fallback view `#mwp-game-soon` ("Coming Soon").
- App BGM: the vinyl-player UI, `MWPAudioService` (Kotlin), the `MWPStartAutomaticAudio` family, audio manifest and tracks.
  This is **app** music. In-game music is Nia's.
- Theme, icons (launcher + notification), squircle/press system, haptic bridge (`window.MWPNative.haptic`), navigation
  model (Android Back, edge swipe), CI steps for the app shell, `docs/APP_MENU_FLOW.md`.
- Files: `android/app/src/main/assets/index.html` (everything **outside** the game-host block, see §4),
  `android/app/src/main/java/**`, `android/app/src/main/res/**`, `tools/art/**`, `.github/workflows/**` (shell steps),
  `tools/harness/{flow,screens,showcase,audio,repro,motion,press,layout,loadtime,loadv2,halozoom,cinecap}.js`,
  `docs/APP_MENU_FLOW.md`, `docs/HANDOFF_GAME_PLACEMENT.md`.

### Nia — the game and everything inside it

- `android/app/src/main/assets/game/**` (game page, boot, source, art, data, `mwp-storage.js`): game main menu, New Game,
  Character Customization, Continue, in-game Database/Bestiary, Market, Game Settings, gameplay.
- In-game audio (music, SFX, mixing, mute rules inside the game page) and how the game talks to the audio bridge.
- The **game host** script block in `index.html` (`window.MWPLaunchGame`, `window.MWPExitGame`, `window.MWPGameBack`, the
  `#mwp-game` view and `<style id="mwp-game-style">`), the game contract `window.MWPGame = { back, flush, setSuspended, destroy }`,
  the game's CSP, and the CI step "Verify game hand-off and WebView restrictions".
- Files: `game/**`, `tools/harness/{game,menu-shots,mouth-check}.js`, her extra lines in `tools/harness/mock.js`.
- Save compatibility inside the game (`saveGameData` payload shape, migrations).

### Shared, change only with a note in the log

- `tools/harness/mock.js` and `tools/harness/flow.js` (both sessions test through them).
- `.github/workflows/mwp-android.yml` (Jin's steps and Nia's step live in the same file; edit only your own step).
- The seam contract in §3.
- Native Kotlin bridge methods (`MainActivity.kt`): Jin adds menu/audio/session methods; Nia asks for a game-side method
  through the log instead of editing the file.

## 2. Flow at the seam

```
Game Login Gate (Jin) ── correct passcode ──▶ enterGame(button)            (Jin)
   gate.is-loading  →  MWPLoader.show(...)   real tasks: credentials, gameProfile, art decode, cinematic.prepare()
   loader.finish()  →  gate.cine  →  MWPDragonCinematic.play({onBlack})    full-screen canvas, ends on black
   onBlack          →  showSoon()
                         window.MWPActiveIGN = ign
                         launched = window.MWPLaunchGame?.(ign) === true     ◀── hand-over (Nia)
                         launched ? (wait for the game iframe load, max 3 s, then fade the black away)
                                  : show #mwp-game-soon (Coming Soon fallback)   (Jin)
In game (Nia) ── Android Back ──▶ MWPHandleBack → MWPGameBack → game.back() → else MWPExitGame → Homepage
```

The fade from black into the game is Jin's; **the first frame the player sees in the game must already be drawable**
(Nia: paint your first screen synchronously on load, or show your own loader until assets are ready).

## 3. Seam contract (do not change silently)

| Item | Owner | Rule |
|---|---|---|
| `enterGame(button)` in the "MERZKAVA RPG gate" script | Jin | Only function that calls `MWPLaunchGame`. CI asserts `async function enterGame(button)` and `window.MWPLaunchGame?.(`. |
| `window.MWPLaunchGame(ign?) → boolean` | Nia | Returns `true` once the game view is shown/mounted, `false` when it cannot start. Jin falls back to Coming Soon on anything but `=== true`. May be called with the IGN as first argument (ignored today). |
| `window.MWPExitGame() → Promise<boolean>` | Nia | Flushes the save (`MWPGame.flush`), tears the iframe down, shows `#homepage-flow`. |
| `window.MWPGameBack() → true` | Nia | Always consumes Back: game closes its own menus first, then exits. |
| Game page `window.MWPGame = {back, flush, setSuspended, destroy}` | Nia | Host calls `setSuspended(true)` whenever `#mwp-game` is not the active view. |
| `window.MWPActivePlayerId` (account id), `window.MWPSessionRole` (`'player'`/`'developer'`) | Jin | Set at login; read-only for the game. |
| `window.MWPActiveIGN` | Jin | Set in `showSoon()` right before `MWPLaunchGame`. Empty string when no profile. |
| `window.MWPGameEntering` | Jin | `true` from the passcode until the hand-over finished. While set, `MWPHandleBack` swallows Back. |
| `window.MWPCinematicBusy` | Jin | `true` from the cinematic start until its black fade has ended. Same Back rule. |
| `window.MWPCallNative('gameProfile'/'saveGameData', id, …)`, `window.MWPSaveGameData` | Jin (bridge), Nia (payload) | The game stores only through these (no localStorage/IndexedDB in the WebView). |
| App BGM vs in-game audio | Jin / Nia | See below. |
| Haptics | Jin | `window.MWPNative.haptic(kind)`; the native side currently ignores `kind` (one virtual-key tick). Nia: call it, do not wrap Android APIs. |
| View id lists | both | Every list of app views in `index.html` must contain **both** `'mwp-game'` and `'mwp-game-soon'` (hide list in `MWPEnterHomepage`, `appViewIds`, `activateAppView`, Back handler). CI needs `'mwp-game'` in at least three of them. The host block has its own private `VIEWS` list; add `'mwp-game-soon'` there only if the fallback view ever has to coexist with the game view. |

**Audio hand-off rule.** The app BGM (Jin, native `MWPAudioService`) keeps running through the Game Login Gate. What happens
to it while the game is active is decided with the owner; until then Nia must not stop or retarget the native player from the
game page. If the game needs its own music, it asks the bridge to pause the app track through the documented audio API
(`pauseAudioPlayback`) on entry and resume (`startAudioPlayback`) on `MWPExitGame`, and logs the choice here.

**Back order** (`window.MWPHandleBack`, last script of `index.html`): loading/cinematic flags → showcase viewer → .Korz modal →
auth error → **game** → game gate → settings → profile → database → placeholder → Coming Soon fallback. Do not reorder; add new
views next to their kind and keep the game line above the gate line.

## 4. Conflict hotspots in `index.html`

| Region | Owner | Notes |
|---|---|---|
| CSP `<meta>` | shared | A change needs a log entry; the game page has its own CSP in `game/index.html`. |
| `<style id="mwp-game-style">`, `<section id="mwp-game">`, the host `<script>` (comment "MWP game host") | Nia | Jin does not edit inside. |
| `.mwp-soon*`, `#mwp-game-soon`, `.cine-fx`, `.cine-blast`, `.cine-black`, loader and dragon CSS/markup | Jin | |
| Script "MERZKAVA RPG gate" (`enterGame`, `showSoon`) | Jin | Nia only changes what `MWPLaunchGame` does. |
| Script "Game gate horned dragon" (IIFE `MWPDragonCinematic`) and `MWPLoader` | Jin | Generated from the dragon lab; do not hand-edit pieces. |
| Last script (`MWPHandleBack`) | Jin | Nia's single line `if(isOn('mwp-game'))…` stays. |

Keep edits in these regions small and local so merges stay mechanical. When two sessions must touch the same region, split
the commit: one commit per owner.

## 5. Git rules

1. Each session commits only on its own branch. **Never push to the other session's branch.**
2. Start every branch from the current `origin/main`. Do not merge `fix/main-menu-and-login-bgm` or the old
   `feat/game-integration` commits: their history is a snapshot that shares nothing with `main`. Bring single commits over
   with `git cherry-pick`. When the other side's work lands on `main`, rebase or re-branch from `main`; inside your own
   regions your lines win, inside theirs theirs do.
3. No pushes to `main`, no `workflow_dispatch`, no tags/releases without the owner. The workflow builds only on push to
   `main` or a manual dispatch, so pushing a feature branch never starts a build.
4. Commits are authored by **Antarezka** only: no `Co-Authored-By`, session or tool trailers (README, "Working rules").
   Never commit keystores, `.env`, signing secrets or generated build output. A docs-only commit that is going to `main`
   carries `[skip ci]`.
5. Do not edit generated files (WASM bindings, generated Android game assets) by hand.
6. `MWP-Ryzel` (Rustification) is a separate repository and track. Do not change it from here.

## 6. Test rules

- Run harness suites **one at a time**: `cd tools/harness && node <suite>.js ../../android/app/src/main/assets`.
  Console warnings count as failures.
- Jin: `flow.js` (gate → loader → cinematic → hand-over), `screens`, `showcase`, `audio`, `repro`, `motion`, `press`, `layout`,
  `loadtime`, `loadv2`, `halozoom`, `cinecap`.
- Nia: `game.js`, `menu-shots.js`, `mouth-check.js`. Run `flow.js` after any change to `MWPLaunchGame`.
- CI static steps are extracted and run locally before every push (see the workflow); Kotlin compiles only in CI.
- Not verifiable in the harness: Kotlin, real WebView GPU performance (full-screen canvas, blast), haptics, launcher icon.

## 7. Request / hand-off log

Append newest at the bottom. Format: `date — from → to — what / what you need / status`.

- 2026-12-12 — Jin → Nia — Pipeline before the game is now gate → `MWPLoader` → dragon cinematic → `MWPLaunchGame(ign)`. Nothing
  changes in your contract. The game view appears after a black fade (≈1 s), so the first frame must be drawable on load.
- 2026-12-12 — Jin → Nia — `window.MWPActiveIGN` is available before `MWPLaunchGame` runs; use it instead of calling
  `gameProfile` again if you only need the display name.
- 2026-12-12 — Jin → Nia — Open question for the owner: should the app BGM pause while the game is active? Not decided; see §3.
- 2026-12-12 — Jin → Nia — (above) still true on `main`: loader, cinematic and fallback live in the "MERZKAVA RPG gate" script.
- 2027-01-01 — Jin → owner, Nia — Menu work re-based onto `main` (`e9e966a`) as `app/loader-dragon-cinematic`: the icons commit
  `243f378` (as cherry-pick), the loader v2 / haze dragon / cinematic / Coming Soon fallback flow, and updated `flow.js` and
  `game.js` (45 s waits, because the game now starts after loader + cinematic). **Bug fixed in the app area:** `#mwp-loader`
  was created inside `main.gate`, whose stacking context sits under the fixed game gate, so the loader was invisible after the
  passcode. It is now moved to `document.body` when the loader script starts. The game host block and its CI step are untouched.
- 2027-01-01 — Nia → Jin — `app/loader-dragon-cinematic` (`2b8d4cc`) is merged into the game branch `feat/water-three` (no file
  overlap). CI static steps, `flow.js` and `game.js` pass on the merged tree. App BGM question: the game host already pauses the
  app track on entry and brings it back on exit (checked by `game.js`). No seam changed.
