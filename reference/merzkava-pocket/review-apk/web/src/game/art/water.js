// Layered water, built the way the "animated water layers" reference shows it (all self-made, no outside art):
//   1. BED      pebbles, stones and seaweed on a dark bottom, seen through the water (shallow = sandy, deep = dark)
//   2. VOLUME   a translucent jade body above it, deeper (darker, more opaque) toward the middle, refracting a little; a dark wall under the far bank gives it depth
//   3. SURFACE  two drifting webs of light (caustics) + the existing glints / ripples / foam; a bright rim line is baked where water meets land
// The bed + volume + wall are baked once per map at half resolution (S = 2). Every frame only the visible part is composed into a small buffer
// (refraction strips, seaweed sway, two caustic layers) and blitted, so maps without water in view cost nothing.
import { createCanvas, mulberry32, fbm, TAU, smoothstep } from "./paint.js";

const S = 2;                                   // bake scale: 1 baked px = 2 world px
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// two looks: clear jade (default) and murky green (swamp / sunken lands)
const PAL = {
  clear: { shallowBed: [178, 166, 130], midBed: [74, 124, 116], deepBed: [24, 62, 74], tintShallow: [120, 214, 196], tintDeep: [20, 96, 118], aShallow: 0.2, aDeep: 0.56, wall: [8, 38, 58], lip: [178, 160, 124], rim: [214, 252, 244], stone: [132, 154, 156], weed: [48, 126, 92] },
  murk: { shallowBed: [128, 134, 96], midBed: [64, 106, 84], deepBed: [20, 54, 48], tintShallow: [110, 178, 140], tintDeep: [20, 72, 62], aShallow: 0.28, aDeep: 0.66, wall: [8, 38, 34], lip: [150, 138, 100], rim: [200, 244, 220], stone: [96, 112, 104], weed: [70, 130, 70] },
};

function box3(src, w, h) {                       // 3x3 binomial blur on a tile grid (clamp to edge: a river that leaves the map keeps going)
  const out = new Float32Array(w * h), g = (x, y) => src[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = (g(x - 1, y - 1) + 2 * g(x, y - 1) + g(x + 1, y - 1) + 2 * g(x - 1, y) + 4 * g(x, y) + 2 * g(x + 1, y) + g(x - 1, y + 1) + 2 * g(x, y + 1) + g(x + 1, y + 1)) / 16;
  return out;
}
const bil = (g, w, h, u, v) => {                 // bilinear sample of a tile grid at tile-centre coordinates
  u = clamp(u, 0, w - 1.001); v = clamp(v, 0, h - 1.001); const x = u | 0, y = v | 0, fx = u - x, fy = v - y, i = y * w + x;
  return (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + w] * (1 - fx) + g[i + w + 1] * fx) * fy;
};

/** tileable web of light: bright lines where two Voronoi cells meet */
function causticTexture(size, pts, seed) {
  const rnd = mulberry32(seed), P = Array.from({ length: pts }, () => [rnd() * size, rnd() * size]), c = createCanvas(size, size), x = c.getContext("2d"), im = x.createImageData(size, size), half = size / 2, wid = size / Math.sqrt(pts) * 0.12;
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    let d1 = 1e9, d2 = 1e9;
    for (let i = 0; i < pts; i++) { let dx = Math.abs(px - P[i][0]); if (dx > half) dx = size - dx; let dy = Math.abs(py - P[i][1]); if (dy > half) dy = size - dy; const d = Math.sqrt(dx * dx + dy * dy); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    const l = 1 - smoothstep(0, wid, d2 - d1), k = (py * size + px) * 4; im.data[k] = 235; im.data[k + 1] = 255; im.data[k + 2] = 248; im.data[k + 3] = Math.round(255 * l * l);
  }
  x.putImageData(im, 0, 0); return c;
}

