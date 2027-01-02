// The environment family (owner 2 Jan 2027, art target = the attached video): voxel-leaf canopies, mossy faceted rocks, dense blade grass, flower patches, wooden props.
// Units are the game's world pixels (hero = 118 tall).  One palette for everything so the pieces belong together.
const { hex, mix, mul } = require("./bake.js");
const P = {
  grass: [hex("#2c5e1c"), hex("#a6d63e")], lush: [hex("#24521f"), hex("#7fc636")], dry: [hex("#6d5a1e"), hex("#e0c65a")], reed: [hex("#33601f"), hex("#b9d253")],
  leaf: [hex("#1f4f22"), hex("#3f8a2c"), hex("#93c83c")], lime: [hex("#3c6a1c"), hex("#79ac2a"), hex("#c9dd48")], autumn: [hex("#8a3512"), hex("#cc6a1c"), hex("#f0b23a")], pine: [hex("#123a2c"), hex("#1f5c3c"), hex("#4f9050")],
  rock: hex("#93968e"), moss: hex("#5c8a28"), bark: hex("#6a4426"), wood: hex("#9a6532"), dark: hex("#4e3020"), soil: hex("#6b4a30"),
};
const TAU = Math.PI * 2;

const tuft = (pal, n, rad, h, w = 1.5) => (m) => {
  for (let i = 0; i < n; i++) { const a = m.r() * TAU, d = Math.sqrt(m.r()) * rad, x = Math.cos(a) * d, z = Math.sin(a) * d * 0.7, hh = h * (0.55 + m.r() * 0.6), lean = hh * (0.18 + m.r() * 0.4);
    m.blade(x, z, hh, Math.cos(a) * lean + (m.r() - 0.5) * 3, Math.sin(a) * lean * 0.6, w * (0.8 + m.r() * 0.6), mix(pal[0], pal[1], m.r() * 0.15), mix(pal[0], pal[1], 0.7 + m.r() * 0.35)); }
};
const flowers = (col, n = 7, rad = 16, h = 17) => (m) => {
  tuft(P.grass, 22, rad, 11, 1.3)(m);
  for (let i = 0; i < n; i++) { const a = m.r() * TAU, d = Math.sqrt(m.r()) * rad, x = Math.cos(a) * d, z = Math.sin(a) * d * 0.7, y = h * (0.6 + m.r() * 0.6);
    m.blade(x, z, y, (m.r() - 0.5) * 4, 0, 0.8, P.grass[0], P.grass[1]);
    for (const [dx, dz] of [[2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]]) m.box(x + dx, y, z + dz, 2.8, 1.6, 2.8, mix(col, [255, 255, 255], m.r() * 0.2), 0, 0);
    m.box(x, y + 0.9, z, 2.2, 2, 2.2, hex("#ffd84a"), 0, 0); }
};
const fern = (m) => {
  for (let f = 0; f < 9; f++) { const a = (f / 9) * TAU + m.r() * 0.4, L = 24 + m.r() * 12; let prev = [0, 2, 0];
    for (let k = 1; k <= 7; k++) { const t = k / 7, p = [Math.cos(a) * L * t, 4 + Math.sin(t * 2.5) * 17, Math.sin(a) * L * t * 0.7];
      m.limb(prev, p, 1.1, 0.8, P.grass[0], 4);
      const w = (1 - t * 0.75) * 7, side = [-Math.sin(a) * w, 0, Math.cos(a) * w * 0.8], col = mix(P.lush[0], P.lush[1], 0.35 + t * 0.6);
      for (const s of [1, -1]) m.tri([prev, p, [p[0] + side[0] * s, p[1] - 1.5, p[2] + side[2] * s]], [col, col, mix(col, [220, 240, 120], 0.25)], [0, 0.9, 0.44], 0);
      prev = p; } }
};
const bush = (pal, r, h, berries) => (m) => {
  m.clump([0, h * 0.5, 0], r, h * 0.52, r * 0.75, 6, Math.round(r * r * 0.34), pal);
  for (let i = 0; i < 4; i++) { const a = m.r() * TAU; m.clump([Math.cos(a) * r * 0.6, h * (0.3 + m.r() * 0.35), Math.sin(a) * r * 0.4], r * 0.5, h * 0.32, r * 0.42, 5, Math.round(r * r * 0.09), pal); }
  if (berries) for (let i = 0; i < 26; i++) { const u = m.r() * 0.9, a = m.r() * TAU, s = Math.sqrt(1 - u * u); m.box(Math.cos(a) * s * r * 1.05, h * 0.5 + u * h * 0.54, Math.abs(Math.sin(a)) * s * r * 0.8, 3.6, 3.6, 3.6, berries, 0, 0); }
  tuft(P.grass, 30, r * 1.05, 12, 1.4)(m);
};
const broadleaf = (pal, H, R) => (m) => {
  const lean = (m.r() - 0.5) * 16, top = [lean, H * 0.56, 0];
  m.limb([0, 0, 0], [lean * 0.4, H * 0.3, 0], H * 0.06, H * 0.045, P.bark, 7); m.limb([lean * 0.4, H * 0.3, 0], top, H * 0.045, H * 0.032, P.bark, 7);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + m.r(); m.limb([Math.cos(a) * H * 0.03, 10, Math.sin(a) * H * 0.02], [Math.cos(a) * H * 0.13, 0, Math.sin(a) * H * 0.09], H * 0.026, H * 0.008, P.bark, 5); }
  const clumps = [[0, H * 0.82, 0, 0.62], [-0.58, H * 0.68, 0.08, 0.46], [0.6, H * 0.7, 0.05, 0.47], [-0.22, H * 0.62, 0.34, 0.38], [0.3, H * 0.6, 0.32, 0.36], [0.05, H * 0.72, -0.4, 0.44], [0.25, H * 0.94, 0, 0.36], [-0.3, H * 0.9, 0.05, 0.38]];
  for (const [cx, cy, cz, k] of clumps) { const c = [lean + cx * R, cy + (m.r() - 0.5) * 8, cz * R], rr = R * k; m.limb(top, [c[0], c[1] - rr * 0.3, c[2]], H * 0.018, H * 0.006, P.bark, 4); m.clump(c, rr, rr * 0.72, rr * 0.8, 7.5, Math.round(rr * rr * 0.2), pal); }
  tuft(P.grass, 40, R * 0.34, 14, 1.5)(m);
};
const pine = (H, R) => (m) => {
  m.limb([0, 0, 0], [0, H * 0.8, 0], H * 0.042, H * 0.012, P.bark, 7);
  const tiers = 8; for (let i = 0; i < tiers; i++) { const t = i / (tiers - 1), y = H * (0.22 + t * 0.7), r = R * (1 - t * 0.82);
    for (let k = 0; k < Math.round(r * 2.4); k++) { const a = m.r() * TAU, d = Math.sqrt(0.25 + m.r() * 0.75), sz = 6 + m.r() * 3.5; m.box(Math.cos(a) * r * d, y - d * H * 0.07 + m.r() * 7, Math.sin(a) * r * d * 0.8, sz, sz * 0.6, sz, mix(P.pine[0], P.pine[2], Math.max(0, Math.min(1, (1 - d) * 0.3 + d * 0.5 + (m.r() - 0.5) * 0.6))), a, 0); } }
  m.clump([0, H * 0.94, 0], R * 0.14, H * 0.07, R * 0.14, 5, 40, P.pine);
};
const boulder = (rx, ry, rz, moss = 0.55, grass = true) => (m) => {
  m.rock(0, 0, rx, ry, rz, P.rock, P.moss, moss);
  if (rx > 30) { m.rock(rx * 0.85, rz * 0.45, rx * 0.4, ry * 0.45, rz * 0.45, P.rock, P.moss, moss); m.rock(-rx * 0.8, rz * 0.55, rx * 0.28, ry * 0.3, rz * 0.32, P.rock, P.moss, moss); }
  if (grass) tuft(P.grass, Math.round(rx * 1.1), rx * 1.2, Math.max(9, ry * 0.4), 1.4)(m);
};
const slab = (m) => { for (const [x, y, z, w, h, d] of [[0, 8, 0, 92, 16, 58], [-10, 24, -6, 66, 15, 44], [16, 38, -10, 40, 13, 30]]) m.rock(x, z, w / 2, h * 0.75, d / 2, P.rock, P.moss, 0.6, y / (h * 0.75)); tuft(P.grass, 60, 52, 14, 1.4)(m); };
const pebbles = (n, rad) => (m) => { for (let i = 0; i < n; i++) { const a = m.r() * TAU, d = Math.sqrt(m.r()) * rad, s = 2.5 + m.r() * 4; m.rock(Math.cos(a) * d, Math.sin(a) * d * 0.7, s, s * 0.6, s * 0.8, mix(P.rock, hex("#b8a47e"), m.r()), null, 0, 0.3); } };
const litter = (cols) => (m) => { for (let i = 0; i < 26; i++) { const a = m.r() * TAU, d = Math.sqrt(m.r()) * 34, x = Math.cos(a) * d, z = Math.sin(a) * d * 0.7, r = m.r() * TAU, s = 3 + m.r() * 2.6, col = cols[i % cols.length], y = 0.4 + m.r() * 1.2;
  m.quad([x + Math.cos(r) * s, y, z + Math.sin(r) * s], [x - Math.sin(r) * s * 0.55, y, z + Math.cos(r) * s * 0.55], [x - Math.cos(r) * s, y, z - Math.sin(r) * s], [x + Math.sin(r) * s * 0.55, y, z - Math.cos(r) * s * 0.55], col, [(m.r() - 0.5) * 0.5, 0.9, 0.4], 0); } };
