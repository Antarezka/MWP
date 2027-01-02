// Stylized flat water (art target: the owner's video, 2 Jan 2027): solid blue by depth, white foam on the banks, running flow strokes, rings round stones.
// Nothing is computed while the game runs: each 256-unit piece of the river is painted into a LOOP of frames at screen scale (once, when first seen) and then only copied.
const W = 256, FRAMES = 16, FPS = 10, P = 64;   // a stroke pattern repeats every P units and travels exactly P per loop, so the loop has no seam

const hh = (a, b) => { let x = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };

export class FlatWater {
  /** o: { width, top(x), bottom(x), stones: [{x, y, r}] } - the two banks as functions of world x */
  constructor(o) { Object.assign(this, o); this.stones ||= []; this.cache = new Map(); this.k = 0; }
  _chunk(i) {
    let y0 = 1e9, y1 = -1e9; for (let x = i * W - 8; x <= (i + 1) * W + 8; x += 8) { y0 = Math.min(y0, this.top(x)); y1 = Math.max(y1, this.bottom(x)); }
    return { y0: Math.floor(y0) - 4, y1: Math.ceil(y1) + 4, frames: new Array(FRAMES) };
  }
  _paint(i, ch, f, k) {
    const w = Math.ceil(W * k) + 1, h = Math.ceil((ch.y1 - ch.y0) * k) + 1, cv = document.createElement("canvas"); cv.width = w; cv.height = h; const x = cv.getContext("2d"), t = f / FRAMES, x0 = i * W, a = x0 - 16, b = x0 + W + 16;
    x.setTransform(k, 0, 0, k, -x0 * k, -ch.y0 * k);
    const band = (inset, fill) => { x.beginPath(); for (let u = a; u <= b; u += 8) x.lineTo(u, this.top(u) + inset); for (let u = b; u >= a; u -= 8) x.lineTo(u, this.bottom(u) - inset); x.closePath(); x.fillStyle = fill; x.fill(); };
    band(0, "#6fe0ee"); x.save(); x.clip(); band(13, "#41c8ee"); band(34, "#27ade6"); band(60, "#1e97d8");
    x.lineCap = "round";
    for (let u = Math.floor((x0 - 64) / P) * P; u < x0 + W + 64; u += P) for (let s = 0; s < 7; s++) {   // flow strokes
      const px = u + ((hh(s, 3) * P + t * P) % P), off = hh(s, 7), len = 8 + hh(s, 11) * 18, top = this.top(px), y = top + 16 + off * (this.bottom(px) - top - 32);
      x.strokeStyle = `rgba(214,246,255,${(0.28 + hh(s, 13) * 0.45).toFixed(2)})`; x.lineWidth = 1.6 + hh(s, 17) * 1.6; x.beginPath(); x.moveTo(px, y); x.lineTo(px + len, y + (this.top(px + len) - top) * (1 - off) + (this.bottom(px + len) - this.bottom(px)) * off); x.stroke();
    }
    for (const st of this.stones) { if (st.x + 60 < x0 || st.x - 60 > x0 + W) continue; for (const ph of [0, 0.5]) { const q = (t + ph) % 1; x.strokeStyle = `rgba(232,252,255,${(0.75 * (1 - q)).toFixed(2)})`; x.lineWidth = 2.4 * (1 - q * 0.5); x.beginPath(); x.ellipse(st.x, st.y, st.r + q * 15, (st.r + q * 15) * 0.55, 0, 0, 6.3); x.stroke(); } }
    for (const [edge, dir] of [[(u) => this.top(u), 1], [(u) => this.bottom(u), -1]]) {   // foam on both banks
      for (const [inset, width, alpha, freq, sp] of [[2.5, 5, 0.95, 0.085, 1], [11, 2, 0.45, 0.06, -1]]) {
        x.strokeStyle = `rgba(245,255,255,${alpha})`; x.lineWidth = width; x.beginPath();
        for (let u = a; u <= b; u += 4) { const y = edge(u) + dir * (inset + 2.2 * Math.sin(u * freq + sp * t * 6.2832) + 1.2 * Math.sin(u * 0.21 + dir * 2)); u === a ? x.moveTo(u, y) : x.lineTo(u, y); }
        x.stroke();
      }
    }
    x.restore(); return cv;
  }
  draw(c, view, time) {
    const m = c.getTransform(), k = m.a; if (k !== this.k) { this.cache.clear(); this.k = k; }
    const i0 = Math.max(0, Math.floor(view.x0 / W)), i1 = Math.min(Math.ceil(this.width / W) - 1, Math.floor(view.x1 / W)), f = Math.floor(time * FPS) % FRAMES;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = i0; i <= i1; i++) {
      let ch = this.cache.get(i); if (!ch) this.cache.set(i, (ch = this._chunk(i)));
      if (ch.y1 < view.y0 || ch.y0 > view.y1) continue;
      c.drawImage((ch.frames[f] ||= this._paint(i, ch, f, k)), Math.round(i * W * k + m.e), Math.round(ch.y0 * k + m.f));
    }
    c.restore();
    for (const i of this.cache.keys()) if (i < i0 - 2 || i > i1 + 2) this.cache.delete(i);
  }
}
