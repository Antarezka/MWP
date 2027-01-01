# MWP WebView test harness

Headless Chromium (Playwright) that serves `android/app/src/main/assets/` at the real
`https://appassets.androidplatform.net/assets/` origin and replaces `window.MWPNative` with a
recording fake (`mock.js`). It exercises the UI, not the Kotlin code, so it cannot replace a device test.

```bash
npm i playwright            # once; Chromium comes with it
cd tools/harness
node screens.js  ../../android/app/src/main/assets   # every menu, BGM player, gate, placeholders
node flow.js     ../../android/app/src/main/assets   # IGN registration, Profile, Database, game hand-off and exit (player + developer)
node game.js     ../../android/app/src/main/assets   # game hand-off: lazy load, vault saves, Back, Floating Control, EXIT, game audio + app BGM hand-over
node showcase.js ../../android/app/src/main/assets   # looping banner, drag, viewer, Android Back stack
node audio.js    ../../android/app/src/main/assets   # BGM + SFX only after a correct login
node repro.js    ../../android/app/src/main/assets   # hit-tests every Homepage entry
node motion.js   ../../android/app/src/main/assets && python3 diff.py   # measures that haze, birds and dragon really move
```

Game suites: `menu-art.js` and `audio-assets.js` need only Node (they run in CI); `audio-game.js` runs the audio engine in Chromium
(sample-accurate offline render + real-time); `menu-shots.js` renders the game main menu (`DSF=2.625 ONLY=412x915 node menu-shots.js <assets> <outdir>`
renders at a phone's real pixel density) and `mouth-check.js` checks the jaw animation.

Run one suite at a time: parallel runs starve the CPU and cause timing failures.
`mock.js` keeps an in-memory vault (`window.__vault`); `window.__devVerified` mimics the native
`developerSessionVerified` flag. Extend the mock whenever a new `MWPNative` method is added.

Added with the Homepage/loader work: `press.js` (touch-down press, slide-off cancel, release activation), `layout.js`
(Homepage geometry for player and developer; writes `lay-*.png`) and `loadtime.js` (times the app-login loading screen
and checks it collapses). Run one suite at a time; parallel runs cause timing failures.

Capture scripts for the gate, loader and cinematic (they write PNGs to the current directory and do not assert anything; run them in a scratch folder):
`loadv2.js <assets>` (interactive loader: walk, taps, attacks), `halozoom.js <assets>` (loader halo at nine progress steps, 3x density) and
`cinecap.js <assets> [outdir]` (Homepage → game gate → passcode → loader → dragon cinematic frames).