const log = (m) => { m.limb([-34, 10, -4], [34, 10, 6], 11, 9.5, P.bark, 9); m.limb([34, 10, 6], [35.5, 10, 6.2], 9.5, 0.5, hex("#c79a62"), 9); m.limb([-34, 10, -4], [-35.5, 10, -4.2], 11, 0.5, hex("#c79a62"), 9); m.limb([4, 16, 0], [16, 32, 2], 3.5, 1.5, P.bark, 5);
  m.clump([-14, 20, 0], 14, 4, 8, 3.5, 60, [P.moss, mix(P.moss, [180, 210, 80], 0.4), [170, 205, 70]]); tuft(P.grass, 40, 36, 13)(m); };
const stump = (m) => { m.limb([0, 0, 0], [0, 22, 0], 17, 13, P.bark, 10); m.limb([0, 22, 0], [0, 23, 0], 13, 0.5, hex("#d0a46a"), 10); for (let i = 0; i < 5; i++) { const a = i * 1.3; m.limb([Math.cos(a) * 9, 7, Math.sin(a) * 7], [Math.cos(a) * 25, 0, Math.sin(a) * 18], 5, 1.5, P.bark, 5); } tuft(P.grass, 34, 26, 12)(m); };
const fence = (m) => { for (const x of [-34, 0, 34]) { m.box(x, 19, 0, 7, 38, 7, P.wood); m.box(x, 40, 0, 9, 4, 9, P.dark); } for (const y of [15, 29]) m.box(0, y, 0, 80, 5, 3.5, mul(P.wood, 1.08)); tuft(P.grass, 50, 40, 13)(m); };
const post = (m) => { m.box(0, 22, 0, 10, 44, 10, P.wood); m.box(0, 46, 0, 13, 5, 13, P.dark); m.box(0, 30, 0, 12, 3, 12, P.dark); };
const sign = (m) => { for (const x of [-17, 17]) m.box(x, 20, 0, 6, 40, 6, P.dark); m.box(0, 32, 2, 48, 23, 4, P.wood); m.box(0, 45, 2, 54, 4, 7, P.dark); m.box(0, 32, 4.5, 14, 10, 1, hex("#e3c27a")); tuft(P.grass, 30, 24, 11)(m); };
const lantern = (m) => { m.box(0, 3, 0, 24, 6, 24, P.rock); m.box(0, 22, 0, 9, 34, 9, mul(P.rock, 0.9)); m.box(0, 43, 0, 18, 12, 18, hex("#ffd98a"), 0, 0); for (const [x, z] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) m.box(x, 43, z, 3, 14, 3, P.dark); m.box(0, 52, 0, 28, 6, 28, mul(P.rock, 0.8)); m.box(0, 58, 0, 12, 6, 12, P.rock); tuft(P.grass, 30, 20, 11)(m); };
/** deck of a footbridge running up-screen, 128 wide and `len` long, origin in the middle */
const bridge = (len) => (m) => { const n = Math.round(len / 17); for (let i = 0; i < n; i++) { const z = -len / 2 + (i + 0.5) * (len / n); m.box((m.r() - 0.5) * 3, 5, z, 122 + m.r() * 6, 6, len / n - 2.5, mix(P.wood, P.dark, m.r() * 0.35)); for (const x of [-52, 52]) m.box(x, 8.6, z, 3, 1.6, 3, P.dark, 0, 0); } for (const x of [-56, 56]) m.box(x, 1.5, 0, 12, 3, len + 6, P.dark); };
const rail = (len) => (m) => { for (let i = 0; i < 4; i++) { const z = -len / 2 + (i * len) / 3; m.box(0, 20, z, 9, 40, 9, P.dark); m.box(0, 41, z, 11, 4, 11, P.wood); } m.box(0, 34, 0, 5, 5, len, P.wood); m.box(0, 20, 0, 3, 3, len, mul(P.wood, 0.85)); };

