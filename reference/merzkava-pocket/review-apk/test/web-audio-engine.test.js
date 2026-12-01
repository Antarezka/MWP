import test from "node:test";
import assert from "node:assert/strict";
import { createWebAudioEngine, WEB_AUDIO_BUSES } from "../web/src/web-audio-engine.js";

class FakeParam {
  constructor() { this.value = 1; }
  cancelScheduledValues() {}
  setValueAtTime(value) { this.value = value; }
  linearRampToValueAtTime(value) { this.value = value; }
}
class FakeNode {
  constructor() { this.gain = new FakeParam(); this.stopped = false; }
  connect() {}
  start() {}
  stop() { this.stopped = true; }
}
class FakeAudioContext {
  constructor() {
    this.currentTime = 0;
    this.state = "suspended";
    this.destination = {};
    this.sources = [];
  }
  createGain() { return new FakeNode(); }
  createBufferSource() { const source = new FakeNode(); this.sources.push(source); return source; }
  async resume() { this.state = "running"; }
  async decodeAudioData() { return { duration: 90 }; }
  async close() { this.state = "closed"; }
}

test("Web Audio engine exposes isolated Pocket and RPG buses", () => {
  const engine = createWebAudioEngine({ AudioContextCtor: FakeAudioContext, fetchFn: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }) });
  assert.ok(WEB_AUDIO_BUSES.includes("pocketMusic"));
  assert.ok(WEB_AUDIO_BUSES.includes("pocketAmbience"));
  assert.ok(WEB_AUDIO_BUSES.includes("gameMusic"));
  assert.ok(WEB_AUDIO_BUSES.includes("gameCombat"));
  engine.setBusVolume("pocketMusic", 0.4);
  engine.setBusVolume("gameMusic", 0.8);
  assert.throws(() => engine.setBusVolume("criChannel6", 0.5), /Unknown audio bus/);
  engine.dispose();
});

test("Web Audio engine loads, loops, pauses, resumes, and stops a track", async () => {
  let requests = 0;
  const engine = createWebAudioEngine({
    AudioContextCtor: FakeAudioContext,
    fetchFn: async () => {
      requests += 1;
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
    }
  });
  const started = await engine.play({
    id: "rpg-menu", url: "/audio/menu.mp3", bus: "gameMusic",
    loop: true, offset: 12, fadeMs: 250
  });
  assert.equal(started.offset, 12);
  assert.equal(started.duration, 90);
  assert.equal(engine.getState().active.includes("rpg-menu"), true);
  assert.equal(engine.pause("rpg-menu"), true);
  assert.equal(engine.currentTime("rpg-menu"), 12);
  assert.equal(await engine.resumeTrack("rpg-menu"), true);
  assert.equal(engine.getState().active.includes("rpg-menu"), true);
  assert.equal(engine.stop("rpg-menu", 120), true);
  assert.equal(engine.stop("rpg-menu"), false);
  assert.equal(requests, 1, "decoded assets should be cached");
  engine.dispose();
});

test("Web Audio engine decodes different URLs even when a playback slot is reused", async () => {
  const fetched = [];
  const engine = createWebAudioEngine({
    AudioContextCtor: FakeAudioContext,
    fetchFn: async url => {
      fetched.push(url);
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
    }
  });
  await engine.play({ id: "pocket:music", url: "/audio/happy.ogg", bus: "pocketMusic", loop: true });
  await engine.play({ id: "pocket:music", url: "/audio/chill.ogg", bus: "pocketMusic", loop: true });
  assert.deepEqual(fetched, ["/audio/happy.ogg", "/audio/chill.ogg"]);
  engine.dispose();
});


test("Web Audio engine discards a stale track load before it can replace a newer selection", async () => {
  let resolveResponse;
  let notifyFetch;
  const fetchStarted = new Promise(resolve => { notifyFetch = resolve; });
  const responsePromise = new Promise(resolve => { resolveResponse = resolve; });
  const engine = createWebAudioEngine({
    AudioContextCtor: FakeAudioContext,
    fetchFn: async () => {
      notifyFetch();
      return responsePromise;
    }
  });
  let current = true;
  const pending = engine.play({
    id: "pocket:music",
    url: "/audio/slow-track.ogg",
    bus: "pocketMusic",
    loop: true,
    isCurrent: () => current
  });
  await fetchStarted;
  current = false;
  resolveResponse({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
  const result = await pending;
  assert.equal(result.cancelled, true);
  assert.equal(engine.getState().active.includes("pocket:music"), false);
  engine.dispose();
});


test("Web Audio engine reports non-looping source completion exactly once", async () => {
  const contextRef = {};
  const engine = createWebAudioEngine({
    AudioContextCtor: class extends FakeAudioContext {
      constructor() { super(); contextRef.context = this; }
    },
    fetchFn: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })
  });
  const ended = [];
  await engine.play({
    id: "pocket:mechanical:record",
    url: "/audio/record-placement.ogg",
    bus: "pocketMechanical",
    loop: false,
    onEnded: detail => ended.push(detail)
  });
  assert.equal(contextRef.context.sources.length, 1);
  contextRef.context.sources[0].onended();
  assert.equal(ended.length, 1);
  assert.deepEqual(ended[0], {
    id: "pocket:mechanical:record",
    url: "/audio/record-placement.ogg",
    bus: "pocketMechanical"
  });
  assert.equal(engine.getState().active.includes("pocket:mechanical:record"), false);
  engine.dispose();
});
