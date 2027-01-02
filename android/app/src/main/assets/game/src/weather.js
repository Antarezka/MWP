// V20-TEST-02 - shared, repeatable weather STATE for the test map (and any later map): wind strength, dawn fog, rain + rain mist, lightning flash.
//  * wind  : animate.WIND.k / .bias -> windAt() -> every swaying prop, grass, leaf (crowns / branches / foliage rustle harder and faster in strong wind)
//  * fog   : warm dawn fog + cool rain mist, both soft blobs (animate.drawBlobs), the dawn fog also hugs the river (place callback)
//  * rain  : two parallax streak layers (one batched path each) + ground splash rings, slanted by the wind; rain also darkens / dims the sun shadows
//  * light : "forest daylight" (owner reference video): diagonal warm light shafts (god rays) drifting through the canopy, dark teal canopy-shadow patches between them, teal haze in the shade, green-teal grade + extra vignette
//  * flash : "blitch" is NOT defined in any project document - PROVISIONAL reading = a lightning flash (double strobe, 6-14 s apart in the storm preset).  Needs the owner's definition; no thunder audio asset exists.
// All states ease (no pops); presets are deterministic so a benchmark can pin them (preset(name, true) = instant).
import { WIND, drawBlobs } from "./art/animate.js";

const TAU = Math.PI * 2;
const hh = (a, b = 0) => { let x = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967295; };
const P0 = { wind: 1, fogDawn: 0, fogRain: 0, rain: 0, light: 0, shade: 0, mist: 0, flash: false };
export const PRESETS = {
  clear: { ...P0, label: "Clear" },
  calm: { ...P0, wind: 0.45, label: "Calm" },
  windy: { ...P0, wind: 2.3, label: "Strong wind" },
  day: { ...P0, wind: 1.2, light: 1, shade: 0.9, mist: 0.5, label: "Forest daylight (light shafts + haze)" },
  dawn: { ...P0, wind: 0.6, fogDawn: 1, light: 0.75, shade: 0.5, label: "Dawn fog + low light shafts" },
  rain: { ...P0, wind: 1.4, fogRain: 0.4, rain: 0.8, label: "Rain" },
  storm: { ...P0, wind: 2.6, fogRain: 0.5, rain: 1, flash: true, label: "Storm (rain + wind + fog + lightning)" },
};
export class Weather {
  constructor(engine) { this.e = engine; this.name = "clear"; this.s = { wind: 1, fogDawn: 0, fogRain: 0, rain: 0, light: 0, shade: 0, mist: 0 }; this.t = { ...PRESETS.clear }; this.flash = false; this.fl = 0; this.nextFl = 6; this.age = 0; this.stats = { rainStreaks: 0, splashes: 0, blobs: 0, shafts: 0 }; }
  /** pin a preset (instant = no easing, for repeatable measurements) */
  preset(name, instant) { const p = PRESETS[name]; if (!p) return false; this.name = name; this.t = { ...p }; this.flash = !!p.flash; if (instant) { for (const k in this.s) this.s[k] = p[k]; this._apply(); } return true; }
  reset(name) { this.preset(name || "clear", true); this.fl = 0; this.nextFl = 6; }
  _apply() { const w = this.s.wind; WIND.k = w; WIND.bias = (w - 1) * 0.28; }
  get rain() { return this.s.rain; }
  /** multiplier for the ground-shadow strength (overcast / rain) */
  sunK() { return 1 - 0.7 * Math.max(this.s.rain, this.s.fogRain * 0.6); }
  tick(dt) {
    const s = this.s, t = this.t, k = Math.min(1, dt * 0.9);   // ~1 s ease
    for (const key in s) s[key] += (t[key] - s[key]) * k; if (Math.abs(s.wind - t.wind) < 0.002) s.wind = t.wind; this._apply(); this.age += dt;
    if (this.flash) { this.nextFl -= dt; if (this.nextFl <= 0) { this.fl = 1; this.nextFl = 6 + Math.random() * 8; } } if (this.fl > 0) this.fl = Math.max(0, this.fl - dt / 0.75);
  }
  /** world pass (inside the world transform, after the ambient particles): haze + fog + light + rain.  Everything blurry goes through the small buffer `soft` (art/fastdraw.js); rain stays sharp */
  draw(c, view, time, world, soft, haze) {
    const s = this.s, st = this.stats; st.blobs = 0; st.rainStreaks = 0; st.splashes = 0; st.shafts = 0;
    if (haze || s.shade > 0.01 || s.mist > 0.01) {
      const x = soft.begin(c); haze?.(x);
      if (s.shade > 0.01) { drawBlobs(x, world, time, view, { n: 30, rgb: "6,24,30", a: 0.46 * s.shade, speed: 5, rx: 250, ry: 330, seed: 21, wob: 20 }); st.blobs += 30; }   // canopy shadow patches
      if (s.mist > 0.01) { drawBlobs(x, world, time, view, { n: 30, rgb: "150,196,184", a: 0.2 * s.mist, speed: 5, rx: 310, ry: 170, seed: 23 }); st.blobs += 30; }   // teal haze in the shade
      soft.end(c);
    }
    // volumetric light: outdoors only, daylight only, and only when the weather lets the sun through
    const h = this.e._hour(), day = Math.max(0, Math.min(1, (h - 6) / 1.5, (17.8 - h) / 1.5)), fair = Math.max(0, 1 - 2 * s.rain - 2.5 * s.fogRain);
    const beam = world.indoor ? 0 : Math.max(s.light, 0.8 * day) * fair * (world.amb?.beam ?? 1);
    if (beam > 0.01) { const sx = this.e.sun().shx; this._shafts(soft.begin(c), view, time, beam, world, (sx > 0 ? 1 : -1) * Math.max(0.18, Math.abs(sx) * 0.75), s.light > 0.01 ? 2 : 1); soft.end(c, "lighter"); }
    if (s.fogDawn > 0.01 || s.fogRain > 0.01) {
      const x = soft.begin(c);
      if (s.fogDawn > 0.01) {
        drawBlobs(x, world, time, view, { n: 46, rgb: "255,232,206", a: 0.3 * s.fogDawn, speed: 4, rx: 340, ry: 150, seed: 11 });
        const rv = world.test?.river; if (rv) drawBlobs(x, world, time, view, { n: 22, rgb: "255,240,224", a: 0.38 * s.fogDawn, speed: 3, rx: 280, ry: 70, seed: 13, place: (x, i, sy) => rv(x / world.tile) * world.tile + Math.sin(time * 0.2 + i * 1.7) * 26 - 10 });   // mist lies on the river
        st.blobs += 68;
      }
      if (s.fogRain > 0.01) { drawBlobs(x, world, time, view, { n: 34, rgb: "196,208,218", a: 0.34 * s.fogRain, speed: 9, rx: 320, ry: 150, seed: 17 }); st.blobs += 34; }
      soft.end(c);
    }
    if (s.rain > 0.02) this._rain(c, view, time, s.rain);
  }
  _shaftSprite() {   // one soft streak, built once: bright core, soft sides, faded ends
    if (this._ss) return this._ss; const W = 64, H = 256, cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(W, H) : Object.assign(document.createElement("canvas"), { width: W, height: H }), x = cv.getContext("2d");
    let g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, "rgba(255,228,150,0)"); g.addColorStop(0.35, "rgba(255,232,160,.7)"); g.addColorStop(0.5, "rgba(255,240,180,1)"); g.addColorStop(0.65, "rgba(255,232,160,.7)"); g.addColorStop(1, "rgba(255,228,150,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = "destination-in"; g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.22, "rgba(0,0,0,1)"); g.addColorStop(0.7, "rgba(0,0,0,.85)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H); return (this._ss = cv);
  }
  /** god rays: world-anchored streaks (a hash grid, ~1-2 per 560 px cell) tilted ~18 deg, drifting slowly and breathing; additive so they glow in the teal shade */
  _shafts(c, view, time, k, world, tilt = -0.32, per = 2) {
    const spr = this._shaftSprite(), CELL = 560, c0 = Math.floor((view.x0 - 500) / CELL), c1 = Math.floor(view.x1 / CELL), r0 = Math.floor((view.y0 - 700) / CELL), r1 = Math.floor(view.y1 / CELL); let n = 0;
    c.save(); c.globalCompositeOperation = "lighter";
    for (let cj = r0; cj <= r1; cj++) for (let ci = c0; ci <= c1; ci++) for (let q = 0; q < per; q++) {
      const h1 = hh(ci * 7 + q, cj * 13 + 1), h2 = hh(ci * 5 + q, cj * 11 + 2), h3 = hh(ci * 3 + q, cj * 17 + 3); if (h1 > 0.78) continue;
      const L = 520 + 460 * h2, Wd = 110 + 150 * h3, x = (ci + h1 * 1.2) * CELL + ((time * (5 + 6 * h2) + h3 * 400) % 320) - 160, y = (cj + h2) * CELL, a = (0.11 + 0.16 * h3) * k * (0.65 + 0.35 * Math.sin(time * 0.23 + ci * 2.1 + cj * 3.7 + q * 1.3));
      c.globalAlpha = a; c.save(); c.translate(x, y); c.rotate(tilt); c.drawImage(spr, -Wd / 2, 0, Wd, L); c.restore(); n++;
    }
    c.restore(); this.stats.shafts = n;
  }
  _rain(c, view, time, k) {
    const W = view.x1 - view.x0, H = view.y1 - view.y0, slant = 0.16 + 0.1 * (WIND.k - 1), st = this.stats; c.save(); c.lineCap = "round";
    for (let layer = 0; layer < 2; layer++) {   // far layer: thin, slow, faint; near layer: longer, faster, brighter
      const n = Math.round((layer ? 70 : 110) * k), len = layer ? 40 : 24, sp = layer ? 1300 : 880, off = layer * 977; c.strokeStyle = layer ? "rgba(214,226,242,.5)" : "rgba(190,206,226,.3)"; c.lineWidth = layer ? 1.5 : 1; c.beginPath();
      for (let i = 0; i < n; i++) { const u = ((time * sp + hh(i + off, 1) * (H + len)) % (H + len)), y = view.y0 + u - len, x = view.x0 + ((hh(i + off, 2) * (W + 260) + u * slant) % (W + 260)) - 130; c.moveTo(x, y); c.lineTo(x - len * slant, y + len); }
      c.stroke(); st.rainStreaks += n;
    }
    const m = Math.round(10 + 26 * k); c.strokeStyle = "rgba(220,232,246,.42)"; c.lineWidth = 1.2; c.beginPath();   // ground splash rings (fixed positions per phase slot, so they cost one path)
    for (let i = 0; i < m; i++) { const ph = (time * 2.6 + hh(i, 5)) % 1, slot = Math.floor(time * 2.6 + hh(i, 5)), x = view.x0 + hh(i + slot * 31, 6) * W, y = view.y0 + hh(i + slot * 17, 7) * H, r = 1.5 + ph * 8; c.moveTo(x + r, y); c.ellipse(x, y, r, r * 0.42, 0, 0, TAU); }
    c.stroke(); st.splashes += m; c.restore();
  }
  /** screen pass (after the time-of-day tint): rain / mist gloom + the lightning flash */
  drawScreen(c, vw, vh) {
    const s = this.s; if (s.light > 0.01) { c.save(); c.fillStyle = `rgba(18,64,62,${(0.13 * s.light).toFixed(3)})`; c.fillRect(0, 0, vw, vh); const g = c.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.3, vw / 2, vh / 2, Math.max(vw, vh) * 0.72); g.addColorStop(0, "rgba(4,14,18,0)"); g.addColorStop(1, `rgba(4,14,18,${(0.42 * s.light).toFixed(3)})`); c.fillStyle = g; c.fillRect(0, 0, vw, vh); c.restore(); }   // green-teal grade + deeper vignette
    const g = Math.max(s.rain * 0.16, s.fogRain * 0.1); if (g > 0.004) { c.save(); c.fillStyle = `rgba(40,56,78,${g.toFixed(3)})`; c.fillRect(0, 0, vw, vh); c.restore(); }
    if (this.fl > 0) { const u = 1 - this.fl, env = u < 0.1 ? 1 : u < 0.2 ? 0.3 : u < 0.3 ? 0.85 : 0.85 * (1 - (u - 0.3) / 0.7); c.save(); c.fillStyle = `rgba(232,238,255,${(0.5 * env).toFixed(3)})`; c.fillRect(0, 0, vw, vh); c.restore(); }
  }
}
