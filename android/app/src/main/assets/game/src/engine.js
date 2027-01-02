// Game-mode engine: Canvas 2D top-down (slightly tilted) renderer, tap-only control, A* movement, gather / build / merchant interaction.
// Dependency-free. The economy rules live in data/economy.js — this file only drives the world and asks the economy for outcomes.
import { Fader, drawHoled } from "./occlude.js";
import { PropChunks } from "./chunks.js";
import { LoadTest } from "./loadtest.js";
import { drawGuanghuan, guanghuanTier, loadGuanghuan } from "./art/guanghuan.js";
import { buildSheet, drawBreathing } from "./art/anim.js";
import { loadHeroGait, loadServGait, isDefaultLook, gaitModeOf } from "./art/gait.js";
import { drawHouse, drawFacility, drawConstructionSite, drawCart, drawMarker, facilityFootprint } from "./art/world.js";
import { minuteOfDay } from "./data/clock.js";
import * as A from "./art/animate.js";
import { applyAces } from "./art/tone.js";
import { BlitCache, GroundCache, SoftLayer } from "./art/fastdraw.js";
import { KEY, fogDensity, groundMist, highHaze, sideLight, rockLit } from "./art/atmo.js";
import { drawLiquid } from "./art/liquid.js";
import { Grinder } from "./combat.js";
import { Weather } from "./weather.js";
import { Bench } from "./bench.js";

const CHAR_H = 118, WALK_SPEED = 95, RUN_SPEED = 190;   // owner 27 Dec: walking and running must differ, running twice as fast
const DIR_ROW = { S: [0, false], SE: [1, false], E: [2, false], NE: [3, false], N: [4, false], NW: [5, false], W: [6, false], SW: [7, false] };   // every direction is its own traced view
const DOWN_AUTO = 0.6;   // seconds she lies still before Auto-grind gets her up
const dirFromVec = (dx, dy) => { const a = Math.atan2(dy, dx), k = (Math.round(a / (Math.PI / 4)) + 8) % 8; return ["E", "SE", "S", "SW", "W", "NW", "N", "NE"][k]; };

export class GameEngine {
  constructor({ canvas, world, kit, appearance, economy, catalog, ui, spriteFor }) {
    this.opts = arguments[0].options || {}; this.cv = canvas; this.ctx = canvas.getContext("2d"); this.gritImg = new Image(); this.gritImg.src = new URL("../game-art/world/grit.png", import.meta.url).href; this.world = world; this.kit = kit; this.eco = economy; this.catalog = catalog; this.ui = ui;
    this.time = 0; this.running = false; this.cam = { x: 0, y: 0 }; this.zoom = 1; this.vw = 0; this.vh = 0; this.dpr = 1;
    this.player = { x: 0, y: 0, dir: "S", moving: false, path: [], action: null, sheet: null, frame: 0 };
    this.markers = []; this.ghost = null; this.selected = null; this.hidden = new Set();
    this.spriteFor = spriteFor; // (appearance) -> sheet  (merchant npc etc.)
    this.lock = 0; this._npcCell = new Map(); this.areas = arguments[0].areas || null; this.areaId = world.areaId || "home"; this.fade = 0; this.fadeTask = null; this.busy = false;
    this.houseLevel = Math.max(1, Math.min(3, economy.state.flags?.house_level || 1)); this._houseSprite = drawHouse(this.houseLevel); this._cart = drawCart(); this._ping = drawMarker("ping"); this._sparkle = drawMarker("sparkle");
    this._facSprites = new Map(); this._construct = new Map(); this.npc = null;
    this.blit = new BlitCache(this.ctx); this.terrain = new GroundCache(); this.soft = new SoftLayer(3);
    this.setAppearanceSheet(appearance); this.grind = new Grinder(this); this.weather = new Weather(this); this.bench = new Bench(this); this.loadTest = new LoadTest(this); this.off = null;   // V20-TEST-03: crowd / survival benchmark + dev panel (test maps only)
    const st = this.eco.state, w = this.world, sp = st.position && Number.isFinite(st.position.x) ? st.position : { x: (w.spawn.c + 0.5) * w.tile, y: (w.spawn.r + 0.5) * w.tile };
    this.player.x = sp.x; this.player.y = sp.y;
    this._bind(); this.resize();
    this.refreshFacilities();
    this.offChange = this.eco.on("change", () => this.refreshFacilities());
    loadGuanghuan(); this.water = null; this._waterOn = false; this.bubble = null; this.critters = null; this._initWater();
  }
  setAppearanceSheet(spec) {
    this.player.sheet = buildSheet(this.kit, spec, { scale: this.opts?.sheetScale || 0.8 }); this.player.gait = null; this._gaitSpec = spec;
    if (this.eco?.isDev) loadServGait().then((g) => { if (g && this._gaitSpec === spec) this.player.gait = g; });   // the developer is DEV | Serventhia, whatever the saved look (owner 29 Dec)
    else if (isDefaultLook(spec)) loadHeroGait().then((g) => { if (g && this._gaitSpec === spec) this.player.gait = g; });   // hand-made walk / run sheets for the default look (owner 16 Dec)
  }
  /** walk in safe areas, run in hunting zones / dungeons (automatic) */
  gaitMode() { return gaitModeOf(this.areaId); }
  dirFrom(dx, dy) { return dirFromVec(dx, dy); }
  /** Options > Show FPS: the on-device evidence readout (V20-PERF-01). "fps" smoothed | avg ms | p95 ms of the last 120 frames | canvas scale (x1.75 = adaptive step) | mobs. Screenshot it for the A51 report. */
  _fpsTick(dt, tu = 0, td = 0) {
    const ms = dt * 1000, ring = this._fr || (this._fr = []); ring.push(ms); if (ring.length > 120) ring.shift();
    const ru = this._fu || (this._fu = []), rd = this._fd || (this._fd = []); ru.push(tu); rd.push(td); if (ru.length > 120) { ru.shift(); rd.shift(); }
    this._fa = (this._fa || 0) * 0.9 + (1 / dt) * 0.1;
    if (!this._fs || (this._fn = (this._fn || 0) + 1) % 30 === 0) { const s = [...ring].sort((a, b) => a - b), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, avg = mean(ring), mu = mean(ru), md = mean(rd); this._fs = `${Math.round(this._fa)} fps · ${avg.toFixed(1)} ms · p95 ${s[Math.min(s.length - 1, Math.floor(s.length * 0.95))].toFixed(0)}`; this._fs2 = `x${this.dpr.toFixed(2)} · ${this.cv.width}x${this.cv.height} · mobs ${this.grind?.mobs?.length || 0}${this.water ? ` · water L${this.water.lvl}` : ""}`;
      // JS time split (V20-PERF-01): "upd" = Engine.update (+ Grinder), "draw" = Engine.draw call time (Canvas 2D records commands, so this is JS + any forced sync, NOT the GPU/raster time), "rest" = the part of the frame NOT spent in those two JS calls (raster, compositor, DOM/HUD layout, vsync wait). A small upd+draw with a big rest = not JS bound.
      this._fs3 = `js upd ${mu.toFixed(1)} · draw ${md.toFixed(1)} · rest ${Math.max(0, avg - mu - md).toFixed(1)} ms`; }
    // a DOM readout above the HUD (a canvas readout would sit UNDER the HUD plates); text is written only when it changes (every 30 frames)
    if (!this._fpsEl) { const el = document.createElement("div"); el.style.cssText = "position:absolute;left:6px;top:38%;z-index:99;pointer-events:none;font:11px/1.3 monospace;color:#fff;background:rgba(0,0,0,.6);padding:3px 6px;border-radius:4px;white-space:pre"; this.cv.parentNode?.appendChild(el); this._fpsEl = el; this._fpsT = ""; }
    const t = this._fs + "\n" + this._fs2 + "\n" + this._fs3; if (t !== this._fpsT) { this._fpsT = t; this._fpsEl.textContent = t; }
  }
  destroy() { this._dead = true; this.water?.dispose(); this.water = null; this.running = false; cancelAnimationFrame(this._raf); this._fpsEl?.remove(); this.bench?.panel?.destroy(); this.bench && (this.bench.panel = null); this.loadTest.stop(); this.loadTest.close(); this.offChange?.(); this.cv.removeEventListener("pointerdown", this._pd); this.cv.removeEventListener("pointerup", this._pu); clearTimeout(this._lt?.timer); window.removeEventListener("resize", this._rs); this._ro?.disconnect(); }
  pauseLoop() { this.running = false; cancelAnimationFrame(this._raf); }   // render + simulation stop together (TV bubble hides the WebView); start() resumes
  start() { if (this.running) return; this.running = true; this._last = performance.now(); const loop = (t) => { if (!this.running) return; const minDt = 1000 / (this.opts?.fps || 60) - 2; if (t - this._last < minDt) { this._raf = requestAnimationFrame(loop); return; } const ms = t - this._last, dt = Math.min(0.05, ms / 1000); this._last = t; const bn = this.bench, lt = this.loadTest, sf = this.opts?.showFps || bn?.active, t0 = sf ? performance.now() : 0; this.update(dt); const t1 = sf ? performance.now() : 0; this.draw(); if (lt.running) { for (let i = 1; i < lt.k; i++) { lt.flush(this.cv); this.draw(); } lt.frame(ms); } const t2 = sf ? performance.now() : 0; this._adapt(ms); if (bn?.panel) bn.frame(ms, t1 - t0, t2 - t1); if (this.opts?.showFps) this._fpsTick(dt, t1 - t0, t2 - t1); else if (this._fpsEl) { this._fpsEl.remove(); this._fpsEl = null; } this._raf = requestAnimationFrame(loop); }; this._raf = requestAnimationFrame(loop); this._saveT = 0; }

