import test from "node:test";
import assert from "node:assert/strict";
import { createPocketWebAudioAdapter } from "../web/src/pocket-web-audio-adapter.js";

function fakeEngine() {
  const calls = [];
  const paused = new Set();
  return {
    calls,
    async play(options) { calls.push(["play", options]); },
    stop(id, fade) { calls.push(["stop", id, fade]); return true; },
    pause(id) { calls.push(["pause", id]); paused.add(id); return true; },
    async resumeTrack(id, options) { calls.push(["resume", id, options]); paused.delete(id); return true; },
    currentTime() { return 12; },
    async resume() { calls.push(["context-resume"]); return true; },
    setBusVolume(name, value, duration) { calls.push(["volume", name, value, duration]); }
  };
}

test("Pocket adapter maps original music to its isolated music bus", async () => {
  const engine = fakeEngine();
  const adapter = createPocketWebAudioAdapter({ engine });
  assert.equal(await adapter.startPlayback(), true);
  const play = engine.calls.find(call => call[0] === "play");
  assert.equal(play[1].url, "/audio/happy.ogg");
  assert.equal(play[1].bus, "pocketMusic");
  assert.equal(play[1].loop, true);
});

test("Pocket playback adds stylus contact and vinyl ambience on their own buses", async () => {
  const engine = fakeEngine();
  const adapter = createPocketWebAudioAdapter({ engine });
  assert.equal(await adapter.startPlayback(), true);
  const plays = engine.calls.filter(call => call[0] === "play");
  assert.ok(plays.some(call => call[1].id === "pocket:music" && call[1].bus === "pocketMusic"));
  assert.ok(plays.some(call => call[1].id.startsWith("pocket:effect:stylus-drop:") && call[1].bus === "pocketMechanical"));
  assert.ok(plays.some(call => call[1].id === "pocket:vinyl-ambience" && call[1].bus === "pocketAmbience"));
});

test("Pocket adapter pauses/resumes and keeps mixer buses separate", async () => {
  const engine = fakeEngine();
  const adapter = createPocketWebAudioAdapter({ engine });
  await adapter.startPlayback();
  assert.equal(await adapter.toggleNeedle(), true);
  assert.equal(await adapter.startPlayback(), true);
  await adapter.setMusicVolume(50);
  await adapter.setAmbienceVolume(25);
  assert.ok(engine.calls.some(call => call[0] === "volume" && call[1] === "pocketMusic"));
  assert.ok(engine.calls.some(call => call[0] === "volume" && call[1] === "pocketAmbience"));
});

test("Pocket adapter rejects custom tracks without browser-readable URLs", () => {
  const adapter = createPocketWebAudioAdapter({ engine: fakeEngine() });
  adapter.updateCustomTracks([{ id: "12345678-1234-1234-1234-123456789abc", title: "Local", url: "/private/file.wav" }]);
  assert.equal(adapter.getTracks().some(track => track.custom), false);
});

test("Pocket adapter routes mechanical cues to a dedicated bus", async () => {
  const engine = fakeEngine();
  const adapter = createPocketWebAudioAdapter({ engine });
  assert.equal(await adapter.playEffect("record-placement"), true);
  const play = engine.calls.find(call => call[0] === "play");
  assert.equal(play[1].bus, "pocketMechanical");
  assert.equal(play[1].url, "/audio/record-placement.ogg");
});

test("Pocket adapter accepts only browser-readable imported WAV URLs", () => {
  const adapter = createPocketWebAudioAdapter({ engine: fakeEngine() });
  adapter.updateCustomTracks([
    { id: "12345678-1234-1234-1234-123456789abc", title: "Imported WAV", extension: "WAV", url: "https://pocket.local/custom-audio/12345678-1234-1234-1234-123456789abc" },
    { id: "abcdefab-cdef-abcd-efab-cdefabcdefab", title: "Native path", extension: "WAV", url: "file:///data/user/0/app/files/music/track.wav" }
  ]);
  const tracks = adapter.getTracks().filter(track => track.custom);
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0].url, "https://pocket.local/custom-audio/12345678-1234-1234-1234-123456789abc");
});

test("Pocket adapter resolves imported UUID WAV records through the Android safe endpoint", () => {
  const adapter = createPocketWebAudioAdapter({ engine: fakeEngine() });
  adapter.updateCustomTracks([{
    id: "12345678-1234-1234-1234-123456789abc",
    title: "Imported WAV",
    extension: "WAV",
    mimeType: "audio/wav"
  }]);
  const track = adapter.getTracks().find(item => item.custom);
  assert.ok(track);
  assert.equal(track.nativeId, "12345678-1234-1234-1234-123456789abc");
  assert.equal(track.url, "https://pocket.local/custom-audio/12345678-1234-1234-1234-123456789abc");
});

