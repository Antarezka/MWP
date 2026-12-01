/**
 * Pocket Web Audio adapter.
 *
 * This is the browser-side Pocket playback director. It replaces the CRI
 * director for Pocket's built-in music and supported imported WAV tracks.
 * RPG playback and CRI build dependencies remain separate until their own
 * migration and Android validation are complete.
 */
export const POCKET_WEB_AUDIO_TRACKS = Object.freeze({
  happy: "happy.ogg",
  chill: "chill.ogg",
  retroatrical1: "retroatrical-1.ogg",
  retroatrical2: "retroatrical-2.ogg",
  officialtheme1: "official-theme-1.ogg",
  officialtheme2: "official-theme-2.ogg",
  officialtheme3: "official-theme-3.ogg",
  officialtheme4: "official-theme-4.ogg",
  officialtheme5: "official-theme-5.ogg",
  officialtheme6: "official-theme-6.ogg",
  officialtheme7: "official-theme-7.ogg"
});

const EFFECTS = Object.freeze({
  "stylus-drop": "needle-drop.ogg",
  "record-placement": "record-placement.ogg"
});
const clamp = value => Math.max(0, Math.min(1, (Number(value) || 0) / 100));
const readStored = (key, fallback) => {
  try { return globalThis.localStorage?.getItem(key) ?? String(fallback); }
  catch { return String(fallback); }
};
const storedVolume = (key, fallback) => {
  const value = Number(readStored(key, fallback));
  return Math.max(0, Math.min(100, Number.isFinite(value) ? Math.round(value) : fallback));
};

