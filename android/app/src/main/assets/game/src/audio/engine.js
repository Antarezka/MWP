// Game audio engine: Web Audio only (no CRIWARE, no <audio>, no workers, no blob URLs: it must run under the app's WebView CSP).
//  - BGM is streamed as small Ogg Vorbis chunks (see plan.js): one decode of ~20 s of audio to start (a few tens of ms), ~16 MB of RAM per song,
//    gapless, and every start / seek / loop / track change is scheduled on the AudioContext clock (sample accurate, which the rhythm game relies on).
//  - UI sound effects are synthesised with oscillators (nothing to download or decode); the two story cues are short Ogg files.
// createHub() takes injectable ctx / fetch / timers so the same code is exercised against an OfflineAudioContext in the tests.
import { createPlanner, levelAt, shape, songPosition } from "./plan.js";

const START_DELAY = 0.07, XFADE = 1.2, MAX_GAIN = 0.9, CURVE_N = 32;

const SFX = {
  tap:  [{ t: "triangle", f: [880, 600], d: 0.075, v: 0.5 }],
  tick: [{ t: "square", f: [1500, 1500], d: 0.026, v: 0.2, lp: 5200 }],
  ok:   [{ t: "triangle", f: [660, 660], d: 0.1, v: 0.5 }, { t: "triangle", f: [990, 990], d: 0.18, v: 0.5, at: 0.075 }],
  no:   [{ t: "sawtooth", f: [230, 150], d: 0.2, v: 0.34, lp: 900 }],
  thud: [{ t: "sine", f: [120, 42], d: 0.24, v: 0.95 }, { noise: true, d: 0.09, v: 0.3, lp: 650 }],
  coin: [{ t: "square", f: [1568, 1568], d: 0.075, v: 0.2, lp: 6200 }, { t: "square", f: [2093, 2093], d: 0.22, v: 0.2, lp: 6200, at: 0.075 }],
};

const pad = (i) => String(i).padStart(3, "0");
const clamp01 = (x) => Math.max(0, Math.min(1, x));

