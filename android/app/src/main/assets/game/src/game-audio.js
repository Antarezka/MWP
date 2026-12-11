// RPG audio adapter — dedicated game channels inside Pocket's shared CRI AtomEx runtime.
// Pocket vinyl/app audio remains isolated on channels 0–5; RPG audio uses channels 6–17.
const nb = () => (typeof window !== "undefined" ? window.PocketNative : null) || null;
const call = (name, ...args) => {
  try {
    const native = nb();
    const fn = native && native[name];
    return typeof fn === "function" ? fn.apply(native, args) : undefined;
  } catch {
    return undefined;
  }
};

export const GAME_BGM_TRACKS = Object.freeze({
  menu: "menu",
  beatmap1: "beatmap1",
  beatmap2: "beatmap2",
  beatmap3: "beatmap3",
  beatmap4: "beatmap4",
  beatmap5: "beatmap5",
  day: "day"
});

export const gameAudioNative = () => typeof nb()?.criGamePlay === "function";

/**
 * RPG SFX use only the dedicated game SFX players.
 * The runtime expects one ADX file per cue in cri-game-audio/ (for example
 * sound_pressure.adx and guanghuang_show_start_up.adx). Missing cues fail
 * explicitly; they never fall back to a Pocket vinyl/app sound.
 */
export function createAudio(getOpts) {
  let dead = false;
  const vol = () => Math.max(0, Math.min(1, (getOpts().sfx ?? 80) / 100));
  const cue = (name) => () => {
    const volume = vol();
    if (dead || volume <= 0) return false;
    return call("criGameSfx", name, volume) === true;
  };

  return {
    tap: cue("tap"),
    ok: cue("ok"),
    no: cue("no"),
    tick: cue("tick"),
    thud: cue("thud"),
    coin: cue("coin"),
    pressure: cue("sound_pressure"),
    guanghuan: cue("guanghuang_show_start_up"),
    music() {},
    refresh() {},
    destroy() {
      if (dead) return;
      dead = true;
    }
  };
}

/**
 * Game BGM is loaded from the RPG-specific CRI ADX bank, never the Pocket
 * official-theme or vinyl library. Required bank filenames are documented in
 * app/src/main/assets/cri-game-audio/README.md.
 */
export function createMusic({ base, getOpts }) {
  const asset = (file) => `${base}game-data/${file}`; // Beat charts remain JSON assets.
  const MAX = 0.9;
  let name = null;
  let want = null;
  let wantFrom = 0;
  let dead = false;
  let duck = 1;
  let floor = 0;
  let from = 0;
  let t0 = 0;
  let playing = false;
  let hidden = false;

  const baseVol = () => Math.max(floor, Math.min(1, (getOpts().music ?? 55) / 100)) * MAX;
  const handle = {
    get paused() { return !playing || hidden; },
    get readyState() { return playing ? 4 : 0; },
    get currentTime() {
      const ms = call("criGameTimeMs");
      if (typeof ms === "number" && Number.isFinite(ms) && ms >= 0) return ms / 1000;
      return from + (playing ? (performance.now() - t0) / 1000 : 0);
    }
  };
  const onMode = (event) => {
    const bubble = event.detail?.mode === "bubble";
    if (bubble === hidden) return;
    hidden = bubble;
    call("criGamePause", hidden);
  };

  window.addEventListener("pocket:render-mode", onMode);
  call("criGameEnter");

  const controller = {
    asset,
    play(trackName, options = {}) {
      if (dead) return null;
      const trackId = GAME_BGM_TRACKS[trackName];
      if (!trackId) return null;
      const loop = options.loop !== false;
      floor = Number.isFinite(Number(options.floor))
        ? Math.max(0, Math.min(1, Number(options.floor)))
        : 0;
      const requestedFrom = Math.max(0, Number(options.from) || 0);
      if (name === trackName && loop && playing && options.restart !== true) {
        this.refresh();
        return handle;
      }

      name = trackName;
      want = trackName;
      wantFrom = requestedFrom;
      from = requestedFrom;
      t0 = performance.now();

      const volume = baseVol();
      if (volume <= 0) {
        playing = false;
        call("criGameStop", Math.round((options.fade ?? 0.9) * 1000));
        return null;
      }
      const accepted = call(
        "criGamePlay",
        trackId,
        loop,
        Math.round(requestedFrom * 1000),
        Math.round((options.fade ?? 0.9) * 1000),
        volume
      );
      if (accepted !== true) {
        playing = false;
        return null;
      }

      want = null;
      wantFrom = 0;
      playing = true;
      // If the WebView entered bubble/background mode during ADX decoding,
      // carry that pause through to the newly started native player.
      if (hidden) call("criGamePause", true);
      return handle;
    },
    stop(fade = 0.8) {
      playing = false;
      want = null;
      wantFrom = 0;
      name = null;
      call("criGameStop", Math.round(Math.max(0, fade) * 1000));
    },
    refresh() {
      if (dead) return;
      const volume = baseVol();
      if (volume <= 0) {
        if (playing) {
          want = name;
          wantFrom = handle.currentTime;
          playing = false;
          call("criGameStop", 300);
        }
        return;
      }
      if (playing) call("criGameVolume", volume, 160);
      else if (want) {
        const nextName = want;
        const nextFrom = wantFrom;
        want = null;
        wantFrom = 0;
        this.play(nextName, { from: nextFrom, restart: true });
      }
    },
    mood(value) {
      const next = Number(value);
      duck = Number.isFinite(next) ? Math.max(0, Math.min(1, next)) : 1;
      if (playing) call("criGameDuck", duck, 900);
    },
    destroy() {
      if (dead) return;
      dead = true;
      playing = false;
      want = null;
      window.removeEventListener("pocket:render-mode", onMode);
      call("criGameExit");
    }
  };

  return controller;
}