  // ------------------------------------------------------------ input
  _bind() {
    let down = null;
    this._pd = (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; };
    // a quick second tap near the first = manual targeted dash ("+" marks the spot), validated by the same rules as the Dash buttons. While Auto is hunting a tap normally stops Auto, so that one tap waits 0.33 s
    // to see whether a second tap follows (then Auto keeps going and only the dash happens); outside Auto a tap acts at once and the second tap turns into the dash.
    this._lt = null;
    this._pu = (e) => { if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null; if (moved > 12) return; const r = this.cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, now = performance.now(), last = this._lt;
      if (this.player.down) { if (last) clearTimeout(last.timer); this._lt = null; this.onTap(sx, sy); return; }   // the get-up tap acts at once
      if (last && now - last.t < 330 && Math.hypot(sx - last.x, sy - last.y) < 36) { clearTimeout(last.timer); this._lt = null; this.manualDash(sx, sy); return; }
      if (last) clearTimeout(last.timer);
      if (this.grind.on) { const lt = this._lt = { x: sx, y: sy, t: now, timer: setTimeout(() => { if (this._lt === lt) this._lt = null; this.onTap(sx, sy); }, 330) }; return; }
      this._lt = { x: sx, y: sy, t: now }; this.onTap(sx, sy); };
    this.cv.addEventListener("pointerdown", this._pd); this.cv.addEventListener("pointerup", this._pu);
    this._rs = () => this.resize(); window.addEventListener("resize", this._rs); if (typeof ResizeObserver !== "undefined") { this._ro = new ResizeObserver(() => this.resize()); this._ro.observe(this.cv); }
  }
  /** adaptive render resolution (Build 434 perf, V20-PERF-01): the world canvas is fill-rate bound (frame cost scales with canvas pixels). When REAL gameplay frames stay far over budget
   *  for 3 s the canvas resolution steps DOWN (never up, so it cannot flap), at most to the game's own "Medium" level (1.75) - a fast device is never touched. Travel / fades / long stalls (asset decode,
   *  tab switch) are not evidence and reset the timer. opts.autoScale === false turns it off. */
  _adapt(ms) {
    const o = this.opts || {}, benchLock = this.loadTest.running || (this.bench?.active && this.bench.cfg.lockQuality), cap60 = Math.min(60, o.fps || 60);   // 90 / 120 never lower the picture on a 60 Hz screen
    if (!benchLock && this.water) this.water.govern(ms, 1000 / cap60, this._waterOn && !this.busy && this.fade <= 0.01);   // the water pass has its own, faster dynamic-resolution governor (water3d.govern): it is the heaviest single GPU item
    if (o.autoScale === false || benchLock) return;   // a benchmark run measures at a fixed canvas scale
    if (this.busy || this.fade > 0.01 || ms > 250) { this._slow = 0; this._ft = 0; return; }
    this._ft = this._ft ? this._ft * 0.9 + ms * 0.1 : ms;
    const goal = 1000 / cap60, cap = this._autoCap || Math.min(o.dprCap || 2.5, window.devicePixelRatio || 1), floor = Math.min(cap, o.dprFloor || 1.75);
    if (cap <= floor + 0.01 || this._ft < goal * 1.6) { this._slow = 0; return; }
    this._slow += ms; if (this._slow < 3000) return;
    const next = Math.max(floor, Math.max(cap - 0.75, Math.min(cap - 0.25, cap * Math.sqrt(goal * 1.2 / this._ft))));
    this._slow = 0; this._ft = 0; this._autoCap = Math.round(next * 100) / 100; this.resize(); this.draw();   // resize clears the canvas, so redraw at once (no blank frame)
  }
  resize() {
    const r = this.cv.getBoundingClientRect(), dpr = Math.min(this.opts?.dprCap || 2.5, this._autoCap || 99, window.devicePixelRatio || 1); this.vw = r.width || 390; this.vh = r.height || 780; this.dpr = dpr;
    this.cv.width = Math.round(this.vw * dpr); this.cv.height = Math.round(this.vh * dpr); this.zoom = Math.max(0.8, this.vw / 460);
    applyAces(this.cv, this.opts?.aces !== false);
  }
  screenToWorld(sx, sy) { return { x: this.cam.x + sx / this.zoom, y: this.cam.y + sy / this.zoom }; }

