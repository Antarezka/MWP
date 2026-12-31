// Performance test on the owner's own phone (31 Dec: targets 16.67 / 11.11 / 8.33 ms).  A 60 Hz screen never shows a frame shorter than 16.67 ms, so the real cost only appears when
// every frame is drawn 2 or 3 times per refresh: if 3x still holds 60 fps, one frame costs 5.6 ms or less.  Then the same load with one feature switched off shows what that feature costs.
// Nothing is saved and nothing changes for the game; ~47 s, then a short table to screenshot.
import { applyAces } from "./art/tone.js";

export const LOAD = [
  { id: "1x", label: "Normal", k: 1 }, { id: "2x", label: "Double load", k: 2 }, { id: "3x", label: "Triple load", k: 3 },
  { id: "aces", label: "3x, filmic tone off", k: 3, off: "aces" }, { id: "water", label: "3x, water off", k: 3, off: "water" }, { id: "reflect", label: "3x, reflections off", k: 3, off: "reflect" },
  { id: "mist", label: "3x, fog off", k: 3, off: "mist" }, { id: "screen", label: "3x, light overlay off", k: 3, off: "screen" },
  { id: "again", label: "Triple load, repeated", k: 3 },   // how far two equal runs drift apart = the noise of this phone
];
export const SETTLE = 1.2, MEASURE = 4;
const pct = (a, q) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * q))] : 0, r1 = (v) => Math.round(v * 10) / 10;

/** what the measurements say; pure so it can be checked without a screen */
export function report(rows) {
  const by = Object.fromEntries(rows.map((r) => [r.id, r])), limited = (r) => r.ms < 18.2;   // at this pace the screen's 60 Hz is the limit, not the game
  const top = { ...by["3x"], ms: (by["3x"].ms + (by.again || by["3x"]).ms) / 2 }, noise = r1(Math.abs(by["3x"].ms - (by.again || by["3x"]).ms) / 3); let cost;
  if (limited(top)) cost = { text: "one frame costs 5.6 ms or less", ms: 5.6 };
  else if (!limited(by["2x"])) { if (!limited(by["1x"])) cost = { text: `one frame costs about ${r1(by["1x"].ms)} ms`, ms: by["1x"].ms }; else cost = { text: `one frame costs about ${r1(by["2x"].ms / 2)} ms (between 8.3 and 16.7)`, ms: Math.min(16.7, by["2x"].ms / 2) }; }
  else cost = { text: `one frame costs about ${r1(top.ms / 3)} ms (8.3 ms or less)`, ms: Math.min(8.3, top.ms / 3) };
  const features = rows.filter((r) => r.off).map((r) => ({ label: r.label.replace("3x, ", "").replace(" off", ""), ms: limited(top) ? null : r1(Math.max(0, top.ms - r.ms) / 3) }));
  return { cost, features, noise };
}

export class LoadTest {
  constructor(engine) { this.e = engine; this.running = false; this.k = 1; this.el = null; }
  start() {
    const e = this.e; if (this.running) return false; this.close(); this.running = true; this.i = -1; this.rows = []; this.lock = e.water?.lock; if (e.water) e.water.lock = true;
    this.flushCv = this.flushCv || Object.assign(document.createElement("canvas"), { width: 256, height: 256 }); this.flushX = this.flushCv.getContext("2d");
    this.el = document.createElement("div"); this.el.style.cssText = "position:absolute;left:8px;right:8px;top:26%;z-index:120;pointer-events:none;font:12px/1.5 monospace;color:#fff;background:rgba(10,8,16,.82);padding:8px 10px;border-radius:8px;white-space:pre-wrap;text-align:left";
    e.cv.parentNode?.appendChild(this.el); this._next(); return true;
  }
  /** push the finished picture through, so a repeated draw cannot be thrown away as hidden work */
  flush(cv) { this.flushX.drawImage(cv, 0, 0, 1, 1, 0, 0, 1, 1); }
  _apply(off) {
    const e = this.e; e.off = off ? { [off]: true } : null; applyAces(e.cv, off !== "aces" && e.opts?.aces !== false);
  }
  _next() {
    if (++this.i >= LOAD.length) { this._finish(); return; }
    const s = LOAD[this.i]; this.k = s.k; this.t = 0; this.ms = []; this._apply(s.off); this.el.textContent = `Performance test ${this.i + 1} / ${LOAD.length}: ${s.label}\nPlease wait, do not leave the game.`;
  }
  /** once per presented frame, with the real time since the previous one */
  frame(ms) {
    if (!this.running) return; this.t += ms / 1000; if (this.t < SETTLE) return;
    if (ms < 250) this.ms.push(ms); if (this.t < SETTLE + MEASURE) return;
    const a = this.ms.slice().sort((x, y) => x - y), avg = a.reduce((x, y) => x + y, 0) / (a.length || 1), s = LOAD[this.i];
    this.rows.push({ ...s, ms: avg, p95: pct(a, 0.95), n: a.length }); this._next();
  }
  stop() { if (!this.running) return; this.running = false; this.k = 1; this._apply(null); if (this.e.water) this.e.water.lock = this.lock; this.el?.remove(); this.el = null; }
  close() { this.el?.remove(); this.el = null; }
  _finish() {
    const e = this.e, rows = this.rows, R = report(rows); this.running = false; this.k = 1; this._apply(null); if (e.water) e.water.lock = this.lock; this.result = { rows, ...R };
    const verdict = (ms) => R.cost.ms <= ms ? "reached" : "not yet";
    const text = [`PERFORMANCE  ${e.cv.width}x${e.cv.height}  ${e.areaId}  ${e.opts?.quality || "high"}`, R.cost.text, "",
      `60 fps (16.7 ms): ${verdict(16.7)}`, `90 fps (11.1 ms): ${verdict(11.2)}`, `120 fps (8.3 ms): ${verdict(8.4)}`, "",
      ...rows.map((r) => `${r.label.padEnd(24)} ${String(r1(r.ms)).padStart(5)} ms  ${Math.round(1000 / r.ms)} fps`), "",
      ...(R.features[0]?.ms == null ? ["Feature costs: too cheap to separate on this phone."] : [`Cost per frame of each feature (noise +-${R.noise} ms):`, ...R.features.map((f) => `  ${f.label.padEnd(16)} ${f.ms <= R.noise ? "within noise" : f.ms + " ms"}`)]), "",
      "Screenshot this and send it."].join("\n");
    this.el.textContent = text; this.el.style.pointerEvents = "auto";
    const b = document.createElement("button"); b.textContent = "Close"; b.style.cssText = "display:block;margin-top:8px;padding:8px 18px;font:700 12px monospace;background:#6d5f95;color:#fff;border:0;border-radius:6px";
    for (const ev of ["pointerdown", "pointerup", "click", "touchstart"]) this.el.addEventListener(ev, (x) => x.stopPropagation()); b.onclick = () => this.close(); this.el.appendChild(b);
  }
}
