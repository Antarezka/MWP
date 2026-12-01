import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const gameAudioSource = readFileSync(new URL("../web/src/game/game-audio.js", import.meta.url), "utf8");
const runtimeSource = readFileSync(new URL("../app/src/main/java/com/merzkava/pocket/review/PocketCriAudioRuntime.java", import.meta.url), "utf8");
const bridgeSource = readFileSync(new URL("../app/src/main/java/com/merzkava/pocket/review/PocketNativeBridge.java", import.meta.url), "utf8");
const nativeSource = readFileSync(new URL("../app/src/main/cpp/cri_audio_jni.cpp", import.meta.url), "utf8");
const bankReadme = readFileSync(new URL("../app/src/main/assets/cri-game-audio/README.md", import.meta.url), "utf8");
const workflowSource = readFileSync(new URL("../../.github/workflows/pocket-design-review-apk.yml", import.meta.url), "utf8");

test("RPG BGM keys map to their dedicated test-bank assets without Pocket theme fallback", async () => {
  const { GAME_BGM_TRACKS, gameAudioNative } =
    await import("../web/src/game/game-audio.js?track-map-test");
  assert.deepEqual(GAME_BGM_TRACKS, {
    menu: "menu",
    beatmap1: "beatmap1",
    beatmap2: "beatmap2",
    beatmap3: "beatmap3",
    beatmap4: "beatmap4",
    beatmap5: "beatmap5",
    day: "day"
  });
  const expectedAssets = {
    menu: "(Beiming Familia) Bgm-day cycle 3.mp3",
    beatmap1: "beatmap1.adx",
    beatmap2: "beatmap2.adx",
    beatmap3: "beatmap3.adx",
    beatmap4: "beatmap4.adx",
    beatmap5: "beatmap5.adx",
    day: "The Unfortunate Sleeping God.mp3"
  };
  for (const [track, filename] of Object.entries(expectedAssets)) {
    assert.ok(runtimeSource.includes('GAME_BGM_ASSETS.put("' + track + '", "' + filename + '")'));
    if (track.startsWith("beatmap")) {
      assert.match(bankReadme, /beatmap1–5/);
    } else {
      assert.ok(bankReadme.includes(filename));
    }
  }
  assert.equal(typeof gameAudioNative, "function");
  assert.doesNotMatch(gameAudioSource, /officialtheme[1-7]|merzkava-official-theme/i);
});