  /** second tap of a double tap: dash to that spot (or by the NPC / object / monster there) - same Dash rules as the buttons; failures only toast the reason */
  manualDash(sx, sy) {
    if (this.busy || this.lock || this.ui.blocking?.() || this.ghost || this.player.down) return;
    const p = this.screenToWorld(sx, sy), g = this.grind; let dest = { x: p.x, y: p.y, hitR: 0 };
    if (g.on) for (const m of g.mobs) if (Math.hypot(m.x - p.x, m.y - p.y) < 46) { dest = { x: m.x, y: m.y, hitR: 0, mob: true }; break; }
    if (!g.dash("to", dest)) { if (g.why) this.ui.toast?.(g.why); }
  }
  onTap(sx, sy) {
    if (this.busy || this.lock || this.ui.blocking?.()) return;
    if (this.player.down) { this.getUp(); return; }   // a downed hero only answers with getting up (Auto stays as it was)
    if (this.grind.on) this.grind.setOn(false, "manual");
    const p = this.screenToWorld(sx, sy), w = this.world, T = w.tile;
    if (this.ghost) { this.moveGhost(Math.floor(p.x / T), Math.floor(p.y / T)); return; }
    this.cancelAction();
    // 1. merchant / cart
    if (this.cartRect && p.x > this.cartRect.x && p.x < this.cartRect.x + this.cartRect.w && p.y > this.cartRect.y && p.y < this.cartRect.y + this.cartRect.h) return this.goTo({ kind: "merchant", x: this.cartRect.cx, y: this.cartRect.cy + 30 }, () => (this.ui.talkMerchant ? this.ui.talkMerchant() : this.ui.openMerchant()));
    // 1b. NPCs (villagers, class master ...)
    for (const n of w.npcs || []) if (n.x != null && Math.abs(p.x - n.x) < 36 && p.y > n.y - 130 && p.y < n.y + 14) return this.goTo({ kind: "npc", x: n.x, y: n.y + 38, npc: n }, () => this.ui.talkNpc?.(n));
    // 2. home / facilities
    const hs = this._houseSprite, hx = w.home ? w.home.x - hs.w / 2 : 0, hy = w.home ? w.home.y - hs.h + 10 : 0;
    if (w.home && p.x > hx && p.x < hx + hs.w && p.y > hy + 60 && p.y < w.home.y + 20) return this.goTo({ x: w.home.x, y: w.home.y + 28 }, () => this.ui.openHome());
    if (w.home) for (const f of this.eco.facilities()) { const r = this.facRect(f); if (r && p.x > r.x && p.x < r.x + r.w && p.y > r.y + r.h * 0.25 && p.y < r.y + r.h) return this.goTo({ x: r.cx, y: r.y + r.h + 18 }, () => this.ui.openFacility(f.uid)); }
    // 3. gatherable props (closest by pivot, generous box)
    let best = null, bd = 1e9;
    for (const pr of w.props) {
      // a giant tree is picked by its trunk, so its crown never swallows walking taps
      if (!pr.node || this.isHidden(pr)) continue; const big = pr.gx !== undefined, dx = p.x - (big ? pr.gx : pr.x), dy = p.y - (big ? pr.y - 70 : pr.y - pr.h * 0.4);
      if (big ? Math.abs(dx) < Math.max(40, Math.min(80, pr.trunkW * 0.4)) && dy > -110 && dy < 90 : Math.abs(dx) < Math.max(34, pr.w * 0.5) && dy > -pr.h * 0.62 && dy < pr.h * 0.62) { const d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = pr; } }
    }
    if (best) return this.gatherProp(best);
    // 4. water -> fish / draw
    const c = Math.floor(p.x / T), r = Math.floor(p.y / T), t = w.terrainAt(c, r);
    if ((t === 4 || t === 7) && w.waterTypes?.includes(w.terrainAt(Math.floor(this.player.x / T), Math.floor(this.player.y / T)))) { this.player.dir = dirFromVec(p.x - this.player.x, p.y - this.player.y); this.say("Too deep"); return; }   // wading: the deep water is past the half-body line - cannot go there
    if (t === 4 || t === 7 || t === 5) return this.fishAt(c, r, t === 7 ? "pond" : "river");
    // 5. walk
    const ti = r * w.cols + c, cliffTap = !this._wetAt(this.player.x, this.player.y) && (!!w.cliffTiles?.has(ti) || !!w.cliffEdge?.has(ti) || (!!w.pathOnlyWater && !this.walkable(c, r)));   // owner 21 Dec: a tap on the cliff / bank boundary - the picture bubble only shows where the hero really stands at that boundary (see _cliffBubble), never at the path
    let wc = c, wr = r; if (cliffTap && !this.walkable(c, r)) { const L = this._nearestLand(c, r); if (L) [wc, wr] = L; }   // a tap on the wall means "walk up to it" - over land, never into the ford behind it
    if (this.walkTo(wc, wr, cliffTap ? () => this._cliffBubble() : undefined) && cliffTap && !this.player.path.length) this._cliffBubble(p);
    this.markers.push({ x: p.x, y: p.y, t: 0 });
  }

  // ------------------------------------------------------------ pathfinding
  walkable(c, r) { const w = this.world; return c >= 0 && r >= 0 && c < w.cols && r < w.rows && !this._blockedNow(c, r); }
  _blockedNow(c, r) {
    const w = this.world; if (w.blocked[r * w.cols + c]) { // a tile blocked only by a depleted prop is free
      const pr = this._propTile.get(r * w.cols + c); if (pr && pr.every((x) => this.isHidden(x))) return !!this._baseBlocked[r * w.cols + c]; return true; }
    return !!this._facBlocked?.[r * w.cols + c];
  }
  _indexProps() {
    const w = this.world; this._propTile = new Map(); this._baseBlocked = new Uint8Array(w.cols * w.rows);
    for (const pr of w.props) if (pr.blocking) for (const [c, r] of pr.tiles || [[pr.c, pr.r]]) if (c >= 0 && r >= 0 && c < w.cols && r < w.rows) { const k = r * w.cols + c; (this._propTile.get(k) || this._propTile.set(k, []).get(k)).push(pr); }
    // tiles that are blocked by terrain (water, far bank, home) rather than by props
    const clone = new Uint8Array(w.blocked); for (const [k] of this._propTile) clone[k] = 0; for (let i = 0; i < clone.length; i++) this._baseBlocked[i] = clone[i];
    // `blocked` for prop tiles is only cleared if no terrain reason: recompute from terrain
  }
  findPath(sx, sy, tc, tr) {
    const w = this.world, { cols, rows, tile: T } = w, sc = Math.floor(sx / T), sr = Math.floor(sy / T);
    if (!this.walkable(tc, tr)) { // nearest walkable tile to the target
      let best = null, bd = 1e9; for (let r = tr - 3; r <= tr + 3; r++) for (let c = tc - 3; c <= tc + 3; c++) if (this.walkable(c, r)) { const d = Math.hypot(c - tc, r - tr); if (d < bd) { bd = d; best = [c, r]; } } if (!best) return null; [tc, tr] = best; }
    const key = (c, r) => r * cols + c, open = [[0, sc, sr]], g = new Map([[key(sc, sr), 0]]), from = new Map(), h = (c, r) => Math.hypot(c - tc, r - tr);
    while (open.length) {
      open.sort((a, b) => a[0] - b[0]); const [, c, r] = open.shift(); if (c === tc && r === tr) break;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue; const nc = c + dc, nr = r + dr; if (!this.walkable(nc, nr) || !this._canStep(c, r, nc, nr) || (c === sc && r === sr && this._cliffBetween(sx, sy, (nc + 0.5) * T, (nr + 0.5) * T))) continue;
        if (dc && dr && (!this.walkable(c + dc, r) || !this.walkable(c, r + dr))) continue;
        const ng = g.get(key(c, r)) + Math.hypot(dc, dr); if (ng < (g.get(key(nc, nr)) ?? 1e9)) { g.set(key(nc, nr), ng); from.set(key(nc, nr), [c, r]); open.push([ng + h(nc, nr), nc, nr]); }
      }
    }
    if (!g.has(key(tc, tr))) return null;
    const path = []; let cur = [tc, tr]; while (cur && !(cur[0] === sc && cur[1] === sr)) { path.push({ x: (cur[0] + 0.5) * T, y: (cur[1] + 0.5) * T }); cur = from.get(key(cur[0], cur[1])); } return path.reverse();
  }
  /** river zones: the water is entered and left ONLY over the path (ROAD/YARD tiles); the raised, cliffed banks are impassable from both sides (owner 18-19 Dec) */
  _canStep(c, r, nc, nr) {
    const w = this.world, T = w.tile; if (w.waterTypes && this.water?.world === w) { let m = this._cliffSteps; if (!m || m.w !== w) m = this._cliffSteps = Object.assign(new Map(), { w }); const k = ((r * w.cols + c) * 9) + (nr - r + 1) * 3 + (nc - c + 1); let hit = m.get(k); if (hit === undefined) m.set(k, hit = this._cliffBetween((c + 0.5) * T, (r + 0.5) * T, (nc + 0.5) * T, (nr + 0.5) * T)); if (hit) return false; }
    if (!w.pathOnlyWater || !w.waterTypes) return true;
    const a = w.waterTypes.includes(w.terrainAt(c, r)), b = w.waterTypes.includes(w.terrainAt(nc, nr)); if (a === b) return true;
    const land = a ? w.terrainAt(nc, nr) : w.terrainAt(c, r); return land === 9 || land === 8;
  }
  /** owner 28 Dec: the whole cliff line blocks walking (art/water3d.js cliffAt = what is drawn) */
  _onCliff(x, y) { const W = this.water; return !!(W && W.world === this.world && W.cliffAt?.(x, y)); }
  _cliffBetween(x0, y0, x1, y1) {
    const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(L / 4)); let inside = this._onCliff(x0, y0);   // already on the line (old save): may step off it
    for (let i = 1; i <= n; i++) { const hit = this._onCliff(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); if (hit && !inside) return true; if (!hit) inside = false; } return false;
  }
  _nearCliff(x, y) { for (let a = 0; a < 8; a++) for (let d = 8; d <= 44; d += 6) if (this._onCliff(x + Math.cos(a * Math.PI / 4) * d, y + Math.sin(a * Math.PI / 4) * d)) return true; return false; }
  /** the reachable tile closest to a tile that lies behind a cliff line -> the walk up to the barrier */
  _walkUpTo(tc, tr) {
    const w = this.world, { cols, tile: T } = w, p = this.player, sc = Math.floor(p.x / T), sr = Math.floor(p.y / T), from = new Map([[sr * cols + sc, -1]]), q = [[sc, sr]]; let best = [sc, sr], bd = Math.hypot(sc - tc, sr - tr);
    for (let i = 0; i < q.length && i < 900; i++) { const [c, r] = q[i]; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { if (!dc && !dr) continue; const nc = c + dc, nr = r + dr, k = nr * cols + nc; if (from.has(k) || !this.walkable(nc, nr) || (dc && dr && (!this.walkable(c + dc, r) || !this.walkable(c, r + dr)))) continue; if (c === sc && r === sr ? this._cliffBetween(p.x, p.y, (nc + 0.5) * T, (nr + 0.5) * T) : !this._canStep(c, r, nc, nr)) continue; from.set(k, r * cols + c); q.push([nc, nr]); const d = Math.hypot(nc - tc, nr - tr); if (d < bd) { bd = d; best = [nc, nr]; } } }
    const path = []; for (let k = best[1] * cols + best[0]; k >= 0 && k !== sr * cols + sc; k = from.get(k)) path.push({ x: (k % cols + 0.5) * T, y: (Math.floor(k / cols) + 0.5) * T }); return path.reverse();
  }
  /** nearest walkable DRY tile (not water) around a blocked cliff tile that the hero can really reach: closest to the target first, then closest to the hero */
  _nearestLand(tc, tr) {
    const p = this.player, T = this.world.tile, hc = Math.floor(p.x / T), hr = Math.floor(p.y / T), L = [];
    for (let r = tr - 3; r <= tr + 3; r++) for (let c = tc - 3; c <= tc + 3; c++) if (this.walkable(c, r) && !this.world.waterTypes?.includes(this.world.terrainAt(c, r))) L.push([c, r, Math.hypot(c - tc, r - tr), Math.hypot(c - hc, r - hr)]);
    L.sort((a, b) => a[2] - b[2] || a[3] - b[3]); for (const l of L.slice(0, 8)) if ((l[0] === hc && l[1] === hr) || this.findPath(p.x, p.y, l[0], l[1])) return [l[0], l[1]]; return null;
  }
  /** the hero stands on a cliff / bank boundary tile (zones.js cliffEdge: land touching water, not part of the path) */
  _atCliffEdge() { const w = this.world, T = w.tile, p = this.player; return this._nearCliff(p.x, p.y) || (!!w.cliffEdge?.has(Math.floor(p.y / T) * w.cols + Math.floor(p.x / T)) && !this._wetAt(p.x, p.y)); }
  /** "no crossing over the cliff, use the path": ONLY at the boundary.  On the path (the way into the water) or anywhere else it stays silent.  Returns whether it was shown. */
  _cliffBubble(at) { if (!this._atCliffEdge()) return false; if (at) this.player.dir = dirFromVec(at.x - this.player.x, at.y - this.player.y); this.bubble = { icon: "nocliff", t0: this.time, dur: 2.8 }; return true; }
  _wetAt(x, y) { const w = this.world, T = w.tile; return !!w.waterTypes?.includes(w.terrainAt(Math.floor(x / T), Math.floor(y / T))); }
  /** a storm turns the river into a torrent: nobody wades in (a hero already in the water may finish the crossing).  The walk stops at the path entrance and the hero shows a wave + red slash bubble */
  _stormBlocked(path) {
    if (this.weather?.name !== "storm" || !path || this._wetAt(this.player.x, this.player.y)) return false;
    const i = path.findIndex((n) => this._wetAt(n.x, n.y)); if (i < 0) return false;
    path.length = i; this.bubble = { icon: "noswim", t0: this.time, dur: 2.4 }; return true;
  }
  walkTo(c, r, then) {
    let path = this.findPath(this.player.x, this.player.y, c, r); const T = this.world.tile, t = { x: (c + 0.5) * T, y: (r + 0.5) * T };
    if (!path && this._cliffBetween(this.player.x, this.player.y, t.x, t.y)) { path = this._walkUpTo(c, r); if (path.length) { this.player.path = path; this.player.then = () => this._cliffBubble(t); } else this._cliffBubble(t); return true; }   // behind the cliff line: walk up to it, then "no crossing"
    if (!path) { if (!this.world.pathOnlyWater || !this._cliffBubble()) this.ui.toast("Can't walk there."); return false; }   // in a river zone 'no way' means water / cliff: only the path crosses
    const blocked = this._stormBlocked(path); this.player.path = path; this.player.then = blocked ? null : then || null; return true;
  }
  goTo(target, then) { this.pick = { x: target.x, y: target.y, hitR: 0, at: performance.now(), npc: target.npc || null }; const T = this.world.tile; if (!this.walkTo(Math.floor(target.x / T), Math.floor(target.y / T), then)) return; this.markers.push({ x: target.x, y: target.y, t: 0 }); }

  // ------------------------------------------------------------ gathering
  isHidden(pr) { return this.eco.isNodeDepleted("p" + pr.uid); }
  gatherProp(pr) {
    const uid = "p" + pr.uid, plan = this.eco.planGather(pr.node, { propUid: uid, water: "river" });
    if (!plan.ok) { this.ui.toast(this._why(plan)); this.selected = null; return; }
    // stand beside it (on the side facing the camera if possible)
    const T = this.world.tile, c = Math.floor((pr.gx ?? pr.x) / T), r = Math.floor(pr.y / T), opts = [[0, 1], [-1, 0], [1, 0], [0, -1], [-1, 1], [1, 1], [-1, -1], [1, -1], [-2, 0], [2, 0], [0, 2]];
    let best = null, bd = 1e9; for (const [dc, dr] of opts) { const tc = c + dc, tr = r + dr; if (!this.walkable(tc, tr)) continue; const d = Math.hypot((tc + 0.5) * T - this.player.x, (tr + 0.5) * T - this.player.y); if (d < bd) { bd = d; best = [tc, tr]; } }
    if (!best) { this.ui.toast("No room to reach it."); return; }
    this.selected = pr;
    if (!this.walkTo(best[0], best[1], () => this.beginAction(plan, pr, pr.node, uid))) this.selected = null;
  }
  fishAt(c, r, water) {
    const plan = this.eco.planGather({ kind: "fish", variant: "" }, { propUid: "anon", water }); if (!plan.ok) { this.ui.toast(this._why(plan)); return; }
    // nearest walkable bank tile
    let best = null, bd = 1e9; for (let rr = r - 4; rr <= r + 4; rr++) for (let cc = c - 4; cc <= c + 4; cc++) { if (!this.walkable(cc, rr)) continue; const t = this.world.terrainAt(cc, rr); if (t === 4 || t === 7) continue; const d = Math.hypot(cc - c, rr - r); if (d < bd) { bd = d; best = [cc, rr]; } }
    if (!best || bd > 4.5) { this.ui.toast("Too far from the water."); return; }
    const T = this.world.tile; this.player.faceTarget = { x: (c + 0.5) * T, y: (r + 0.5) * T };
    this.walkTo(best[0], best[1], () => this.beginAction(plan, null, { kind: "fish", variant: "" }, "anon", water));
  }
  beginAction(plan, pr, node, uid, water) {
    const p = this.player; p.moving = false; const tx = pr ? pr.gx ?? pr.x : p.faceTarget?.x ?? p.x, ty = pr ? pr.y : p.faceTarget?.y ?? p.y + 10;
    p.dir = dirFromVec(tx - p.x, ty - p.y); p.action = { plan, pr, node, uid, water, t: 0, dur: plan.seconds, label: plan.label };
  }
  cancelAction() { this.player.action = null; this.player.then = null; }
  _why(plan) { if (plan.reason === "missing_tool") return plan.missing?.[0] || "You need a tool."; if (plan.reason === "bag_full") return "Your bag is full."; if (plan.reason === "depleted") return "Nothing left here for now."; return plan.missing?.[0] || "Nothing to gather here."; }
  _finishAction() {
    const a = this.player.action; this.player.action = null;
    const res = this.eco.commitGather(a.plan, a.uid);
    if (!res.ok) { this.ui.toast(res.reason === "bag_full" ? "Your bag is full." : "Couldn't gather."); return; }
    if (a.pr?.sway) this.burstLeaves(a.pr, /^tree_/.test(a.pr.name) ? 16 : 6);
    const txt = res.gained.map((g) => `+${g.quantity} ${this.catalog.itemName(g.item_id)}`).join(", "); this.ui.toast(txt); this.ui.sfx?.("gather");
    this.markers.push({ x: this.player.x, y: this.player.y - 70, t: 0, spark: true });
  }

  // ------------------------------------------------------------ building
  facRect(f) {
    const T = this.world.tile, spr = this.facSprite(f); if (!spr) return null; const x = (f.c + f.w / 2) * T - spr.w / 2, y = (f.r + f.h) * T - spr.h + 6;
    return { x, y, w: spr.w, h: spr.h, cx: (f.c + f.w / 2) * T, by: (f.r + f.h) * T };
  }
  facSprite(f) {
    const def = f.def || this.catalog.facilityById.get(f.facility_id); if (!def) return null;
    if (f.status === "building" || f.status === "upgrading") { const k = f.w + "x" + f.h; if (!this._construct.has(k)) { const c = drawConstructionSite(f.w, f.h); this._construct.set(k, { canvas: c, w: c.width, h: c.height }); } return this._construct.get(k); }
    const k = f.facility_id + ":" + f.level; if (!this._facSprites.has(k)) this._facSprites.set(k, drawFacility(def, f.level)); return this._facSprites.get(k);
  }
  refreshFacilities() {
    const lv = Math.max(1, Math.min(3, this.eco.state.flags?.house_level || 1)); if (lv !== this.houseLevel) { this.houseLevel = lv; this._houseSprite = drawHouse(lv); }
    const w = this.world; this._facBlocked = new Uint8Array(w.cols * w.rows);
    if (w.home) for (const f of this.eco.state.facilities) for (let r = f.r; r < f.r + f.h; r++) for (let c = f.c; c < f.c + f.h * 0 + f.w; c++) if (c >= 0 && r >= 0 && c < w.cols && r < w.rows) this._facBlocked[r * w.cols + c] = 1;
    if (!this._propTile) this._indexProps();
  }
  canPlace(c, r, fw, fh) {
    const w = this.world, cl = w.claim; if (c < cl.c0 || r < cl.r0 || c + fw - 1 > cl.c1 || r + fh - 1 > cl.r1) return false;
    for (let rr = r; rr < r + fh; rr++) for (let cc = c; cc < c + fw; cc++) {
      const t = w.terrainAt(cc, rr); if (t === 4 || t === 5 || t === 7 || t === 3 || t === 9) return false;
      if (this._facBlocked[rr * w.cols + cc]) return false;
      const hc = w.home; if (cc >= hc.c && cc < hc.c + hc.fc && rr >= hc.r && rr < hc.r + hc.fr) return false;
      for (const pr of w.props) if (pr.node && pr.c === cc && pr.r === rr && !this.isHidden(pr)) return false;
      for (const pr of w.props) if (pr.blocking && (pr.tiles ? pr.tiles.some(([c, r]) => c === cc && r === rr) : pr.c === cc && pr.r === rr) && !this.isHidden(pr)) return false;
    }
    return true;
  }
  beginPlacing(facility) {
    const fp = facilityFootprint(facility), p = this.player, T = this.world.tile;
    this.ghost = { facility, w: fp.w, h: fp.h, c: Math.floor(p.x / T), r: Math.floor(p.y / T) + 1, spr: drawFacility(facility, 1) }; this.ghost.ok = this.canPlace(this.ghost.c, this.ghost.r, fp.w, fp.h);
  }
  moveGhost(c, r) { const g = this.ghost; g.c = c - Math.floor(g.w / 2); g.r = r - g.h + 1; g.ok = this.canPlace(g.c, g.r, g.w, g.h); }
  confirmPlacing() {
    const g = this.ghost; if (!g) return { ok: false }; if (!g.ok) return { ok: false, reason: "blocked" };
    const res = this.eco.placeFacility(g.facility.facility_id, g.c, g.r, { w: g.w, h: g.h, canPlace: (c, r, w, h) => this.canPlace(c, r, w, h) });
    if (res.ok) this.ghost = null; return res;
  }
  cancelPlacing() { this.ghost = null; }

  // ------------------------------------------------------------ update / draw
  /** a heavy blow (owner 29 / 30 Dec): the hero collapses.  Playing by hand she stays down until the screen is tapped; with Auto-grind on she gets up by herself.  Only models that have the poses (DEV | Serventhia so far) */
  knockDown() {
    const p = this.player; if (!p.gait?.down || p.down || this.time < (p.downSafe || 0) || this.meditating || this.busy) return false;
    this.cancelAction(); p.path = []; p.moving = false; p.then = null; if (this.grind) { this.grind.chant = null; } p.down = { t0: this.time, up: null }; if (!this.grind?.on) this.ui.toast?.("Knocked down — tap the screen to get up."); return true;
  }
  getUp() { const p = this.player, d = p.down, dn = p.gait?.down; if (!d || !dn || d.up != null || this.time - d.t0 < dn.clips.collapse[1] / dn.rate) return false; d.up = this.time; return true; }
  _downTick() {
    const p = this.player, d = p.down; if (!d) return; const dn = p.gait?.down; p.path = []; p.moving = false;
    if (!dn || (d.up != null && this.time - d.up >= dn.clips.recover[1] / dn.rate)) { p.down = null; p.downSafe = this.time + 4; return; }   // a short grace so one fight cannot floor her twice in a row
    if (this.grind?.on && this.time - d.t0 >= dn.clips.collapse[1] / dn.rate + DOWN_AUTO) this.getUp();
  }

  update(dt) {
    this._downTick(); this.time += dt; this.dt = dt; this._tickFade(dt); this.weather.tick(dt); const p = this.player, w = this.world; if (!this.busy && !this.lock) this.grind.update(dt); this.updateParts(dt); this._checkExits(dt); if (this.critters && !this.busy) this.critters.update(dt, this.time, this._actors(), { x0: this.cam.x, y0: this.cam.y, x1: this.cam.x + this.vw / this.zoom, y1: this.cam.y + this.vh / this.zoom }, this._waterOn ? this.water : null);
    { const pr = p.action?.pr; if (pr?.sway) { pr.shake = 1; this._leafT = (this._leafT || 0) - dt; if (this._leafT <= 0) { this._leafT = 0.32; if (/^tree_/.test(pr.name)) this.burstLeaves(pr, 2); } } }
    if (p.action) {
      p.action.t += dt; p.moving = false;
      if (p.action.t >= p.action.dur) this._finishAction();
    } else if (p.path.length) {
      if (this.weather.name === "storm" && this._stormBlocked(p.path)) p.then = null;
      if (!p.path.length) { p.moving = false; } else {
      const n = p.path[0], dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy), step = (this.gaitMode() === "run" ? RUN_SPEED : WALK_SPEED) * dt;
      p.dir = dirFromVec(dx, dy); p.moving = true;
      if (d <= step) { p.x = n.x; p.y = n.y; p.path.shift(); } else { p.x += dx / d * step; p.y += dy / d * step; }
      if (!p.path.length) { p.moving = false; const f = p.then; p.then = null; if (f) f(); }
      }
    } else p.moving = false;
    p.frame += dt * (p.moving ? (p.gait ? (p.gait[this.gaitMode()].rate || (this.gaitMode() === "run" ? 16 : 13)) : p.sheet?.stride ? 7.5 : 9) : 1.6);
    const cx = p.x - this.vw / this.zoom / 2, cy = p.y - 40 - this.vh / this.zoom / 2;
    const maxX = w.width - this.vw / this.zoom, maxY = w.height - this.vh / this.zoom;
    this.cam.x += (Math.max(0, Math.min(maxX, cx)) - this.cam.x) * Math.min(1, dt * 7); this.cam.y += (Math.max(0, Math.min(maxY, cy)) - this.cam.y) * Math.min(1, dt * 7);
    for (const m of this.markers) m.t += dt; this.markers = this.markers.filter((m) => m.t < 1.0);
    this._saveT += dt; if (this._saveT > 6) { this._saveT = 0; if (!w.test) this.eco.state.position = { x: Math.round(p.x), y: Math.round(p.y) }; this.eco.tick(); this.eco.save(); }   // dev/test areas never write the hero's position into the save (V20-TEST-01)
    this.ui.frame?.(dt);
    // merchant arrival
    const m = this.eco.merchant(); this._merchantHere = !!m.present;
    if (m.present && !this._cartPlaced) { this._cartPlaced = true; }
  }
  _hour() { const t = this.world?.test; return t && t.hour != null ? t.hour : minuteOfDay(this.eco.now()) / 60; }   // test maps pin the time of day (repeatable light) - world.test.hour
  sun() { const m = this._hour(), s = Math.max(-1, Math.min(1, (m - 12) / 6.5)), a = m < 5.5 || m > 19.5 ? 0 : Math.min(1, (m - 5.5) / 1.5, (19.5 - m) / 1.5); return { shx: 0.55 * s, shy: 0.14 + 0.16 * Math.abs(s), a: a * (this.world.amb?.shadow ?? 1) * this.weather.sunK() }; }
  // falling-leaf particles (tree gathering, bushes)
  burstLeaves(pr, n) { const col = /^tree_/.test(pr.name) ? A.leafColourOf(pr.name) : "#8fb05a", P = this.parts || (this.parts = []); for (let i = 0; i < n && P.length < 120; i++) P.push({ x: pr.x + (Math.random() - 0.5) * pr.w * 0.5, y: pr.y - pr.h * (0.45 + Math.random() * 0.45), vx: -14 + Math.random() * 46, vy: -18 + Math.random() * 26, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 6, t: 0, life: 1.8 + Math.random() * 1.2, col, s: 0.8 + Math.random() * 0.5, g: Math.random() * 6 }); }
  updateParts(dt) { const P = this.parts; if (!P?.length) return; for (const q of P) { q.t += dt; q.vy = Math.min(46, q.vy + 55 * dt); q.vx += (Math.sin(this.time * 2 + q.g) * 26 - q.vx * 0.4) * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt; } this.parts = P.filter((q) => q.t < q.life); }
  drawParts(c) { const P = this.parts; if (!P?.length) return; c.save(); for (const q of P) { c.globalAlpha = Math.min(1, (q.life - q.t) / 0.5); A.drawLeaf(c, q.x, q.y, q.rot, q.s, q.col, Math.cos(this.time * 3 + q.g)); } c.restore(); }
  tint() { // multiply colour for time of day
    const m = this._hour(), k = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)), day = [255, 255, 255], dusk = [255, 200, 165], night = [95, 110, 175], dawn = [255, 214, 185];
    if (m < 4.5) return night; if (m < 6) return k(night, dawn, (m - 4.5) / 1.5); if (m < 8) return k(dawn, day, (m - 6) / 2); if (m < 16.5) return day;
    if (m < 18.5) return k(day, dusk, (m - 16.5) / 2); if (m < 20.5) return k(dusk, night, (m - 18.5) / 2); return night;
  }
  /** camera shake: amplitude in screen px; decays fast; stacks by taking the larger one (so a swarm of tiny hits never turns into a quake) */
  kick(amp) { if (this.shakeOff) return; this.shake = Math.min(7, Math.max(this.shake || 0, amp)); }
  draw() {
    const sk = this.shake || 0, ps = this.shakeOff ? null : this.grind?.pressureShake?.(this); if (sk < 0.06 && !ps) { this.shake = 0; return this._draw(); }
    const z = this.zoom; let ox = 0, oy = 0; if (sk >= 0.06) { ox = (Math.random() - 0.5) * 2 * sk / z; oy = (Math.random() - 0.5) * 2 * sk / z; this.shake = sk * Math.exp(-(this.dt || 0.016) * 9); }
    if (ps) { ox -= ps[0] / z; oy -= ps[1] / z; }   // the Pressure GIF's own shake: the picture moves by (dx, dy), so the camera moves the other way
    this.cam.x += ox; this.cam.y += oy;
    try { this._draw(); } finally { this.cam.x -= ox; this.cam.y -= oy; }
  }
  // ------------------------------------------------------------ water (three.js / WebGL2 layer, art/water3d.js; the 2D art/liquid.js stays as the fallback when WebGL2 is not available)
  _initWater() {
    if (this.opts?.water3d === false) return;
    import("./art/water3d.js").then((m) => { if (this._dead) return; const W = m.createWater(); if (!W) return; this.water = W; let lv = null; try { lv = localStorage.getItem("mwp.waterLv"); } catch {} W.setLevel(lv != null ? +lv : this.opts?.quality === "low" ? 1 : 0); W.setWorld(this.world); }).catch((e) => console.warn("water3d unavailable, the 2D water stays", e));
    import("./art/critters.js").then((m) => { if (this._dead) return; this.critters = m.createCritters(); this.critters.setWorld(this.world); }).catch((e) => console.warn("critters unavailable", e));
  }
  /** everything that scares the water creatures: the hero (more when moving / wading) and every NPC */
  _actors() { const p = this.player, A = [{ x: p.x, y: p.y, r: (p.moving ? 96 : 66) + (this.water?.hero.k > 6 ? 18 : 0) }]; for (const n of this.world.npcs || []) if (n.x != null) A.push({ x: n.x, y: n.y, r: 66, npc: true }); return A; }
  /** a speech bubble over the hero's head (pixel-ish: cream box, dark outline, little tail) */
  say(text, secs = 1.6) { this.bubble = { text, t0: this.time, dur: secs }; }
  _drawBubble(c) {
    const b = this.bubble; if (!b) return; const age = this.time - b.t0; if (age > b.dur) { this.bubble = null; return; }
    const p = this.player, a = Math.min(1, (b.dur - age) / 0.3, 0.25 + age / 0.12), pop = age < 0.12 ? 0.85 + age / 0.12 * 0.15 : 1;
    c.save(); c.globalAlpha = a; c.font = "700 13px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    const tw = b.icon === "nocliff" ? 50 : b.icon ? 22 : c.measureText(b.text).width, bw = Math.round(tw + 20), bh = b.icon ? 34 : 24, bx = Math.round(p.x - bw / 2), by = Math.round(p.y - CHAR_H - 34 - Math.sin(age * 5) * 1.2);
    c.translate(p.x, by + bh); c.scale(pop, pop); c.translate(-p.x, -(by + bh));
    const box = (ins, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(bx + 4 + ins, by + ins); c.lineTo(bx + bw - 4 - ins, by + ins); c.lineTo(bx + bw - ins, by + 4 + ins); c.lineTo(bx + bw - ins, by + bh - 4 - ins); c.lineTo(bx + bw - 4 - ins, by + bh - ins); c.lineTo(p.x + 5 - ins, by + bh - ins); c.lineTo(p.x - ins * 0, by + bh + 7 - ins * 2); c.lineTo(p.x - 5 + ins, by + bh - ins); c.lineTo(bx + 4 + ins, by + bh - ins); c.lineTo(bx + ins, by + bh - 4 - ins); c.lineTo(bx + ins, by + 4 + ins); c.closePath(); c.fill(); };
    box(0, "#2a2030"); box(2, "#fff6dc");
    if (b.icon === "noswim") {   // an IMAGE, not text: three blue waves with a red circle-slash over them (no swimming - the storm current)
      const cx = p.x, cy = by + bh / 2 + 1; c.strokeStyle = "#2f78c8"; c.lineWidth = 2.2; c.lineCap = "round";
      for (let k = -1; k <= 1; k++) { c.beginPath(); const y0 = cy + k * 5.4; c.moveTo(cx - 9, y0); c.bezierCurveTo(cx - 6, y0 - 4, cx - 3, y0 - 4, cx, y0); c.bezierCurveTo(cx + 3, y0 + 4, cx + 6, y0 + 4, cx + 9, y0); c.stroke(); }
      c.strokeStyle = "#d83a3a"; c.lineWidth = 2.6; c.beginPath(); c.arc(cx, cy, 11.5, 0, Math.PI * 2); c.moveTo(cx - 8.1, cy - 8.1); c.lineTo(cx + 8.1, cy + 8.1); c.stroke();
    } else if (b.icon === "nocliff") {   // an IMAGE: a cliff wall over water with a red circle-slash, then an arrow to the path (tan strip with footprints) = "no crossing over the cliff - use the path"
      const cx = p.x - 12, cy = by + bh / 2 + 1, ol = "#3a3844"; c.lineWidth = 1.6; c.lineJoin = "round";
      const stone = (x, y, w, h, col) => { c.fillStyle = col; c.strokeStyle = ol; c.beginPath(); c.rect(x, y, w, h); c.fill(); c.stroke(); };
      stone(cx - 10, cy - 10, 10, 6, "#9a9ca6"); stone(cx, cy - 10, 10, 6, "#868892"); stone(cx - 10, cy - 4, 6, 6, "#868892"); stone(cx - 4, cy - 4, 10, 6, "#a6a8b0"); stone(cx + 6, cy - 4, 4, 6, "#868892");
      c.strokeStyle = "#2f78c8"; c.lineWidth = 2; c.lineCap = "round"; c.beginPath(); c.moveTo(cx - 10, cy + 6); c.bezierCurveTo(cx - 6, cy + 3, cx - 3, cy + 3, cx, cy + 6); c.bezierCurveTo(cx + 3, cy + 9, cx + 6, cy + 9, cx + 10, cy + 6); c.stroke();
      c.strokeStyle = "#d83a3a"; c.lineWidth = 2.4; c.beginPath(); c.arc(cx, cy, 12, 0, Math.PI * 2); c.moveTo(cx - 8.5, cy - 8.5); c.lineTo(cx + 8.5, cy + 8.5); c.stroke();
      c.strokeStyle = ol; c.lineWidth = 2; c.beginPath(); c.moveTo(cx + 15, cy); c.lineTo(cx + 21, cy); c.moveTo(cx + 18.5, cy - 3); c.lineTo(cx + 21.5, cy); c.lineTo(cx + 18.5, cy + 3); c.stroke();
      const px = cx + 25; c.fillStyle = "#d2a56a"; c.strokeStyle = ol; c.lineWidth = 1.4; c.beginPath(); c.moveTo(px, cy + 11); c.lineTo(px + 14, cy + 11); c.lineTo(px + 11, cy - 11); c.lineTo(px + 3, cy - 11); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#5a4630"; for (const [fx, fy] of [[px + 5.5, cy + 5], [px + 9.5, cy - 1.5], [px + 6, cy - 7]]) { c.beginPath(); c.ellipse(fx, fy, 1.7, 2.5, 0, 0, Math.PI * 2); c.fill(); }
    } else { c.fillStyle = "#2a2030"; c.fillText(b.text, p.x, by + bh / 2 + 1); }
    c.restore();
  }
  _drawWater(c, w, view, sun) {
    const W = this.water; this._waterOn = false; if (this.off?.water) return;
    if (!W?.ready) { drawLiquid(c, w, this.time, view); return; }
    if (!W.hasWater(view)) return;
    W.S = this.dpr * this.zoom; W.begin(view, this.time, sun.a, this.weather.rain, sun.shx); W.update(this, this.dt || 0, this._actors());
    if (!this.off?.reflect) this._reflectAll(W, view); W.render(); W.blit(c); this._waterOn = true;
  }
  /** everything that stands at or near the water is drawn UPRIGHT into the above-water picture (owner's studio shader, 16 Dec): the shader looks up from each water pixel for the object's bottom edge and mirrors there,
   *  so the mirror is attached to the object and gets weaker the farther the water is below it.  Something that stands IN the water (stone, the wading hero) is cut at its waterline: only the part above the surface
   *  is in the picture, the sunk part can never reflect. */
  _reflectAll(W, view) {
    const w = this.world, p = this.player;
    // Everything that stands in the world is mirrored by itself (owner 30 Dec): placing it near water is all it takes.  What stands on land is flipped about its own foot (any height);
    // what stands IN the water keeps the probe picture, cut at its waterline.
    const still = (img, x, foot, iw, ih, flip = false) => { if (img && W.mirrorSees(x, foot, iw, ih, view)) W.mirror((c) => { c.translate(x, foot); if (flip) c.scale(-1, 1); c.drawImage(W.faded(img), -iw / 2, -ih, iw, ih); }, foot); };
    for (const pr of this._near) {
      if (pr.h < 12 || pr.x + pr.w / 2 < view.x0 || pr.x - pr.w / 2 > view.x1 || pr.y < view.y0 - 420 || pr.y - pr.h > view.y1) continue; if (pr.node && this.isHidden(pr)) continue;
      const sub = W.sub.get(pr) || 0;
      if (sub > 0) { if (W.strengthAt(pr.x, pr.y) > 0.03) W.above((sc) => A.drawProp(sc, pr, this.time, 0, p), pr.x, pr.y, pr.w, pr.h, pr.y - sub - W.rise * 0.8, !pr.sprite.tree && !(pr.shake > 0) && !A.swayOf(pr.name) ? pr : null); }
      else still(pr.sprite, pr.x, pr.y, pr.w, pr.h, pr.flip);
    }
    if (w.home) {
      const hs = this._houseSprite; still(hs.canvas, w.home.x, w.home.y + 10, hs.w, hs.h);
      for (const f of this.eco.facilities()) { const r = this.facRect(f), sp = r && this.facSprite(f); if (sp) still(sp.canvas, r.x + r.w / 2, r.y + r.h, r.w, r.h); }
      if (this.eco.merchant().present) still(this._cart.canvas, 17.5 * w.tile, 26.4 * w.tile + 14, this._cart.w, this._cart.h);
    }
    for (const n of w.npcs || []) if (n.x != null && W.mirrorSees(n.x, n.y, 110, CHAR_H * 1.3, view)) W.mirror((c) => { c.globalAlpha = 0.85; this.drawNpc(c, n, true); }, n.y);
    this.grind.mirrorables?.(W, view);
    if (p.y > view.y0 - 300 && p.y < view.y1 + 20) { const s = W.strengthAt(p.x, p.y), k = W.hero.k; if (s > 0.03) W.aboveHero((sc) => this.drawPlayer(sc, true), p.x, p.y, 80, 150, k > 0 ? p.y - k - W.rise * 0.8 : null); }
    if (this.critters) for (const q of this.critters.reflectables(this.time)) { const s = W.strengthAt(q.x, q.y); if (s > 0.15) W.above(q.draw, q.x, q.y, q.w, q.h, null); }
  }
  /** ground decals cut from the owner's reference (path-mouth landform): crisp, under water and entities */
  _decals(x, w, x0, y0, x1, y1) {
    for (const d of w.decals || []) if (d.x < x1 && d.x + d.w > x0 && d.y < y1 && d.y + d.h > y0) { if (d.flip) { x.save(); x.translate(d.x + d.w, d.y); x.scale(-1, 1); x.drawImage(d.land ? rockLit(d.img, true, this.gritImg) : d.img, 0, 0, d.w, d.h); x.restore(); } else x.drawImage(d.land ? rockLit(d.img, false, this.gritImg) : d.img, d.x, d.y, d.w, d.h); }
  }
  _draw() {
    const c = this.ctx, w = this.world, z = this.zoom, dpr = this.dpr, vw = this.vw / z, vh = this.vh / z, cam = this.cam;
    const P = this.prof, pm = P ? ((n) => { if (P.sync) c.getImageData(0, 0, 1, 1); const t = performance.now(); P.t[n] = (P.t[n] || 0) + t - P.l; P.l = t; }) : null; if (P) { P.n++; P.l = performance.now(); }   // phase profiler (V20-PERF-05): only while a benchmark run records; null otherwise = no cost
    KEY.side = this._hour() < 12 ? -1 : 1;
    const K = dpr * z, TX = Math.round(-cam.x * K), TY = Math.round(-cam.y * K);   // the camera sits on whole screen pixels: cached pictures are copied 1:1, never shimmering
    c.setTransform(K, 0, 0, K, TX, TY); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
    if (cam.x < 0 || cam.y < 0 || cam.x + vw > w.width || cam.y + vh > w.height) { c.fillStyle = "#2a2a22"; c.fillRect(cam.x - 2, cam.y - 2, vw + 4, vh + 4); }   // the ground picture covers everything else
    // terrain = the ground bake + the cliff decals lying on it: both never change, so they are composed at screen scale once and reused (owner 2 Jan 2027)
    this.terrain.draw(c, w.ground, K, TX, TY, `${K}|${KEY.side}|${this.gritImg.width}|${w.decals?.length || 0}|${w.rev || 0}`, (x, x0, y0, x1, y1) => { this._decals(x, w, x0, y0, x1, y1); w.decorate?.(x, x0, y0, x1, y1); });
    pm?.("ground");
    const view = { x0: cam.x, y0: cam.y, x1: cam.x + vw, y1: cam.y + vh }, sun = this.sun(), hidden = (pr) => this.isHidden(pr), mist = fogDensity(w, this._hour(), this.weather.s);
    // only the chunks the camera touches (with room for tall crowns, their reflections and shadows): nothing below walks the whole map
    if (!this._chunks || this._chunks.props !== w.props || this._chunks.n !== w.props.length) this._chunks = new PropChunks(w.props);
    const near = this._near = this._chunks.query(cam.x - 200, cam.y - 440, cam.x + vw + 200, cam.y + vh + 420);
    this._drawWater(c, w, view, sun); w.flatWater?.draw(c, view, this.time); w.overWater?.(c); pm?.("water"); A.drawGrass(c, w, this.time, view); pm?.("grass");
    if (!this.off?.mist) { const s = this.soft.begin(c); groundMist(s, view, this.time, w, mist, this.opts?.quality === "low"); if (w.liveFog) { w.liveFog.update(this.player, this.dt || 0.016); w.liveFog.draw(s, view, this.time); } this.soft.end(c); } pm?.("mist");
    // tile highlight for build mode
    if (this.ghost && w.claim) { const T = w.tile, cl = w.claim; c.save(); c.globalAlpha = 0.22; c.fillStyle = "#f2e08a"; c.fillRect(cl.c0 * T, cl.r0 * T, (cl.c1 - cl.c0 + 1) * T, (cl.r1 - cl.r0 + 1) * T); c.restore(); }
    // soft shadows on the ground: they follow the sun, sway with the canopy and fade at night
    A.drawShadows(c, w, this.time, view, sun, this._waterOn ? (pr) => hidden(pr) || this.water.sub.has(pr) : hidden, near); if (w.home) { const h0 = this._houseSprite; A.drawSilShadow(c, h0.canvas, w.home.x, w.home.y + 10, h0.w, h0.h, sun, 0.4); for (const f of this.eco.facilities()) { const r = this.facRect(f), sp = r && this.facSprite(f); if (sp) A.drawSilShadow(c, sp.canvas, r.cx, r.y + r.h, r.w, r.h, sun, 0.35); } }
    pm?.("shadows");
    this.grind.drawTelegraphs?.(c); pm?.("telegraph"); this.grind.drawMobShadows?.(c); pm?.("mobShadows");   // red hit area of the monster that is about to strike (ground layer)
    // entity list (y-sorted)
    const list = [], pad = 120, x0 = cam.x - pad, x1 = cam.x + vw + pad, y0 = cam.y - pad, y1 = cam.y + vh + pad + 160;
    (this.fader ||= new Fader()).update(w, this.player, this.dt || 0.016, hidden);
    for (const pr of near) { if (pr.x + pr.w / 2 < x0 || pr.x - pr.w / 2 > x1 || pr.y < y0 || pr.y - pr.h > y1) continue; if (pr.node && this.isHidden(pr)) continue; list.push({ y: pr.y, f: () => { const oa = pr._oa ?? 1, sub = this._waterOn ? this.water.sub.get(pr) : 0;
          // a rock standing in the water fades THROUGH the same waterline routine (cut at the surface, thin sunken ghost, rings) - drawing it whole at alpha showed its sunken body as an extra dark shadow (owner 19 Dec)
          if (sub) { c.save(); if (oa < 1) c.globalAlpha *= oa; this.water.drawSubmerged(c, (sc) => A.drawProp(sc, pr, this.time, this.dt || 0.016, this.player), pr.x, pr.y, sub, pr.w, pr.h, this.time, { ring: { n: 3, rx0: pr.w * 0.34, spread: 18, rate: 0.3, a: 0.5 }, wob: 0.7, ghost: 0.16, sig: KEY.side, cache: !pr.sprite.tree && !(pr.shake > 0) && !A.swayOf(pr.name) ? pr : null }); c.restore(); }
          else if (oa < 1) drawHoled(c, pr, oa, this.time, this.dt || 0.016, this.player); else A.drawProp(c, pr, this.time, this.dt || 0.016, this.player); c.save(); c.translate(pr.x, pr.y); if (this.selected === pr) { c.globalAlpha = 0.5; c.strokeStyle = "#fff4cf"; c.lineWidth = 3; c.beginPath(); c.ellipse(0, -4, pr.w * 0.4, 9, 0, 0, 6.3); c.stroke(); } c.restore(); } }); }
    const hs = this._houseSprite; if (w.home) list.push({ y: w.home.y, f: () => c.drawImage(hs.canvas, w.home.x - hs.w / 2, w.home.y - hs.h + 10) });
    if (w.home) for (const f of this.eco.facilities()) { const r = this.facRect(f); if (!r) continue; const spr = this.facSprite(f); list.push({ y: r.by, f: () => { c.drawImage(spr.canvas, r.x, r.y, r.w, r.h); if (f.status === "ready" && (Object.keys(f.buffer || {}).length || f.process?.done)) c.drawImage(this._sparkle, r.cx - 16, r.y - 12, 32, 32); } }); }
    // merchant cart + npc
    const m = this.eco.merchant(); this.cartRect = null;
    if (w.home && m.present) { const cx = 17.5 * w.tile, cy = 26.4 * w.tile, cw = this._cart.w, ch = this._cart.h, x = cx - cw / 2, y = cy - ch + 14; this.cartRect = { x, y, w: cw, h: ch, cx, cy }; list.push({ y: cy, f: () => { c.drawImage(this._cart.canvas, x, y); this.ui.drawNpcLabel?.(c, cx, y - 6, m.name); } }); }
    if (w.exits?.length) this.drawExits(c, w);
    for (const n of w.npcs || []) if (n.x != null && n.x > x0 - 80 && n.x < x1 + 80 && n.y > y0 - 40 && n.y < y1 + 60) list.push({ y: n.y, f: () => this.drawNpc(c, n) });
    const ge = this.grind.entities(c); if (P) for (const x of ge) x.k = "mobs"; list.push(...ge); list.push({ y: this.player.y, f: () => this._drawHero(c), k: "player" }); if (this.critters) list.push(...this.critters.entities(c, this.time, view)); pm?.("list");
    list.sort((a, b) => a.y - b.y); pm?.("sort"); if (P) for (const e of list) { e.f(); pm(e.k || "props"); } else for (const e of list) e.f();
    A.drawTreeLeaves(c, w, this.time, view, hidden, near); if (this._waterOn) this.water.drawOverlay(c, this.time); this.critters?.drawFlyers(c, this.time, view); this._drawBubble(c); pm?.("leaves"); this.drawParts(c); pm?.("parts"); this.grind.drawBars(c); pm?.("bars"); this.grind.drawFx(c); pm?.("fx");
    // ghost footprint
    if (this.ghost) { const g = this.ghost, T = w.tile; c.save(); c.globalAlpha = 0.6; c.drawImage(g.spr.canvas, (g.c + g.w / 2) * T - g.spr.w / 2, (g.r + g.h) * T - g.spr.h + 6); c.globalAlpha = 0.45; c.fillStyle = g.ok ? "#6fdc8a" : "#e0584a"; c.fillRect(g.c * T, g.r * T, g.w * T, g.h * T); c.restore(); }
    // markers
    for (const mk of this.markers) { const k = mk.t / 1.0; c.save(); c.globalAlpha = 1 - k; if (mk.spark) c.drawImage(this._sparkle, mk.x - 20, mk.y - 20 - k * 30, 40, 40); else if (mk.plus) { c.strokeStyle = "#fff4cf"; c.lineWidth = 3; c.shadowColor = "#000"; c.shadowBlur = 4; const a = 9 + k * 6; c.beginPath(); c.moveTo(mk.x - a, mk.y); c.lineTo(mk.x + a, mk.y); c.moveTo(mk.x, mk.y - a); c.lineTo(mk.x, mk.y + a); c.stroke(); } else c.drawImage(this._ping, mk.x - 22 - k * 10, mk.y - 22 - k * 6, 44 + k * 20, 44 + k * 12); c.restore(); }
    if (sun.a > 0.05) { A.drawBlobs(this.soft.begin(c), w, this.time, view, { n: 7, rgb: "36,48,92", a: 0.11 * sun.a, speed: 14, rx: 380, ry: 210, seed: 3 }); this.soft.end(c); }   // drifting cloud shadows
    pm?.("markers"); A.drawAmbient(c, this.time, view, w.amb); w.motes?.(c, view, this.time); pm?.("ambient");
    this.weather.draw(c, view, this.time, w, this.soft, this.opts?.quality !== "low" && !this.off?.mist ? (x) => highHaze(x, view, this.time, w, mist) : null); pm?.("weather");   // wind is a state (animate.WIND); fog / rain / lightning are drawn here (V20-TEST-02)
    // time-of-day tint
    c.setTransform(dpr, 0, 0, dpr, 0, 0); const t = this.tint(); if (t[0] < 250 || t[2] < 250) { c.save(); c.globalCompositeOperation = "multiply"; c.fillStyle = `rgb(${t[0]},${t[1]},${t[2]})`; c.fillRect(0, 0, this.vw, this.vh); c.restore(); }
    pm?.("tint"); if (!this.off?.screen) this._screen(c, w, sun); pm?.("vignette");
    this.grind.drawPressure?.(c, this); pm?.("pressure");   // Pressure: screen-space pass over the WORLD only (the HUD is DOM above this canvas)
    if (this.fade > 0.003) { c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = `rgba(8,6,14,${this.fade})`; c.fillRect(0, 0, this.vw, this.vh); }
    // action ring (screen space)
    const a = this.player.action; if (a) { const sx = (this.player.x - cam.x) * z, sy = (this.player.y - 124 - cam.y) * z, k = Math.min(1, a.t / a.dur); c.save(); c.lineWidth = 5; c.strokeStyle = "rgba(20,14,28,0.55)"; c.beginPath(); c.arc(sx, sy, 20, 0, 6.2832); c.stroke(); c.strokeStyle = "#f2d889"; c.beginPath(); c.arc(sx, sy, 20, -1.5708, -1.5708 + 6.2832 * k); c.stroke(); c.fillStyle = "#fff4cf"; c.font = "600 11px system-ui"; c.textAlign = "center"; c.fillText(a.label || "", sx, sy - 28); c.restore(); }
  }
  /** the passes that only depend on the light, not on the picture: map tone, side light, weather grade, vignette.  They are all plain source-over layers, so they are baked once into ONE
   *  screen-sized overlay and blitted, instead of three or four full-screen fills every frame.  Rebaked when the light has visibly changed; while it is changing, or during a
   *  lightning flash, they are drawn directly as before. */
  _screen(c, w, sun) {
    const S = this.weather.s, tone = w.amb?.tone, flash = this.weather.fl > 0, key = flash ? "" : `${c.canvas.width}x${c.canvas.height}|${tone}|${KEY.side}|${sun.a.toFixed(2)}|${sun.shx.toFixed(2)}|${S.light.toFixed(2)}|${S.rain.toFixed(2)}|${S.fogRain.toFixed(2)}`;
    const paint = (x) => {
      if (tone) { const [tr, tg, tb, ta] = tone; x.save(); x.fillStyle = `rgba(${tr},${tg},${tb},${ta})`; x.fillRect(0, 0, this.vw, this.vh); x.restore(); }
      sideLight(x, this.vw, this.vh, sun); this.weather.drawScreen(x, this.vw, this.vh);
      const g = x.createRadialGradient(this.vw / 2, this.vh / 2, Math.min(this.vw, this.vh) * 0.45, this.vw / 2, this.vh / 2, Math.max(this.vw, this.vh) * 0.75); g.addColorStop(0, "rgba(20,14,28,0)"); g.addColorStop(1, "rgba(20,14,28,0.32)"); x.fillStyle = g; x.fillRect(0, 0, this.vw, this.vh);
    };
    const stable = key && key === this._ovSeen; this._ovSeen = key;
    if (!key || (key !== this._ovKey && !stable)) { paint(c); return; }
    if (key !== this._ovKey) {
      const ov = this._ov || (this._ov = document.createElement("canvas")); ov.width = c.canvas.width; ov.height = c.canvas.height; const x = ov.getContext("2d"); x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); paint(x); this._ovKey = key;
    }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this._ov, 0, 0); c.restore();
  }
  /** the hero: on land as usual; in water the part under the surface is tinted / wobbles, rings lap round the waist and the mirror is flipped at the waterline (see water3d.drawSubmerged) */
  _drawHero(c) {
    const W = this._waterOn ? this.water : null, k = (W?.hero.k || 0) * (1 - (W?.hero.dry || 0)), p = this.player; if (k < 2.5) { this.drawPlayer(c); return; }
    W.drawSubmerged(c, (sc) => this.drawPlayer(sc, true), p.x, p.y, k, 92, 152, this.time, { ring: { n: 3, rx0: 12, spread: 20, rate: p.moving ? 1.1 : 0.6, a: 0.7 }, wob: p.moving ? 1.4 : 0.9, ghost: 0.2, band: 0.5, bob: k > 10 && p.moving ? Math.sin(this.time * 6.5) * 1.1 : 0 });
  }
  drawPlayer(c, ns) {
    const p = this.player, s = (p.gait && p.gait[this.gaitMode()]) || p.sheet, [row, mirror] = DIR_ROW[p.dir] || DIR_ROW.S, [cw, ch] = s.cell, sc = CHAR_H / (ch * (s.charFrac || 236 / 300)), still = !p.moving && !p.action, T = this.time;
    let col; if (p.moving) col = s.idleFrames + (Math.floor(p.frame) % s.walkFrames); else if (p.action) col = s.idleFrames; else col = 0;
    // models with their own clips (DEV | Serventhia): animated idle, dash, being hit, aura
    const act = p.gait?.act; let art = s.canvas;
    if (act) {
      const clip = (k, i) => { art = act.canvas; col = act.clips[k][0] + Math.min(act.clips[k][1] - 1, Math.max(0, i)); }, since = (t) => T - (t ?? -9);
      const d = since(p.dashAt), h = since(p.hurtAt);
      if (d < (p.moving ? 0.16 : 0.42)) clip("dash", Math.floor(d / 0.42 * act.clips.dash[1]));
      else if (!p.moving && this.meditating) clip("aura", Math.floor(T * 8) % act.clips.aura[1]);
      else if (!p.moving && h < 0.5) clip("hit", Math.floor(h * 16));
      else if (!p.moving && since(p.auraAt) < 1.2) clip("aura", Math.floor(since(p.auraAt) * 8) % act.clips.aura[1]);
      else if (still) col = Math.floor(T * 5) % s.idleFrames;
    }
    let cellW = cw, sheetRow = row, low = 1;   // low: how far the head (halo, name) has sunk
    const dn = p.down && p.gait?.down;
    if (dn) {   // collapse -> lie still -> (tap) recovery
      const up = p.down.up != null, t = (T - (up ? p.down.up : p.down.t0)) * dn.rate; let [c0, n, off] = dn.clips[up ? "recover" : "collapse"];
      low = up ? 0.76 + 0.24 * Math.min(1, t / n) : 1 - 0.24 * Math.min(1, t / 6);
      if (!up && t >= n) [c0, n, off] = dn.clips.down;
      art = dn.canvas; cellW = dn.cw; sheetRow = row + off; col = c0 + Math.max(0, Math.min(n - 1, Math.floor(t)));
    }
    const dw = cellW * sc, dh = ch * sc, feet = s.feet || 0.973, b = (Math.sin(T * 2.3) + 1) / 2, step = p.moving ? Math.abs(Math.sin(p.frame * (act ? 2 / s.walkFrames : s.stride ? 0.42 : 0.35) * Math.PI)) : 0;
    // soft ground shadow: breathes with the body when standing, pulses with each step when walking
    this._hd = { hy: p.y - dh * feet + dh * 0.16, u: dh, low }; c.save(); c.fillStyle = "rgba(30,24,40,0.3)"; c.beginPath(); c.ellipse(p.x, p.y, 22 + b * 0.9 - step * 2.5, 8 + b * 0.25 - step * 0.6, 0, 0, 6.3); if (!ns) c.fill(); this._slots(c, p, "back");
    const lg = (p.lunge || 0) * 9, lv = { E: [1, 0], W: [-1, 0], S: [0, 1], N: [0, -1], SE: [.7, .7], SW: [-.7, .7], NE: [.7, -.7], NW: [-.7, -.7] }[p.dir] || [0, 0];
    c.translate(p.x + lv[0] * lg, p.y + lv[1] * lg * 0.6 - dh * feet + (p.action ? Math.sin(p.action.t * 12) * 1.5 : 0));
    if (mirror) c.scale(-1, 1);
    if (!act && (still || p.action)) drawBreathing(c, art, col * cw, row * ch, cw, ch, -dw / 2, 0, dw, dh, s.hip || 0.8, T + (p.seed || 0), p.action ? 0.6 : 1);
    else c.drawImage(art, col * cellW, sheetRow * ch, cellW, ch, -dw / 2, 0, dw, dh);
    c.restore(); this._slots(c, p, "front");
    if (act) {   // the developer model carries its name; lifted above the halo when one is worn
      const y = p.y - CHAR_H * low - (this.eco.state.flags?.cult?.innate ? 74 : 12); c.save(); c.font = "600 12px sans-serif"; c.textAlign = "center"; c.lineJoin = "round"; c.lineWidth = 3; c.strokeStyle = "rgba(20,14,30,.85)"; c.strokeText(p.gait.name, p.x, y); c.fillStyle = "#ffe7a6"; c.fillText(p.gait.name, p.x, y); c.restore();
    }
  }
  _slots(c, p, half) {   // the Guanghuan (art/guanghuan.js): the owner's realm halo above the head; golden circles only while absorbing
    const cu = this.eco.state.flags?.cult, hd = this._hd; if (!hd) return;
    if (this.meditating) this._absorbT ??= this.time; else this._absorbT = null;
    const ab = this._absorbT == null ? null : this.time - this._absorbT, w = guanghuanTier(cu); if (!w && ab == null) return;
    const fl = Math.max(0, 1 - (this.time - (this.originFlash ?? -9)) / 1.6);
    drawGuanghuan(c, p.x, p.y, p.y - CHAR_H * (this.meditating && p.gait?.act ? 0.92 : hd.low), CHAR_H, w, this.time, half, fl, ab);
  }

  // ------------------------------------------------------------ NPCs: standing figures with the idle breathing, tap to talk
  _placeNpcs(w) {
    const T = w.tile; for (const n of w.npcs || []) { if (n.x != null) continue; let best = null; for (let d = 0; d < 9 && !best; d++) for (let dc = -d; dc <= d && !best; dc++) for (let dr = -d; dr <= d && !best; dr++) { if (Math.max(Math.abs(dc), Math.abs(dr)) !== d) continue; const c = n.c + dc, r = n.r + dr; if (this.walkable(c, r)) best = { x: (c + 0.5) * T, y: (r + 0.5) * T }; } if (best) { n.x = best.x; n.y = best.y; } }
  }
  drawNpc(c, n, bare = false) {
    const key = n.id; if (!this._npcCell.has(key)) { if (!this.kit.has(n.model)) return; this._npcCell.set(key, this.kit.render({ model: n.model, colors: n.colors || {}, face: n.face }, n.view || "S")); }
    const cell = this._npcCell.get(key), sc = CHAR_H / (cell.height * 236 / 300), dw = cell.width * sc, dh = cell.height * sc, T = this.time;
    c.save(); if (!bare) { c.fillStyle = "rgba(30,24,40,0.3)"; c.beginPath(); c.ellipse(n.x, n.y, 22, 8, 0, 0, 6.3); c.fill(); } c.translate(n.x, n.y - dh * 0.973); drawBreathing(c, cell, 0, 0, cell.width, cell.height, -dw / 2, 0, dw, dh, this.kit.hipRow(n.model) / cell.height, T + n.x * 0.01, 1); c.restore();
    if (!bare) this.ui.drawNpcLabel?.(c, n.x, n.y - CHAR_H - 14, n.name);
  }

  // ------------------------------------------------------------ areas (fade out -> load -> fade in)
  drawExits(c, w) {
    const T = w.tile, t = this.time; c.save(); c.textAlign = "center"; c.lineJoin = "round";
    for (const e of w.exits) {
      if (!e.to) continue; const x0 = e.c0 * T, y0 = e.r0 * T, x1 = (e.c1 + 1) * T, y1 = (e.r1 + 1) * T; if (x1 < this.cam.x - 60 || x0 > this.cam.x + this.vw / this.zoom + 60 || y1 < this.cam.y - 60 || y0 > this.cam.y + this.vh / this.zoom + 60) continue; const pulse = 0.5 + 0.5 * Math.sin(t * 2.4), L = 96;
      let rx = x0, ry = y0, rw = x1 - x0, rh = y1 - y0, gx0 = 0, gy0 = 0, gx1 = 0, gy1 = 0, tx = (x0 + x1) / 2, ty = (y0 + y1) / 2;
      if (e.side === "n") { rh = L; gy0 = ry; gy1 = ry + L; ty = ry + 52; } else if (e.side === "s") { ry = y1 - L; rh = L; gy0 = y1; gy1 = ry; ty = y1 - 62; }
      else if (e.side === "w") { rw = L; gx0 = rx; gx1 = rx + L; tx = rx + 56; } else { rx = x1 - L; rw = L; gx0 = x1; gx1 = rx; tx = x1 - 56; }
      const g = c.createLinearGradient(gx0, gy0, gx1, gy1); g.addColorStop(0, `rgba(255,244,207,${0.34 + 0.16 * pulse})`); g.addColorStop(1, "rgba(255,244,207,0)"); c.fillStyle = g; c.fillRect(rx, ry, rw, rh);
      const ar = { n: "▲", s: "▼", e: "▶", w: "◀" }[e.side], label = `${ar} ${e.label}`; c.globalAlpha = 0.72 + 0.28 * pulse; c.font = "800 13px system-ui"; c.lineWidth = 4; c.strokeStyle = "rgba(30,20,36,.85)"; c.strokeText(label, tx, ty); c.fillStyle = "#fff4cf"; c.fillText(label, tx, ty); c.globalAlpha = 1;
    }
    c.restore();
  }
  _fadeTo(to, dur) { return new Promise((res) => { this.fadeTask = { from: this.fade, to, dur: Math.max(0.01, dur), t: 0, res }; }); }
  _tickFade(dt) { const f = this.fadeTask; if (!f) return; f.t += dt; const k = Math.min(1, f.t / f.dur), e = k * k * (3 - 2 * k); this.fade = f.from + (f.to - f.from) * e; if (k >= 1) { this.fadeTask = null; f.res(); } }
  /** switch the world: opts = { pos, spot, instant, then } ; side = the side of the new map the hero arrives on */
  async travel(areaId, side, opts = {}) {
    if (this.busy || !this.areas || (areaId === this.areaId && !opts.force)) return false;
    this.busy = true; this.cancelAction(); this.player.path = []; this.player.moving = false; if (this.grind.on) this.grind.setOn(false);
    try {
      if (opts.instant) this.fade = 1; else await this._fadeTo(1, 0.38);
      await new Promise((r) => setTimeout(r, 40));
      const world = await this.areas.get(areaId); if (!this.running) return false;
      this._applyWorld(world, areaId, side, opts);
      this.ui.areaTitle?.(areaId, world);
      await this._fadeTo(0, 0.55);
    } finally { this.busy = false; this.fade = this.fadeTask ? this.fade : 0; }
    opts.then?.(); return true;
  }
  _applyWorld(world, areaId, side, opts = {}) {
    const p = this.player, T = world.tile; this.world = world; this.water?.setWorld(world); this.critters?.setWorld(world); this.areaId = areaId; this.markers = []; this.selected = null; this.ghost = null; this.parts = []; this.cartRect = null; this._propTile = null; this._facBlocked = null;
    this.grind.clearMobs(); this.refreshFacilities(); this._placeNpcs(world);
    this.bench.onWorld(world); this.weather.reset(world.test?.weather || "clear");   // every area starts clear; the test map pins its own preset (V20-TEST-02)
    let pos = opts.pos; if (opts.spot === "homeDoor" && world.home) pos = { x: world.home.x, y: world.home.y + 46 };
    if (!pos) { const en = world.entries?.[side] || world.entries?.s || world.spawn; pos = { x: (en.c + 0.5) * T, y: (en.r + 0.5) * T }; }
    p.x = pos.x; p.y = pos.y; p.path = []; p.moving = false; p.down = null; p.dir = side === "n" ? "S" : side === "s" ? "N" : side === "e" ? "W" : side === "w" ? "E" : p.dir;
    const z = this.zoom, vw = this.vw / z, vh = this.vh / z; this.cam.x = Math.max(0, Math.min(world.width - vw, p.x - vw / 2)); this.cam.y = Math.max(0, Math.min(world.height - vh, p.y - 40 - vh / 2));
    if (!world.test) { const f = this.eco.state.flags; f.area = areaId; this.eco.state.position = { x: Math.round(p.x), y: Math.round(p.y) }; this.eco.save?.(); }   // a dev/test area is never the saved area (V20-TEST-01)
    this.grind.populate();   // monsters of the hero's hunting zone exist with Auto on or off (Build 434 P0-02); the player position is set above, so spawn spots keep their distance
    this._exitLock = 0.8;
  }
  _checkExits(dt) {
    const w = this.world; if (!w.exits?.length || this.busy) return; if (this._exitLock > 0) { this._exitLock -= dt; return; }
    const T = w.tile, c = Math.floor(this.player.x / T), r = Math.floor(this.player.y / T), OPP = { s: "n", n: "s", e: "w", w: "e" };
    for (const e of w.exits) if (e.to && c >= e.c0 && c <= e.c1 && r >= e.r0 && r <= e.r1) { this.travel(e.to, OPP[e.side]); return; }
  }
}
