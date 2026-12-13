# Game audio (Nia area): BGM, effects and the hand-over with the app BGM

Scope: everything after the Game Login Gate (game main menu + in-game). The app's own BGM / vinyl / login music / sound effects are Jin's area and are not edited here.
Code: `android/app/src/main/assets/game/src/audio/{plan,engine}.js`, `src/game-audio.js` (adapter), `boot.js` (`MWPGame.fadeOut`), host hook in `index.html` (`MWP game host` script).

## Decision

CRIWARE ADX is gone from the game (ADR-002). The game has its own **Web Audio engine inside the game iframe**: lighter (no native service, no media notification, no second decoder), more responsive (first sound ~230 ms after `play()` in Chromium, one small decode) and sample-accurate on the AudioContext clock, which the Aura Repulsion rhythm game needs.
The app's native audio service was rejected for game BGM: it always loops, has no seek, `playAudioSfx` only accepts `needle` / `placement`, it shows a media notification and shares state with the turntable UI.

## What ships (`tools/audio/make-game-audio.py`, reproducible)

| id | source (owner's zip) | length | use |
|---|---|---|---|
| `menu` | Game Main Menu BGM (not for the app main menu) | 189.504 s | game main menu, loops |
| `day` | in-game day-cycle BGM | 232.363 s | world, loops |
| `beat1`..`beat5` (alias `beatmap1`..`5`) | bgm-beatmap-1..5 | 195.07 / 201.13 / 206.25 / 186.71 / 186.20 s | Aura Repulsion, ids match `game-data/beats.json` |
| cues `pressure`, `guanghuan` | sound_pressure.wav, guanghuang_show_start_up.wav | 2.0 s each | story cues |

* Each song is decoded to 48 kHz stereo and cut into 20 s chunks, every chunk stored with 0.3 s of extra audio on each side (Ogg Vorbis q4, ~99 kbps average). Total 16.6 MB (the 7 MP3s were ~27 MB).
* Why chunks: a decoded 3 min song is ~70 MB of Float32 in a WebView; the streamer holds the current + next chunk (~16 MB) and starts after decoding ~20 s of audio instead of the whole song.
* Why overlap: neighbouring chunks contain identical audio in the shared 0.6 s window, so a linear crossfade there rebuilds the song exactly (gains sum to 1). Measured: lag 0 samples, error at joins = error elsewhere (ratio 0.97, i.e. codec noise only, 21 dB SNR like a whole-file encode at the same quality). The MP3 -> Vorbis step is lossy; if the masters become available, re-run the script with `--quality 5`.
* UI effects (`tap tick ok no thud coin`) are synthesised with oscillators: nothing to download, ~0 ms to start. `pressure` / `guanghuan` are real recordings.

## Engine behaviour

* `play(name, { loop, from, fade, floor, restart })` keeps the old CRI call shape. `from` seeks (aura's `plan.from`), `fade` = equal-power crossfade with the track that was playing (default 0.9 s), `floor` = volume the Music slider cannot go below (beat songs use 0.35). A second `play` of the same looping track is a no-op (returns the same handle).
* Loop join: 1.2 s equal-power crossfade of the end into the start (different material). Chunk joins: linear (identical material). Track change: equal-power.
* The returned handle behaves like the parts of `HTMLMediaElement` that `aura.js` uses: `addEventListener("playing" | "ended")`, `paused`, `readyState`, `currentTime` (song seconds, output latency compensated) - so the rhythm game's clock needs no change.
* `mood(v)` ducks the whole music bus (night 0.65, ~0.9 s ramp); Music slider 0 plays nothing and resumes when the slider goes up; `suspend(on)` suspends the context (hidden page, Floating Control, Bubble Mode).
* `preload("day")` decodes the first chunk while the player reads the menu, so entering the world starts instantly.
* AudioContext starts suspended until a user gesture: the parent page's tap normally already granted it (same origin), otherwise the first tap/key in the game unlocks it.
* No `<audio>`, no blob URLs, no workers: it runs under the app's CSP (`connect-src 'self'` for `fetch`).

## Hand-over with the app BGM (host script, public bridge only)

* Entering the game: the host observes `MWPAudioPlayerState` (pass-through wrapper, the app's code is not edited), asks `MWPNative.requestAudioSnapshot()`, and if the app BGM was playing calls `pauseAudioPlayback(500)`. If no answer comes in 700 ms it pauses anyway and does not resume later. While the game is open a late "playing" update is paused again.
* Leaving the game (EXIT, Android Back, Floating Control, any other view): the game music fades out 450 ms (`MWPGame.fadeOut`), then, only if the app BGM was playing before, `window.MWPStartAutomaticAudio?.()` brings it back.
* **For Jin**: nothing in the app audio block was changed. The host relies on `window.MWPAudioPlayerState`, `MWPNative.requestAudioSnapshot / pauseAudioPlayback` and `window.MWPStartAutomaticAudio` keeping their current names and meaning.

## How the references compare (what the sources actually say)

Searched for Japanese, Chinese and Korean practice; the findings are limited to what could be read.

* **Japan** (Unity Audio Mixer note, uhiyama-lab): equal-power crossfade with sin/cos ("linear sounds thin in the middle"), 2 s example crossfade, snapshot transitions 1.5 s into combat / 2.0 s back, ducking release 300-800 ms, and do not re-trigger a crossfade mid-fade. Engine: equal-power for different material, `mood` ramp ~0.9 s, a track that is replaced keeps fading on its own, so a quick re-trigger never cuts a loud track. Per-call `fade` lets scenes choose 1.5-2 s (aura already uses 1.4 s back to `day`).
* **China** (Audiokinetic, Condor Heroes): a "world conductor" with data-table rules and priorities; scene music is lowest priority and is suspended in combat; new area music only after the player stayed a set time and after a quiet interval (30-40% of scene music time is silence); transitions can sync to musical measures with stingers; time-of-day evolves inside one track. No fade numbers are published, and it is not described as a mobile game. Not built yet: area music with dwell time, quiet gaps and bar-synced switches belong with the area/world work; the engine's session model (priority = the newest `play`, old one fades) is the base for it.
* **Korea**: the Korean-language Audiokinetic pages found were translations of English articles (e.g. Plarium's mobile audio article), so no Korea-specific practice could be established. That article's mobile advice is followed: Vorbis for music, streaming for long tracks to save RAM, tiny synthesised/ADPCM-class UI sounds, voice limits (the engine caps simultaneous effect voices at 10), and keep audio near ~10% of the build (ours: 16.6 MB).

Sources: <https://uhiyama-lab.com/en/notes/unity/unity-audio-mixer-dynamic-music/>, <https://audiokinetic.com/zh/blog/condor-heroes>, <https://www.audiokinetic.com/ko/blog/mobile-audio-challenges-and-solutions>.

## Checks

* `node tools/harness/audio-assets.js android/app/src/main/assets` (CI): manifest vs files, Vorbis headers, size, beat durations, planner invariants, no CRIWARE / `<audio>` / worker / blob use in the game code.
* `node tools/harness/audio-game.js android/app/src/main/assets` (Chromium, local): engine rendered offline against the song rebuilt from the chunks - max error 2.4e-8 outside the joins (sample accurate) for start, seek inside a chunk, seek inside an overlap, loop join, end of song; real-time AudioContext: events, `currentTime`, crossfade, slider, SFX, cues, suspend, destroy.
* `node tools/harness/game.js ...`: the real hand-off in the app shell: one AudioContext in the game iframe, chunks scheduled, app BGM paused on entry and restored on exit, no CSP violations.
* Not measured: real A51 latency / CPU / battery, Bluetooth output latency (`outputLatency` is used when the WebView reports it), WebView's decoder on every Android version.