test("Pocket CRI bridge exposes twelve RPG channels in eighteen total player slots", () => {
  for (const method of [
    "criGameEnter", "criGamePlay", "criGameSfx", "criGameTimeMs",
    "criGamePause", "criGameStop", "criGameVolume", "criGameDuck", "criGameExit"
  ]) {
    assert.ok(bridgeSource.includes(method), "PocketNativeBridge must expose " + method);
  }
  assert.match(nativeSource, /kChannelCount\s*=\s*18/);
  assert.match(runtimeSource, /GAME_CHANNEL_MUSIC\s*=\s*6/);
  assert.match(runtimeSource, /GAME_CHANNEL_UI\s*=\s*7/);
  assert.match(runtimeSource, /GAME_CHANNEL_COMBAT\s*=\s*8/);
  assert.match(runtimeSource, /GAME_CHANNEL_WORLD\s*=\s*9/);
  assert.match(runtimeSource, /GAME_CHANNEL_FOOTSTEPS\s*=\s*10/);
  assert.match(runtimeSource, /GAME_CHANNEL_AMBIENCE\s*=\s*11/);
  assert.match(runtimeSource, /GAME_CHANNEL_CINEMATIC\s*=\s*17/);
  assert.match(runtimeSource, /GAME_CHANNELS\s*=\s*\{/);
  assert.match(runtimeSource, /copyBundledGameAudio\(\)/);
  assert.ok(runtimeSource.includes('new File(activity.getFilesDir(), "cri-audio-pcm")'));
  assert.match(runtimeSource, /No dedicated RPG audio assets are packaged/);
  assert.match(runtimeSource, /gamePausedByFocusLoss = false;/);
  assert.match(runtimeSource, /prepareGameAudioForCri\(file, GAME_CHANNEL_MUSIC/);
  assert.match(runtimeSource, /prepareGameAudioForCri\(file, channel/);
  assert.match(runtimeSource, /GAME_CHANNEL_MUSIC,\s*wav,\s*FORMAT_WAVE/);
  assert.match(workflowSource, /kChannelCount = 18/);
});

test("RPG audio never calls Pocket vinyl methods or browser audio playback", () => {
  assert.doesNotMatch(gameAudioSource, /criPlayTrack|criPlayEffect|criPauseMusic|criStopMusic|criSetVolume/);
  assert.doesNotMatch(gameAudioSource, /criGamePlay.*officialtheme|officialtheme.*criGamePlay/i);
  assert.doesNotMatch(gameAudioSource, /new\s+Audio\s*\(|AudioContext|webkitAudioContext|createElement\s*\(\s*["']audio/);
  assert.match(gameAudioSource, /call\(\s*"criGamePlay"/);
  assert.match(gameAudioSource, /call\("criGameSfx"/);
  assert.match(gameAudioSource, /call\("criGameTimeMs"\)/);
  assert.match(gameAudioSource, /if \(hidden\) call\("criGamePause", true\)/);
  assert.match(gameAudioSource, /call\("criGameDuck", duck, 900\)/);
  assert.match(runtimeSource, /gameSetMusicDuck\(float value, int durationMs\)/);
  assert.match(runtimeSource, /requestMusicFocus\(\);/);
  assert.match(runtimeSource, /gamePausedByFocusLoss/);
  assert.match(runtimeSource, /gameResumeAfterFocusLoss/);
  assert.match(runtimeSource, /if \(!musicStreamActive && !ambienceStreamActive\) abandonMusicFocus\(\);/);
  assert.match(gameAudioSource, /RPG audio uses channels 6–17/);
  assert.match(runtimeSource, /CHANNEL_MUSIC\s*=\s*0/);
  assert.match(runtimeSource, /CHANNEL_DOOR_RATTLE\s*=\s*5/);
  assert.match(runtimeSource, /GAME_CHANNEL_MUSIC\s*=\s*6/);
});

test("Game adapter sends music, SFX, pause and volume calls through the RPG bridge", async () => {
  const originalWindow = globalThis.window;
  const originalCustomEvent = globalThis.CustomEvent;
  const originalPerformance = globalThis.performance;
  const listeners = new Map();
  const calls = [];
  const native = {
    criGameEnter() { calls.push(["enter"]); return true; },
    criGamePlay(id, loop, fromMs, fadeMs, volume) {
      calls.push(["play", id, loop, fromMs, fadeMs, volume]); return true;
    },
    criGameSfx(id, volume) { calls.push(["sfx", id, volume]); return true; },
    criGameTimeMs() { return 12345; },
    criGamePause(paused) { calls.push(["pause", paused]); return true; },
    criGameStop(fade) { calls.push(["stop", fade]); return true; },
    criGameVolume(volume, fade) { calls.push(["volume", volume, fade]); return true; },
    criGameDuck(multiplier, fade) { calls.push(["duck", multiplier, fade]); return true; },
    criGameExit() { calls.push(["exit"]); }
  };

  globalThis.CustomEvent = class CustomEvent {
    constructor(type, options = {}) { this.type = type; this.detail = options.detail; }
  };
  globalThis.window = {
    PocketNative: native,
    addEventListener(type, callback) {
      const set = listeners.get(type) || new Set();
      set.add(callback);
      listeners.set(type, set);
    },
    removeEventListener(type, callback) {
      listeners.get(type)?.delete(callback);
    },
    dispatchEvent(event) {
      for (const callback of listeners.get(event.type) || []) callback(event);
      return true;
    }
  };
  globalThis.performance = { now: () => 1000 };

  try {
    const { createAudio, createMusic, gameAudioNative } =
      await import("../web/src/game/game-audio.js?adapter-runtime-test");
    assert.equal(gameAudioNative(), true);

    const audio = createAudio(() => ({ sfx: 60 }));
    assert.equal(audio.tap(), true);
    assert.ok(calls.some(call => call[0] === "sfx" && call[1] === "tap" && call[2] === 0.6));
    assert.equal(audio.pressure(), true);
    assert.ok(calls.some(call => call[0] === "sfx" && call[1] === "sound_pressure"));

    const music = createMusic({ base: "/", getOpts: () => ({ music: 50 }) });
    assert.ok(calls.some(call => call[0] === "enter"));
    const menuHandle = music.play("menu");
    assert.ok(menuHandle);
    assert.ok(calls.some(call => call[0] === "play" && call[1] === "menu" && call[2] === true));
    assert.equal(menuHandle.currentTime, 12.345);

    music.play("day");
    assert.ok(calls.some(call => call[0] === "play" && call[1] === "day"));
    music.play("beatmap3", { from: 4.5, fade: 0.2 });
    assert.ok(calls.some(call => call[0] === "play" && call[1] === "beatmap3" && call[3] === 4500 && call[4] === 200));

    window.dispatchEvent(new CustomEvent("pocket:render-mode", { detail: { mode: "bubble" } }));
    assert.ok(calls.some(call => call[0] === "pause" && call[1] === true));
    music.mood(0.65);
    assert.ok(calls.some(call => call[0] === "duck" && call[1] === 0.65 && call[2] === 900));
    music.play("beatmap4");
    assert.ok(calls.some(call => call[0] === "play" && call[1] === "beatmap4"));
    assert.deepEqual(calls.filter(call => call[0] === "pause").at(-1), ["pause", true],
      "a new track must inherit bubble-mode pause");

    music.stop(0.25);
    assert.ok(calls.some(call => call[0] === "stop" && call[1] === 250));
    music.destroy();
    assert.ok(calls.some(call => call[0] === "exit"));
    assert.equal(listeners.get("pocket:render-mode")?.size || 0, 0);
    audio.destroy();
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    if (originalCustomEvent === undefined) delete globalThis.CustomEvent;
    else globalThis.CustomEvent = originalCustomEvent;
    if (originalPerformance === undefined) delete globalThis.performance;
    else globalThis.performance = originalPerformance;
  }
});
