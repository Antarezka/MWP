// Raised ground of a map, painted onto the ground bake with the SAME visual language as the sunken pools (owner 29 Dec, "foto kedua": the old vertical brick strips read as fences).
// The rock is the PixelLab strip game-art/water/cliff.png (prompt only, no hand drawing).  Camera = painterly 3/4 top-down, so: a tall rock face only where the edge looks at the camera, a chunky rim of
// rock tops on the side and back edges, rounded wavy corners, and a soft shadow on the lower ground.  Collision is unchanged (the cliff tiles stay blocked).
import { createCanvas, fbm } from "./paint.js";

const P = 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lum = (r, g, b) => r * 0.3 + g * 0.59 + b * 0.11;

const chamfer = (src, w, h) => {   // 3-4 distance (cells * 3) to the nearest src cell
  const d = new Int32Array(w * h).fill(1e6); for (let i = 0; i < d.length; i++) if (src[i]) d[i] = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let v = d[i]; if (!v) continue; if (x) v = Math.min(v, d[i - 1] + 3); if (y) { v = Math.min(v, d[i - w] + 3); if (x) v = Math.min(v, d[i - w - 1] + 4); if (x < w - 1) v = Math.min(v, d[i - w + 1] + 4); } d[i] = v; }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let v = d[i]; if (!v) continue; if (x < w - 1) v = Math.min(v, d[i + 1] + 3); if (y < h - 1) { v = Math.min(v, d[i + w] + 3); if (x < w - 1) v = Math.min(v, d[i + w + 1] + 4); if (x) v = Math.min(v, d[i + w - 1] + 4); } d[i] = v; }
  return d;
};

