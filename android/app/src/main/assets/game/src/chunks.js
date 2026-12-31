// Camera-driven chunk index of a map's props (owner 31 Dec): every prop is filed once into the cells its picture covers; a frame asks only for the cells the camera (plus a margin) touches,
// so nothing loops over the whole map to find what to draw.  Order is the map's own order, so props that share a depth stack exactly as before.
export const CHUNK = 256;
const key = (cx, cy) => (cy + 64) * 4096 + cx + 64;

export class PropChunks {
  constructor(props) {
    this.props = props; this.n = props.length; this.cells = new Map(); this.stamp = new Int32Array(this.n); this.tick = 0; this.found = []; this.out = [];
    for (let i = 0; i < this.n; i++) {
      const p = props[i], x0 = Math.floor((p.x - p.w / 2 - 40) / CHUNK), x1 = Math.floor((p.x + p.w / 2 + 40) / CHUNK), y0 = Math.floor((p.y - p.h - 40) / CHUNK), y1 = Math.floor((p.y + 40) / CHUNK);
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) { const k = key(cx, cy); let l = this.cells.get(k); if (!l) this.cells.set(k, l = []); l.push(i); }
    }
  }
  /** the props whose picture may touch the rectangle (world px).  The returned array is reused by the next call. */
  query(x0, y0, x1, y1) {
    const t = ++this.tick, found = this.found, out = this.out; found.length = 0; out.length = 0;
    for (let cy = Math.floor(y0 / CHUNK), cy1 = Math.floor(y1 / CHUNK); cy <= cy1; cy++) for (let cx = Math.floor(x0 / CHUNK), cx1 = Math.floor(x1 / CHUNK); cx <= cx1; cx++) {
      const l = this.cells.get(key(cx, cy)); if (!l) continue; for (let j = 0; j < l.length; j++) { const i = l[j]; if (this.stamp[i] !== t) { this.stamp[i] = t; found.push(i); } }
    }
    found.sort((a, b) => a - b); for (let j = 0; j < found.length; j++) out.push(this.props[found[j]]);
    return out;
  }
}
