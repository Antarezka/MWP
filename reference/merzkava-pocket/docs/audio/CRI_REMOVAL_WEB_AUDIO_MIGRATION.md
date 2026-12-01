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
