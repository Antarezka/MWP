/**
 * Browser-standard Web Audio playback engine.
 *
 * This module is intentionally independent of Android and CRI. It provides
 * isolated Pocket/RPG buses, decoded-buffer playback, fades, looping, seeking,
 * and volume ducking. Callers supply ordinary browser-decodable asset URLs.
 */
const clamp = (value, min = 0, max = 1) =>
  Math.max(min, Math.min(max, Number.isFinite(Number(value)) ? Number(value) : min));

const BUS_NAMES = Object.freeze([
  "pocketMusic", "pocketAmbience", "pocketMechanical", "pocketUi", "pocketSfx",
  "gameMusic", "gameAmbience", "gameUi", "gameCombat", "gameWorld",
  "gameFootsteps", "gameSkill", "gameWeapon", "gameCreature", "gameVoice",
  "gameEnvironment", "gameCinematic"
]);

export function createWebAudioEngine({
  AudioContextCtor = globalThis.AudioContext || globalThis.webkitAudioContext,
  fetchFn = globalThis.fetch?.bind(globalThis),
  now = () => globalThis.performance?.now?.() ?? Date.now()
} = {}) {
  if (typeof AudioContextCtor !== "function") {
    throw new Error("Web Audio API is not available in this WebView.");
  }
  if (typeof fetchFn !== "function") {
    throw new Error("Fetch is required to load audio assets.");
  }

  const context = new AudioContextCtor();
  const master = context.createGain();
  master.gain.value = 1;
  master.connect(context.destination);

  const buses = new Map();
  for (const name of BUS_NAMES) {
    const gain = context.createGain();
    gain.gain.value = 1;
    gain.connect(master);
    buses.set(name, gain);
  }

  const buffers = new Map();
  const active = new Map();
  let disposed = false;
  let masterVolume = 1;

  const assertLive = () => {
    if (disposed) throw new Error("Audio engine has been disposed.");
  };

  async function resume() {
    assertLive();
    if (context.state !== "running") await context.resume();
    return context.state === "running";
  }

  async function load(id, url) {
    assertLive();
    // A playback slot ID can be reused for different tracks (e.g. Pocket's
    // single music player). Cache decoded data by source URL, never slot ID.
    const cacheKey = String(url);
    if (buffers.has(cacheKey)) return buffers.get(cacheKey);
    const response = await fetchFn(url);
    if (!response?.ok) throw new Error("Unable to load audio asset: " + url);
    const bytes = await response.arrayBuffer();
    const decoded = await context.decodeAudioData(bytes.slice(0));
    buffers.set(cacheKey, decoded);
    return decoded;
  }

  function setBusVolume(name, value, durationMs = 0) {
    assertLive();
    const bus = buses.get(name);
    if (!bus) throw new Error("Unknown audio bus: " + name);
    const target = clamp(value);
    const t = context.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(bus.gain.value, t);
    if (durationMs > 0) bus.gain.linearRampToValueAtTime(target, t + durationMs / 1000);
    else bus.gain.setValueAtTime(target, t);
    return target;
  }

  function setMasterVolume(value, durationMs = 0) {
    assertLive();
    masterVolume = clamp(value);
    const t = context.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    if (durationMs > 0) master.gain.linearRampToValueAtTime(masterVolume, t + durationMs / 1000);
    else master.gain.setValueAtTime(masterVolume, t);
    return masterVolume;
  }

  function stop(id, fadeMs = 0) {
    const item = active.get(id) || active.get("paused:" + id);
    if (!item) return false;
    active.delete(id);
    active.delete("paused:" + id);
    const t = context.currentTime;
    const duration = Math.max(0, fadeMs) / 1000;
    item.gain.gain.cancelScheduledValues(t);
    item.gain.gain.setValueAtTime(item.gain.gain.value, t);
    if (duration > 0) {
      item.gain.gain.linearRampToValueAtTime(0, t + duration);
      try { item.source.stop(t + duration + 0.02); } catch {}
    } else {
      try { item.source.stop(); } catch {}
    }
    return true;
  }

  async function play({ id, url, bus, loop = false, offset = 0, volume = 1, fadeMs = 0, isCurrent = null, onEnded = null }) {
    assertLive();
    if (!id || !url || !buses.has(bus)) throw new Error("Audio play requires id, url, and a valid bus.");
    await resume();
    const buffer = await load(id, url);
    // A newer selection may supersede this request while fetch/decode is pending.
    // Do not let a stale decode completion replace the currently selected track.
    if (typeof isCurrent === "function" && !isCurrent()) return { id, duration: buffer.duration || 0, offset: 0, cancelled: true };
    stop(id, 0);
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = loop === true;
    gain.gain.value = fadeMs > 0 ? 0 : clamp(volume);
    source.connect(gain);
    gain.connect(buses.get(bus));
    const duration = Math.max(0, buffer.duration || 0);
    const startOffset = duration > 0 ? ((Math.max(0, offset) % duration) || 0) : 0;
    const startedAt = context.currentTime;
    source.start(0, startOffset);
    if (fadeMs > 0) {
      gain.gain.setValueAtTime(0, startedAt);
      gain.gain.linearRampToValueAtTime(clamp(volume), startedAt + fadeMs / 1000);
    }
    const item = { source, gain, buffer, bus, url, startedAt, startOffset, pausedAt: null, volume: clamp(volume), loop: loop === true };
    active.set(id, item);
    source.onended = () => {
      if (!item.loop && active.get(id) === item) active.delete(id);
      if (!item.loop && typeof onEnded === "function") {
        try { onEnded({ id, url, bus }); } catch {}
      }
    };
    return { id, duration, offset: startOffset };
  }

  function pause(id) {
    const item = active.get(id);
    if (!item || item.pausedAt !== null) return false;
    item.pausedAt = currentTime(id);
    active.delete(id);
    try { item.source.stop(); } catch {}
    active.set("paused:" + id, item);
    return true;
  }

  function currentTime(id) {
    const item = active.get(id) || active.get("paused:" + id);
    if (!item) return 0;
    if (item.pausedAt !== null) return item.pausedAt;
    const elapsed = Math.max(0, context.currentTime - item.startedAt);
    const position = item.startOffset + elapsed;
    return item.loop && item.buffer.duration > 0 ? position % item.buffer.duration : Math.min(position, item.buffer.duration);
  }

  async function resumeTrack(id, options = {}) {
    const item = active.get("paused:" + id);
    if (!item) return false;
    const offset = item.pausedAt ?? 0;
    active.delete("paused:" + id);
    await play({
      id, url: options.url || item.url, bus: options.bus || item.bus, loop: item.loop,
      offset, volume: options.volume ?? item.volume, fadeMs: options.fadeMs ?? 0
    });
    return true;
  }

  function duck(busNames, multiplier, durationMs = 0) {
    for (const name of busNames) setBusVolume(name, multiplier, durationMs);
  }

  function dispose() {
    if (disposed) return;
    for (const id of [...active.keys()]) {
      const item = active.get(id);
      try { item?.source.stop(); } catch {}
    }
    active.clear();
    buffers.clear();
    disposed = true;
    context.close?.();
  }

  return Object.freeze({
    context, load, play, stop, pause, currentTime, resumeTrack,
    setBusVolume, setMasterVolume, duck, resume, dispose,
    getState: () => ({ state: context.state, disposed, active: [...active.keys()], cachedAssets: buffers.size })
  });
}

export const WEB_AUDIO_BUSES = BUS_NAMES;
