// RPG audio adapter: the game's own Web Audio engine (src/audio/engine.js). No CRIWARE, no <audio>, no dependency on the app's vinyl / native audio service.
// Public surface is unchanged for the rest of the game:
//   createAudio(getOpts, base) -> { tap, ok, no, tick, thud, coin, pressure, guanghuan, refresh, suspend, destroy }       (UI effects + two story cues)
//   createMusic({ base, getOpts }) -> { asset, play, stop, fadeOut, preload, refresh, mood, suspend, destroy }              (BGM; play() returns an HTMLMediaElement-like handle)
// Both share one AudioContext per game instance (refcounted).
import { createHub } from "./audio/engine.js";

export const GAME_BGM_TRACKS = Object.freeze({
  menu: "menu",
  day: "day",
  beat1: "beat1", beat2: "beat2", beat3: "beat3", beat4: "beat4", beat5: "beat5",                      // song ids used by game-data/beats.json (Aura Repulsion)
  beatmap1: "beat1", beatmap2: "beat2", beatmap3: "beat3", beatmap4: "beat4", beatmap5: "beat5",     // older names
});

export const gameAudioNative = () => typeof window !== "undefined" && typeof (window.AudioContext || window.webkitAudioContext) === "function";

let shared = null;
function acquire(base, getOpts) {
  if (!shared) shared = { hub: createHub({ base, getOpts: () => (shared?.getOpts?.() || {}) }), users: 0, getOpts, base };
  shared.users++;
  if (getOpts && !shared.getOpts) shared.getOpts = getOpts;
  return shared.hub;
}
function release() {
  if (!shared || --shared.users > 0) return;
  shared.hub.destroy(); shared = null;
}

/** UI effects are synthesised (nothing to download); sound_pressure / guanghuang_show_start_up are short Ogg cues from audio/cues/. A missing cue returns false, never another sound. */
export function createAudio(getOpts, base = "") {
  let dead = false;
  const hub = acquire(base, getOpts);
  hub.sfx.warm();
  const fx = (name) => () => !dead && hub.sfx.play(name);
  const cue = (name) => () => !dead && hub.sfx.cue(name);
  return {
    tap: fx("tap"), ok: fx("ok"), no: fx("no"), tick: fx("tick"), thud: fx("thud"), coin: fx("coin"),
    pressure: cue("pressure"), guanghuan: cue("guanghuan"),
    music() {},
    refresh() {},
    suspend(on) { hub.suspend(on); },
    destroy() { if (dead) return; dead = true; release(); },
  };
}

/**
 * Game BGM streamed from audio/<track>/NNN.ogg chunks (tools/audio/make-game-audio.py).
 * play(name, { loop, from, fade, floor, restart }) mirrors the old CRI call: `from` seconds into the song, `fade` seconds (equal-power crossfade with whatever was playing),
 * `floor` = volume the player's Music slider cannot go below (the rhythm game must stay audible). The returned handle behaves like the parts of an
 * HTMLMediaElement that aura.js uses: addEventListener("playing" | "ended"), paused, readyState, currentTime (song seconds, output latency compensated).
 */
export function createMusic({ base, getOpts }) {
  let dead = false;
  const hub = acquire(base, getOpts);
  const m = hub.music;
  return {
    asset: (file) => `${base}game-data/${file}`,                   // beat charts stay JSON assets
    play(name, options = {}) {
      const id = GAME_BGM_TRACKS[name];
      if (dead || !id) return null;
      return m.play(id, options);
    },
    preload(name, from = 0) { const id = GAME_BGM_TRACKS[name]; return dead || !id ? Promise.resolve(false) : m.preload(id, from); },
    stop(fade = 0.8) { if (!dead) m.stop(fade); },
    fadeOut(seconds = 0.45) { if (!dead) m.stop(seconds); },
    refresh() { if (!dead) m.refresh(); },
    mood(value) { if (!dead) m.mood(value); },
    suspend(on) { if (!dead) hub.suspend(on); },
    destroy() { if (dead) return; dead = true; release(); },
  };
}