/** @returns null when the map has no water */
export function bakeWater(tiles, dim, o = {}) {
  const { cols, rows, tile } = dim, types = o.types || { water: 4, shallow: 5, pond: 7 }, P = PAL[o.look === "murk" ? "murk" : "clear"], seed = o.seed || 1;
  const bin = new Float32Array(cols * rows), dep = new Float32Array(cols * rows); let n = 0, c0 = cols, c1 = -1, r0 = rows, r1 = -1;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const t = tiles[r * cols + c]; if (t !== types.water && t !== types.shallow && t !== types.pond) continue; bin[r * cols + c] = 1; dep[r * cols + c] = t === types.water ? 1 : t === types.pond ? 0.85 : 0.26; n++; c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
  if (!n) return null;
  const F = box3(bin, cols, rows); let D = dep; for (let i = 0; i < 4; i++) D = box3(D, cols, rows);
  const W = cols * tile, H = rows * tile, lw = Math.round(W / S), lh = Math.round(H / S), sc = S / tile;
  // only the neighbourhood of the water is computed (the rest of the map is skipped)
  const bx0 = Math.max(0, Math.floor((c0 - 1.6) * tile / S)), bx1 = Math.min(lw - 1, Math.ceil((c1 + 2.6) * tile / S)), by0 = Math.max(0, Math.floor((r0 - 1.6) * tile / S)), by1 = Math.min(lh - 1, Math.ceil((r1 + 2.6) * tile / S));
  const M = new Float32Array(lw * lh), bed = createCanvas(lw, lh), bedX = bed.getContext("2d"), bedIm = bedX.createImageData(lw, lh), lip = createCanvas(lw, lh), lipX = lip.getContext("2d"), lipIm = lipX.createImageData(lw, lh), edge = createCanvas(lw, lh), edgeX = edge.getContext("2d"), edgeIm = edgeX.createImageData(lw, lh);
  const tintIm = bedX.createImageData(lw, lh), tintC = createCanvas(lw, lh), D8 = new Float32Array(lw * lh);
  for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
    const wx = x * S, wy = y * S, u = wx / tile - 0.5, v = wy / tile - 0.5, wu = (fbm(wx / 70, wy / 70, seed + 3, 3) - 0.5) * 0.5, wv = (fbm(wx / 70, wy / 70, seed + 9, 3) - 0.5) * 0.5;
    const f = bil(F, cols, rows, u + wu, v + wv); if (f < 0.2) continue;
    const m = smoothstep(0.45, 0.55, f), k = y * lw + x, k4 = k * 4; M[k] = m;
    // bank lip (a wider copy of the shape, minus the water) in wet sand / pebble colour
    const m2 = smoothstep(0.24, 0.4, f), ring = m2 * (1 - m);
    if (ring > 0.01) { const nn = fbm(wx / 14, wy / 14, seed + 21, 3), t = 0.82 + nn * 0.36; lipIm.data[k4] = P.lip[0] * t; lipIm.data[k4 + 1] = P.lip[1] * t; lipIm.data[k4 + 2] = P.lip[2] * t * 0.97; lipIm.data[k4 + 3] = Math.round(255 * ring); }
    if (m < 0.01) continue;
    const d = clamp(bil(D, cols, rows, u, v) * 1.3 - 0.06), nb = fbm(wx / 38, wy / 38, seed + 5, 4), nb2 = fbm(wx / 11, wy / 11, seed + 6, 2); D8[k] = d;
    const col = d < 0.5 ? mix3(P.shallowBed, P.midBed, d / 0.5) : mix3(P.midBed, P.deepBed, (d - 0.5) / 0.5), tv = 0.84 + nb * 0.3 + (nb2 - 0.5) * 0.14;
    bedIm.data[k4] = col[0] * tv; bedIm.data[k4 + 1] = col[1] * tv; bedIm.data[k4 + 2] = col[2] * tv; bedIm.data[k4 + 3] = Math.round(255 * m);
    const tc = mix3(P.tintShallow, P.tintDeep, d), ta = lerp(P.aShallow, P.aDeep, Math.pow(d, 0.8)); tintIm.data[k4] = tc[0]; tintIm.data[k4 + 1] = tc[1]; tintIm.data[k4 + 2] = tc[2]; tintIm.data[k4 + 3] = Math.round(255 * ta * m);
    // bright rim: a thin band just inside the shore
    const e = smoothstep(0.5, 0.56, f) * (1 - smoothstep(0.6, 0.7, f)); edgeIm.data[k4] = P.rim[0]; edgeIm.data[k4 + 1] = P.rim[1]; edgeIm.data[k4 + 2] = P.rim[2]; edgeIm.data[k4 + 3] = Math.round(255 * e * (0.55 + 0.45 * nb2));
  }
  bedX.putImageData(bedIm, 0, 0); lipX.putImageData(lipIm, 0, 0); edgeX.putImageData(edgeIm, 0, 0); tintC.getContext("2d").putImageData(tintIm, 0, 0);
  const rnd = mulberry32(seed * 7919 + 13), area = n * tile * tile / (S * S), inWater = (x, y, min = 0.95) => { x |= 0; y |= 0; return x > 0 && y > 0 && x < lw && y < lh && M[y * lw + x] > min; };
  // --- 1. the bed: pebbles and stones (drawn only where the bed exists), a few darker hollows
  bedX.globalCompositeOperation = "source-atop";
  for (let i = 0, N = Math.round(area / 60); i < N; i++) { const x = bx0 + rnd() * (bx1 - bx0), y = by0 + rnd() * (by1 - by0); if (!inWater(x, y)) continue; const d = D8[(y | 0) * lw + (x | 0)]; bedX.fillStyle = `rgba(${d < 0.5 ? "190,190,160" : "70,104,106"},${0.28 + rnd() * 0.25})`; bedX.beginPath(); bedX.arc(x, y, 0.7 + rnd() * 1.5, 0, TAU); bedX.fill(); }
  for (let i = 0, N = Math.round(area / 420); i < N; i++) {
    const x = bx0 + rnd() * (bx1 - bx0), y = by0 + rnd() * (by1 - by0); if (!inWater(x, y)) continue; const d = D8[(y | 0) * lw + (x | 0)], rx = 3.5 + rnd() * 7 * (0.7 + (1 - d) * 0.6), ry = rx * (0.55 + rnd() * 0.2), rot = (rnd() - 0.5) * 0.8, dk = 0.78 + rnd() * 0.3;
    bedX.save(); bedX.translate(x, y); bedX.rotate(rot);
    bedX.fillStyle = `rgba(22,44,52,0.7)`; bedX.beginPath(); bedX.ellipse(0.8, 1.2, rx + 0.8, ry + 0.8, 0, 0, TAU); bedX.fill();                         // contact shadow / outline
    bedX.fillStyle = `rgb(${P.stone[0] * dk | 0},${P.stone[1] * dk | 0},${P.stone[2] * dk | 0})`; bedX.beginPath(); bedX.ellipse(0, 0, rx, ry, 0, 0, TAU); bedX.fill();
    bedX.fillStyle = "rgba(220,240,236,0.34)"; bedX.beginPath(); bedX.ellipse(-rx * 0.18, -ry * 0.28, rx * 0.62, ry * 0.5, 0, 0, TAU); bedX.fill();
    bedX.restore();
  }
  bedX.globalCompositeOperation = "source-over";
  // --- 2. the volume: translucent jade over the bed
  bedX.globalCompositeOperation = "source-atop"; bedX.drawImage(tintC, 0, 0);
  // far-bank wall: the dark face of the bank seen through the water, only where land lies north of the water
  const wallH = 9, wallIm = bedX.createImageData(lw, lh);
  for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
    const k = y * lw + x, m = M[k]; if (m < 0.05) continue; let a = 0;
    for (let j = 1; j <= wallH; j++) { const up = y - j >= 0 ? (M[(y - j) * lw + x] > 0.5 ? 1 : 0) : 1; a = Math.max(a, (1 - up) * (1 - (j - 1) / wallH)); if (a >= 0.99) break; }
    if (a <= 0.02) continue; const slat = 0.75 + 0.25 * fbm(x / 3, y / 40, seed + 31, 2), k4 = k * 4; wallIm.data[k4] = P.wall[0]; wallIm.data[k4 + 1] = P.wall[1]; wallIm.data[k4 + 2] = P.wall[2]; wallIm.data[k4 + 3] = Math.round(255 * 0.94 * a * slat * m);
  }
  const wallC = createCanvas(lw, lh); wallC.getContext("2d").putImageData(wallIm, 0, 0); bedX.drawImage(wallC, 0, 0); bedX.globalAlpha = 0.55; bedX.drawImage(edge, 0, 0); bedX.globalAlpha = 1; bedX.globalCompositeOperation = "source-over";   // + the bright rim line where the water meets the bank
  // --- bank lip: small stones along the water's edge
  for (let i = 0, N = Math.round(area / 260); i < N; i++) {
    const x = bx0 + rnd() * (bx1 - bx0), y = by0 + rnd() * (by1 - by0), k = (y | 0) * lw + (x | 0); if (M[k] > 0.02 || lipIm.data[k * 4 + 3] < 190) continue; const rx = 1.6 + rnd() * 3, dk = 0.7 + rnd() * 0.4;
    lipX.fillStyle = "rgba(40,48,44,0.55)"; lipX.beginPath(); lipX.ellipse(x + 0.5, y + 0.8, rx + 0.6, rx * 0.62 + 0.6, 0, 0, TAU); lipX.fill();
    lipX.fillStyle = `rgb(${150 * dk | 0},${148 * dk | 0},${132 * dk | 0})`; lipX.beginPath(); lipX.ellipse(x, y, rx, rx * 0.62, 0, 0, TAU); lipX.fill(); lipX.fillStyle = "rgba(255,255,240,0.3)"; lipX.beginPath(); lipX.ellipse(x - rx * 0.2, y - rx * 0.2, rx * 0.5, rx * 0.28, 0, 0, TAU); lipX.fill();
  }
  // --- seaweed clumps (swayed every frame)
  const weeds = []; for (let i = 0, N = Math.round(area / 3200); i < N; i++) { const x = bx0 + rnd() * (bx1 - bx0), y = by0 + rnd() * (by1 - by0); if (!inWater(x, y, 0.98)) continue; const d = D8[(y | 0) * lw + (x | 0)]; if (d < 0.3 || d > 0.95) continue; weeds.push({ x: x * S, y: y * S, h: 16 + rnd() * 22, n: 3 + ((rnd() * 3) | 0), ph: rnd() * TAU, sp: 0.8 + rnd() * 0.7 }); }
  return { S, base: bed, lip, tex: [causticTexture(160, 26, seed + 101), causticTexture(192, 40, seed + 202)], weeds, box: { x0: (c0 - 2) * tile, y0: (r0 - 2) * tile, x1: (c1 + 3) * tile, y1: (r1 + 3) * tile }, pal: P, buf: null, bw: 0, bh: 0 };
}

