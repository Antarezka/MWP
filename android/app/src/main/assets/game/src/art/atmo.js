// Atmosphere (owner 29 Dec 2026): every map has volumetric fog; a side KEY light follows the sun.  (Light shafts live in weather.js; the grit bake in world.js.)
// Cheap on purpose: the fog is ONE pre-built tileable noise picture per colour, drawn as a few large drifting blits (no per-blob gradients), the side light is one
// screen gradient plus a once-baked lit copy of each prop picture (re-baked only when the sun changes side).
import { createCanvas } from "./paint.js";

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
  if (!img || !img.width) return img; const side = flip ? -KEY.side : KEY.side; let m = LIT.get(img); if (m && m.side === side) return m.cv;
  const cv = m ? m.cv : createCanvas(img.width, img.height), x = cv.getContext("2d"), W = cv.width; x.globalCompositeOperation = "source-over"; x.clearRect(0, 0, W, cv.height); x.drawImage(img, 0, 0);
  const g = x.createLinearGradient(side < 0 ? 0 : W, 0, side < 0 ? W : 0, cv.height * 0.18);
  g.addColorStop(0, "rgba(255,216,140,0.20)"); g.addColorStop(0.45, "rgba(255,216,140,0)"); g.addColorStop(0.55, "rgba(20,14,48,0)"); g.addColorStop(1, "rgba(20,14,48,0.30)");
  x.globalCompositeOperation = "source-atop"; x.fillStyle = g; x.fillRect(0, 0, W, cv.height);
  if (m) m.side = side; else LIT.set(img, { side, cv }); return cv;
}
