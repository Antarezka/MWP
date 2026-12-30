// V20-CAM-03 - occlusion fade: the hero stays visible; only props that ACTUALLY cover the hero (sprite pixels over the hero's head / body / feet) ease to a partial opacity and back.
// Cost rules (owner 31 Dec) - every tree stays its own sprite, only the work is kept small:
//  * spatial hash: the tall props of a map are filed once into cells by the area their picture covers; a check looks only at the cell(s) under the hero
//  * event driven: the check runs only when the hero has moved; the props that start / stop covering him are the only ones that enter the transition list
//  * only the props in that list are updated each frame, and they leave it as soon as they reach their target opacity
//  * per-sprite alpha: a faded prop is ONE drawImage of its still picture with its own globalAlpha (Canvas2D's equivalent of vertex colour alpha) - no offscreen re-render
//  * never vanishes (minAlpha > 0); collision, isHidden and the y-sort are not touched
import { sideLit } from "./art/atmo.js";

export const OCC = { minAlpha: 0.42, hold: 0.18, outRate: 7, inRate: 3.5, minH: 64, maskW: 32, hit: 70, cell: 192, step: 3 };
const HS = [[0, -104], [0, -72], [0, -38], [0, -8], [-14, -74], [14, -74]];   // hero sample points (world units, relative to the feet)
const masks = new WeakMap();
function maskOf(img) {
  let m = masks.get(img); if (m !== undefined) return m;
  try { const w = OCC.maskW, h = Math.max(2, Math.round(w * img.height / img.width)), c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3]; m = { w, h, a }; }
  catch { m = null; }   // unreadable sprite -> bounding-box fallback below
  masks.set(img, m); return m;
}
/** how many of the hero's sample points sit on opaque pixels of this prop */
function hits(pr, hero) {
  const m = maskOf(pr.sprite); let n = 0, f = pr.flip ? -1 : 1;
  for (const [ox, oy] of HS) {
    const sx = hero.x + ox, sy = hero.y + oy, u = ((sx - pr.x) * f + pr.w / 2) / pr.w, v = (sy - (pr.y - pr.h)) / pr.h; if (u < 0 || u > 1 || v < 0 || v > 1) continue;
    if (m) { const i = Math.min(m.h - 1, (v * m.h) | 0) * m.w + Math.min(m.w - 1, (u * m.w) | 0); if (m.a[i] >= OCC.hit) n++; } else if (u > 0.2 && u < 0.8 && v > 0.1) n++;
  }
  return n;
}
const key = (cx, cy) => cy * 4096 + cx;
function buildHash(props) {
  const map = new Map(), S = OCC.cell;
  for (const pr of props) {
    if (pr.h < OCC.minH) continue;
    for (let cy = Math.floor((pr.y - pr.h) / S); cy <= Math.floor(pr.y / S); cy++) for (let cx = Math.floor((pr.x - pr.w / 2) / S); cx <= Math.floor((pr.x + pr.w / 2) / S); cx++) { const k = key(cx, cy); let l = map.get(k); if (!l) map.set(k, l = []); l.push(pr); }
  }
  return map;
}
export class Fader {
  constructor() { this.world = null; this.hash = null; this.covering = new Set(); this.active = new Set(); this.last = null; this.wait = 0; this.checked = 0; }
  reset(world) { for (const p of this.active) p._oa = 1; for (const p of this.covering) p._oa = 1; this.world = world; this.hash = buildHash(world.props); this.count = world.props.length; this.covering.clear(); this.active.clear(); this.last = null; }
  /** which tall props stand over the hero right now: looks only into the hashed cells under his body */
  _query(hero, hidden) {
    const S = OCC.cell, found = new Set(); this.checked = 0;
    for (let cy = Math.floor((hero.y - 106) / S); cy <= Math.floor(hero.y / S); cy++) for (let cx = Math.floor((hero.x - 16) / S); cx <= Math.floor((hero.x + 16) / S); cx++) {
      for (const pr of this.hash.get(key(cx, cy)) || []) {
        if (found.has(pr) || pr.y <= hero.y || pr.y - pr.h >= hero.y - 8 || Math.abs(pr.x - hero.x) >= pr.w * 0.5 + 30 || (pr.node && hidden?.(pr))) continue;
        this.checked++; if (hits(pr, hero) > 0) found.add(pr);
      }
    }
    return found;
  }
  /** once per frame: a new check only if the hero moved (or half a second passed, for a felled tree and the like), then advance just the props that are changing */
  update(world, hero, dt, hidden) {
    if (world !== this.world || world.props.length !== this.count) this.reset(world);
    this.wait -= dt;
    if (!this.last || Math.abs(hero.x - this.last.x) > OCC.step || Math.abs(hero.y - this.last.y) > OCC.step || this.wait <= 0) {
      this.last = { x: hero.x, y: hero.y }; this.wait = 0.5; const now = this._query(hero, hidden);
      for (const pr of now) if (!this.covering.has(pr)) { pr._ot = 0; this.active.add(pr); }                    // enter: start fading out
      for (const pr of this.covering) if (!now.has(pr)) { pr._ot = OCC.hold; this.active.add(pr); }            // leave: hold a moment, then come back
      this.covering = now;
    }
    for (const pr of this.active) {
      let a = pr._oa === undefined ? 1 : pr._oa, out = this.covering.has(pr);
      if (!out && pr._ot > 0) { pr._ot -= dt; out = true; }
      const tgt = out ? OCC.minAlpha : 1; a += (tgt - a) * Math.min(1, dt * (tgt < a ? OCC.outRate : OCC.inRate));
      if (Math.abs(a - tgt) < 0.006) { a = tgt; if (!(out && pr._ot > 0)) this.active.delete(pr); }
      pr._oa = a;
    }
  }
}
/** a covering prop: its still picture, once, at its own opacity */
export function drawGhost(c, pr, a) {
  c.save(); c.translate(pr.x, pr.y); if (pr.flip) c.scale(-1, 1); c.globalAlpha *= a; c.drawImage(sideLit(pr.sprite, pr.flip), -pr.w / 2, -pr.h, pr.w, pr.h); c.restore();
}