test("Pocket adapter rejects custom audio URLs outside the app-private endpoint", () => {
  const adapter = createPocketWebAudioAdapter({ engine: fakeEngine() });
  adapter.updateCustomTracks([{
    id: "12345678-1234-1234-1234-123456789abc",
    url: "https://attacker.example/audio.wav"
  }]);
  assert.equal(adapter.getTracks().some(track => track.custom), false);
});

test("Pocket adapter does not advertise CRI-only imported ADX as Web Audio playable", () => {
  const adapter = createPocketWebAudioAdapter({ engine: fakeEngine() });
  adapter.updateCustomTracks([{
    id: "12345678-1234-1234-1234-123456789abc",
    title: "ADX import",
    extension: "ADX",
    playbackType: "CRI_ADX"
  }]);
  assert.equal(adapter.getTracks().some(track => track.custom), false);
});


test("Pocket adapter preserves the synchronous selection contract used by the record rack", async () => {
  const engine = fakeEngine();
  const adapter = createPocketWebAudioAdapter({ engine });
  const accepted = adapter.selectTrack("chill");
  assert.equal(accepted, true);
  assert.equal(adapter.getState().track, "chill");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(adapter.getState().status, "playing");
});

test("Pocket adapter exposes the state fields consumed by the existing Pocket UI", () => {
  const adapter = createPocketWebAudioAdapter({ engine: fakeEngine() });
  const state = adapter.getState();
  for (const field of [
    "title", "status", "error", "pausePending", "startupSequence",
    "isPlaying", "isStarting", "isLoading", "isPaused",
    "needleDown", "motorRunning", "ambienceStatus",
    "musicVolume", "ambienceVolume", "effectsVolume", "tracks"
  ]) assert.ok(Object.hasOwn(state, field), "missing UI state field: " + field);
  assert.equal(adapter.updateNativeState("music", "playing"), false);
});


test("Pocket adapter restores the saved record and mixer levels on creation", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map([
    ["mp-audio-track", "chill"],
    ["mp-audio-music-volume", "42"],
    ["mp-audio-ambience-volume", "0"],
    ["mp-audio-effects-volume", "91"]
  ]);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem(key) { return values.has(key) ? values.get(key) : null; },
      setItem(key, value) { values.set(key, String(value)); }
    }
  });
  try {
    const engine = fakeEngine();
    const adapter = createPocketWebAudioAdapter({ engine });
    const state = adapter.getState();
    assert.equal(state.track, "chill");
    assert.equal(state.musicVolume, 42);
    assert.equal(state.ambienceVolume, 0);
    assert.equal(state.effectsVolume, 91);
    assert.ok(engine.calls.some(call => call[0] === "volume" && call[1] === "pocketMusic" && Math.abs(call[2] - 0.42) < 1e-9), JSON.stringify(engine.calls));
    assert.ok(engine.calls.some(call => call[0] === "volume" && call[1] === "pocketAmbience" && Math.abs(call[2]) < 1e-9));
    assert.ok(engine.calls.some(call => call[0] === "volume" && call[1] === "pocketMechanical" && Math.abs(call[2] - 0.91) < 1e-9));
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  }
});


test("Pocket pause and resume keeps vinyl ambience in sync with music", async () => {
  const engine = fakeEngine();
  const adapter = createPocketWebAudioAdapter({ engine });
  assert.equal(await adapter.startStartupSequence(), true);
  assert.equal(adapter.getState().ambienceStatus, "playing");
  assert.equal(await adapter.toggleNeedle(), true);
  assert.ok(engine.calls.some(call => call[0] === "pause" && call[1] === "pocket:music"));
  assert.ok(engine.calls.some(call => call[0] === "pause" && call[1] === "pocket:vinyl-ambience"));
  assert.equal(await adapter.startPlayback(), true);
  assert.ok(engine.calls.some(call => call[0] === "resume" && call[1] === "pocket:music"));
  assert.ok(engine.calls.some(call => call[0] === "resume" && call[1] === "pocket:vinyl-ambience"));
});


