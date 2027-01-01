# Handoff — where the game plugs into the app

**Status (updated): done.** The game is mounted by `enterGame()` after the Game Login Gate (login → loading → dragon cinematic →
game). Everything after that point - the game main menu, character creation, the world, the rhythm minigame and all in-game
audio - belongs to the **game** area (source in `android/app/src/main/assets/game/`, notes in
[`game/README.md`](../android/app/src/main/assets/game/README.md), [`GAME_AUDIO.md`](GAME_AUDIO.md), [`GAME_MENU_ART.md`](GAME_MENU_ART.md)).
Everything before it (Homepage, menus, settings, app BGM, login gate) belongs to the **app** area and is not touched by the game.
The sections below keep the original hand-off contract; "1. The one place to change" now describes what was built.
CI builds only on push to `main` or a manual `workflow_dispatch`, so pushing a branch does not start a build.

### What this push also contains

- Homepage: **Merz Community** button in the slot above the banner; developers get **Community + Database** side by side
  (`.mwp-jh-row`, equal widths); the banner showcase sits below with extra spacing. Red seal stamps were removed.
- One geometry system: squircle corners (`corner-shape: squircle` where supported, rounded fallback) on `--r-xl/lg/md/sm`
  with concentric inner radii, and one press language (`.is-pressed` set on touch-down, cancelled when the finger slides
  off, light haptic, spring release). New buttons get it for free if they are `<button>`/`[role=button]`; add the class
  name to the scale list in the "Tactile press language" CSS block when a control needs compression.
- `window.MWPLoader` (loading screen, shared by app login and game gate): `show({rate,minMs,label})`, `set(p,label)`,
  `reached(p)`, `finish(label)` (resolves after the completion flourish), `hide(instant)`, `collapse()`, `busy()`.
  Drive it with real task progress; the display never runs ahead of what was reported. Use it for the game's own asset
  loading too.
- App icon + notification icon replaced by the owner-supplied final set (`tools/art/icons-source/` → `python3 tools/art/make-icons.py`; mild unsharp mask on the small sizes only, artwork untouched). Launcher: `mipmap-*/mwp_app_icon.png` + adaptive `drawable-xxxhdpi/mwp_app_icon_{background,foreground}.png`. Notification: `drawable-*/ic_stat_mwp.png` (white glyph, detail in alpha), used by `MWPAudioService` and `MWPFloatingService`.

## 1. The one place to change

`android/app/src/main/assets/index.html`, script "MERZKAVA RPG gate — native Argon2id and encrypted .Korz."

```js
async function enterGame(button){ ... loader.show → steps → loader.finish → cine.play({onBlack:showSoon}) ... }
```

`enterGame` runs only after `authenticateGameAccount` succeeded. The hand-over is inside `showSoon()`, which runs when the
cinematic reaches black: it sets `window.MWPActiveIGN`, calls `window.MWPLaunchGame?.(ign)` and, unless that returned `true`,
shows `#mwp-game-soon` (the *Coming Soon* fallback, `showView('mwp-game-soon','game')`). When the game starts, the black is held
until `#mwp-game iframe` has loaded (3 s at most). `window.MWPGameEntering` and `window.MWPCinematicBusy` make Android Back a
no-op while the loader or cinematic runs. Everything before the loader (login, Remember Me, IGN, session role) is untouched.

Per `docs/APP_MENU_FLOW.md` the next screen is **Game Main Menu** (New Game → Character Customization, Continue,
Database/Bestiary, Market, Game Settings). Character Customization is reachable *only* through New Game.

### Recommended structure

| What | Where |
|---|---|
| Game view (full screen) | `<section id="mwp-game" class="mwp-game" aria-hidden="true">` next to `#mwp-database` (done) |
| Game code | `android/app/src/main/assets/game/` (the WebView can only serve `assets/`); `game/character` at the repo root is a separate, not yet wired, character asset kit |
| Entry | `game/index.html` in an `<iframe>` created lazily by `window.MWPLaunchGame` (host script "MWP game host"), `game/boot.js` mounts it; nothing loads at app start |
| Host contract | `window.MWPGame = { back(), flush(), setSuspended(on), fadeOut(ms), destroy() }`; Android Back goes game first (`MWPGameBack`), EXIT calls `MWPExitGame` |

