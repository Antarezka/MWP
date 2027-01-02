// Atmosphere (owner 29 Dec 2026): every map has volumetric fog; a side KEY light follows the sun.  (Light shafts live in weather.js; the grit bake in world.js.)
// Cheap on purpose: the fog is ONE pre-built tileable noise picture per colour, drawn as a few large drifting blits (no per-blob gradients), the side light is one
// screen gradient plus a once-baked lit copy of each prop picture (re-baked only when the sun changes side).
import { createCanvas } from "./paint.js";
import { still } from "./fastdraw.js";

const N = 256;
const hh = (a, b, s) => { let x = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(s, 1442695041)) | 0; x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967295; };
/** tileable value noise: a lattice of `p` cells wraps over the N px picture */
function vnoise(x, y, p, s) {
  const u = x * p / N, v = y * p / N, i = Math.floor(u), j = Math.floor(v); let fx = u - i, fy = v - j; fx *= fx * (3 - 2 * fx); fy *= fy * (3 - 2 * fy);
  const a = hh(i % p, j % p, s), b = hh((i + 1) % p, j % p, s), c = hh(i % p, (j + 1) % p, s), d = hh((i + 1) % p, (j + 1) % p, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
let DENSITY = null;
function density() {
  if (DENSITY) return DENSITY; DENSITY = new Uint8ClampedArray(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const n = vnoise(x, y, 4, 1) * 0.5 + vnoise(x, y, 8, 2) * 0.27 + vnoise(x, y, 16, 3) * 0.15 + vnoise(x, y, 32, 4) * 0.08;
    let t = Math.max(0, Math.min(1, (n - 0.36) / 0.38)); DENSITY[y * N + x] = 255 * t * t * (3 - 2 * t);
  }
  return DENSITY;
}
const TILES = new Map();
function fogTile(rgb) {
  let cv = TILES.get(rgb); if (cv) return cv;
  cv = createCanvas(N, N); const x = cv.getContext("2d"), im = x.createImageData(N, N), d = density(), [r, g, b] = rgb.split(",").map(Number);
  for (let i = 0; i < N * N; i++) { im.data[i * 4] = r; im.data[i * 4 + 1] = g; im.data[i * 4 + 2] = b; im.data[i * 4 + 3] = d[i]; }
  x.putImageData(im, 0, 0); TILES.set(rgb, cv); return cv;
}
/** how thick the air is now: every map has it; thicker at dawn and in rain, thinnest around noon */
export function fogDensity(world, hour, s) {
  const dawn = Math.max(0, 1 - Math.abs(hour - 6.2) / 2.4), noon = Math.max(0, 1 - Math.abs(hour - 12.5) / 4);
  return (world.amb?.mist ?? 1) * (0.9 + 0.45 * dawn - 0.25 * noon + 0.3 * (s?.rain || 0) + 0.25 * (s?.fogRain || 0) + 1.2 * (world.amb?.fog || 0));
}
function sheet(c, view, tile, size, ox, oy, alpha) {
  if (alpha <= 0.004) return; c.globalAlpha = Math.min(1, alpha);
  const x0 = Math.floor((view.x0 - ox) / size) * size + ox, y0 = Math.floor((view.y0 - oy) / size) * size + oy;
  for (let y = y0; y < view.y1; y += size) for (let x = x0; x < view.x1; x += size) c.drawImage(tile, x, y, size + 0.6, size + 0.6);
}
/** low mist lying on the ground and water: drawn UNDER people and props, in world space, two sheets drifting against each other */
export function groundMist(c, view, time, world, k, low) {   // low quality: one sheet, no high haze
  const tile = fogTile(world.amb?.fogRgb || "214,228,232"), q = c.imageSmoothingQuality; c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "low";
  sheet(c, view, tile, 960, time * 9, time * 2.2, 0.20 * k);
  if (!low) sheet(c, view, tile, 620, -time * 6.5 + 311, time * 1.3 + 173, 0.11 * k);
  c.restore(); c.imageSmoothingQuality = q;
}
/** a thin, high veil above everything: it slides a little faster than the ground when the camera moves, which is what gives the air its depth */
export function highHaze(c, view, time, world, k) {
  const tile = fogTile(world.amb?.fogRgb || "214,228,232"), q = c.imageSmoothingQuality; c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "low";
  sheet(c, view, tile, 1500, -view.x0 * 0.14 + time * 15, -view.y0 * 0.14 + time * 3, 0.08 * k);
  c.restore(); c.imageSmoothingQuality = q;
}

// ------------------------------------------------------------------ side key light
export const KEY = { side: -1 };   // -1 = the light comes from the left (morning), +1 = from the right (afternoon)
/** screen pass: warm on the sun's side, cool on the far side; fades with the sun (night, rain) */
export function sideLight(c, vw, vh, sun) {
  const k = sun.a * (0.55 + 0.45 * Math.min(1, Math.abs(sun.shx) / 0.45)); if (k < 0.04) return;
  const L = KEY.side < 0, g = c.createLinearGradient(L ? 0 : vw, 0, L ? vw : 0, vh * 0.28);
  g.addColorStop(0, `rgba(255,208,132,${(0.17 * k).toFixed(3)})`); g.addColorStop(0.46, "rgba(255,208,132,0)"); g.addColorStop(0.56, "rgba(22,28,72,0)"); g.addColorStop(1, `rgba(22,28,72,${(0.17 * k).toFixed(3)})`);
  c.save(); c.fillStyle = g; c.fillRect(0, 0, vw, vh); c.restore();
}
const LIT = new WeakMap();
/** the picture with its key side warmed and its far side shaded (inside its own alpha); `flip` = the caller draws it mirrored */
export function sideLit(img, flip) {
  if (!img || !img.width) return img; const side = flip ? -KEY.side : KEY.side; let m = LIT.get(img); if (!m) LIT.set(img, m = new Map());
  let cv = m.get(side); if (cv) return cv;   // one copy per side: mirrored and unmirrored props of a species must not overwrite each other
  cv = createCanvas(img.width, img.height); const x = cv.getContext("2d"), W = cv.width; x.drawImage(img, 0, 0);
  const g = x.createLinearGradient(side < 0 ? 0 : W, 0, side < 0 ? W : 0, cv.height * 0.18);
  g.addColorStop(0, "rgba(255,216,140,0.20)"); g.addColorStop(0.45, "rgba(255,216,140,0)"); g.addColorStop(0.55, "rgba(20,14,48,0)"); g.addColorStop(1, "rgba(20,14,48,0.30)");
  x.globalCompositeOperation = "source-atop"; x.fillStyle = g; x.fillRect(0, 0, W, cv.height); m.set(side, still(cv)); return cv;
}

// ------------------------------------------------------------------ cliff connector pieces (owner 30 Dec): noise, normal map, roughness, ambient occlusion
// The owner's artwork file stays untouched; the lit copy is made once per sun side at run time.  Height = the picture's own light and dark + the PixelLab grit.
const ROCK = new WeakMap(); let GRIT = null;
function gritData(img) {
  if (GRIT || !img?.width) return GRIT; const cv = createCanvas(img.width, img.height), x = cv.getContext("2d"); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, img.width, img.height).data, v = new Float32Array(img.width * img.height); for (let i = 0; i < v.length; i++) v[i] = d[i * 4] / 255;
  return (GRIT = { v, w: img.width, h: img.height });
}
export function rockLit(img, flip, grit) {
  if (!img || !img.width || (grit && !grit.width)) return img; const side = flip ? -KEY.side : KEY.side; let m = ROCK.get(img); if (!m) ROCK.set(img, m = {}); if (m[side]) return m[side];
  const W = img.width, H = img.height, cv = createCanvas(W, H), x = cv.getContext("2d"); x.drawImage(img, 0, 0);
  const im = x.getImageData(0, 0, W, H), d = im.data, g = gritData(grit), gr = (px, py) => (g ? g.v[(py % g.h) * g.w + (px % g.w)] : 0.5);
  const lum = new Float32Array(W * H), hgt = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) lum[i] = d[i * 4 + 3] > 40 ? (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255 : 0.5;
  for (let y = 0; y < H; y++) for (let px = 0; px < W; px++) { const i = y * W + px; hgt[i] = (lum[i] + lum[y * W + Math.max(0, px - 1)] + lum[y * W + Math.min(W - 1, px + 1)] + lum[Math.max(0, y - 1) * W + px] + lum[Math.min(H - 1, y + 1) * W + px]) / 5 + gr(px, y) * 0.3; }
  const sum = new Float64Array((W + 1) * (H + 1));   // box mean of the height (radius 5) for the occlusion of cavities
  for (let y = 0; y < H; y++) { let row = 0; for (let px = 0; px < W; px++) { row += hgt[y * W + px]; sum[(y + 1) * (W + 1) + px + 1] = sum[y * (W + 1) + px + 1] + row; } }
  let lx = side * 0.6, ly = 0.65, lz = 0.6; const ln = Math.hypot(lx, ly, lz); lx /= ln; ly /= ln; lz /= ln; let hx = lx, hy = ly, hz = lz + 1; const hn = Math.hypot(hx, hy, hz); hx /= hn; hy /= hn; hz /= hn;
  for (let y = 0; y < H; y++) for (let px = 0; px < W; px++) {
    const i = y * W + px; if (d[i * 4 + 3] === 0) continue;
    const nx0 = (hgt[y * W + Math.max(0, px - 1)] - hgt[y * W + Math.min(W - 1, px + 1)]) * 1.3, ny0 = (hgt[Math.min(H - 1, y + 1) * W + px] - hgt[Math.max(0, y - 1) * W + px]) * 1.3, n = Math.hypot(nx0, ny0, 1), nx = nx0 / n, ny = ny0 / n, nz = 1 / n;
    const green = d[i * 4 + 1] > d[i * 4] * 1.08;   // grass: matte, hardly any relief
    let shade = Math.max(0.72, Math.min(1.32, (nx * lx + ny * ly + nz * lz) / lz)); shade = 1 + (shade - 1) * (green ? 0.25 : 0.65);
    const x0 = Math.max(0, px - 5), x1 = Math.min(W, px + 6), y0 = Math.max(0, y - 5), y1 = Math.min(H, y + 6), mean = (sum[y1 * (W + 1) + x1] - sum[y0 * (W + 1) + x1] - sum[y1 * (W + 1) + x0] + sum[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    let ao = 1 - Math.max(0, Math.min(0.28, (mean - hgt[i]) * 1.1)); if (!green && gr(px, y) < 0.27) ao *= 0.87;
    const noise = 1 + (hh(px, y, 9) - 0.5) * 0.09, k = shade * ao * noise * 1.03;
    const wet = Math.max(0, (y / H - 0.82) / 0.18), rough = green ? 1 : 0.9 - 0.7 * wet, gl = Math.pow(Math.max(0, nx * hx + ny * hy + nz * hz), 38 - 33 * rough) * (1 - rough) * (1 - rough) * 150 * ao;   // roughness: damp foot glossy, dry stone matte
    d[i * 4] = d[i * 4] * k + gl; d[i * 4 + 1] = d[i * 4 + 1] * k + gl * 0.93; d[i * 4 + 2] = d[i * 4 + 2] * k + gl * 0.78;
  }
  x.putImageData(im, 0, 0); return (m[side] = still(cv));
}
