# CRI Removal — Web Audio Migration

## Scope

This migration is isolated to the copied application under `reference/merzkava-pocket/` in the MWP repository. The original `Antarezka/Merzkava-Pocket` repository and the separate RPG repository are out of scope.

Starting point: MWP import commit `124c9cbdd10883309eb1384ccb5646839b900471`, copied from the successful `rpg/wip-v15` source line.

## Required end state

- Remove CRI ADX LE SDK, JNI playback engine, native library packaging, CRI-specific build secrets, and CRI-only workflow checks.
- Preserve application audio: music library, imported tracks, vinyl crackle, stylus/record effects, ambience, door sounds, playback controls, seek, volume, and media lifecycle behavior.
- Preserve RPG audio: menu/day music, battle tracks, SFX, pause/resume, fade, loop, volume ducking, and independent logical buses.
- Keep Pocket and RPG audio buses isolated so one subsystem cannot unexpectedly stop or alter the other.
- Use browser-standard Web Audio API in the WebView for playback. Keep Android bridge responsibilities limited to file picking/import, lifecycle/focus notifications, and OS media integration if required.

## Migration sequence

1. Inventory every CRI bridge call and map it to a stable audio facade. Do not delete JNI until no production caller depends on it.
2. Replace ADX playback dependencies with ordinary MP3/OGG/WAV assets. ADX files cannot simply be renamed; they must be converted from the original, authorized source assets and then checked for duration, channels, sample rate, and audible integrity.
3. Implement a Web Audio controller with separate Pocket and RPG buses, master/music/ambience/effects gains, track state, seek, fade, loop, ducking, and audio-context resume after user interaction.
4. Replace the CRI-specific Pocket importer path. Accept supported common formats, validate size/type, store files safely, and retain the existing custom-library metadata contract.
5. Replace the RPG `criGame*` calls with the new facade while retaining current track/effect identifiers and game lifecycle behavior.
6. Remove native C++/JNI, CRI runtime Java class, CRI SDK download, CRI SDK token requirement, ADX bundling, and obsolete CRI assertions from the build workflow.
7. Run JS tests, Android debug/release builds, static scans for CRI references, and device playback checks before declaring the migration complete.

## Verified blockers / cautions

- The existing Pocket runtime owns 18 logical channels (Pocket 0–5 and RPG 6–17); preserve equivalent isolation in the replacement.
- The current importer stores WAV or ADX and labels playback as CRI-specific. Its ADX handling must be replaced, not bypassed.
- The copied RPG assets include explicitly temporary test audio. They are not final release assets and must not be treated as production replacements.
- The workflow currently downloads a private CRI SDK and validates ADX assets. Removing only the CMake configuration would leave the workflow and source tree inconsistent.
- The full native runtime also manages Android audio focus and media-session notifications. Web Audio alone does not automatically reproduce OS-level media controls; decide and test the required Android integration before removing that behavior.

## Acceptance criteria

- No CRI/ADX SDK, JNI, native library, or private CRI token dependency remains in the MWP copy.
- Both Pocket and RPG audio work with supported non-ADX assets.
- Import, play/pause, seek, volume, loop, focus interruption/resume, and app/game transitions are tested.
- CI builds the APK without downloading any CRI SDK.
- The final APK is installed and playback is verified on an Android device.

This file is a migration contract, not a claim that CRI has already been removed. The branch must not be merged into `rpg` until the acceptance criteria pass.

## Progress in MWP branch `audio/web-audio-migration`

- Added `review-apk/web/src/web-audio-engine.js`: isolated Pocket/RPG buses, browser decoding/cache, looping, fades, seeking, pause/resume, volume, and ducking primitives.
- Added `review-apk/test/web-audio-engine.test.js`: unit coverage for bus isolation and playback lifecycle. The Web Audio migration test workflow completed successfully: https://github.com/Antarezka/MWP/actions/runs/46721430580. This is a Node/fake-AudioContext test, not Android device playback.
- The existing application adapters still call CRI. The new engine is not yet wired into production, by design; doing so before the audio assets and lifecycle bridge are ready would break playback.

## Asset inventory observed in the copied MWP tree

