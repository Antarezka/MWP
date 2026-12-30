// V20-CAM-03 - occlusion fade: the hero stays fully visible; only props that ACTUALLY cover the hero (sprite pixels over the hero's head / body / feet) ease to a partial opacity and back.
//  * actual blockers only: a coarse alpha mask of the sprite is sampled at 6 points on the hero (a transparent canopy gap or an empty sprite corner does not count)
//  * never vanishes: the floor MIN_ALPHA is non-zero (provisional value, V20-CAM-03 gives none) - colour, texture and silhouette are untouched, only the opacity changes
//  * smooth + flicker-free: each prop eases on its own (fast out, slower back) and keeps the "blocking" state for HOLD s after the last hit, so overlapping blockers and edge-grazing never strobe
//  * no sprite mutation: opacity lives in two transient numbers on the prop (_oa, _ot); a faded prop is rendered at full alpha into one reusable scratch canvas and composited once, because the
//    strip-bent sprites overlap their slices by ~1 px (a plain globalAlpha would show darker seams)
//  * collision, isHidden / depleted logic and the y-sort are not touched
import { drawProp } from "./art/animate.js";

export const OCC = { minAlpha: 0.42, hold: 0.18, outRate: 7, inRate: 3.5, minH: 64, maskW: 32, hit: 70 };
const HS = [[0, -104], [0, -72], [0, -38], [0, -8], [-14, -74], [14, -74]];   // hero sample points (world units, relative to the feet)
const masks = new WeakMap();
function maskOf(img) {
  let m = masks.get(img); if (m !== undefined) return m;
  try { const w = OCC.maskW, h = Math.max(2, Math.round(w * img.height / img.width)), c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; m = { w, h, a }; }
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
/** per frame, per visible prop: update its transient opacity and return it (1 = draw normally) */
export function occAlpha(pr, hero, dt, time) {
  let a = pr._oa === undefined ? 1 : pr._oa, t = pr._ot || 0;
  if (a < 1 && time - (pr._ou ?? time) > 0.4) { a = 1; t = 0; }   // it was off-screen (not updated) while fading: come back untouched instead of popping in half transparent
  pr._ou = time;
  if (pr.h >= OCC.minH && pr.y > hero.y && Math.abs(pr.x - hero.x) < pr.w * 0.5 + 30 && pr.y - pr.h < hero.y - 8 && hits(pr, hero) > 0) t = OCC.hold; else if (t > 0) t -= dt;
  if (t > 0 || a < 1) { const tgt = t > 0 ? OCC.minAlpha : 1, k = Math.min(1, dt * (tgt < a ? OCC.outRate : OCC.inRate)); a += (tgt - a) * k; if (a > 0.995 && t <= 0) a = 1; }
  pr._oa = a; pr._ot = t; return a;
}
let scratch = null;
/** draw a partially transparent prop: full-alpha render into the scratch canvas at (near) native sprite resolution, then ONE composite at alpha a */
export function drawFaded(c, pr, a, time, dt, hero) {
  const k = Math.min(1.6, Math.max(1, pr.sprite.height / pr.h)), m = Math.min(pr.h * 0.5, 90), w = Math.ceil((pr.w + 2 * m) * k), h = Math.ceil((pr.h + m) * k);
  if (!scratch) scratch = document.createElement("canvas"); if (scratch.width < w || scratch.height < h) { scratch.width = Math.max(scratch.width, w); scratch.height = Math.max(scratch.height, h); }
  const x = scratch.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, scratch.width, scratch.height);
  x.setTransform(k, 0, 0, k, (pr.w / 2 + m) * k, pr.h * k); x.translate(-pr.x, -pr.y); drawProp(x, pr, time, dt, hero); x.setTransform(1, 0, 0, 1, 0, 0);
  c.save(); c.globalAlpha *= a; c.drawImage(scratch, 0, 0, w, h, pr.x - pr.w / 2 - m, pr.y - pr.h, w / k, h / k); c.restore();
}