/** g = 2d context of the ground bake; elev / ramp = per tile; rock = the rock strip image; dirt = the area's soil colour [r,g,b] */
export function paintPlateaus(g, { cols, rows, tile, elev, ramp }, rock, dirt) {
  const W = cols * tile, H = rows * tile, gw = W / P, gh = H / P, TC = tile / P;
  const rc = createCanvas(rock.width, rock.height), rx = rc.getContext("2d"); rx.drawImage(rock, 0, 0); const R = rx.getImageData(0, 0, rock.width, rock.height).data, RW_ = rock.width, RH = rock.height;
  const dl = Math.max(1, lum(...dirt)), tint = dirt.map((v) => 1 + (v / dl - 1) * 0.28);
  const stone = (wx, wy, v, k, out) => { const sx = ((Math.floor(wx * 0.85 + wy * 0.5) % RW_) + RW_) % RW_, sy = clamp(Math.floor(v * RH), 0, RH - 1), j = (sy * RW_ + sx) * 4, l = lum(R[j], R[j + 1], R[j + 2]);
    for (let c = 0; c < 3; c++) out[c] = (l + (R[j + c] - l) * 0.46) * tint[c] * 0.9 * k; };
  const img = g.getImageData(0, 0, W, H), D = img.data, rgbv = [0, 0, 0];
  const put = (cx, cy, r, gg, b, a) => { for (let py = 0; py < P; py++) for (let px = 0; px < P; px++) { const j = ((cy * P + py) * W + cx * P + px) * 4; D[j] += (r - D[j]) * a; D[j + 1] += (gg - D[j + 1]) * a; D[j + 2] += (b - D[j + 2]) * a; } };
  const tileAt = (arr, c, r) => arr[clamp(r, 0, rows - 1) * cols + clamp(c, 0, cols - 1)];
  const top = Math.max(...elev);
  for (let L = 1; L <= top; L++) {
    const U = new Uint8Array(gw * gh), skip = new Uint8Array(gw * gh), near = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { let lo = false, hi = false; for (let dy = -2; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (tileAt(elev, c + dx, r + dy) >= L) hi = true; else lo = true; } near[r * cols + c] = lo && hi ? 1 : 0; }
    if (!near.includes(1)) continue;
    const M = (c, r) => (tileAt(elev, c, r) >= L ? 1 : 0);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i0 = r * cols + c, flat = M(c, r), rp = ramp[i0];
      for (let y = r * TC; y < (r + 1) * TC; y++) for (let x = c * TC; x < (c + 1) * TC; x++) { const i = y * gw + x; let u = flat;
        if (near[i0]) { const wx = x * P, wy = y * P, fx = (wx + (fbm(wx * 0.035, wy * 0.035) - 0.5) * 34) / tile - 0.5, fy = (wy + (fbm(wx * 0.035 + 31, wy * 0.035 + 17) - 0.5) * 30) / tile - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
          u = (M(x0, y0) * (1 - tx) + M(x0 + 1, y0) * tx) * (1 - ty) + (M(x0, y0 + 1) * (1 - tx) + M(x0 + 1, y0 + 1) * tx) * ty > 0.5 ? 1 : 0; }
        U[i] = u; skip[i] = rp; } }
    // the face: upper ground with lower ground straight below it (up the screen from the foot of the drop)
    const face = new Uint8Array(gw * gh), vd = new Uint16Array(gw * gh), FH = new Uint8Array(gw * gh);
    for (let x = 0; x < gw; x++) { let d = 999, h = 46;
      for (let y = gh - 1; y >= 0; y--) { const i = y * gw + x; if (!U[i]) { d = 0; continue; } if (d === 0) h = 40 + Math.round(14 * fbm(x * P * 0.02, y * P * 0.02)); d = Math.min(999, d + P); vd[i] = d; FH[i] = h; if (d <= h && !skip[i]) face[i] = 1; } }
    const pit = new Uint8Array(gw * gh); for (let i = 0; i < pit.length; i++) pit[i] = !U[i] || face[i] ? 1 : 0;
    const rd = chamfer(pit, gw, gh), ru = chamfer(U, gw, gh), k3 = P / 3;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { if (!near[r * cols + c]) continue;
      for (let y = r * TC; y < (r + 1) * TC; y++) for (let x = c * TC; x < (c + 1) * TC; x++) { const i = y * gw + x; if (skip[i]) continue; const wx = x * P, wy = y * P;
        if (face[i]) { const h = FH[i], u = vd[i], v = clamp(u / h, 0, 1), toLip = h - u;
          stone(wx, wy, clamp(1 - v, 0.015, 0.985), (1 - 0.38 * clamp((0.3 - v) / 0.3, 0, 1)) * (0.9 + 0.2 * fbm(wx * 0.021, wy * 0.021)), rgbv);
          if (toLip <= 2) for (let q = 0; q < 3; q++) rgbv[q] = rgbv[q] * 1.2 + 12;
          else if (toLip <= 6 && fbm(wx * 0.4, 5) > 0.5) { rgbv[0] = 82; rgbv[1] = 108; rgbv[2] = 46; }
          put(x, y, rgbv[0], rgbv[1], rgbv[2], 1);
        } else if (U[i]) {   // rim of rock tops along the edge: wider on the sides (where no face shows), narrower at the back and above a face
          const dp = rd[i] * k3; if (dp > 30) continue;
          const gx = rd[y * gw + Math.min(gw - 1, x + 1)] - rd[y * gw + Math.max(0, x - 1)], gy = rd[Math.min(gh - 1, y + 1) * gw + x] - rd[Math.max(0, y - 1) * gw + x], side = Math.abs(gx) / (Math.abs(gx) + Math.abs(gy) + 1e-3), back = gy > 0 ? 1 : 0;
          const w0 = (back ? 12 : 10) + 11 * side + 7 * (fbm(wx * 0.09, wy * 0.09) - 0.5); if (dp > w0) continue;
          const k = clamp(dp / w0, 0, 1); stone(wx, wy, 0.12 + 0.34 * k, (dp < 3 ? 0.45 : 1) * (k > 0.8 ? 0.74 : 1), rgbv);
          put(x, y, rgbv[0], rgbv[1], rgbv[2], 1);
        } else {   // lower ground: the drop's soft shadow (deeper below a face)
          const du = ru[i] * k3; if (du > 18) continue; const below = U[Math.max(0, i - 8 * gw)] ? 1 : 0.55, a = 0.42 * below * (1 - du / 18);
          put(x, y, 20, 14, 8, a);
        } } }
  }
  g.putImageData(img, 0, 0);
}
