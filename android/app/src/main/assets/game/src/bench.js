// V20-TEST-03 - repeatable crowd + survival benchmark for the developer test maps (world.test.dev).
//
// WHAT IT IS: 40-60 real monsters (the zone-1 ordinary species, drawn by the normal monster renderer) that wake up, march to the hero along a flow field, queue for attack slots, wind up a red hit area
// (telegraph.js), strike, and die to the hero's basic attacks + a rotation of real quick-slot skills (AoE spam with staggered cooldowns).  The environment keeps running (wind, weather, river, shadows,
// occlusion fade).  Everything random comes from ONE seeded generator, so two runs with the same settings spawn and fight the same crowd.
// WHAT IT IS NOT: it never touches the save.  Kills give nothing (Grinder._killTest), the hero's HP is pinned at a floor, Qi is pinned full, HP / Qi are restored when the run ends or the area is left.
//
// MEASUREMENT (kept apart, V20-PERF-04): frame interval (rAF to rAF, what the player sees), JS update time (Engine.update incl. Grinder + this file), JS draw-call time (Engine.draw: Canvas 2D only RECORDS
// commands, so this is NOT GPU / raster time), the share of update spent here ("bench AI"), long tasks, heap.  "rest" = interval - update - draw = raster / compositor / DOM / vsync wait.
// PASS RULE (owner, CLAUDE_CURRENT_TASK D): no 1-second window below 60 fps for the whole run (>= 59.5 to tolerate timer rounding).  Any miss is a FAIL that needs bottleneck analysis; the limiter
// (Options > 60/30) is recorded but is never evidence of a pass.
import { ART, ROSTER, mobStrike, heroStrike, sizeOf, hitBody } from "./data/mobs.js";
import { SKILL } from "./data/skills.js";
import { makeTg, inTg, drawTg } from "./telegraph.js";
import { mulberry32 } from "./art/paint.js";
import { mountBenchPanel } from "./benchui.js";

export const BENCH = {
  count: 50, duration: 90, seed: 1337, warm: 6,                 // monsters alive at all times | measured seconds | rng seed | un-measured seconds while the crowd forms up
  skillCd: 0.35, gap: 0.45, tokens: 10,                         // quick-slot cooldowns x this (spam) | pause between two skills | monsters allowed to wind up at the same time
  hpFloor: 0.4, lockQuality: true,                              // hero HP never below this share of max | adaptive canvas scale frozen during a run
  near: [260, 620], far: [640, 860],                            // first wave / replacement spawn ring (world px around the hero)
  speed: [46, 72], reach: 60, hold: 104, sep: 46, hit: 68,      // march speed px/s | strike reach | queue ring | separation radius | hero basic-attack reach
};
const ROT = ["crescent", "reaper.moon", "vslash", "monk.sweep", "reaper.flash", "reaper.step"];   // AoE + single-target quick skills, one after another
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pct = (sorted, q) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] : 0;
const stat = (arr, n) => { if (!n) return { mean: 0, p50: 0, p95: 0, p99: 0, max: 0 }; const a = Array.from(arr.subarray(0, n)).sort((x, y) => x - y); let s = 0; for (let i = 0; i < n; i++) s += a[i]; const r = (v) => Math.round(v * 100) / 100; return { mean: r(s / n), p50: r(pct(a, 0.5)), p95: r(pct(a, 0.95)), p99: r(pct(a, 0.99)), max: r(a[n - 1]) }; };