module.exports = [
  ["grass_s1", tuft(P.grass, 30, 15, 12), 11], ["grass_s2", tuft(P.lush, 34, 17, 11), 12], ["grass_s3", tuft(P.grass, 22, 12, 10), 13],
  ["grass_m1", tuft(P.grass, 40, 17, 24, 1.8), 21], ["grass_m2", tuft(P.lush, 44, 19, 22, 1.8), 22], ["grass_m3", tuft(P.grass, 32, 14, 28, 1.7), 23],
  ["grass_t1", tuft(P.lush, 46, 18, 44, 2), 31], ["grass_t2", tuft(P.reed, 40, 15, 52, 1.9), 32], ["grass_d1", tuft(P.dry, 30, 14, 22, 1.4), 41], ["grass_d2", tuft(P.dry, 24, 12, 15, 1.3), 42],
  ["reed1", (m) => { tuft(P.reed, 34, 14, 54, 1.7)(m); for (let i = 0; i < 6; i++) { const x = (m.r() - 0.5) * 24, z = (m.r() - 0.5) * 14, h = 48 + m.r() * 20; m.blade(x, z, h, 0, 0, 0.8, P.reed[0], P.reed[1]); m.limb([x, h - 2, z], [x, h + 10, z], 2.6, 2.4, hex("#7a4a22"), 6); } }, 43],
  ["flower_w", flowers(hex("#f6f3ea")), 51], ["flower_y", flowers(hex("#ffcf2a"), 9), 52], ["flower_r", flowers(hex("#e8402a"), 6, 15, 24), 53], ["flower_b", flowers(hex("#6c6ff0"), 7, 14, 20), 54], ["flower_p", flowers(hex("#f285b6"), 8), 55],
  ["fern1", fern, 61], ["fern2", fern, 62],
  ["bush_g", bush(P.leaf, 30, 44), 71], ["bush_l", bush(P.lime, 36, 52), 72], ["bush_b", bush(P.leaf, 28, 40, hex("#d8342a")), 73], ["bush_o", bush(P.autumn, 27, 38), 74],
  ["tree_oak", broadleaf(P.leaf, 270, 112), 81], ["tree_oak2", broadleaf(P.leaf, 225, 90), 82], ["tree_lime", broadleaf(P.lime, 240, 96), 83], ["tree_fall", broadleaf(P.autumn, 230, 92), 84], ["tree_pine", pine(280, 76), 85], ["tree_pine2", pine(215, 60), 86],
  ["rock_s", boulder(15, 14, 13, 0.4), 91], ["rock_s2", boulder(12, 11, 11, 0.25), 92], ["rock_m", boulder(28, 28, 22), 93], ["rock_m2", boulder(24, 34, 20, 0.5), 94], ["rock_big", boulder(48, 48, 34), 95], ["rock_big2", boulder(40, 62, 30, 0.65), 96], ["slab", slab, 97],
  ["pebble1", pebbles(9, 20), 101], ["pebble2", pebbles(14, 30), 102], ["leaves_a", litter([hex("#c9862a"), hex("#a8551d"), hex("#d9b23c")]), 103], ["leaves_g", litter([hex("#6f9a2c"), hex("#9db33a"), hex("#527a24")]), 104],
  ["log", log, 111], ["stump", stump, 112], ["fence", fence, 113], ["post", post, 114], ["sign", sign, 115], ["lantern", lantern, 116], ["bridge", bridge(260), 117], ["rail", rail(260), 118],
];