Register the new view in the **three** view lists that must stay in sync: the `MWPEnterHomepage` hide list,
`appViewIds`, and the `activateAppView` list (search for `'mwp-database'` to find all of them), and add a line to
`window.MWPHandleBack` (last script in the file) so Android Back first closes in-game menus, then leaves the game.

## 2. Session and save API the game can rely on

| Need | API |
|---|---|
| Who is playing | `window.MWPActivePlayerId` (account ID), `window.MWPSessionRole` (`'player'` or `'developer'`) |
| IGN and save | `await window.MWPCallNative('gameProfile', id)` → `{ok, profile:{playerId, ign, createdAt, gameSave}}` |
| Save | `await window.MWPCallNative('saveGameData', id, JSON.stringify(save))` — stored inside the Argon2id-encrypted vault |
| Developer list | `listGameProfiles` — native refuses unless a developer login was verified in this process (`DEVELOPER_ONLY`) |
| Backup | `.Korz` export/restore is player-only; developer ids have no player record |
| App audio (app area) | native only (`MWPAudioService`): `requestAudioSnapshot`, `playAudioSfx`, `startAudioPlayback`, `pauseAudioPlayback`, `selectAudioTrack`. The game does not use it for its own sound; it only pauses/restores the app BGM around a game session (see [`GAME_AUDIO.md`](GAME_AUDIO.md)) |
| Game audio | the game's own Web Audio engine inside the game iframe (no native calls) |
| Haptics | `window.MWPNative.haptic('tap')` (also fired on every button press) |

`gameProfile` and `saveGameData` trust the page to pass the right ID (pre-existing design). If the game ever loads
third-party content, bind them natively to the verified game session first.

## 3. Hard constraints of this WebView

- **CSP** (`<meta>` in `index.html`): `default-src 'none'; img-src 'self' data:; style-src/script-src 'self' 'unsafe-inline'; font-src/connect-src/frame-src 'self'`.
  - No `blob:` images → do not use `URL.createObjectURL` for sprites (CharKit recolouring must draw to canvas or use `data:`).
  - No `<audio>`/`<video>` (no `media-src`) and no Web Workers (no `worker-src`). Web Audio (`AudioContext`, `decodeAudioData` of `fetch`ed files) is allowed and is what the game uses.
  - ES modules and `fetch` of JSON/PNG from `'self'` are fine.
- **No localStorage/IndexedDB** (`domStorageEnabled=false`). Persist only through `saveGameData`.
- **Origin/path:** assets are served from `https://appassets.androidplatform.net/assets/`. `game/character` hard-codes
  `assetRoot = "/game/character/assets"`; in the app it must be `"/assets/game/character/assets"` (or a relative path).
- `FLAG_SECURE` is on (no screenshots); target SDK 35 (edge-to-edge): use `env(safe-area-inset-*)` and ≥44 px touch targets.
- Isolation option: the Floating Control already runs in an `<iframe src="floating-control.html">` (`frame-src 'self'`);
  the game can do the same (`game/index.html`) if it needs its own global scope.

## 4. Must keep (CI string assertions in `.github/workflows/mwp-android.yml`)

`window.MWPStartAutomaticAudio?.();`, `window.MWPStartAutomaticAudio=()`, `const ready=await manifestReady`,
`playSfx("needle")`, `playSfx("placement")`, `homePage.querySelectorAll('[data-home-entry]').forEach(button=>`
(and **no** `homePage.addEventListener('click',event=>`), `if(key==='game')`, `activateAppView('merz-game-gate')`,
`activateAppView('mwp-settings')`, `merz-game-back').addEventListener('click'`, `game-gate-depart`. The BGM block
(from `/* MWP native Android vinyl player bridge.` to `window.MWP_AUDIO_FORMAT_SUPPORT=`) must not contain `new Audio(` or `.play()`.

## 5. Verify

`tools/harness/README.md` — `flow.js` walks IGN registration → gate → game hand-off for player and developer, `game.js` covers the
whole hand-off (lazy load, saves, Back, Floating Control, EXIT, audio hand-over). Then build from `main` (or `workflow_dispatch`) and test on a device; the harness cannot cover
Kotlin, WebView GPU animation or the launcher icon.