Ordinary browser-decodable files currently present:
- `web/public/audio/needle drop+vinyls crackle.mp3`
- `web/public/audio/record placement.mp3`
- `web/public/audio/vinyl-surface-noise.ogg`
- Two RPG BGM MP3 files and two RPG SFX WAV files under `app/src/main/assets/cri-game-audio/`. The directory README identifies these as temporary build-test copies, not final release assets.

The copied tree also contains seven Pocket ADX files under `web/public/cri-audio/`. The current build workflow obtains additional original Pocket themes from source branches at build time. The RPG bank's required beatmap ADX files are not present as ordinary audio assets in the copied tree. ADX cannot be played by Web Audio directly and must be decoded/converted from the authorized original source files before switching production adapters.

## Current gate

The Web Audio engine is only a tested-by-design foundation until its tests actually run. Production migration remains blocked on obtaining the authorized original Pocket/RPG audio sources in a browser-decodable format and reproducing Android audio-focus/media-session behavior. Do not remove CRI JNI, importer, adapters, or workflow steps until these gates are resolved.

## Original Pocket asset preparation pipeline

- Added `review-apk/scripts/prepare-web-audio-assets.sh`. It copies the four original OGG music files and two original MP3 mechanical cues from the source audio branch, converts the original vinyl-crackle ADX and seven creator-owned official-theme ADX files to OGG with FFmpeg, then validates all fourteen outputs with ffprobe.
- Added root MWP workflow `.github/workflows/mwp-web-audio-assets.yml` to check out the source repository read-only, run the preparation script, and publish the generated assets as a short-retention CI artifact. The source repository is not modified. The successful run produced artifact `pocket-web-audio-assets` (28,818,969 bytes; SHA-256 `269e3a0cec4757079d02bf2f0e0dea3c5369e337f7cc1380a31272e2a1b512c5`), available until 2026-12-08.
- The RPG's temporary MP3/WAV files are deliberately excluded from this pipeline. RPG production audio remains a separate asset gate.
- The isolated Web Audio unit-test workflow completed successfully: https://github.com/Antarezka/MWP/actions/runs/46721430580
- The first asset-preparation attempt failed because FFmpeg was missing. The workflow was corrected to install FFmpeg, then rerun successfully: https://github.com/Antarezka/MWP/actions/runs/46721792772. The successful job completed all checkout, FFmpeg installation, asset preparation, and artifact upload steps. The generated artifact is CI output only; it has not yet been integrated into the app or listened to on an Android device.


## Immediate next implementation gates

1. Integrate the validated Pocket OGG/MP3 asset artifact into the application build in a reproducible way, without committing generated binaries unless the repository's asset policy requires it.
2. Replace the Pocket audio director's CRI calls while preserving custom imported tracks, playback controls, stylus/record sequencing, ambience, media controls, and Android audio focus/media-session behavior.
3. Obtain the actual original RPG production audio and beatmap assets in browser-decodable formats. The temporary RPG test MP3/WAV files are not acceptable substitutes.
4. Replace `game-audio.js` only after the production RPG asset manifest and lifecycle mapping are verified.
5. Only after both adapters and importer are migrated, remove the CRI JNI/SDK/build pipeline and update static assertions.


## Pocket adapter foundation (not yet wired into the app)

- Added `review-apk/web/src/pocket-web-audio-adapter.js` as the browser-side adapter boundary.
- It maps the eleven original Pocket music selections to the prepared OGG names, routes music / vinyl ambience / mechanical cues to isolated Web Audio buses, and provides play, pause/resume, previous/next, relative seek, mixer controls, and a browser-URL-only custom-track contract.
- Added `review-apk/test/pocket-web-audio-adapter.test.js` and extended the migration workflow to run both test files.
- CI run https://github.com/Antarezka/MWP/actions/runs/46722931238 completed successfully: all six tests passed (four adapter tests and two engine tests).
- This adapter is intentionally not connected to `main.js`: the Android importer currently stores custom WAV/ADX files in app-private storage and returns metadata without a WebView-readable URL. A secure read-only media URL bridge is required before custom imported tracks can work. The existing OS media-session/audio-focus behavior also remains in the native runtime and needs an explicit replacement/integration plan.
- The adapter's mechanical cue aliases are provisional mappings to the available original mechanical MP3s; they must be checked against the original Pocket interaction design before production wiring.


