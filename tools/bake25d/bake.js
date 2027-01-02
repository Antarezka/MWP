// Offline 3D -> 2D asset baker for the 2.5D environment (branch artstyle-hybrid-25d-environment).  No dependencies: a small triangle rasterizer + PNG writer.
//   node tools/bake25d/bake.js [outDir]      (default: android/app/src/main/assets/game/game-art/world/h25)
// Projection = the game's own camera: ground x,y map 1:1 to the screen and height lifts a point straight up (screen_y = z - S*y), so baked sprites sit on the map exactly.
// Each model -> <name>.png (lit sprite, anchor at its origin) + <name>_s.png (its soft ground shadow), and one manifest.json.
const fs = require("fs"), path = require("path"), zlib = require("zlib");

const S = 0.82, PPU = 2, SS = 2, K = PPU * SS;   // height foreshortening, output pixels per world unit, supersampling
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const SUN = norm([-0.72, 0.9, 0.42]), SUNCOL = [1.16, 1.05, 0.80], AMB = [0.54, 0.62, 0.74], VIEW = norm([0, 1, S]);
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const rng = (seed) => { let t = seed >>> 0; return () => { t = (t + 0x6d2b79f5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
const h3 = (x, y, z) => { let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1442695041)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ------------------------------------------------------------------ mesh
class Mesh {
  constructor(seed) { this.t = []; this.r = rng(seed); }
  /** p = 3 points, c = 3 colours, n = fixed normal (foliage) or null (use the face), j = grain cell size in units (0 = none) */
  tri(p, c, n, j = 3) { this.t.push({ p, c, n, j }); }
  quad(a, b, c, d, col, n, j) { const C = Array.isArray(col[0]) ? col : [col, col, col, col]; this.tri([a, b, c], [C[0], C[1], C[2]], n, j); this.tri([a, c, d], [C[0], C[2], C[3]], n, j); }
  box(cx, cy, cz, sx, sy, sz, col, rot = 0, j = 3) {
    const co = Math.cos(rot), si = Math.sin(rot), P = (x, y, z) => [cx + x * co - z * si, cy + y, cz + x * si + z * co], x = sx / 2, y = sy / 2, z = sz / 2;
    const v = [P(-x, -y, -z), P(x, -y, -z), P(x, y, -z), P(-x, y, -z), P(-x, -y, z), P(x, -y, z), P(x, y, z), P(-x, y, z)];
    for (const f of [[4, 5, 6, 7], [1, 0, 3, 2], [0, 4, 7, 3], [5, 1, 2, 6], [7, 6, 2, 3], [0, 1, 5, 4]]) this.quad(v[f[0]], v[f[1]], v[f[2]], v[f[3]], col, null, j);
  }
  /** a tapered limb from a to b */
  limb(a, b, ra, rb, col, sides = 6) {
    const d = norm(sub(b, a)), u = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), w = cross(d, u);
    const ring = (c, r, i) => { const a2 = (i / sides) * Math.PI * 2; return add(c, add(mul(u, Math.cos(a2) * r), mul(w, Math.sin(a2) * r))); };
    for (let i = 0; i < sides; i++) {
      const q = [ring(a, ra, i), ring(a, ra, i + 1), ring(b, rb, i + 1), ring(b, rb, i)]; let n = norm(cross(sub(q[1], q[0]), sub(q[3], q[0]))); const out = sub(mul(add(q[0], q[2]), 0.5), mul(add(a, b), 0.5)); if (dot(n, out) < 0) n = mul(n, -1);
      this.quad(q[0], q[1], q[2], q[3], mix(col, mul(col, 0.8), h3(i, sides, 3)), n, 3);
    }
  }
  /** one grass blade: two tapering pieces, dark at the foot and light at the tip */
  blade(x, z, h, lx, lz, w, base, tip) {
    const p0 = [x, 0, z], p1 = [x + lx * 0.3, h * 0.62, z + lz * 0.3], p2 = [x + lx, h, z + lz], mid = mix(base, tip, 0.55), n = norm([lx / (h + 1) * 0.6 - 0.15, 0.85, 0.5]);
    const L = (p, k) => [p[0] - w * k, p[1], p[2]], R = (p, k) => [p[0] + w * k, p[1], p[2]];
    this.tri([L(p0, 1), R(p0, 1), R(p1, 0.7)], [base, base, mid], n, 0); this.tri([L(p0, 1), R(p1, 0.7), L(p1, 0.7)], [base, mid, mid], n, 0); this.tri([L(p1, 0.7), R(p1, 0.7), p2], [mid, mid, tip], n, 0);
  }
  /** many small cubes on an ellipsoid: a clump of leaves */
  clump(c, rx, ry, rz, size, count, pal) {
    for (let i = 0; i < count; i++) {
      const u = this.r() * 2 - 1, a = this.r() * Math.PI * 2, s = Math.sqrt(1 - u * u), k = 0.72 + this.r() * 0.36, p = [c[0] + Math.cos(a) * s * rx * k, c[1] + u * ry * k, c[2] + Math.sin(a) * s * rz * k];
      const t = Math.max(0, Math.min(1, 0.5 + u * 0.55 + (this.r() - 0.5) * 0.5)), col = t < 0.5 ? mix(pal[0], pal[1], t * 2) : mix(pal[1], pal[2], t * 2 - 1), sz = size * (0.7 + this.r() * 0.6);
      this.box(p[0], p[1], p[2], sz, sz * 0.8, sz, col, this.r() * 1.5, 0);
    }
  }
  /** a faceted boulder with moss on the faces that look up */
  rock(cx, cz, rx, ry, rz, col, moss, mossAmt = 0.6, lift = 0.35) {
    const F = (1 + Math.sqrt(5)) / 2; let V = [[-1, F, 0], [1, F, 0], [-1, -F, 0], [1, -F, 0], [0, -1, F], [0, 1, F], [0, -1, -F], [0, 1, -F], [F, 0, -1], [F, 0, 1], [-F, 0, -1], [-F, 0, 1]].map(norm);
    let T = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const mids = new Map(), M = (a, b) => { const k = a < b ? a * 4096 + b : b * 4096 + a; if (!mids.has(k)) { mids.set(k, V.length); V.push(norm(add(V[a], V[b]))); } return mids.get(k); }, T2 = [];
    for (const [a, b, c] of T) { const ab = M(a, b), bc = M(b, c), ca = M(c, a); T2.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    const P = V.map((v) => { const k = 0.78 + this.r() * 0.38; return [cx + v[0] * rx * k, Math.max(0, ry * lift + v[1] * ry * k), cz + v[2] * rz * k]; });
    for (const [a, b, c] of T2) {
      let n = norm(cross(sub(P[b], P[a]), sub(P[c], P[a]))); const mid = mul(add(add(P[a], P[b]), P[c]), 1 / 3); if (dot(n, sub(mid, [cx, ry * lift, cz])) < 0) n = mul(n, -1);
      const mossy = moss && n[1] > 0.45 && this.r() < mossAmt + (n[1] - 0.6); const base = mossy ? mix(moss, mul(moss, 1.3), this.r()) : mix(col, mul(col, 0.82), this.r());
      this.tri([P[a], P[b], P[c]], [base, base, base], n, 2.5);
    }
  }
}

// ------------------------------------------------------------------ rasterizer
function raster(W, H, tris, fn) {
  for (const t of tris) {
    const [a, b, c] = t.s, d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-6) continue;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0]))), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5, w1 = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / d, w2 = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / d, w0 = 1 - w1 - w2;
      if (w0 >= -1e-4 && w1 >= -1e-4 && w2 >= -1e-4) fn(y * W + x, w0, w1, w2, t);
    }
  }
}
const bounds = (pts) => pts.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
function down(rgba, W, H) {   // SS x SS box filter, colour weighted by coverage
  const w = W / SS, h = H / SS, out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0; for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) { const k = ((y * SS + j) * W + x * SS + i) * 4, al = rgba[k + 3]; r += rgba[k] * al; g += rgba[k + 1] * al; b += rgba[k + 2] * al; a += al; }
    const o = (y * w + x) * 4; if (a) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; out[o + 3] = a / (SS * SS); }
  }
  return { w, h, data: out };
}
function render(mesh) {
  const proj = (p) => [p[0] * K, (p[2] - S * p[1]) * K];
  const vis = [];
  for (const t of mesh.t) {
    let n = t.n; if (!n) { n = norm(cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0]))); }
    if (!t.n && dot(n, VIEW) <= 0) continue;
    vis.push({ ...t, n, s: t.p.map(proj) });
  }
  // box faces are wound so that the raw cross product may point inwards: fix by testing against the triangle's own box later -> simply light |n| on the visible side
  const all = mesh.t.flatMap((t) => t.p.map(proj)), b = bounds(all), half = Math.ceil(Math.max(-b[0], b[2]) / (2 * SS)) * 2 * SS + 2 * SS, top = Math.floor(b[1] / (2 * SS)) * 2 * SS - 2 * SS, bot = Math.ceil(b[3] / (2 * SS)) * 2 * SS + 2 * SS;
  const W = half * 2, H = bot - top, rgba = new Uint8ClampedArray(W * H * 4), zb = new Float32Array(W * H).fill(-1e9);
  for (const t of vis) t.s = t.s.map((p) => [p[0] + half, p[1] - top]);
  raster(W, H, vis, (i, w0, w1, w2, t) => {
    const [a, b2, c] = t.p, x = a[0] * w0 + b2[0] * w1 + c[0] * w2, y = a[1] * w0 + b2[1] * w1 + c[1] * w2, z = a[2] * w0 + b2[2] * w1 + c[2] * w2, depth = y + S * z; if (depth <= zb[i]) return; zb[i] = depth;
    const nd = Math.max(0, dot(t.n, SUN)), ao = 0.74 + 0.26 * Math.min(1, y / 14), g = t.j ? 1 + (h3(Math.floor(x / t.j), Math.floor(y / t.j), Math.floor(z / t.j)) - 0.5) * 0.2 : 1;
    for (let k = 0; k < 3; k++) rgba[i * 4 + k] = (t.c[0][k] * w0 + t.c[1][k] * w1 + t.c[2][k] * w2) * (AMB[k] + SUNCOL[k] * nd * 0.78) * ao * g;
    rgba[i * 4 + 3] = 255;
  });
  const body = down(rgba, W, H);
  // shadow: every triangle slid down the sun ray onto the ground
  const sp = (p) => { const t = p[1] / SUN[1]; return [(p[0] - SUN[0] * t) * K, (p[2] - SUN[2] * t) * K]; };
  const sh = mesh.t.map((t) => ({ s: t.p.map(sp) })), sb = bounds(sh.flatMap((t) => t.s)), PAD = 6 * SS, sx = Math.floor(sb[0] / (2 * SS)) * 2 * SS - PAD * 2, sy = Math.floor(sb[1] / (2 * SS)) * 2 * SS - PAD * 2;
  const SW = Math.ceil((sb[2] - sx + PAD * 2) / (2 * SS)) * 2 * SS, SH = Math.ceil((sb[3] - sy + PAD * 2) / (2 * SS)) * 2 * SS, mask = new Uint8Array(SW * SH);
  for (const t of sh) t.s = t.s.map((p) => [p[0] - sx, p[1] - sy]);
  raster(SW, SH, sh, (i) => { mask[i] = 255; });
  let w = SW / SS, h = SH / SS, m = new Float32Array(w * h);
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) m[((y / SS) | 0) * w + ((x / SS) | 0)] += mask[y * SW + x] / (SS * SS);
  for (let pass = 0; pass < 2; pass++) for (const [dx, dy] of [[1, 0], [0, 1]]) { const o = new Float32Array(w * h), R = 3; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -R; k <= R; k++) { const X = x + dx * k, Y = y + dy * k; if (X >= 0 && Y >= 0 && X < w && Y < h) s += m[Y * w + X]; } o[y * w + x] = s / (2 * R + 1); } m = o; }
  const shadow = Buffer.alloc(w * h * 4); for (let i = 0; i < w * h; i++) { shadow[i * 4] = 10; shadow[i * 4 + 1] = 30; shadow[i * 4 + 2] = 44; shadow[i * 4 + 3] = m[i] * 0.42; }
  return {
    body, shadow: { w, h, data: shadow },
    info: { w: body.w / PPU, h: body.h / PPU, foot: (body.h * SS + top) / K, sx: sx / K, sy: sy / K, sw: w / PPU, sh: h / PPU },   // foot = units of picture below the origin; sx, sy = shadow corner from the origin
  };
}