test("Pocket adapter uses distinct converted original mechanical cues and does not alias missing door sounds", async () => {
  const engine = fakeEngine();
  const adapter = createPocketWebAudioAdapter({ engine });
  assert.equal(await adapter.playEffect("stylus-drop"), true);
  assert.equal(await adapter.playEffect("record-placement"), true);
  assert.equal(await adapter.playEffect("door-chime"), false);
  assert.equal(await adapter.playEffect("door-rattle"), false);
  const urls = engine.calls.filter(call => call[0] === "play").map(call => call[1].url);
  assert.ok(urls.includes("/audio/needle-drop.ogg"));
  assert.ok(urls.includes("/audio/record-placement.ogg"));
  assert.equal(urls.length, 2);
});


test("Pocket startup sequence publishes music, record-placement, and completion states", async () => {
  const observed = [];
  const adapter = createPocketWebAudioAdapter({
    engine: fakeEngine(),
    onState: state => observed.push(state.startupSequence)
  });
  assert.equal(await adapter.startStartupSequence(), true);
  assert.ok(observed.includes("music"));
  assert.ok(observed.includes("record-placement"));
  assert.equal(adapter.getState().startupSequence, "complete");
  assert.equal(await adapter.startStartupSequence(), false);
});


test("Pocket audio fades out cleanly when handing playback to the game menu", async () => {
  const engine = fakeEngine();
  const nativeCalls = [];
  const native = {
    requestWebAudioFocus() { nativeCalls.push(["focus-request"]); return true; },
    releaseWebAudioFocus() { nativeCalls.push(["focus-release"]); },
    updateWebAudioMediaState(title, state, position) {
      nativeCalls.push(["media", title, state, position]);
    }
  };
  const adapter = createPocketWebAudioAdapter({ engine, native });
  assert.equal(await adapter.startStartupSequence(), true);
  await adapter.stop(1100);
  assert.ok(engine.calls.some(call => call[0] === "stop" && call[1] === "pocket:music" && call[2] === 1100));
  assert.ok(engine.calls.some(call => call[0] === "stop" && call[1] === "pocket:vinyl-ambience" && call[2] === 1100));
  assert.equal(adapter.getState().status, "idle");
  assert.ok(nativeCalls.some(call => call[0] === "focus-release"));
  assert.ok(nativeCalls.some(call => call[0] === "media" && call[2] === "idle"));
});

test("Pocket adapter can resume its Web Audio context after Android Activity resume", async () => {
  const engine = fakeEngine();
  const adapter = createPocketWebAudioAdapter({ engine });
  assert.equal(await adapter.resumeAudioContext(), true);
  assert.ok(engine.calls.some(call => call[0] === "context-resume"));
});


test("Pocket mixer gain is applied once at the bus, not again at each source", async () => {
  const engine = fakeEngine();
  const adapter = createPocketWebAudioAdapter({ engine });
  await adapter.startPlayback();
  const music = engine.calls.find(call => call[0] === "play" && call[1].id === "pocket:music");
  assert.equal(music[1].volume, 1);
  const musicBus = engine.calls.find(call => call[0] === "volume" && call[1] === "pocketMusic");
  assert.equal(musicBus[2], 0.68);
});

test("Pocket audio focus loss pauses music and ambience, then transient gain resumes them", async () => {
  const engine = fakeEngine();
  const adapter = createPocketWebAudioAdapter({ engine });
  await adapter.startStartupSequence();
  assert.equal(await adapter.handleAudioFocusChange("loss-transient"), true);
  assert.equal(adapter.getState().status, "paused");
  assert.ok(engine.calls.some(call => call[0] === "pause" && call[1] === "pocket:music"));
  assert.ok(engine.calls.some(call => call[0] === "pause" && call[1] === "pocket:vinyl-ambience"));
  assert.equal(await adapter.handleAudioFocusChange("gain"), true);
  assert.equal(adapter.getState().status, "playing");
  assert.ok(engine.calls.some(call => call[0] === "resume" && call[1] === "pocket:music"));
  assert.ok(engine.calls.some(call => call[0] === "resume" && call[1] === "pocket:vinyl-ambience"));
});

test("Pocket audio focus ducking preserves the user's selected mixer levels", async () => {
  const engine = fakeEngine();
  const adapter = createPocketWebAudioAdapter({ engine });
  assert.equal(await adapter.handleAudioFocusChange("duck"), true);
  const values = engine.calls.filter(call => call[0] === "volume").slice(-3);
  assert.deepEqual(values.map(call => [call[1], call[2]]), [
    ["pocketMusic", 0.17],
    ["pocketAmbience", 0.085],
    ["pocketMechanical", 0.19]
  ]);
  await adapter.handleAudioFocusChange("gain");
  const restored = engine.calls.filter(call => call[0] === "volume").slice(-3);
  assert.deepEqual(restored.map(call => [call[1], call[2]]), [
    ["pocketMusic", 0.68],
    ["pocketAmbience", 0.34],
    ["pocketMechanical", 0.76]
  ]);
});