/** fixed synthetic raster workload (scaled full-screen blit, 40 rotated sprites, 600 thin filled shapes, full-screen blend; flushed per iteration): the ms it takes is this machine's raster speed right now. Headless hosts differ by up to 1.5x between boots, so every result carries it and runs are compared in calibration units */
function calibrate() {
  const W = 412, H = 915, mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }, cv = mk(W, H), c = cv.getContext("2d"), g = mk(1024, 1536), gx = g.getContext("2d");
  gx.fillStyle = "#6a8f3a"; gx.fillRect(0, 0, 1024, 1536); for (let i = 0; i < 300; i++) { gx.fillStyle = `hsl(${60 + (i * 7) % 60},45%,${30 + (i * 13) % 25}%)`; gx.fillRect((i * 97) % 1000, (i * 193) % 1500, 24, 24); }
  const sp = mk(130, 98), sx = sp.getContext("2d"); for (let i = 0; i < 30; i++) { sx.fillStyle = `hsl(${i * 30},55%,${30 + (i * 7) % 40}%)`; sx.beginPath(); sx.ellipse(20 + (i * 37) % 90, 15 + (i * 23) % 68, 14, 12, 0, 0, 6.3); sx.fill(); }
  const P = new Path2D(); for (let i = 0; i < 600; i++) { const x = 10 + (i * 61) % 390, y = 40 + (i * 149) % 860; P.moveTo(x - 1, y); P.quadraticCurveTo(x + 2, y - 8, x + 4, y - 14); P.lineTo(x + 5, y - 14); P.quadraticCurveTo(x + 3, y - 8, x + 1, y); }
  const it = () => { c.globalAlpha = 1; c.imageSmoothingQuality = "low"; c.drawImage(g, 0, 0, 1024, 1536, 0, 0, W, H);
    for (let i = 0; i < 40; i++) { const x = 40 + (i * 53) % 330, y = 120 + (i * 97) % 760; c.save(); c.translate(x, y); c.rotate(Math.sin(i) * 0.045); c.drawImage(sp, -65, -98); c.restore(); }
    c.globalAlpha = 0.62; c.fillStyle = "#7a9a3a"; c.fill(P); c.globalAlpha = 0.3; c.fillStyle = "#101820"; c.fillRect(0, 0, W, H); c.getImageData(0, 0, 1, 1); };
  for (let i = 0; i < 6; i++) it(); const t0 = performance.now(); for (let i = 0; i < 30; i++) it(); return +((performance.now() - t0) / 30).toFixed(2);
}
export class Bench {
  constructor(engine) {
    this.e = engine; this.cfg = { ...BENCH }; this.state = "idle"; this.active = false; this.result = null; this.panel = null; this.live = { fps: 0, ms: 0 };
    this._rnd = Math.random; this._ring = new Float32Array(120); this._ri = 0; this._rn = 0; this.aiMs = 0;
  }
  get g() { return this.e.grind; }

  /** engine._applyWorld: mount the panel on a dev test map, remove it everywhere else; leaving mid-run aborts it */
  onWorld(w) { if (this.active) this._end("left"); if (w?.test?.dev) { if (!this.panel) this.panel = mountBenchPanel(this, this.e.cv.parentNode); } else if (this.panel) { this.panel.destroy(); this.panel = null; } }
  setWeather(name, instant) { return this.e.weather.preset(name, instant); }
  setHour(h) { const t = this.e.world?.test; if (t) t.hour = h == null ? null : h; }

