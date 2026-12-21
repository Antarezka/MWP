# Game status (MWP)

Updated 14 Dec 2026. Scope: the **game area** only (the game main menu and everything after the Game Login Gate). The app area is described in [`APP_MENU_FLOW.md`](APP_MENU_FLOW.md).
Game progress is recorded in this repository. The design documents (V19 design authority, V20 tracker, decision ledger, ADRs) stay in the Claude Project "Offline Games"; they are not copied here, so there is one source of truth for each.

## Done, with the check that covers it

All checks are headless Chromium or Node. **Nothing has been run on a real phone.**

| Item | Check |
|---|---|
| Game mounts after the Game Login Gate, saves through the vault, Android Back, Floating Control suspend, EXIT | `tools/harness/game.js` |
| Full-bleed game main menu at 9:16 (base), 9:19.5 and 9:20, paper border touching the screen edges | `menu-art.js`, `menu-shots.js`, [`GAME_MENU_ART.md`](GAME_MENU_ART.md) |
| Menu art shipped at 2x and jaw canvas at the real device-pixel size (no blur) | `menu-art.js` |
| Beast jaw animation (falls back to the still image) | `mouth-check.js` |
| Game audio engine without CRIWARE: 7 BGM tracks (menu, day cycle, 5 beatmaps), 2 cues, UI sounds | `audio-assets.js` (CI), `audio-game.js` (local), [`GAME_AUDIO.md`](GAME_AUDIO.md) |
| App BGM paused when the game opens and restored on leaving (only if it was playing) | `game.js` |
| Repository tidy-up: `reference/merzkava-pocket` and the snapshot-import workflow removed, READMEs and hand-off updated | review of the tree |

## Not verified

* **Real device** (Samsung A51 is the reference): frame rate, input and audio latency, memory (2x menu frame is about 25 MB decoded, wallpaper about 14 MB), battery, Bluetooth output latency, WebView decoder behaviour on other Android versions.
* **Gradle build.** The work environment has no Android SDK. The game work changed no Kotlin or Gradle file; the first CI build of the migrated tree happens on the first push to `main`.
* Status bar drawn over the top paper border (edge-to-edge): needs a window setting in the app area, not changed here.
* The logo art has the text "The Pocket Archive" baked in.
* Game audio was rebuilt from MP3 masters, so it is lossy twice; rebuild with `--quality 5` if lossless masters appear.

## Owner decisions that apply to the game

* Game screen: 9:16 base design, responsive so 9:19.5 and 9:20 are not cut off.
* No CRIWARE; a light own Web Audio engine; the app BGM is not touched by the game, in-game BGM belongs to the game.
* Renderer choice follows real on-device benchmarks, lightest first (ADR-001, ADR-008).
* One game day is 40 real minutes (ADR-006). The main menu is the game's main menu (ADR-007). Water frames are allowed, made with Pixellab (ADR-009).
* Bosses and sub-bosses are never static; every normal mob has alternative gaits (D-140); size floors from World Geography section 19.
* ADR and D numbers refer to the Claude Project documents.

## Water and gaits (branch `feat/water-three`, not merged to `main` yet)

* **Water**: three.js r187 + WebGL2 layer (`src/art/water3d.js`), look from the owner's River Water Studio preset 23 "Sumi-e Ink Wash Scroll" (`src/art/water_preset.js`; paste another studio preset over it to restyle).
  Reflection follows the studio shader: objects are drawn upright into an above-water picture (stones and the wading hero cut at the waterline) and the shader probes upward for the bottom edge and mirrors there, so only the part above the surface reflects.
  Level ground: a small cliff and lapping waves only on banks whose face the camera sees; roads and yards reach the water as ramps. Water creatures are black silhouettes (fish, big fish, eel, turtle) with depth visibility, dive and flee; frogs, snakes, dragonflies and butterflies flee too. Depth zones: ankle, waist, deeper = "Too deep".
* **Gaits**: the default hero look uses the owner's hand-made 8-direction walk and run sheets (`game-art/gait`, cleaned by `tools/gait/fix_gaits.py`: wrong-facing frames of the run sheet replaced by the mirrored partner frame, anchors aligned, idle stance added). Mode is automatic: walk in safe areas, run in hunting zones and dungeons. Customised looks keep the generated walk.
* Not measured on a real Samsung A51 yet (the shader probe loop is at most 32 texture reads per water pixel).
* **Water frame budget (21 Dec)**: the water pass is the heaviest single GPU item, so it has its own dynamic resolution (`water3d.setLevel / govern`, Show FPS line ends with `water Lx`): L0 = 1 cell per world px, L1 = 2/3, L2 = 1/2 (cell lattice locked to the world, nearest upscale). The governor steps down after 1.2 s of measured frames over budget (16.7 ms at 60 fps), probes up after a long calm spell with back-off, final after 3 failed probes; benchmarks that lock quality freeze it. Same idea as the JP/KR/CN docs (Unity dynamic resolution manuals, Netmarble's ADPF case: resolution is the lever with the biggest GPU effect). Also: early-out for dry land far from water, mirror probe only under the boxes of drawn props, props picture re-uploaded only when it changed (all verified pixel-identical to the unoptimised shader: 0 differing GL pixels in 6 frames, calm + rain). Measured ONLY with software GL in the harness (a proxy, not device numbers): water GL pass 53 / 25 / 15 ms at L0 / L1 / L2 (calm), 58 / 29 / 17 ms in rain. Real GPU cost and whether L0 holds 16.7 ms on the Samsung A51 are NOT measured - the governor decides at run time from real frame times.
* **Rain / flow (21 Dec)**: flow clock x ~3.2 in rain (storm ~5.8), level +12 px (path ~26 px), turbid tint; open water is never lighter than mid slate (the pale colour is reserved for flow streaks). Measured in the harness (optical flow, idle hero, instant rain preset): ~2.1x the calm flow speed.
* **Cliff bubble**: tap on a cliff tile (no gatherable stone on it) or a walk that cannot reach the water shows the picture bubble `nocliff` (wall + wave + slash -> arrow -> path). Stones on the cliff are gatherable props, so a tap on one still means "go to the stone".
* Preview video v3: 20 s, 30 fps, from the harness (software GL, frames rendered offline - not a device recording).

## Open work, in the owner's order

1. **Guanghuan** art: the 3x3 base sheet (9 tiers) and nine in-game sheets (4x4 = 16 frames per tier, tiers 1 to 9) replace or extend `src/art/guanghuan.js`.
2. **Area maps and water**, one area at a time, starting with Reedbank Village (192x224). Not all 103 areas at once.
3. Water match gate, face-based lighting and shadow, performance loop on the device, combat v1.4 formula triage.
4. Thick global outline and the loading-scene chibi rolling (queued earlier).