// ------------------------------------------------------------------ PNG
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png({ w, h, data }) {
  const chunk = (type, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const body = Buffer.concat([Buffer.from(type), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(body)); return Buffer.concat([len, body, c]); };
  const hdr = Buffer.alloc(13); hdr.writeUInt32BE(w, 0); hdr.writeUInt32BE(h, 4); hdr[8] = 8; hdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) data.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", hdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

module.exports = { Mesh, render, png, hex, mix, mul, rng };
if (require.main === module) {
  const out = process.argv[2] || path.join(__dirname, "../../android/app/src/main/assets/game/game-art/world/h25"); fs.mkdirSync(out, { recursive: true });
  const models = require("./models.js"), manifest = {}; let bytes = 0;
  for (const [name, build, seed] of models) {
    const m = new Mesh(seed); build(m); const r = render(m), a = png(r.body), b = png(r.shadow);
    fs.writeFileSync(path.join(out, name + ".png"), a); fs.writeFileSync(path.join(out, name + "_s.png"), b); bytes += a.length + b.length;
    manifest[name] = Object.fromEntries(Object.entries(r.info).map(([k, v]) => [k, +v.toFixed(2)]));
  }
  fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest));
  console.log(models.length, "models,", (bytes / 1024).toFixed(0), "KB ->", out);
}