  // ------------------------------------------------------------------ run control
  /** start a survival run.  Returns false when it cannot start (not a dev test map, busy, already running) */
  start(o = {}) {
    const e = this.e, g = this.g, w = e.world; this.why = ""; if (!w?.test?.dev) { this.why = "not a dev test map"; return false; } if (this.active) return false; if (e.busy || e.lock) { this.why = e.lock ? "a dialogue / menu is open (the world is paused) - close it first" : "the area is still loading"; this.panel?.note(this.why); return false; }
    Object.assign(this.cfg, o); const c = this.cfg, h = g.hero, st = g.st;
    this.saved = { hp: h.hp, qi: h.qi, rnd: g.rnd, weather: e.weather.name };
    if (g.on) g.setOn(false, "bench"); g.clearMobs(); g.cd = {}; g.cdMax = {}; g.chant = null; g.recover = 0; g.atkT = 0; g.target = null; g.buffs = []; e.cancelAction?.(); e.player.path = [];
    h.hp = st.maxHp; h.qi = st.qiCap; this._rnd = mulberry32(c.seed); g.rnd = this._rnd; this.pool = ROSTER.filter((sp) => sp.z === "z1" && sp.tier === "mob"); if (!this.pool.length) return false;
    this.t = -c.warm; this.state = "warm"; this.active = true; this.initial = true; this.spawnT = 0; this.tok = 0; this.scd = {}; this.gap = 0; this.ri = 0; this.dwell = 2; this.walk = false; this.wi = -1; this.fT = 0; this.fxB = 0;
    this.c0 = { spawned: 0, kills: 0, swings: 0, dodged: 0, hits: 0, dmg: 0, floor: 0, basic: 0, casts: {} }; this.cnt = { n: 0, alive: 0, aliveMin: 1e9, aliveMax: 0, tok: 0, tokMax: 0, vis: 0, visMax: 0, fx: 0, fxMax: 0 }; this.skipped = 0; this._ran = false;
    this.calibMs = calibrate(); this._wps(); this._flow(); this._rec = null; this._lt = { n: 0, ms: 0, max: 0 }; this._obs = null;
    try { this._obs = new PerformanceObserver((l) => { for (const x of l.getEntries()) { this._lt.n++; this._lt.ms += x.duration; this._lt.max = Math.max(this._lt.max, x.duration); } }); this._obs.observe({ entryTypes: ["longtask"] }); } catch { this._obs = null; }
    this.panel?.refresh(); return true;
  }
  stop() { if (this.active) this._end("stopped"); }
  /** promise form for scripted harnesses: resolves with the result object (or null when it could not start) */
  run(o = {}) { return new Promise((res) => { if (!this.start(o)) return res(null); this._done = res; }); }
  finish() {
    const res = this._result(); this.result = res; this._end("done"); this.panel?.showResult(res); this._done?.(res); this._done = null;
  }
  _end(why) {
    const e = this.e, g = this.g, h = g.hero, st = g.st; this._obs?.disconnect(); this._obs = null; e.prof = null;
    if (this.saved) { h.hp = Math.min(st.maxHp, this.saved.hp); h.qi = this.saved.qi; g.rnd = this.saved.rnd || Math.random; }
    g.clearMobs(); g.target = null; g.atkT = 0; e.player.path = []; this.active = false; this.state = why; this.tok = 0;
    if (why !== "done") { this._done?.(null); this._done = null; } this.panel?.refresh();
  }
  onKill() { this.c0.kills++; }

  // ------------------------------------------------------------------ per frame (called by Grinder.update while active)
  update(dt) {
    const t0 = performance.now(), e = this.e, g = this.g, h = g.hero, st = g.st, c = this.cfg;
    if (this.state === "warm" && this.t >= 0) { this.state = "run"; this._begin(); } if (this.state === "run" && this.t >= c.duration) { this.finish(); return; }
    h.qi = st.qiCap; const floor = st.maxHp * c.hpFloor; if (h.hp < floor) { h.hp = floor; this.c0.floor++; } this.fxB = Math.min(12, this.fxB + dt * 10);
    this._flowTick(dt); this._spawnTick(dt); this._mobs(dt); this._hero(dt); this._sample(dt);
    this.aiMs = performance.now() - t0; this._ran = true;
  }

