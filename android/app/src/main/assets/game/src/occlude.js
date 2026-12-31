// V20-CAM-03 - occlusion fade: the hero stays visible; only props that ACTUALLY cover the hero (sprite pixels over the hero's head / body / feet) ease to a partial opacity and back.
// Cost rules (owner 31 Dec) - every tree stays its own sprite, only the work is kept small:
//  * spatial hash: the tall props of a map are filed once into cells by the area their picture covers; a check looks only at the cell(s) under the hero
//  * event driven: the check runs only when the hero has moved; the props that start / stop covering him are the only ones that enter the transition list
//  * only the props in that list are updated each frame, and they leave it as soon as they reach their target opacity
//  * LOCAL fade (owner 31 Dec): only a soft oval around the hero turns see-through; the rest of the tree stays solid and keeps moving.  The oval is re-rendered into a small patch the size of the
//    oval (never the whole tree), so the cost is that of the hero's own area
//  * never vanishes (minAlpha > 0); collision, isHidden and the y-sort are not touched
import { drawProp } from "./art/animate.js";

export const OCC = { minAlpha: 0.42, hold: 0.18, outRate: 7, inRate: 3.5, minH: 64, maskW: 32, hit: 70, cell: 192, step: 3, rx: 60, ry: 84, cy: -58 };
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
let patch = null, soft = null;
/** the soft oval, drawn once: solid in the middle, nothing at the rim */
function softOval() {
  const S = 128, c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d"), g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, "#000"); g.addColorStop(0.55, "#000"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, S, S); return c;
}
/** a covering prop: everything outside the oval around the hero is drawn as usual; inside it the same picture comes from a small patch whose alpha drops to `a` at the middle.
 *  The patch is cut on whole device pixels so no seam can show.  The second render gets dt = 0, so sway / shake never advance twice. */
export function drawHoled(c, pr, a, time, dt, hero) {
  const m = c.getTransform(), x0 = Math.floor(m.a * (hero.x - OCC.rx) + m.e), x1 = Math.ceil(m.a * (hero.x + OCC.rx) + m.e), y0 = Math.floor(m.d * (hero.y + OCC.cy - OCC.ry) + m.f), y1 = Math.ceil(m.d * (hero.y + OCC.cy + OCC.ry) + m.f), w = x1 - x0, h = y1 - y0;
  if (w <= 0 || h <= 0 || hero.x + OCC.rx < pr.x - pr.w / 2 || hero.x - OCC.rx > pr.x + pr.w / 2) { drawProp(c, pr, time, dt, hero); return; }
  patch ||= document.createElement("canvas"); soft ||= softOval(); if (patch.width < w || patch.height < h) { patch.width = Math.max(patch.width, w); patch.height = Math.max(patch.height, h); }
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.beginPath(); c.rect(0, 0, c.canvas.width, c.canvas.height); c.rect(x0, y0, w, h); c.clip("evenodd"); c.setTransform(m); drawProp(c, pr, time, dt, hero); c.restore();
  const x = patch.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = "source-over"; x.globalAlpha = 1; x.clearRect(0, 0, w, h); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = c.imageSmoothingQuality;
  x.setTransform(m.a, 0, 0, m.d, m.e - x0, m.f - y0); drawProp(x, pr, time, 0, hero);
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = "destination-out"; x.globalAlpha = 1 - a; x.drawImage(soft, 0, 0, w, h);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(patch, 0, 0, w, h, x0, y0, w, h); c.restore();
}
