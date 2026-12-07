# Handoff — where the game plugs into the app

**Branch:** `fix/main-menu-and-login-bgm` (based on build 126, `8ce7c34`). CI builds only on push to `main` or a manual
`workflow_dispatch`, so pushing this branch does not start a build.
**Status:** the Game Login Gate now ends in a *Game Coming Soon* panel. That panel is the exact slot the game replaces.

## 1. The one place to change

`android/app/src/main/assets/index.html`, script "MERZKAVA RPG gate — native Argon2id and encrypted .Korz."

```js
async function enterGame(button){ ... transition(soon(info?.profile?.ign||'wanderer')) }
```

`enterGame` runs only after `authenticateGameAccount` succeeded. Replace the `transition(soon(...))` call with the
hand-off to the game. Everything before it (login, Remember Me, IGN, session role) is done and tested.

Per `docs/APP_MENU_FLOW.md` the next screen is **Game Main Menu** (New Game → Character Customization, Continue,
Database/Bestiary, Market, Game Settings). Character Customization is reachable *only* through New Game.

### Recommended structure

| What | Where |
|---|---|
| Game view (full screen) | new `<section id="mwp-game" class="mwp-game" aria-hidden="true">` next to `#mwp-database` |
| Game code | `game/` at the repo root (source of truth, already holds `game/character`) |
| Served copy | `android/app/src/main/assets/game/` — the WebView can only serve `assets/`. Add a Gradle task that copies `game/` into a generated assets dir, or move the sources. **Not done yet.** |
| Entry script | `<script type="module" src="game/main.js">`, started lazily from `enterGame` (do not load it on app start) |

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
| Audio | native only (`MWPAudioService`): `requestAudioSnapshot`, `playAudioSfx`, `startAudioPlayback`, `pauseAudioPlayback`, `selectAudioTrack` |
| Haptics | `window.MWPNative.haptic('tap')` (also fired on every button press) |

`gameProfile` and `saveGameData` trust the page to pass the right ID (pre-existing design). If the game ever loads
third-party content, bind them natively to the verified game session first.

## 3. Hard constraints of this WebView

- **CSP** (`<meta>` in `index.html`): `default-src 'none'; img-src 'self' data:; style-src/script-src 'self' 'unsafe-inline'; font-src/connect-src/frame-src 'self'`.
  - No `blob:` images → do not use `URL.createObjectURL` for sprites (CharKit recolouring must draw to canvas or use `data:`).
  - No `<audio>`/`<video>` (no `media-src`) and no Web Workers (no `worker-src`) → audio goes through the native bridge.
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

`tools/harness/README.md` — run `flow.js` after wiring the game: it already walks IGN registration → gate → panel for
player and developer. Then build from `main` (or `workflow_dispatch`) and test on a device; the harness cannot cover
Kotlin, WebView GPU animation or the launcher icon.