export function createHub({ base, getOpts = () => ({}), AudioCtx, fetchFn, setIv = setInterval, clearIv = clearInterval, setTo = setTimeout, ahead = 6, maxPasses = Infinity, ctx: given = null } = {}) {
  const Ctor = AudioCtx || (typeof window !== "undefined" ? window.AudioContext || window.webkitAudioContext : null);
  const doFetch = fetchFn || ((u) => fetch(u));
  let ctx = given, dead = false, hostSuspended = false, manifest = null, manifestP = null, cuesP = null;
  const cues = new Map(), cache = new Map(), pinned = new Set();
  let bus, duckNode, sfxBus, noiseBuf = null, voices = 0;
  let cur = null;                       // the session whose volume rules the bus
  const sessions = new Set(), unlocks = [];
  let lastDuck = 1;
  if (ctx) wire(true);

  // ---------- context ----------
  function context() {
    if (ctx || dead || !Ctor) return ctx;
    try { ctx = new Ctor({ latencyHint: "interactive", sampleRate: 48000 }); } catch { try { ctx = new Ctor({ latencyHint: "interactive" }); } catch { ctx = null; return null; } }
    wire();
    return ctx;
  }
  function wire(external = false) {
    duckNode = ctx.createGain(); duckNode.gain.value = lastDuck; duckNode.connect(ctx.destination);
    bus = ctx.createGain(); bus.gain.value = 0; bus.connect(duckNode);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 1; sfxBus.connect(ctx.destination);
    if (!external && typeof document !== "undefined" && ctx.state === "suspended" && !hostSuspended) armUnlock();
  }
  function armUnlock() {
    if (unlocks.length || typeof document === "undefined") return;
    const go = () => { if (!ctx || hostSuspended) return; if (ctx.state === "running") return disarm(); ctx.resume?.().then(() => { if (ctx.state === "running") disarm(); }).catch(() => {}); };
    for (const ev of ["pointerdown", "touchend", "click", "keydown"]) { document.addEventListener(ev, go, true); unlocks.push([ev, go]); }
    go();                                                           // the parent's tap usually already granted activation: try now
  }
  function disarm() { for (const [ev, fn] of unlocks.splice(0)) document.removeEventListener(ev, fn, true); }
  const running = () => !!ctx && ctx.state === "running";
  const latency = () => (ctx ? (ctx.outputLatency || 0) + (ctx.baseLatency || 0) : 0);

  // ---------- manifest + chunk loading ----------
  function loadManifest() {
    return (manifestP ||= doFetch(`${base}audio/manifest.json`).then((r) => { if (!r.ok) throw new Error("audio manifest " + r.status); return r.json(); }).then((m) => (manifest = m)).catch((e) => { manifestP = null; throw e; }));
  }
  const resolveId = (name) => (manifest?.alias?.[name]) || name;
  const trackOf = (id, loop) => { const t = manifest.tracks[id]; return t && { ...t, dur: t.samples / manifest.rate, loop: loop === undefined ? t.loop : !!loop }; };   // exact length from the sample count, not the rounded seconds
  async function decode(url) {
    const r = await doFetch(url); if (!r.ok) throw new Error(url + " " + r.status);
    return ctx.decodeAudioData(await r.arrayBuffer());
  }
  function chunk(id, i) {
    const key = id + "/" + i; let e = cache.get(key);
    if (!e) {
      const p = decode(`${base}audio/${id}/${pad(i)}.ogg`).catch(() => decode(`${base}audio/${id}/${pad(i)}.ogg`)).catch((err) => { cache.delete(key); throw err; });
      e = { p }; cache.set(key, e); trim();
    }
    return e.p;
  }
  function trim() {
    if (cache.size <= 7) return;
    const live = new Set(); for (const s of sessions) { if (s.dead) continue; const a = s.planner.peek(); if (a) { live.add(s.id + "/" + a.index); live.add(s.id + "/" + (a.index + 1)); } }
    for (const k of [...cache.keys()]) { if (cache.size <= 7) break; if (!live.has(k) && !pinned.has(k)) cache.delete(k); }
  }
  function loadCues() {
    return (cuesP ||= loadManifest().then(() => Promise.all(Object.entries(manifest.cues || {}).map(async ([name, c]) => { try { cues.set(name, await decode(base + "audio/" + c.file)); } catch { /* cue stays missing: play returns false */ } }))).catch(() => {}));
  }

  // ---------- volume ----------
  const userVol = () => clamp01((getOpts().music ?? 55) / 100);
  const sfxVol = () => clamp01((getOpts().sfx ?? 80) / 100);
  const busLevel = (s) => Math.max(s?.floor ?? 0, userVol()) * MAX_GAIN;
  function setBus(now = false) {
    if (!bus) return; const v = cur ? busLevel(cur) : 0, t = ctx.currentTime;
    if (now) { bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(v, t); } else bus.gain.setTargetAtTime(v, t, 0.05);   // 'now': the bus was silent, no ramp (it would dull the first beats)
  }

  // ---------- gain envelopes ----------
  function curveOf(kind, dir, x0) {
    if (kind === "lin") return Float32Array.from([shape(kind, dir, x0), shape(kind, dir, 1)]);
    return Float32Array.from({ length: CURVE_N }, (_, k) => shape(kind, dir, x0 + (1 - x0) * (k / (CURVE_N - 1))));
  }
  /** Apply fade segments (session time) to a gain param for a node that starts at session time `from`. */
  function envelope(param, segs, T0, from) {
    const v0 = levelAt(segs, from);
    param.setValueAtTime(v0, Math.max(0, T0 + from - 0.0005));           // a hair early so a curve that starts exactly at `from` never touches this event
    for (const s of segs) {
      if (s.at + s.dur <= from) continue;
      const x0 = Math.max(0, (from - s.at) / s.dur), t = T0 + s.at + x0 * s.dur, d = s.dur * (1 - x0);
      if (d <= 0.0005) continue;
      param.setValueCurveAtTime(curveOf(s.kind, s.dir, x0), t, d);
    }
  }

  // ---------- music sessions ----------
  function emit(s, type) { for (const fn of [...(s.ev[type] || [])]) { try { fn.call(s.handle, { type, target: s.handle }); } catch { /* listener bug must not stop audio */ } } s.ev[type] = (s.ev[type] || []).filter((f) => !f.once); }
  function makeHandle(s) {
    return {
      addEventListener(type, fn, o) { if (typeof fn !== "function") return; fn.once = !!(o && (o === true ? false : o.once)); (s.ev[type] ||= []).push(fn); },
      removeEventListener(type, fn) { s.ev[type] = (s.ev[type] || []).filter((f) => f !== fn); },
      get paused() { return !(s.audible && !s.dead && running()); },
      get readyState() { return s.audible && !s.dead ? 4 : (s.T0 !== null ? 2 : 0); },
      get currentTime() {
        if (s.T0 === null || !ctx) return s.from;
        return songPosition(s.track, s.from, ctx.currentTime - s.T0 - latency(), XFADE);
      },
      get duration() { return s.track.dur; },
      get loop() { return s.track.loop; },
    };
  }
  function place(s, p, buf) {
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = ctx.createGain(); src.connect(g); g.connect(s.env);
    let rel = p.when, off = p.offset; const lead = ctx.currentTime + 0.005 - (s.T0 + rel);
    if (lead > 0) { rel += lead; off += lead; }                      // late: join mid-chunk instead of drifting
    if (off >= buf.duration - 0.01) return null;
    envelope(g.gain, p.segs, s.T0, rel);
    src.start(s.T0 + rel, off);
    s.sources.add(src); s.lastEnd = Math.max(s.lastEnd, rel + buf.duration - off);
    src.onended = () => { s.sources.delete(src); try { g.disconnect(); } catch { /* gone */ } };
    return src;
  }
  async function pump(s) {
    if (s.pumping || s.dead || !ctx) return; s.pumping = true;
    try {
      for (;;) {
        const p = s.planner.peek(); if (!p || s.dead) break;
        if (s.T0 !== null && s.T0 + p.when - ctx.currentTime > ahead) break;
        const buf = await chunk(s.id, p.index);
        if (s.dead) return;
        if (s.T0 === null) { s.T0 = ctx.currentTime + START_DELAY; startEnvelope(s); watch(s); }
        place(s, p, buf);
        s.planner.advance();
        const nx = s.planner.peek(); if (nx) chunk(s.id, nx.index).catch(() => {});      // prefetch the next chunk while this one plays
      }
      if (!s.planner.peek() && !s.track.loop) s.exhausted = true;
    } catch (e) {
      s.failed = true; s.exhausted = true;
      if (typeof console !== "undefined") console.warn("game music: " + (e && e.message));
      if (s.T0 === null) { s.dead = true; emit(s, "error"); sessions.delete(s); clearIv(s.timer); }
    } finally { s.pumping = false; }
  }
  function startEnvelope(s) {
    s.env.gain.setValueAtTime(0, Math.max(0, s.T0 - 0.001));
    if (s.fade > 0.02) s.env.gain.setValueCurveAtTime(curveOf("eq", "in", 0), s.T0, s.fade); else s.env.gain.setValueAtTime(1, s.T0);
  }
  function watch(s) {                                                // 'playing' fires when the first sample is audible
    const check = () => {
      if (s.dead || s.audible) return;
      if (running() && ctx.currentTime >= s.T0 + latency()) { s.audible = true; emit(s, "playing"); } else setTo(check, 15);
    };
    check();
  }
  function tick(s) {
    if (s.dead) return;
    pump(s);
    if (s.exhausted && s.T0 !== null && ctx.currentTime >= s.T0 + s.lastEnd + 0.02) finish(s, "ended");
  }
  function finish(s, event) {
    if (s.finished) return; s.finished = true;
    s.dead = true; clearIv(s.timer); sessions.delete(s);
    for (const src of s.sources) { try { src.stop(); } catch { /* already stopped */ } }
    s.sources.clear(); try { s.out.disconnect(); } catch { /* gone */ }
    if (cur === s) { cur = null; setBus(); }
    if (event) emit(s, event);
  }
  /** Fade a session out and release it. */
  function release(s, fade) {
    if (s.dead) return;
    s.dead = true; clearIv(s.timer); sessions.delete(s);
    const t = ctx.currentTime, d = Math.max(0.03, fade);
    s.out.gain.cancelScheduledValues(t); s.out.gain.setValueAtTime(1, t); s.out.gain.setValueCurveAtTime(curveOf("eq", "out", 0), t, d);
    setTo(() => { for (const src of s.sources) { try { src.stop(); } catch { /* done */ } } s.sources.clear(); try { s.out.disconnect(); } catch { /* gone */ } }, d * 1000 + 120);
    s.audible = false; emit(s, "pause");
  }

  const music = {
    ready: () => loadManifest().then(() => true).catch(() => false),
    /** Warm the first chunk of a track (menu -> day switch starts instantly). */
    preload(name, from = 0) {
      if (!context()) return Promise.resolve(false);
      return loadManifest().then(() => {
        const id = resolveId(name), t = trackOf(id); if (!t) return false;
        const i = createPlanner(t, manifest, { from }).peek().index; pinned.add(id + "/" + i); return chunk(id, i).then(() => true);
      }).catch(() => false);
    },
    play(name, o = {}) {
      if (dead || !context()) return null;
      const loop = o.loop;
      const floor = Number.isFinite(Number(o.floor)) ? clamp01(Number(o.floor)) : 0;
      if (cur && !cur.dead && cur.name === name && loop !== false && o.restart !== true) { cur.floor = floor; setBus(); return cur.handle; }
      const from = Math.max(0, Number(o.from) || 0), fade = Number.isFinite(Number(o.fade)) ? Math.max(0, Number(o.fade)) : 0.9;
      const probe = { floor }; if (busLevel(probe) <= 0) { music.want = { name, o: { ...o } }; if (cur) { const old = cur; cur = null; release(old, fade); setBus(); } return null; }
      music.want = null;
      const s = { name, id: name, from, fade, floor, loop, T0: null, audible: false, dead: false, ev: {}, sources: new Set(), lastEnd: 0, pumping: false, exhausted: false, planner: null, track: null, timer: 0 };
      s.track = { dur: 0, chunks: 1, loop: loop !== false };            // placeholder until the manifest is read
      s.handle = makeHandle(s);
      s.env = ctx.createGain(); s.env.gain.value = 0; s.out = ctx.createGain(); s.env.connect(s.out); s.out.connect(bus);
      const old = cur; cur = s; sessions.add(s);
      if (old) release(old, fade);
      setBus(!old);
      loadManifest().then(() => {
        if (s.dead) return;
        s.id = resolveId(name); const t = trackOf(s.id, loop);
        if (!t) { s.dead = true; sessions.delete(s); if (cur === s) { cur = null; setBus(); } emit(s, "error"); return; }
        s.track = t;
        s.planner = createPlanner(s.track, manifest, { from, xfade: XFADE, maxPasses });
        s.timer = setIv(() => tick(s), 300);
        pump(s);
      }).catch(() => { if (!s.dead) { s.dead = true; sessions.delete(s); if (cur === s) { cur = null; setBus(); } emit(s, "error"); } });
      return s.handle;
    },
    stop(fade = 0.8) { music.want = null; if (!cur) return; const s = cur; cur = null; release(s, fade); setBus(); },
    refresh() {
      if (!ctx) return;
      if (cur && !cur.dead) {
        if (busLevel(cur) <= 0) { const keep = { name: cur.name, o: { from: cur.handle.currentTime, loop: cur.loop, restart: true } }; const s = cur; cur = null; release(s, 0.3); music.want = keep; setBus(); }
        else setBus();
      } else if (music.want && busLevel({ floor: music.want.o.floor }) > 0) { const w = music.want; music.want = null; music.play(w.name, { ...w.o, restart: true }); }
    },
    mood(v) {
      const n = Number(v); lastDuck = Number.isFinite(n) ? clamp01(n) : 1;
      if (duckNode) duckNode.gain.setTargetAtTime(lastDuck, ctx.currentTime, 0.3);
    },
    want: null,
  };

  // ---------- sfx ----------
  function noise() {
    if (noiseBuf) return noiseBuf;
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
    const a = noiseBuf.getChannelData(0); let x = 1; for (let i = 0; i < a.length; i++) { x = (x * 1664525 + 1013904223) >>> 0; a[i] = x / 2147483648 - 1; }
    return noiseBuf;
  }
  function synth(name) {
    const spec = SFX[name], vol = sfxVol();
    if (!spec || vol <= 0 || dead || !context() || ctx.state === "closed") return false;
    if (voices > 10) return false;
    const t0 = ctx.currentTime + 0.005;
    for (const v of spec) {
      const at = t0 + (v.at || 0), g = ctx.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(v.v * vol * MAX_GAIN, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + v.d);
      let tail = g, src;
      if (v.noise) { src = ctx.createBufferSource(); src.buffer = noise(); } else { src = ctx.createOscillator(); src.type = v.t; src.frequency.setValueAtTime(v.f[0], at); if (v.f[1] !== v.f[0]) src.frequency.exponentialRampToValueAtTime(v.f[1], at + v.d); }
      if (v.lp) { const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = v.lp; src.connect(lp); lp.connect(g); } else src.connect(g);
      g.connect(sfxBus); voices++; src.onended = () => { voices--; try { g.disconnect(); } catch { /* gone */ } };
      src.start(at); src.stop(at + v.d + 0.03);
    }
    return true;
  }
  function cue(name) {
    const vol = sfxVol(); if (vol <= 0 || dead || !context()) return false;
    const b = cues.get(name); if (!b) { loadCues(); return false; }
    const src = ctx.createBufferSource(); src.buffer = b; const g = ctx.createGain(); g.gain.value = vol * MAX_GAIN; src.connect(g); g.connect(sfxBus);
    src.onended = () => { try { g.disconnect(); } catch { /* gone */ } }; src.start(); return true;
  }
  const sfx = { play: synth, cue, warm: () => { if (context()) loadCues(); } };

  // ---------- host controls ----------
  function suspend(on) {
    hostSuspended = !!on; if (!ctx || ctx.state === "closed") return;
    if (on) { ctx.suspend?.().catch(() => {}); disarm(); } else { ctx.resume?.().catch(() => {}); if (ctx.state === "suspended") armUnlock(); }
  }
  function destroy() {
    if (dead) return; dead = true; disarm();
    for (const s of [...sessions]) finish(s, null);
    cache.clear(); pinned.clear();
    if (ctx && ctx.state !== "closed") { try { ctx.close(); } catch { /* closed */ } }
  }
  return { music, sfx, suspend, destroy, context: () => ctx, _debug: () => ({ cur, sessions: sessions.size, cache: cache.size, manifest, running: running() }) };
}