test("Pocket mixer changes retain the active audio-focus duck multiplier", async () => {
  const engine = fakeEngine();
  const adapter = createPocketWebAudioAdapter({ engine });
  await adapter.handleAudioFocusChange("duck");
  await adapter.setMusicVolume(50);
  const lastMusic = engine.calls.filter(call => call[0] === "volume" && call[1] === "pocketMusic").at(-1);
  assert.equal(lastMusic[2], 0.125);
  await adapter.handleAudioFocusChange("gain");
  const restoredMusic = engine.calls.filter(call => call[0] === "volume" && call[1] === "pocketMusic").at(-1);
  assert.equal(restoredMusic[2], 0.5);
});


test("Pocket ambience can be re-enabled while paused and starts on resume", async () => {
  const engine = fakeEngine();
  const adapter = createPocketWebAudioAdapter({ engine });
  await adapter.startStartupSequence();
  await adapter.toggleNeedle();
  await adapter.setAmbienceVolume(0);
  assert.equal(adapter.getState().ambienceStatus, "idle");
  await adapter.setAmbienceVolume(45);
  assert.equal(adapter.getState().ambienceStatus, "idle");
  await adapter.startPlayback();
  assert.equal(adapter.getState().ambienceStatus, "playing");
  assert.ok(engine.calls.some(call =>
    call[0] === "play" && call[1]?.id === "pocket:vinyl-ambience"
  ));
});


test("Pocket transient focus loss during loading cancels stale playback and restarts on focus gain", async () => {
  const engine = fakeEngine();
  let releaseFirstPlay;
  let signalFirstPlay;
  const firstPlayStarted = new Promise(resolve => { signalFirstPlay = resolve; });
  const firstPlayGate = new Promise(resolve => { releaseFirstPlay = resolve; });
  let playCount = 0;
  let musicPlayCount = 0;
  engine.play = async options => {
    engine.calls.push(["play", options]);
    playCount += 1;
    if (options.id === "pocket:music") musicPlayCount += 1;
    if (playCount === 1) {
      signalFirstPlay();
      await firstPlayGate;
      if (typeof options.isCurrent === "function" && !options.isCurrent()) {
        return { id: options.id, cancelled: true };
      }
    }
    return { id: options.id, cancelled: false };
  };
  engine.resumeTrack = async (id, options) => {
    engine.calls.push(["resume", id, options]);
    return false;
  };

  const adapter = createPocketWebAudioAdapter({ engine });
  const pendingStart = adapter.startPlayback();
  await firstPlayStarted;
  assert.equal(adapter.getState().status, "preparing");
  assert.equal(await adapter.handleAudioFocusChange("loss-transient"), true);
  assert.equal(adapter.getState().status, "paused");
  releaseFirstPlay();
  await pendingStart;
  assert.equal(adapter.getState().status, "paused");

  assert.equal(await adapter.handleAudioFocusChange("gain"), true);
  assert.equal(adapter.getState().status, "playing");
  assert.equal(musicPlayCount, 2, "focus gain should create one fresh music source after the pending request was cancelled");
  assert.ok(playCount >= musicPlayCount, "mechanical and ambience cues may add their own sources");
});

test("Pocket Web Audio keeps Android focus and MediaSession synchronized in floating modes", async () => {
  const engine = fakeEngine();
  const nativeCalls = [];
  const native = {
    requestWebAudioFocus() { nativeCalls.push(["focus-request"]); return true; },
    releaseWebAudioFocus() { nativeCalls.push(["focus-release"]); },
    updateWebAudioMediaState(title, state, position) {
      nativeCalls.push(["media", title, state, position]);
    }
  };
  const adapter = createPocketWebAudioAdapter({ engine, native });
  assert.equal(await adapter.startPlayback(), true);
  assert.ok(nativeCalls.some(call => call[0] === "focus-request"));
  assert.ok(nativeCalls.some(call => call[0] === "media" && call[2] === "playing"));
  assert.equal(await adapter.resumeAudioContext(), true);
  assert.ok(engine.calls.some(call => call[0] === "context-resume"));
  await adapter.stop(0);
  assert.ok(nativeCalls.some(call => call[0] === "focus-release"));
  assert.ok(nativeCalls.some(call => call[0] === "media" && call[2] === "idle"));
});