  // ------------------------------------------------------------------ flow field (one BFS from the hero's tile; every monster just reads its neighbours = O(1) per monster, no per-monster A*)
  _flowTick(dt) { const w = this.e.world, p = this.e.player, T = w.tile; this.fT -= dt; if (this.fT <= 0 || Math.floor(p.x / T) !== this.fc || Math.floor(p.y / T) !== this.fr) { this._flow(); this.fT = 0.8; } }
  _flow() {
    const e = this.e, w = e.world, cols = w.cols, rows = w.rows, T = w.tile, p = e.player, n = cols * rows;
    if (!this.fd || this.fd.length !== n) { this.fd = new Int16Array(n); this.fq = new Int32Array(n); this.wk = new Uint8Array(n); }
    const fd = this.fd, q = this.fq, wk = this.wk; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) wk[r * cols + c] = e.walkable(c, r) ? 1 : 0; fd.fill(-1);
    const pc = clamp(Math.floor(p.x / T), 0, cols - 1), pr = clamp(Math.floor(p.y / T), 0, rows - 1); this.fc = pc; this.fr = pr; let qh = 0, qt = 0; const s0 = pr * cols + pc; fd[s0] = 0; q[qt++] = s0;
    while (qh < qt) { const i = q[qh++], c = i % cols, r = (i / cols) | 0, d = fd[i];
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { if (!dc && !dr) continue; const nc = c + dc, nr = r + dr; if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue; const j = nr * cols + nc; if (fd[j] >= 0 || !wk[j]) continue; if (dc && dr && (!wk[r * cols + c + dc] || !wk[(r + dr) * cols + c])) continue; fd[j] = d + 1; q[qt++] = j; } }
  }
  /** unit vector toward the cheapest neighbouring tile; null = no better neighbour (stand / go straight) */
  _dir(x, y) {
    const w = this.e.world, cols = w.cols, rows = w.rows, T = w.tile, c = clamp(Math.floor(x / T), 0, cols - 1), r = clamp(Math.floor(y / T), 0, rows - 1), fd = this.fd, d0 = fd[r * cols + c]; if (d0 < 0) return null; let best = d0, bc = -1, br = -1;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { if (!dc && !dr) continue; const nc = c + dc, nr = r + dr; if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue; const v = fd[nr * cols + nc]; if (v < 0 || v >= best) continue; if (dc && dr && (!this.wk[r * cols + c + dc] || !this.wk[(r + dr) * cols + c])) continue; best = v; bc = nc; br = nr; }
    if (bc < 0) return null; const dx = (bc + 0.5) * T - x, dy = (br + 0.5) * T - y, L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L];
  }
  _tileOk(x, y) { const w = this.e.world, T = w.tile, c = Math.floor(x / T), r = Math.floor(y / T); if (c < 0 || r < 0 || c >= w.cols || r >= w.rows) return false; const i = r * w.cols + c; return !!this.wk[i] && this.fd[i] >= 0; }

  // ------------------------------------------------------------------ spawning: marching groups out of view (replacement) / around the hero (first wave)
  _spawnTick(dt) {
    this.spawnT -= dt; if (this.spawnT > 0) return; const g = this.g, c = this.cfg, p = this.e.player, rnd = this._rnd, need = c.count - g.mobs.length; this.spawnT = 0.3; if (need <= 0) { this.initial = false; return; }
    const [r0, r1] = this.initial ? c.near : c.far, k = Math.min(need, 8); let cx = 0, cy = 0, ok = false;
    for (let i = 0; i < 30 && !ok; i++) { const a = rnd() * TAU, r = r0 + rnd() * (r1 - r0); cx = p.x + Math.cos(a) * r; cy = p.y + Math.sin(a) * r * 0.85; ok = this._tileOk(cx, cy); } if (!ok) return;
    for (let i = 0; i < k; i++) { const x = cx + (rnd() - 0.5) * 150, y = cy + (rnd() - 0.5) * 110; if (!this._tileOk(x, y)) continue; const sp = this.pool[Math.floor(rnd() * this.pool.length)], m = g._spawnAt(sp, x, y, rnd); m.spd = c.speed[0] + rnd() * (c.speed[1] - c.speed[0]); this.c0.spawned++; }
  }

  // ------------------------------------------------------------------ the monsters
  _mobs(dt) {
    const e = this.e, g = this.g, p = e.player, w = e.world, T = e.time, c = this.cfg, st = g.st, mobs = g.mobs, n = mobs.length, rnd = this._rnd, tile = w.tile, GS = 80;
    const gc = Math.ceil(w.width / GS), gr = Math.ceil(w.height / GS); if (!this.gh || this.gh.length !== gc * gr) this.gh = new Int32Array(gc * gr); if (!this.gn || this.gn.length < n) this.gn = new Int32Array(Math.max(160, n * 2));
    const gh = this.gh, gn = this.gn; gh.fill(-1); let tok = 0;
    for (let i = 0; i < n; i++) { const m = mobs[i], k = clamp(Math.floor(m.y / GS), 0, gr - 1) * gc + clamp(Math.floor(m.x / GS), 0, gc - 1); gn[i] = gh[k]; gh[k] = i; if (m.tg) tok++; }
    for (let i = 0; i < n; i++) {
      const m = mobs[i]; m.t += dt; m.born = Math.min(1, m.born + dt * 2.2); m.flash = Math.max(0, m.flash - dt * 4); m.lag = Math.max(m.hp, m.lag - m.max * 0.7 * dt); if (m.atkT > 0) m.atkT -= dt; if (m.spd == null) m.spd = 58;
      const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy) || 1;
      if (m.tg) { m.tg.t += dt; if (m.tg.t >= m.tg.dur) { this._strike(m); tok--; } } else if (m.born >= 1 && d <= c.reach && m.atkT <= 0 && tok < c.tokens) { m.tg = makeTg(m, p.x, p.y, ART[m.sp.art]?.kind, hitBody(m.sp)); tok++; m.engT = T + 3.5; }
      // desired velocity: wind-up = planted; far = flow field; near = straight in until the queue ring (more attackers than slots wait on the ring)
      let tx = 0, ty = 0, sp = 0;
      if (!m.tg && m.born >= 0.6) {
        if (d > c.hold + 70) { const v = this._dir(m.x, m.y); if (v) { tx = v[0]; ty = v[1]; } else { tx = dx / d; ty = dy / d; } sp = m.spd; }
        else if (d > c.reach * 0.9 && (d > c.hold || tok < c.tokens)) { tx = dx / d; ty = dy / d; sp = m.spd * 0.8; }
      }
      // separation (neighbouring grid cells only)
      let sx = 0, sy = 0; const cx = clamp(Math.floor(m.x / GS), 0, gc - 1), cy = clamp(Math.floor(m.y / GS), 0, gr - 1);
      for (let yy = Math.max(0, cy - 1); yy <= Math.min(gr - 1, cy + 1); yy++) for (let xx = Math.max(0, cx - 1); xx <= Math.min(gc - 1, cx + 1); xx++) for (let j = gh[yy * gc + xx]; j >= 0; j = gn[j]) { if (j === i) continue; const o = mobs[j], ox = m.x - o.x, oy = m.y - o.y, dd = Math.hypot(ox, oy); if (dd < c.sep) { const k = dd > 0.01 ? (c.sep - dd) / (c.sep * dd) : 0.5; sx += ox * k; sy += oy * k; } }
      if (d < 36) { sx -= dx / d * 1.2; sy -= dy / d * 1.2; }   // not inside the hero
      const vx = tx * sp + sx * 70, vy = ty * sp * 0.85 + sy * 50; m.vx += (vx - m.vx) * Math.min(1, dt * 7); m.vy += (vy - m.vy) * Math.min(1, dt * 7);
      const nx = m.x + m.vx * dt, ny = m.y + m.vy * dt; if (this._tileOk(nx, ny)) { m.x = nx; m.y = ny; } else if (this._tileOk(nx, m.y)) m.x = nx; else if (this._tileOk(m.x, ny)) m.y = ny; else { m.vx *= 0.3; m.vy *= 0.3; }
      const spd = Math.hypot(m.vx, m.vy); m.mv += ((spd > 4 ? 1 : 0) - m.mv) * Math.min(1, dt * 6); m.face = Math.abs(dx) > 12 && d < c.hold + 90 ? (dx > 0 ? 1 : -1) : (m.vx > 2 ? 1 : m.vx < -2 ? -1 : m.face);
    }
    this.tok = tok; g.dying = g.dying.filter((x) => T - x.t0 < 1.0);
  }
  /** the wind-up ended: the blow lands only if the hero is still inside the red area (same rule as Grinder._tgStep) */
  _strike(m) {
    const e = this.e, g = this.g, p = e.player, st = g.st, h = g.hero, z = m.tg, rnd = this._rnd; m.tg = null; m.atkT = Math.max(0.3, 1.7 * (0.85 + rnd() * 0.3) - z.dur); m.swingAt = e.time; this.c0.swings++; const say = (txt, col) => { if (this.fxB >= 1) { this.fxB--; g.fx.push({ x: p.x + (rnd() - 0.5) * 30, y: p.y - 130, t: 0, txt, col }); } };
    if (!inTg(z, p.x, p.y)) { this.c0.dodged++; say("Dodged", "#bfe3d0"); return; }
    const r = mobStrike(m, st, {}, rnd); if (!r.hit) { this.c0.dodged++; say("Miss", "#bfe3d0"); return; }
    const dmg = r.total; h.hp -= dmg; this.c0.hits++; this.c0.dmg += dmg; e.kick?.(Math.min(6, 2 + 8 * dmg / st.maxHp)); say("-" + dmg, "#ff9a8a");
  }

  // ------------------------------------------------------------------ the hero: nearest target, basic attack, skill rotation, patrol between waypoints (so camera, culling and occlusion are exercised too)
  _hero(dt) {
    const e = this.e, g = this.g, p = e.player, st = g.st, c = this.cfg, T = e.time, rnd = this._rnd; let best = null, bd = 1e18;
    for (const m of g.mobs) { if (m.born < 0.5) continue; const d = (m.x - p.x) ** 2 + (m.y - p.y) ** 2; if (d < bd) { bd = d; best = m; } } g.target = best; const dist = best ? Math.sqrt(bd) : 1e9;
    g.atkT -= dt; this.gap = Math.max(0, this.gap - dt); for (const k in this.scd) this.scd[k] -= dt; if (best && !p.path.length) p.dir = e.dirFrom(best.x - p.x, best.y - p.y);
    if (this.gap <= 0 && g.mobs.length) this._cast(best, dist);
    if (best && dist <= c.hit && g.atkT <= 0 && !(g.recover > 0)) { g.atkT = st.speed; const r = heroStrike(st, best, { channel: g.channel() }, rnd); this.c0.basic++; g._hit(best, r); }
    // patrol: stand and fight for a few seconds, walk to the next waypoint, repeat
    if (this.walk) { if (!p.path.length) { this.walk = false; this.dwell = 4 + rnd() * 3; } }
    else { this.dwell -= dt; if (this.dwell <= 0 && this.wps.length) { this.wi = (this.wi + 1) % this.wps.length; const [wc, wr] = this.wps[this.wi], path = e.findPath(p.x, p.y, wc, wr); if (path && path.length) { p.path = path; this.walk = true; } else this.dwell = 2; } }
  }
  _cast(best, dist) {
    const g = this.g, p = this.e.player, c = this.cfg; for (let k = 0; k < ROT.length; k++) {
      const id = ROT[(this.ri + k) % ROT.length], sk = SKILL[id]; if (!sk || (this.scd[id] || 0) > 0) continue;
      if (sk.type === "aoe") { let near = 0; for (const o of g.mobs) if (Math.hypot(o.x - p.x, o.y - p.y) <= sk.radius + 20) near++; if (near < 2) continue; } else if (sk.type === "hit") { if (!best || dist > c.hit) continue; }
      g._fire(id); this.scd[id] = sk.cd * c.skillCd; g.cd[id] = g.cdMax[id] = this.scd[id]; this.gap = c.gap; this.ri = (this.ri + k + 1) % ROT.length; this.c0.casts[id] = (this.c0.casts[id] || 0) + 1; return;
    }
  }
  _wps() {   // patrol waypoints (world.test.patrol, validated against the live walkability); at least the arena centre
    const e = this.e, w = e.world, t = w.test, list = t.patrol || [[t.arena?.c || 16, t.arena?.r || 40]], out = [];
    for (const [c, r] of list) { let b = null; for (let k = 0; k < 4 && !b; k++) for (let dr = -k; dr <= k && !b; dr++) for (let dc = -k; dc <= k && !b; dc++) if (e.walkable(c + dc, r + dr)) b = [c + dc, r + dr]; if (b) out.push(b); }
    this.wps = out;
  }

  // ------------------------------------------------------------------ recording
  _begin() {
    const e = this.e, cap = Math.ceil((this.cfg.duration + 5) * 130); this._rec = { n: 0, ms: new Float32Array(cap), tu: new Float32Array(cap), td: new Float32Array(cap), ta: new Float32Array(cap), t: new Float32Array(cap) };
    this.c0 = { ...this.c0, spawned: 0, kills: 0, swings: 0, dodged: 0, hits: 0, dmg: 0, floor: 0, basic: 0, casts: {} }; this.cnt = { n: 0, alive: 0, aliveMin: 1e9, aliveMax: 0, tok: 0, tokMax: 0, vis: 0, visMax: 0, fx: 0, fxMax: 0 };
    e.prof = { n: 0, l: 0, t: {}, sync: !!this.cfg.profSync };   // per-phase draw timing for this run (engine._draw), cleared in _end
    this._lt = { n: 0, ms: 0, max: 0 }; this._hp = []; this._hT = 0; this._cT = 0; this.began = { dpr: e.dpr, cw: e.cv.width, ch: e.cv.height, weather: e.weather.name, hour: e._hour(), fps: e.opts?.fps, quality: e.opts?.quality, autoScale: e.opts?.autoScale !== false, heap: performance.memory?.usedJSHeapSize || 0 };
  }
  /** engine loop, every presented frame: ms = rAF interval, tu / td = JS update / draw-call time (0 unless Show FPS or a run is on) */
  frame(ms, tu, td) {
    if (this.active) { this.t += ms / 1000; if (this.state === "run" && !this._ran) this.skipped++; this._ran = false; }   // the run clock is wall-clock (rAF intervals), so a slow device runs the same seconds, not the same number of frames
    const r = this._ring; r[this._ri] = ms; this._ri = (this._ri + 1) % r.length; this._rn = Math.min(r.length, this._rn + 1);
    if (this.state === "run" && this._rec) { const R = this._rec; if (R.n < R.ms.length) { R.ms[R.n] = ms; R.tu[R.n] = tu; R.td[R.n] = td; R.ta[R.n] = this.aiMs; R.t[R.n] = (R.n ? R.t[R.n - 1] : 0) + ms; R.n++; } }
  }
  /** smoothed readout over the last second (panel) */
  liveFps() { const n = Math.min(this._rn, 60); let s = 0, mx = 0; for (let i = 1; i <= n; i++) { const v = this._ring[(this._ri - i + this._ring.length) % this._ring.length]; s += v; if (v > mx) mx = v; } return n ? { fps: Math.round(1000 / (s / n) * 10) / 10, ms: Math.round(s / n * 10) / 10, worst: Math.round(mx) } : { fps: 0, ms: 0, worst: 0 }; }
  _sample(dt) {
    const g = this.g, e = this.e; if (this.state === "run") {
      this._cT += dt; if (this._cT >= 0.25) { this._cT = 0; const k = this.cnt, a = g.mobs.length; k.n++; k.alive += a; k.aliveMin = Math.min(k.aliveMin, a); k.aliveMax = Math.max(k.aliveMax, a); k.tok += this.tok; k.tokMax = Math.max(k.tokMax, this.tok); k.vis += g.nVis || 0; k.visMax = Math.max(k.visMax, g.nVis || 0); k.fx += g.fx.length; k.fxMax = Math.max(k.fxMax, g.fx.length); }
      this._hT += dt; if (this._hT >= 1) { this._hT = 0; if (performance.memory) this._hp.push(performance.memory.usedJSHeapSize); }
    }
    this._lT = (this._lT || 0) + dt; if (this._lT >= 0.25) { this._lT = 0; const lf = this.liveFps(), h = g.hero, st = g.st; this.live = { state: this.state, t: this.t, left: Math.max(0, this.cfg.duration - this.t), ...lf, alive: g.mobs.length, tok: this.tok, kills: this.c0.kills, hp: Math.round(h.hp / st.maxHp * 100), vis: g.nVis || 0, floor: this.c0.floor }; this.panel?.live(this.live); }
  }
  _result() {
    const R = this._rec, n = R.n, c = this.cfg, e = this.e, g = this.g, st = g.st; const sec = n ? R.t[n - 1] / 1000 : 0;
    // windowed fps: frames whose end time lies in (t - 1 s, t]; the minimum over the run (the first full second onward)
    let min1 = 1e9, lo = 0; for (let i = 0; i < n; i++) { while (R.t[i] - R.t[lo] >= 1000) lo++; if (R.t[i] >= 1000) min1 = Math.min(min1, i - lo + 1); } if (min1 === 1e9) min1 = n;
    const ms = R.ms.subarray(0, n), sorted = Array.from(ms).sort((a, b) => a - b), cnt = (lim) => { let k = 0; for (let i = 0; i < n; i++) if (ms[i] > lim) k++; return { n: k, pct: Math.round(k / Math.max(1, n) * 10000) / 100 }; };
    const worst = sorted.slice(Math.floor(n * 0.99)), low1 = worst.length ? 1000 / (worst.reduce((a, b) => a + b, 0) / worst.length) : 0;
    const js = new Float32Array(n), rest = new Float32Array(n); for (let i = 0; i < n; i++) { js[i] = R.tu[i] + R.td[i]; rest[i] = Math.max(0, R.ms[i] - js[i]); }
    const k = this.cnt, ht = this._hp, drops = ht.reduce((a, v, i) => a + (i && ht[i - 1] - v > 524288 ? 1 : 0), 0), grow = ht.reduce((a, v, i) => a + (i && v > ht[i - 1] ? v - ht[i - 1] : 0), 0);
    const jsS = stat(js, n), pass = min1 >= 59.5, r2 = (v) => Math.round(v * 100) / 100;
    const pf = e.prof, phases = pf && pf.n ? Object.fromEntries(Object.entries(pf.t).map(([k2, v]) => [k2, r2(v / pf.n)]).sort((a, b2) => b2[1] - a[1])) : null;
    return {
      task: "V20-TEST-03", when: new Date().toISOString(), config: { ...c, rotation: ROT }, env: { ...this.began, canvas: [e.cv.width, e.cv.height], ua: navigator.userAgent, heapApi: !!performance.memory },
      seconds: r2(sec), frames: n, fps: { avg: r2(n / Math.max(0.001, sec)), min1s: min1, low1pct: r2(low1) }, frameMs: { ...stat(ms, n), p90: r2(pct(sorted, 0.9)), p999: r2(pct(sorted, 0.999)) },
      slow: { gt16_7: cnt(16.7), gt20: cnt(20), gt33_4: cnt(33.4), gt50: cnt(50) }, calibMs: this.calibMs, drawPhasesMs: phases, jsMs: { update: stat(R.tu, n), draw: stat(R.td, n), benchAi: stat(R.ta, n), total: jsS, rest: stat(rest, n) },
      headroom: { budgetMs: 16.67, jsP99Ms: jsS.p99, marginMs: r2(16.67 - jsS.p99), note: "JS only (update + draw-call recording); raster / compositor sit in 'rest'. Informational: the safe margin is to be derived from device data." },
      crowd: { target: c.count, alive: { avg: k.n ? r2(k.alive / k.n) : 0, min: k.aliveMin === 1e9 ? 0 : k.aliveMin, max: k.aliveMax }, windups: { avg: k.n ? r2(k.tok / k.n) : 0, max: k.tokMax }, visible: { avg: k.n ? r2(k.vis / k.n) : 0, max: k.visMax }, fxLive: { avg: k.n ? r2(k.fx / k.n) : 0, max: k.fxMax }, ...this.c0 },
      longTasks: { count: this._lt.n, totalMs: r2(this._lt.ms), maxMs: r2(this._lt.max) }, heap: { samples: ht.length, startMB: r2((this.began.heap || 0) / 1048576), endMB: ht.length ? r2(ht[ht.length - 1] / 1048576) : 0, collections: drops, approxAllocMBps: sec ? r2(grow / 1048576 / sec) : 0 },
      verdict: { pass: pass && this.skipped <= n * 0.03, valid: this.skipped <= n * 0.03, skippedFrames: this.skipped, minWindowFps: min1, rule: "no 1-second window below 59.5 fps", limiterFps: e.opts?.fps || 60, reasons: [...(pass ? [] : [`slowest 1-second window = ${min1} fps (< 59.5)`]), ...(this.skipped > n * 0.03 ? [`INVALID: the world was paused (dialogue / menu) for ${this.skipped} frames`] : [])] },
    };
  }

  // ------------------------------------------------------------------ drawing (ground layer, under the sprites): the red hit area of EVERY monster that is winding up
  drawTelegraphs(c) { const e = this.e, T = e.time, x0 = e.cam.x - 220, x1 = e.cam.x + e.vw / e.zoom + 220, y0 = e.cam.y - 220, y1 = e.cam.y + e.vh / e.zoom + 220; for (const m of this.g.mobs) if (m.tg && m.x > x0 && m.x < x1 && m.y > y0 && m.y < y1) drawTg(c, m.tg, T); }
}