/** called at the start of drawWater: bank lip -> bed + volume (+ seaweed, caustics) -> rim line */
export function drawWaterLayers(c, world, time, view) {
  const wt = world.water; if (!wt) return; const b = wt.box; if (view.x1 < b.x0 || view.x0 > b.x1 || view.y1 < b.y0 || view.y0 > b.y1) return;
  const k = 1 / S, X0 = Math.max(view.x0, 0), Y0 = Math.max(view.y0, 0), X1 = Math.min(view.x1, world.width), Y1 = Math.min(view.y1, world.height); if (X1 - X0 <= 2 || Y1 - Y0 <= 2) return;
  const sx = Math.floor(X0 * k), sy = Math.floor(Y0 * k), bw = Math.ceil(X1 * k) - sx + 1, bh = Math.ceil(Y1 * k) - sy + 1, ox = sx * S, oy = sy * S, maxW = wt.base.width, maxH = wt.base.height;   // everything is aligned to the baked grid
  // 1. bank lip straight onto the map (cheap bilinear blits: the water is soft by design)
  const q = c.imageSmoothingQuality; c.imageSmoothingQuality = "low";
  c.drawImage(wt.lip, sx, sy, Math.min(bw, maxW - sx), Math.min(bh, maxH - sy), ox, oy, Math.min(bw, maxW - sx) * S, Math.min(bh, maxH - sy) * S);
  // 2. compose the water into a small buffer
  if (!wt.buf || wt.bw < bw || wt.bh < bh) { wt.bw = Math.max(wt.bw, bw + 8); wt.bh = Math.max(wt.bh, bh + 8); wt.buf = createCanvas(wt.bw, wt.bh); }
  const bc = wt.buf.getContext("2d"); bc.setTransform(1, 0, 0, 1, 0, 0); bc.globalCompositeOperation = "source-over"; bc.globalAlpha = 1; bc.clearRect(0, 0, wt.bw, wt.bh);
  const strip = 10;
  for (let y = 0; y < bh; y += strip) {                                  // the bed + volume refract: each strip slides a little, differently
    const h = Math.min(strip, bh - y), off = Math.sin(time * 1.15 + (sy + y) * 0.07) * 1.1 + Math.sin(time * 0.7 + (sy + y) * 0.021) * 0.8; let s0 = sx + off, dx = 0, w = bw;
    if (s0 < 0) { dx = -s0; w -= dx; s0 = 0; } if (s0 + w > maxW) w = maxW - s0; const sy0 = sy + y; if (w <= 0 || sy0 + h > maxH) continue;
    bc.drawImage(wt.base, s0, sy0, w, h, dx, y, w, h);
  }
  bc.globalCompositeOperation = "source-atop";
  // seaweed: dark blades that sway with a slow current
  for (const w of wt.weeds) {
    if (w.x < ox - 30 || w.x > ox + bw * S + 30 || w.y < oy - 10 || w.y > oy + bh * S + 60) continue; const x = (w.x - ox) * k, y = (w.y - oy) * k;
    for (let i = 0; i < w.n; i++) { const lean = (i - (w.n - 1) / 2) * 2.4, sway = Math.sin(time * w.sp + w.ph + i * 0.9) * 2.6, hh = w.h * k * (0.7 + 0.3 * Math.sin(i * 2.1 + w.ph));
      bc.strokeStyle = `rgba(${wt.pal.weed[0]},${wt.pal.weed[1]},${wt.pal.weed[2]},0.85)`; bc.lineWidth = 1.7; bc.lineCap = "round"; bc.beginPath(); bc.moveTo(x + lean * 0.4, y); bc.quadraticCurveTo(x + lean + sway * 0.4, y - hh * 0.55, x + lean * 1.6 + sway, y - hh); bc.stroke();
      bc.strokeStyle = "rgba(150,226,170,0.45)"; bc.lineWidth = 0.8; bc.stroke(); }
  }
  // surface: two webs of light drifting against each other (anchored to the world, so they do not slide when the camera moves)
  const web = (i, scale, vxs, vys, alpha) => { const pat = (wt.pats ||= [])[i] || (wt.pats[i] = bc.createPattern(wt.tex[i], "repeat")); if (!pat) return; bc.save(); const tx = -sx * scale + time * vxs, ty = -sy * scale + time * vys; bc.translate(tx, ty); bc.scale(scale, scale); bc.globalAlpha = alpha; bc.fillStyle = pat; bc.fillRect(-tx / scale, -ty / scale, bw / scale + 2, bh / scale + 2); bc.restore(); };
  web(0, 0.8, 3.2, 1.6, 0.3); web(1, 0.55, -2.4, 3.4, 0.2);
  bc.globalAlpha = 1; bc.globalCompositeOperation = "source-over";
  c.drawImage(wt.buf, 0, 0, bw, bh, ox, oy, bw * S, bh * S); c.imageSmoothingQuality = q;
}
