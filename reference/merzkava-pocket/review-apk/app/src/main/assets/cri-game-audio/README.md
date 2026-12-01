# Dedicated RPG audio bank — temporary build test

This folder currently contains **temporary test copies only**. The owner has
provided the final/actual BGM and SFX separately to Claude. Do not treat any
audio file uploaded here as the final approved source, and do not replace the
separately supplied production assets with these test copies.

The Android build stages only `*.adx`, `*.mp3`, and `*.wav` from this folder into
`dist/cri-game-audio` before asset packaging. The README itself is not bundled.
The runtime copies those files into its private RPG audio directory.

## Temporary BGM mapping

| Game track key | Test-only file | Intended test path |
|---|---|---|
| `menu` | `(Beiming Familia) Bgm-day cycle 3.mp3` | Main Menu preview |
| `day` | `The Unfortunate Sleeping God.mp3` | In-game exploration preview |
| `beatmap1–5` | Not supplied in this test upload | Remain unavailable until test or final beatmap assets are supplied |

These mappings exist only to let the owner hear the uploaded samples in a test
build. They are not a final track assignment or an approval of the samples for
the production game.

## Temporary SFX mapping

| Cue ID | Test-only file | Dedicated game channel |
|---|---|---|
| `sound_pressure` | `sound pressure.wav` | Combat |
| `guanghuang_show_start_up` | `guanghuang show_start up.wav` | World |

Other cue IDs continue to expect `<cue-id>.adx` until their own files are supplied
and mapped. Footstep surface/terrain selection is still a separate task.

## Decode and isolation

- ADX uses the existing CRI ADX-to-PCM preparation path.
- MP3 and WAV test inputs are decoded to PCM16 WAV using Android MediaCodec, then
  played by CRI through dedicated RPG player channels 6–17.
- Pocket vinyl/music/effect players remain isolated on channels 0–5.
- RPG test files never fall back to Pocket's music or effect library.

No native compile, playback, loop/fade, audio-focus, or device test is claimed
by this source change. The temporary files are included to support the owner's
next local build review only.
