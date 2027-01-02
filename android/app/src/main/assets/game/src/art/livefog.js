// Character-driven fog displacement (owner 2 Jan 2027): a coarse density grid over the map.  Walking pushes the fog aside; it slowly closes again.
// Only cells near the hero and cells still recovering are touched; drawing writes the visible window into a tiny picture that is stretched once.
const CELL = 24, RADIUS = 92;

export class LiveFog {
  /** base(x, y) = resting density 0..1 at a world point */
  constructor(width, height, base, rgb = "255,240,214") {
    this.cols = Math.ceil(width / CELL) + 1; this.rows = Math.ceil(height / CELL) + 1; const n = this.cols * this.rows;
    this.rest = new Float32Array(n); for (let j = 0; j < this.rows; j++) for (let i = 0; i < this.cols; i++) this.rest[j * this.cols + i] = Math.max(0, Math.min(1, base(i * CELL, j * CELL)));
    this.d = this.rest.slice(); this.hot = new Set(); this.rgb = rgb.split(",").map(Number); this.cv = document.createElement("canvas"); this.x = this.cv.getContext("2d"); this.last = null;
  }
  update(p, dt) {
    const { cols, rows, d, rest } = this, moved = this.last ? Math.hypot(p.x - this.last.x, p.y - this.last.y) : 0; this.last = { x: p.x, y: p.y };
    for (const i of this.hot) { d[i] += (rest[i] - d[i]) * Math.min(1, dt * 0.55); if (Math.abs(rest[i] - d[i]) < 0.01) { d[i] = rest[i]; this.hot.delete(i); } }
    const push = Math.min(1, dt * (moved > 0.2 ? 9 : 1.6)), cx = p.x / CELL, cy = (p.y - 20) / CELL, R = RADIUS / CELL;
    for (let j = Math.max(0, Math.floor(cy - R)); j <= Math.min(rows - 1, Math.ceil(cy + R)); j++) for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(cols - 1, Math.ceil(cx + R)); i++) {
      const q = Math.hypot(i - cx, (j - cy) * 1.35) / R, k = j * cols + i; if (q >= 1.25) continue;
      if (q < 1) d[k] *= 1 - push * (1 - q * q); else d[k] = Math.min(1, d[k] + rest[k] * push * 0.5 * (moved > 0.2 ? 1 : 0));   // the pushed fog piles up in a ring
      this.hot.add(k);
    }
  }
  /** c = a context already in world coordinates (a SoftLayer) */
  draw(c, view, time, alpha = 0.34) {
    const i0 = Math.max(0, Math.floor(view.x0 / CELL) - 1), j0 = Math.max(0, Math.floor(view.y0 / CELL) - 1), w = Math.min(this.cols - i0, Math.ceil((view.x1 - view.x0) / CELL) + 3), h = Math.min(this.rows - j0, Math.ceil((view.y1 - view.y0) / CELL) + 3);
    if (w < 2 || h < 2) return; if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; this.im = null; }
    const im = (this.im ||= this.x.createImageData(w, h)), a = im.data, [r, g, b] = this.rgb;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = (j0 + j) * this.cols + i0 + i, o = (j * w + i) * 4, wav = 0.8 + 0.2 * Math.sin((i0 + i) * 0.45 + time * 0.7) * Math.sin((j0 + j) * 0.3 - time * 0.45);
      a[o] = r; a[o + 1] = g; a[o + 2] = b; a[o + 3] = 255 * alpha * this.d[k] * wav;
    }
    this.x.putImageData(im, 0, 0); c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "low"; c.drawImage(this.cv, i0 * CELL - CELL / 2, j0 * CELL - CELL / 2, w * CELL, h * CELL); c.restore();
  }
}
