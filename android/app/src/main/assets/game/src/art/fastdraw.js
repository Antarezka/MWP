// Two things that make a frame cheap without changing what it shows (owner 2 Jan 2027: 16.67 ms):
//  * BlitCache: a picture that never changes is resampled ONCE to the size it has on screen, then copied 1:1. Resampling a sprite on every frame costs ~20x more than copying it.
//  * SoftLayer: fog, haze and light shafts are blurry by nature; they are painted into a small buffer and enlarged once instead of covering the screen many times over.

/** mark a canvas whose pixels never change after it is built (images always count as unchanging) */
export const still = (cv) => { if (cv) cv._still = true; return cv; };

const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const BUDGET = 16e6;   // device pixels kept (4 bytes each: 64 MB at most)

export class BlitCache {
  constructor(ctx, budget = BUDGET) {
    this.ctx = ctx; this.raw = ctx.__raw || (ctx.__raw = ctx.drawImage); this.budget = budget; this.used = 0; this.map = new Map(); this.seen = new Set(); this.ids = new WeakMap(); this.nid = 0; this.on = true; this.stats = { hit: 0, bake: 0, raw: 0 };
    const self = this; ctx.drawImage = function (...a) { return self.draw(a); };
  }
  clear() { this.map.clear(); this.seen.clear(); this.used = 0; }
  draw(a) {
    const c = this.ctx, src = a[0];
    if (!this.on || !src || !(src._still || (typeof HTMLImageElement !== "undefined" && src instanceof HTMLImageElement && src.complete) || (typeof ImageBitmap !== "undefined" && src instanceof ImageBitmap))) return this.raw.apply(c, a);
    let sx = 0, sy = 0, sw = src.width, sh = src.height, dx, dy, dw, dh;
    if (a.length === 9) [, sx, sy, sw, sh, dx, dy, dw, dh] = a; else { [, dx, dy, dw = sw, dh = sh] = a; }
    if (!(sw > 0 && sh > 0 && dw > 0 && dh > 0)) return this.raw.apply(c, a);
    const m = c.getTransform(), ax = m.a * dw, bx = m.b * dw, cy = m.c * dh, dy2 = m.d * dh;   // the two edges of the picture on screen
    const ox = Math.min(0, ax, cy, ax + cy), oy = Math.min(0, bx, dy2, bx + dy2), W = Math.ceil(Math.max(0, ax, cy, ax + cy) - ox - 0.01), H = Math.ceil(Math.max(0, bx, dy2, bx + dy2) - oy - 0.01);
    const X = Math.round(m.a * dx + m.c * dy + m.e + ox), Y = Math.round(m.b * dx + m.d * dy + m.f + oy);
    if (!(W > 0 && H > 0)) return;
    if (X >= c.canvas.width || Y >= c.canvas.height || X + W <= 0 || Y + H <= 0) return;   // off screen: nothing to show
    if (W * H > 6e6 || (Math.abs(W - sw) < 1 && Math.abs(H - sh) < 1 && !m.b && !m.c && m.a > 0 && m.d > 0)) { this.stats.raw++; return this.raw.apply(c, a); }
    let id = this.ids.get(src); if (id === undefined) this.ids.set(src, id = ++this.nid);
    const skew = m.b || m.c, q = skew ? (v) => Math.round(v / 2) : (v) => Math.round(v * 16);   // a slanted shadow creeps with the sun: re-made only after it moved 2 px
    const key = `${id},${sx},${sy},${sw},${sh},${q(ax)},${q(bx)},${q(cy)},${q(dy2)}`;
    let e = this.map.get(key);
    if (e) { this.map.delete(key); this.map.set(key, e); this.stats.hit++; }   // newest last
    else {
      if (!this.seen.has(key)) { if (this.seen.size > 4000) this.seen.clear(); this.seen.add(key); this.stats.raw++; return this.raw.apply(c, a); }   // a size that appears once is not worth keeping
      const cv = canvas(W, H), x = cv.getContext("2d"); x.imageSmoothingEnabled = c.imageSmoothingEnabled; x.imageSmoothingQuality = c.imageSmoothingQuality;
      x.setTransform(ax / dw, bx / dw, cy / dh, dy2 / dh, -ox, -oy); x.drawImage(src, sx, sy, sw, sh, 0, 0, dw, dh);
      e = { cv, px: W * H }; this.map.set(key, e); this.used += e.px; this.stats.bake++;
      for (const [k, v] of this.map) { if (this.used <= this.budget || k === key) break; this.map.delete(k); this.used -= v.px; }   // oldest first
    }
    c.setTransform(1, 0, 0, 1, 0, 0); this.raw.call(c, e.cv, X, Y); c.setTransform(m);
  }
}

/** the terrain never changes: it is resampled to screen scale once, in square pieces, and the pieces are copied 1:1 as the camera moves over them */
export class GroundCache {
  constructor(d = 384) { this.d = d; this.map = new Map(); this.src = null; this.sig = ""; this.bakes = 0; }
  /** k = screen pixels per world unit, (tx, ty) = whole-pixel position of the world origin; decorate(x, x0, y0, x1, y1) paints fixed things lying on the ground */
  draw(c, ground, k, tx, ty, sig, decorate) {
    if (ground !== this.src || sig !== this.sig) { this.map.clear(); this.src = ground; this.sig = sig; }
    const D = this.d, i0 = Math.max(0, Math.floor(-tx / D)), i1 = Math.min(Math.ceil(ground.width * k / D) - 1, Math.floor((c.canvas.width - 1 - tx) / D)), j0 = Math.max(0, Math.floor(-ty / D)), j1 = Math.min(Math.ceil(ground.height * k / D) - 1, Math.floor((c.canvas.height - 1 - ty) / D));
    const m = c.getTransform(), keep = Math.max(24, (i1 - i0 + 1) * (j1 - j0 + 1) * 2); c.setTransform(1, 0, 0, 1, 0, 0);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const key = i + j * 4096; let cv = this.map.get(key);
      if (cv) this.map.delete(key);
      else {
        cv = canvas(D, D); const x = cv.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "low"; x.setTransform(k, 0, 0, k, -i * D, -j * D); x.drawImage(ground, 0, 0);
        x.imageSmoothingQuality = "high"; decorate?.(x, i * D / k, j * D / k, (i + 1) * D / k, (j + 1) * D / k); this.bakes++;
      }
      this.map.set(key, cv); c.drawImage(cv, i * D + tx, j * D + ty);
    }
    for (const key of this.map.keys()) { if (this.map.size <= keep) break; this.map.delete(key); }
    c.setTransform(m);
  }
}

/** a small buffer for one soft pass: begin() gives a context with the same view, end() enlarges it onto the screen */
export class SoftLayer {
  constructor(div = 3) { this.div = div; this.cv = canvas(1, 1); this.x = this.cv.getContext("2d"); }
  begin(main) {
    const w = Math.ceil(main.canvas.width / this.div), h = Math.ceil(main.canvas.height / this.div), x = this.x, m = main.getTransform(), k = 1 / this.div;
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; } else { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); }
    x.setTransform(m.a * k, m.b * k, m.c * k, m.d * k, m.e * k, m.f * k); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; return x;
  }
  end(main, mode = "source-over") {
    main.save(); main.setTransform(1, 0, 0, 1, 0, 0); main.globalAlpha = 1; main.globalCompositeOperation = mode; main.imageSmoothingEnabled = false;
    main.drawImage(this.cv, 0, 0, this.cv.width * this.div, this.cv.height * this.div); main.restore();
  }
}