## Imported WAV delivery bridge (implementation in progress)

- Added a narrow WebView route at `https://pocket.local/custom-audio/<uuid>` for imported PCM WAV files only. It serves from the app-private `files/music` directory after validating the UUID and canonical parent path; Android file/content access remains disabled in WebView.
- `getCustomMusicLibrary()` now adds this browser URL only for imported entries marked `audio/wav` whose private WAV file exists. This includes MP3/other supported source formats that Android decodes to PCM WAV; original ADX imports remain excluded.
- The Pocket director now preserves the optional browser URL in custom-track metadata, and the Web Audio adapter accepts only HTTP(S)/blob URLs, never raw `file://` paths.
- Added a test for accepting the scoped browser URL while rejecting a raw Android file URL.
- This is a delivery bridge only. The production app still uses the CRI director, the importer still supports CRI ADX, and OS media-session/audio-focus integration is not yet migrated. Android compilation and on-device range/stream playback still need validation before switching the director.


## Custom Pocket WAV endpoint mapping

- The existing Android WebView asset client already exposes UUID-addressed imported WAV files at `https://pocket.local/custom-audio/<uuid>`, with canonical-path validation under the app-private music directory. The adapter now uses this exact endpoint for imported WAV records and retains the native track ID.
- The adapter explicitly excludes `CRI_ADX` / `.adx` imports from its Web Audio playlist. The current importer preserves ADX as ADX for the CRI runtime; the endpoint serves WAV only. Advertising ADX as playable would cause a 404 and is therefore intentionally prevented.
- This is still an adapter/test milestone, not production cutover. `main.js` still creates `createPocketAudioDirector`, the old CRI lifecycle and Android MediaSession/audio-focus path remain active, and no APK/device playback test has been performed.


## Latest adapter validation

- Added an explicit allowlist for custom Pocket records: only WAV records are exposed through the Web Audio adapter; CRI-only ADX records are omitted until a safe conversion path exists.
- Imported WAV records resolve to the app's UUID-addressed same-origin endpoint. External/custom arbitrary URLs are rejected.
- Latest CI run https://github.com/Antarezka/MWP/actions/runs/46758831329 completed successfully: **10/10 tests passed** (8 Pocket adapter tests + 2 Web Audio engine tests).
- This validates adapter mapping and URL policy in Node with a fake AudioContext. It does not validate WebView fetch/CORS/stream behavior, Android playback, app wiring, or removal of CRI.


## Browser bundle packaging validation

- Extended `.github/workflows/mwp-web-audio-assets.yml` to stage the generated 14 original Pocket browser-decodable files into the Vite public audio directory in the CI workspace, run the actual production Vite build, and verify representative OGG outputs in `dist/audio/`.
- Successful run: https://github.com/Antarezka/MWP/actions/runs/46759040616. FFmpeg preparation, staging, npm install, Vite production build, output assertions and both artifact uploads completed successfully. The build reported existing unresolved `/game-assets/pxl/anims/...` runtime asset warnings unrelated to audio; Vite completed successfully.
- Artifacts: `pocket-web-audio-assets` (28,819,021 bytes) and `pocket-web-audio-dist` (175,437,305 bytes), retained until 2026-12-08. These are CI artifacts, not committed app binaries and not an APK.
- Fixed decoded-buffer cache identity to use the source URL rather than playback-slot ID. This is required because Pocket reuses one music slot when switching between tracks. Added a regression test.
- Latest engine + adapter test run https://github.com/Antarezka/MWP/actions/runs/46759122211 passed **11/11 tests**.


## Pocket UI contract compatibility pass