export function createPocketWebAudioAdapter({
  engine,
  native = globalThis.PocketNative,
  assetBase = "/audio/",
  onState = () => {},
  onPlaybackCycle = () => {},
  customTracks = []
} = {}) {
  if (!engine) throw new Error("Pocket Web Audio adapter requires an audio engine.");
  let selectedTrack = readStored("mp-audio-track", "happy");
  let musicVolume = storedVolume("mp-audio-music-volume", 68);
  let ambienceVolume = storedVolume("mp-audio-ambience-volume", 34);
  let effectsVolume = storedVolume("mp-audio-effects-volume", 76);
  let status = "idle";
  let error = "";
  let pausePending = false;
  let startupSequence = "idle";
  let currentTrackId = null;
  let ambienceActive = false;
  let resumeAfterFocusLoss = false;
  let focusDucked = false;
  let destroyed = false;
  let generation = 0;
  const custom = new Map();
  const effectIds = new Set();

  const notify = () => {
    const track = allTracks().find(item => item.id === selectedTrack);
    let positionMs = 0;
    try { positionMs = Math.max(0, Math.round((engine.currentTime?.(currentTrackId) || 0) * 1000)); } catch {}
    try {
      native?.updateWebAudioMediaState?.(
        track?.title || "Happy-1a",
        status,
        positionMs
      );
    } catch {}
    onState({
    track: selectedTrack,
    title: allTracks().find(track => track.id === selectedTrack)?.title || "Happy-1a",
    status,
    error,
    pausePending,
    startupSequence,
    isPlaying: status === "playing",
    isStarting: status === "preparing",
    isLoading: status === "preparing",
    isPaused: status === "paused",
    musicVolume: Math.round(musicVolume),
    ambienceVolume: Math.round(ambienceVolume),
    effectsVolume: Math.round(effectsVolume),
    ambienceStatus: ambienceActive ? "playing" : "idle",
    needleDown: status === "playing",
    motorRunning: status === "playing",
    tracks: allTracks()
    });
  };

  function allTracks() {
    return [
      ...Object.entries(POCKET_WEB_AUDIO_TRACKS).map(([id, file]) => ({
        id, title: id.startsWith("officialtheme")
          ? "Merzkava Official Theme - " + id.slice(-1)
          : ({ happy: "Happy-1a", chill: "chill-1a", retroatrical1: "Retroatrical-1", retroatrical2: "Retroatrical-2" }[id]),
        extension: "OGG", custom: false, url: assetBase + file
      })),
      ...[...custom.values()]
    ];
  }

  function setStatus(value, message = "") {
    status = value;
    error = value === "error" ? String(message || "Web Audio playback failed.") : "";
    if (value === "error" && startupSequence !== "idle") startupSequence = "error";
    pausePending = false;
    notify();
  }

  function persist(key, value) {
    try { globalThis.localStorage?.setItem(key, String(value)); } catch {}
  }

  async function playTrack(id, { restart = false, offset = 0, fadeMs = 700 } = {}) {
    if (destroyed) return false;
    const track = allTracks().find(item => item.id === id);
    if (!track) return false;
    const token = ++generation;
    selectedTrack = id;
    persist("mp-audio-track", selectedTrack);
    currentTrackId = "pocket:music";
    setStatus("preparing");
    try {
      try { native?.requestWebAudioFocus?.(); } catch {}
      await engine.play({
        id: currentTrackId,
        url: track.url,
        bus: "pocketMusic",
        loop: true,
        offset: restart ? 0 : offset,
        volume: 1,
        fadeMs,
        isCurrent: () => !destroyed && token === generation
      });
      if (destroyed || token !== generation) return false;
      setStatus("playing");
      // Match the original deck behavior: the stylus contacts the running
      // record, then vinyl surface noise joins the music on its own bus.
      await playEffect("stylus-drop");
      if (!destroyed && token === generation && ambienceVolume > 0) {
        await startAmbience();
      }
      return true;
    } catch (cause) {
      if (token === generation) setStatus("error", cause?.message);
      return false;
    }
  }

  async function playEffect(name) {
    if (destroyed || effectsVolume <= 0) return false;
    const file = EFFECTS[String(name || "").toLowerCase()];
    if (!file) return false;
    const id = "pocket:effect:" + name + ":" + Date.now() + ":" + Math.random().toString(36).slice(2);
    effectIds.add(id);
    try {
      await engine.play({
        id, url: assetBase + file, bus: "pocketMechanical",
        loop: false, volume: 1, fadeMs: 0,
        onEnded: () => effectIds.delete(id)
      });
      return true;
    } catch {
      effectIds.delete(id);
      return false;
    }
  }

  async function startAmbience() {
    if (destroyed || ambienceActive || ambienceVolume <= 0) return false;
    try {
      await engine.play({
        id: "pocket:vinyl-ambience",
        url: assetBase + "vinyl-surface-noise.ogg",
        bus: "pocketAmbience",
        loop: true,
        volume: 1,
        fadeMs: 450
      });
      ambienceActive = true;
      notify();
      return true;
    } catch {
      return false;
    }
  }

  function updateCustomTracks(values) {
      custom.clear();
      for (const item of Array.isArray(values) ? values : []) {
        if (!item || !/^[a-f0-9-]{36}$/i.test(String(item.id || ""))) continue;
        // ADX imports remain CRI-only until a verified browser-decodable
        // conversion path exists; never expose them as playable WAV URLs.
        if (String(item.playbackType || "").toUpperCase() === "CRI_ADX" ||
            String(item.extension || "").toUpperCase() === "ADX") continue;
        const id = "custom:" + String(item.id).toLowerCase();
        // Custom sources must be supplied as a browser-readable URL by the
        // importer bridge; native filesystem paths are intentionally rejected.
        // Android exposes imported WAV files only through this exact
        // same-origin UUID endpoint; its WebView client canonicalizes paths.
        const url = String(item.url || "https://pocket.local/custom-audio/" + id.slice("custom:".length));
        if (!/^https:\/\/pocket\.local\/custom-audio\/[a-f0-9-]{36}$/i.test(url)) continue;
        custom.set(id, {
          id, nativeId: id.slice("custom:".length),
          title: String(item.title || "Untitled record").slice(0, 80),
          extension: String(item.extension || "WAV").toUpperCase(),
          mimeType: String(item.mimeType || "audio/wav"), custom: true, url
        });
      }
      if (!custom.has(selectedTrack) && !POCKET_WEB_AUDIO_TRACKS[selectedTrack]) {
        selectedTrack = "happy";
        persist("mp-audio-track", selectedTrack);
      }
      notify();
  }

  // Restore the imported record list and mixer gains before the UI first reads state.
  updateCustomTracks(customTracks);
  engine.setBusVolume("pocketMusic", clamp(musicVolume), 0);
  engine.setBusVolume("pocketAmbience", clamp(ambienceVolume), 0);
  engine.setBusVolume("pocketMechanical", clamp(effectsVolume), 0);

  return Object.freeze({
    getState: () => ({
      track: selectedTrack,
      title: allTracks().find(track => track.id === selectedTrack)?.title || "Happy-1a",
      status, error, pausePending, startupSequence,
      isPlaying: status === "playing",
      isPaused: status === "paused",
      isStarting: status === "preparing",
      isLoading: status === "preparing",
      needleDown: status === "playing",
      motorRunning: status === "playing",
      ambienceStatus: ambienceActive ? "playing" : "idle",
      musicVolume, ambienceVolume, effectsVolume, tracks: allTracks()
    }),
    // Compatibility with late native callbacks during a staged cutover. The
    // Web Audio adapter owns its playback state; CRI callbacks are ignored.
    updateNativeState() { return false; },
    getTracks: allTracks,
    updateCustomTracks,
    selectTrack(id) {
      if (!allTracks().some(track => track.id === id) || id === selectedTrack) return false;
      startupSequence = "idle";
      if (currentTrackId) engine.stop(currentTrackId, 180);
      void playTrack(id, { restart: true });
      return true;
    },
    async startPlayback() {
      if (status === "playing") return true;
      if (status === "paused" && currentTrackId) {
        try {
          try { native?.requestWebAudioFocus?.(); } catch {}
          const resumed = await engine.resumeTrack(currentTrackId, { volume: 1, fadeMs: 180 });
          if (!resumed) return playTrack(selectedTrack, { restart: false, fadeMs: 180 });
          if (ambienceActive) {
            const ambienceResumed = await engine.resumeTrack("pocket:vinyl-ambience", {
              volume: 1, fadeMs: 180
            });
            if (!ambienceResumed && ambienceVolume > 0) await startAmbience();
          } else if (ambienceVolume > 0) {
            await startAmbience();
          }
          setStatus("playing");
          return true;
        } catch (cause) { setStatus("error", cause?.message); return false; }
      }
      return playTrack(selectedTrack, { restart: false });
    },
    async startStartupSequence() {
      if (startupSequence !== "idle") return false;
      startupSequence = "music";
      notify();
      const ok = await playTrack(selectedTrack, { restart: true, fadeMs: 700 });
      if (!ok) {
        startupSequence = "error";
        notify();
        return false;
      }
      startupSequence = "record-placement";
      notify();
      await playEffect("record-placement");
      await startAmbience();
      startupSequence = "complete";
      notify();
      return true;
    },
    async toggleNeedle() {
      if (status === "playing" && currentTrackId) {
        pausePending = true;
        notify();
        const ok = engine.pause(currentTrackId);
        if (ok) {
          if (ambienceActive) engine.pause("pocket:vinyl-ambience");
          setStatus("paused");
        } else { pausePending = false; notify(); }
        return ok;
      }
      return this.startPlayback();
    },
    async handleMediaControl(command) {
      switch (String(command || "").toLowerCase()) {
        case "play": return this.startPlayback();
        case "pause":
        case "toggle": return this.toggleNeedle();
        case "next":
        case "previous": {
          const tracks = allTracks();
          const index = Math.max(0, tracks.findIndex(track => track.id === selectedTrack));
          const direction = command === "next" ? 1 : -1;
          return this.selectTrack(tracks[(index + direction + tracks.length) % tracks.length].id);
        }
        case "rewind":
        case "forward": {
          if (!currentTrackId || status !== "playing") return false;
          const offset = engine.currentTime(currentTrackId) + (command === "forward" ? 10 : -10);
          return playTrack(selectedTrack, { restart: true, offset: Math.max(0, offset), fadeMs: 120 });
        }
        default: return false;
      }
    },
    async setMusicVolume(value) {
      musicVolume = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
      persist("mp-audio-music-volume", musicVolume);
      engine.setBusVolume("pocketMusic", clamp(musicVolume) * (focusDucked ? 0.25 : 1), 120);
      notify();
    },
    async setAmbienceVolume(value) {
      ambienceVolume = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
      persist("mp-audio-ambience-volume", ambienceVolume);
      engine.setBusVolume("pocketAmbience", clamp(ambienceVolume) * (focusDucked ? 0.25 : 1), 120);
      if (ambienceVolume === 0 && ambienceActive) {
        engine.stop("pocket:vinyl-ambience", 180);
        ambienceActive = false;
      } else if (ambienceVolume > 0 && status === "playing") await startAmbience();
      notify();
    },
    async setEffectsVolume(value) {
      effectsVolume = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
      persist("mp-audio-effects-volume", effectsVolume);
      engine.setBusVolume("pocketMechanical", clamp(effectsVolume) * (focusDucked ? 0.25 : 1), 120);
      notify();
    },
    async stop(fadeMs = 250) {
      ++generation;
      startupSequence = "cancelled";
      if (currentTrackId) engine.stop(currentTrackId, fadeMs);
      engine.stop("pocket:vinyl-ambience", fadeMs);
      ambienceActive = false;
      setStatus("idle");
      try { native?.releaseWebAudioFocus?.(); } catch {}
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      ++generation;
      engine.stop("pocket:music", 0);
      engine.stop("pocket:vinyl-ambience", 0);
      for (const id of effectIds) engine.stop(id, 0);
      effectIds.clear();
      status = "idle";
      try { native?.updateWebAudioMediaState?.("", "idle", 0); } catch {}
      try { native?.releaseWebAudioFocus?.(); } catch {}
    },
    async resumeAudioContext() {
      try { return await engine.resume(); }
      catch { return false; }
    },
    async handleAudioFocusChange(change) {
      const action = String(change || "").toLowerCase();
      if (action === "loss" || action === "loss-transient") {
        resumeAfterFocusLoss = action === "loss-transient" &&
          (status === "playing" || status === "preparing");
        if (status === "playing" && currentTrackId) {
          engine.pause(currentTrackId);
          if (ambienceActive) engine.pause("pocket:vinyl-ambience");
          setStatus("paused");
        } else if (status === "preparing") {
          // Invalidate an in-flight fetch/decode so it cannot start after focus is gone.
          ++generation;
          setStatus("paused");
        }
        return true;
      }
      if (action === "duck") {
        focusDucked = true;
        engine.setBusVolume("pocketMusic", clamp(musicVolume) * 0.25, 150);
        engine.setBusVolume("pocketAmbience", clamp(ambienceVolume) * 0.25, 150);
        engine.setBusVolume("pocketMechanical", clamp(effectsVolume) * 0.25, 150);
        return true;
      }
      if (action === "gain") {
        focusDucked = false;
        engine.setBusVolume("pocketMusic", clamp(musicVolume), 180);
        engine.setBusVolume("pocketAmbience", clamp(ambienceVolume), 180);
        engine.setBusVolume("pocketMechanical", clamp(effectsVolume), 180);
        const shouldResume = resumeAfterFocusLoss;
        resumeAfterFocusLoss = false;
        return shouldResume ? this.startPlayback() : true;
      }
      return false;
    },
    // Exposed for deterministic tests and future media-session integration.
    playEffect,
    startAmbience
  });
}