- Updated `pocket-web-audio-adapter.js` to preserve the existing record-rack's synchronous `selectTrack()` acceptance contract. Playback is started asynchronously after the selection is accepted, so existing click handlers do not treat a Promise as a truthy success value.
- Added the state fields read by `main.js` (including loading, pause-pending, turntable, ambience, error, and startup status) and a guarded no-op for late CRI state callbacks during the staged cutover.
- Persisted selected track and Pocket mixer values using the existing localStorage keys, preserving user preferences across app restarts.
- Added two adapter tests for the synchronous selection contract and UI state shape. GitHub Actions run [46760386254](https://github.com/Antarezka/MWP/actions/runs/46760386254) completed successfully: **13/13 tests passed** (10 Pocket adapter tests + 3 Web Audio engine tests).
- This does not wire the adapter into `main.js`, replace Android MediaSession/audio focus, or remove CRI. The app continues using the existing CRI runtime until those compatibility gates are complete.


## Preference restoration verification

- The Web Audio adapter now restores the selected record and all three mixer values from the existing Pocket localStorage keys at construction time, applies those levels to the dedicated Web Audio buses before playback, and hydrates the imported WAV playlist before the first UI state read.
- A regression test caught that the initial implementation had not actually invoked the extracted custom-track hydrator or applied initial bus gains. The constructor path was corrected rather than weakening the test.
- Final validation on commit `33e4d2626a07411efb81a11dd7fc2ec370471475`: [GitHub Actions run 46760888051](https://github.com/Antarezka/MWP/actions/runs/46760888051) **SUCCESS — 14/14 tests passed** (11 Pocket adapter tests + 3 Web Audio engine tests).


### Pocket mixer lifecycle compatibility

- Restored selected Pocket record and all three saved mixer levels before the adapter is first read by the UI; the restored gains are applied to the Web Audio buses at adapter creation.
- Corrected pause/resume parity: the vinyl-surface ambience now pauses with music and resumes with it, matching the existing CRI runtime behavior. Previously the ambience loop could continue underneath a paused record.
- GitHub Actions: [46762142327](https://github.com/Antarezka/MWP/actions/runs/46762142327) passed the preference restoration coverage; [46762439639](https://github.com/Antarezka/MWP/actions/runs/46762439639) passed **15/15 tests**, including synchronized music/ambience pause and resume.
- Still not integrated into `main.js`; native MediaSession, audio focus, notification transport, app lifecycle, and custom-WAV WebView streaming remain separate cutover gates.


### Mechanical cue asset correction

- The source audio branch contains distinct original ADX sources for `needle-drop` and `record-placement`. The asset preparation script now converts those exact files to `needle-drop.ogg` and `record-placement.ogg` instead of reusing two MP3 files as cue stand-ins.
- The generated asset set remains **14 browser-decodable files**. The Vite production workflow now explicitly verifies both converted cue files are present in `dist/audio/`; run [46762756114](https://github.com/Antarezka/MWP/actions/runs/46762756114) passed asset preparation and the Vite build.
- The old CRI runtime names `door-chime` and `door-rattle`, but the source audio branch checked for this migration contains no corresponding source assets. The Web Audio adapter no longer aliases them to unrelated cues; they remain an explicit unresolved asset gap until the correct originals are supplied.
- Pocket startup state now reports `music`, `record-placement`, and `complete` for the existing turntable UI. The latest adapter suite [46762948995](https://github.com/Antarezka/MWP/actions/runs/46762948995) passed **17/17 tests**.
- This remains a compatibility foundation only. No production wiring or CRI removal has been performed.


### Asynchronous track-selection race guard

- The Web Audio engine now accepts an optional current-request guard and checks it after fetch/decode but before starting a source. Pocket supplies a generation guard so a slow, stale track load cannot start over a newer selection or after stop/dispose.
- Regression coverage: [46763199480](https://github.com/Antarezka/MWP/actions/runs/46763199480) passed **18/18 tests**, including a deliberately delayed fetch that completes after its selection has been superseded.
- This protects browser playback state, but does not replace native Android audio focus or MediaSession. Those still need a separate Android controller before Pocket can be switched over.


### Android audio-focus bridge foundation

- `MainActivity.onResume()` already dispatches `pocket:native-resume`; `main.js` now forwards that event to the active audio facade's optional Web Audio context-resume method.
- The Android CRI runtime now forwards audio-focus transitions to WebView as `pocket:audio-focus` events (`loss`, `loss-transient`, `duck`, `gain`). The Pocket Web Audio adapter handles transient pause/recovery, permanent-loss pause, and duck/restore while preserving the selected mixer levels.
- Fixed a mixer-gain issue: each source now plays at unity gain while the Pocket bus carries the slider level. This prevents the selected volume from being applied twice and becoming quieter than intended.
- The adapter also keeps the duck multiplier active if the user moves a mixer slider during an interruption.
- GitHub Actions [46763696094](https://github.com/Antarezka/MWP/actions/runs/46763696094) passed **23/23 JavaScript tests**, including focus-loss/recovery and mixer-duck coverage.
- The Android Java change has been reviewed against the existing runtime's imports and callback flow. The latest Vite production bundle also passed in [46763696137](https://github.com/Antarezka/MWP/actions/runs/46763696137), including checks for all 14 generated assets. The MWP branch still has no verified Android APK compile/device run. MediaSession metadata/notification ownership is not yet decoupled from the CRI runtime.


### Pocket ambience re-enable while paused

- Fixed a mixer/lifecycle edge case: if the user turns vinyl ambience off and then turns it back on while the record is paused, resuming playback now restarts the ambience loop instead of leaving the music playing alone.
- Regression coverage: [46764208657](https://github.com/Antarezka/MWP/actions/runs/46764208657) passed **24/24 tests**.

### One-shot Web Audio source completion

- Added an optional `onEnded` callback for non-looping Web Audio sources. This lets callers release one-shot effect handles when the browser reports the source has finished, rather than retaining every mechanical cue ID until app shutdown.
- Pocket mechanical cues now use this completion callback to remove finished IDs from the adapter's active-effect set.
- Regression coverage: [46764398278](https://github.com/Antarezka/MWP/actions/runs/46764398278) passed **25/25 tests**.
- Neither change switches production playback to Web Audio. The current `main.js` still creates the CRI-backed director; Android MediaSession extraction and actual WebView/APK playback remain open gates.


### Audio-focus interruption during pending loads

- Fixed a race where Android audio focus could be lost while a Pocket track was still fetching/decoding. The adapter now invalidates the pending request, enters a paused state, and prevents the stale load from starting after focus has moved elsewhere.
- On transient focus regain, if there is no paused Web Audio source to resume, the adapter starts a fresh source instead of incorrectly reporting playback as active with no sound.
- Regression coverage: [46764567830](https://github.com/Antarezka/MWP/actions/runs/46764567830) passed **26/26 tests**, including a deliberately delayed track load interrupted by focus loss.
- This is still JavaScript/fake-engine coverage. Native focus delivery has not yet been verified on an Android device.

### Pocket Web Audio production cutover — first integration pass

- `main.js` now constructs `createWebAudioEngine()` and `createPocketWebAudioAdapter()` instead of the CRI-backed Pocket director. Pocket built-in music and supported imported WAV playback now route through the browser Web Audio buses.
- Removed Pocket's CRI music-library prewarm call. The selected Web Audio track is fetched/decoded on demand.
- Restored turntable startup behavior in the adapter: a new music source starts on `pocketMusic`, the stylus cue uses `pocketMechanical`, and vinyl surface noise uses `pocketAmbience`. The startup sequence still publishes `music`, `record-placement`, and `complete`.
- Added app page-hide cleanup for the Web Audio adapter and engine. Activity resume and Android focus events continue to reach the adapter.
- Added Android bridge methods for Web Audio audio-focus request/release and MediaSession/notification metadata updates. The runtime now publishes the selected Web Audio title/status/position through the existing Android media session, and checks RPG native channels before releasing shared audio focus.
- Adapter integration and cue tests: the first focus-recovery run exposed an outdated assertion that counted all source types as music; the test now counts only the music source. GitHub Actions [46765633635](https://github.com/Antarezka/MWP/actions/runs/46765633635) passed **27/27 tests**. The Vite production asset/build workflow [46765633666](https://github.com/Antarezka/MWP/actions/runs/46765633666) also completed successfully, including FFmpeg conversion, public audio staging, Vite production build, and both asset/dist artifact uploads.

- Android focus release now checks the remaining native RPG channels and preserves shared focus if an RPG stream is still active. MediaSession state is updated from the Web Audio director; this Java bridge remains uncompiled in CI because this MWP copy has no Gradle wrapper or packaged CRI SDK inputs for an APK build.
- **Not complete:** Android Java/Gradle compilation and on-device playback are not yet verified; custom imported-WAV WebView fetch/streaming still needs an Android test; door-chime/door-rattle original assets are still missing; RPG audio remains CRI-backed, so CRI SDK/runtime/build removal is not permitted yet.
### Floating bubble and mini-window compatibility audit

- Audited the Android `PocketFloatingWindow` and `PocketFloatingService` transitions against the Web Audio cutover.
- **Bubble mode:** the existing `pocket:render-mode` handler pauses only the Anime.js visual renderer and the RPG visual suspension hook. It does not pause, stop, or dispose the Web Audio engine. The Android Activity is moved to the background only after the bubble overlay is confirmed visible; the same WebView remains alive.
- **Mini-window mode:** Android reparents the same WebView into the overlay. Entering mini-window mode dispatches `pocket:render-mode=window`; returning to full-screen dispatches `full`. Both modes now explicitly request Web Audio context resume, covering Android/WebView context suspension during reparenting.
- **Bubble-to-mini-window return:** tapping the bubble launches the existing Activity intent; `onResume()` handles the floating launch intent and opens the mini-window. The WebView receives the native-resume event before/around the mode transition, which also resumes Web Audio.
- `pagehide` cleanup remains limited to actual document teardown; neither ordinary backgrounding nor moving the same WebView between the Activity and overlay should trigger adapter disposal.
- Added a regression test for Android focus request/release, MediaSession state publication, and AudioContext resume. GitHub Actions [46766646118](https://github.com/Antarezka/MWP/actions/runs/46766646118) passed **28/28 tests**.
- **Validation boundary:** this is source-level transition inspection plus Node/fake-engine tests. It is not a live Android bubble/mini-window playback test. APK build and physical-device checks are still required to verify that Android does not suspend Web Audio unexpectedly while the Activity is backgrounded, and to verify touch/overlay behavior on-device.


### Separate app-menu, game-menu, and gameplay BGM transitions

The two hand-offs are separate and must not be conflated:

1. **App Main Menu → Game Main Menu:** selecting the Game route fades out only the app-shell Main Menu BGM (`audioDirector.stop(1100)`). The Game's initial loading scene runs; when `showMenu()` displays the RPG Game Main Menu, it starts the RPG's own `menu` BGM. That is the music heard while the Game Main Menu is open.
2. **Game Main Menu → Gameplay:** selecting New Game or Continue fades out only the RPG Game Main Menu `menu` BGM (`music.stop(0.55)`). The gameplay-entry loading transition then prepares the character and destination world. The gameplay `day` BGM starts only after the destination world has been initialized, rendered for two frames, and the loading curtain has faded away.

- New Game and Continue share that dedicated gameplay-entry loading transition. The app-shell Main Menu BGM is not part of this second hand-off.
- Progress is reported by the character-model decoder, destination-area preparation (including zone creature portraits and NPC models), and gameplay initialization. The weighted progress aggregator is monotonic and clamps stage reports; its weights are an estimate of work share, not a byte-accurate estimate of remaining wall-clock time.
- Continue preloads the saved destination area and constructs the engine directly on that world. It no longer starts gameplay music and then asynchronously travels from Home to the saved area.
- The loading scene has a minimum presentation window, a fade-out, duplicate-entry protection, and Retry / Back to Menu handling if preparation fails.
- The transition follows the common scene-change pattern documented by the Japanese RPG Maker Guild and Chinese Unity game-development community: show the loader before work, preload required assets, wait for the new scene to be active and rendered, apply a minimum display duration, then remove the loader and begin scene audio. See [Japanese loading-scene guidance](https://guild.rpgmakerofficial.com/t/topic/2886?tl=ja) and [Chinese scene-manager guidance](https://www.unitykit.cn/interview/xz/81.%E5%9B%BE%E5%BD%A2%E3%80%81%E5%BC%95%E6%93%8E%E5%BF%85%E8%83%8C.html).
- Validation: Node tests cover the weighted progress calculation. The Vite production build completed successfully for the loading-transition code at commit `75252d66a9a4a1e9a907dff4c21692eb74ee781c`; the expanded CI test run for the weighted progress tests is tracked separately. This does not establish Android APK or device playback validation.
