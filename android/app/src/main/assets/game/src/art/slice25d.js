// VERTICAL SLICE of the 2.5D hybrid environment (branch artstyle-hybrid-25d-environment, area "dev_25d").  Three separate systems, as the owner asked:
//  A. terrain PAINTING: materials blended into the ground picture (grass tones, dirt path, mud, sand, grain, pebbles) - part of the surface itself
//  B. foliage PLACEMENT: baked 3D->2D assets (tools/bake25d) planted by biome; tall ones are y-sorted props, low ones are stamped into the ground
//  C. ground DETAIL: pebbles, fallen leaves, flowers, placed by what is around them
// Everything is decided once from a seed; nothing is redistributed while the game runs.
import { createCanvas } from "./paint.js";
import { still } from "./fastdraw.js";
import { FlatWater } from "./flatwater.js";
import { LiveFog } from "./livefog.js";

export const SLICE_ID = "dev_25d";
const COLS = 26, ROWS = 40, TILE = 64, W = COLS * TILE, H = ROWS * TILE, PPU = 2;
const T = { GRASS: 0, DIRT: 1 };

export async function loadH25(art, img) {
  const dir = art + "world/h25/", manifest = await (await fetch(dir + "manifest.json")).json(), out = {};
  await Promise.all(Object.keys(manifest).map(async (n) => { const [a, b] = await Promise.all([img(`${dir}${n}.png`), img(`${dir}${n}_s.png`)]); if (a) out[n] = { ...manifest[n], img: a, shadow: b }; }));
  return out;
}

const mulberry = (seed) => { let t = seed >>> 0; return () => { t = (t + 0x6d2b79f5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
const hh = (a, b, s) => { let x = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(s, 1442695041)) | 0; x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, s) { const i = Math.floor(x), j = Math.floor(y); let fx = x - i, fy = y - j; fx *= fx * (3 - 2 * fx); fy *= fy * (3 - 2 * fy); const a = hh(i, j, s), b = hh(i + 1, j, s), c = hh(i, j + 1, s), d = hh(i + 1, j + 1, s); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; }
const fbm = (x, y, s) => noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 1) * 0.3 + noise(x * 4.3, y * 4.3, s + 2) * 0.15;
const ramp = (v, a, b) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the land's shape
const riverMid = (x) => 1240 + 70 * Math.sin(x * 0.0042 + 1.1) + 26 * Math.sin(x * 0.0117);
const bankTop = (x) => riverMid(x) - 84 - 18 * Math.sin(x * 0.0087 + 2), bankBot = (x) => riverMid(x) + 84 + 16 * Math.sin(x * 0.0063);
const BRIDGE = { x: 832, y: riverMid(832) };
const PATH = [[832, 2600], [800, 2230], [900, 1900], [850, 1620], [832, BRIDGE.y + 150], [832, BRIDGE.y - 150], [780, 900], [640, 640], [690, 330], [660, -40]];
function pathDist(x, y) { let best = 1e9; for (let i = 0; i + 1 < PATH.length; i++) { const [ax, ay] = PATH[i], [bx, by] = PATH[i + 1], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t)); } return best; }
const shoreDist = (x, y) => Math.max(bankTop(x) - y, y - bankBot(x));   // < 0 = in the river

// ---------------------------------------------------------------- A. terrain painting
function paintGround(rnd) {
  const Q = 4, lw = W / Q, lh = H / Q, low = createCanvas(lw, lh), lx = low.getContext("2d"), im = lx.createImageData(lw, lh), d = im.data, kind = new Uint8Array(lw * lh);   // kind: 0 grass 1 dirt 2 sand 3 water bed
  const C = { a: [98, 152, 40], b: [146, 190, 48], dark: [58, 114, 40], dry: [160, 150, 62], dirt: [146, 106, 62], dirt2: [120, 84, 50], mud: [92, 74, 46], sand: [208, 180, 116], bed: [30, 104, 150] };
  for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) {
    const x = i * Q, y = j * Q, k = (j * lw + i) * 4, n1 = fbm(x / 210, y / 210, 11), n2 = fbm(x / 130, y / 130, 23), n3 = fbm(x / 170, y / 170, 37), edge = (fbm(x / 34, y / 34, 51) - 0.5);
    let col = C.a.map((v, q) => v + (C.b[q] - v) * ramp(n1, 0.36, 0.66));
    const lerp = (to, t) => { if (t > 0) col = col.map((v, q) => v + (to[q] - v) * t); };
    lerp(C.dark, ramp(n2, 0.56, 0.68)); lerp(C.dry, ramp(n3, 0.63, 0.74) * 0.85);
    const bare = ramp(fbm(x / 95, y / 95, 61), 0.68, 0.76), path = 1 - ramp(pathDist(x, y) + edge * 62, 36, 60), sd = shoreDist(x, y) + edge * 26;
    lerp(C.dirt2, bare); lerp(edge > 0.04 ? C.dirt2 : C.dirt, path); let t = path > 0.5 || bare > 0.6 ? 1 : 0;
    lerp(C.sand, 1 - ramp(sd, 20, 34)); lerp(C.mud, (1 - ramp(sd, 2, 12)) * 0.75); if (sd < 24) t = 2; if (shoreDist(x, y) < -6) { col = C.bed; t = 3; }
    const sh = 0.93 + 0.14 * noise(x / 13, y / 13, 71);
    d[k] = col[0] * sh; d[k + 1] = col[1] * sh; d[k + 2] = col[2] * sh; d[k + 3] = 255; kind[j * lw + i] = t;
  }
  lx.putImageData(im, 0, 0);
  const g = createCanvas(W, H), x = g.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(low, 0, 0, W, H);
  const at = (px, py) => kind[Math.min(lh - 1, (py / Q) | 0) * lw + Math.min(lw - 1, (px / Q) | 0)];
  // grain: short grass strokes, path pebbles, sand specks - the fine texture that keeps a big surface from reading as flat colour
  const blades = ["rgba(176,214,74,.55)", "rgba(36,78,24,.45)", "rgba(132,188,56,.55)", "rgba(222,232,120,.4)"].map(() => new Path2D());
  for (let n = 0; n < 46000; n++) { const px = rnd() * W, py = rnd() * H; if (at(px, py) !== 0) continue; const p = blades[(rnd() * 4) | 0], h = 3 + rnd() * 5, lean = (rnd() - 0.5) * 3; p.moveTo(px - 1, py); p.lineTo(px + lean, py - h); p.lineTo(px + 1.2, py); p.closePath(); }
  ["rgba(176,214,74,.6)", "rgba(36,78,24,.5)", "rgba(132,188,56,.6)", "rgba(222,232,120,.45)"].forEach((c, i) => { x.fillStyle = c; x.fill(blades[i]); });
  for (let n = 0; n < 60000; n++) {
    const px = rnd() * W, py = rnd() * H, t = at(px, py); if (t !== 1 && t !== 2) continue;
    if (t === 2 || rnd() < 0.7) { x.fillStyle = rnd() < 0.5 ? "rgba(255,236,180,.5)" : "rgba(84,58,34,.45)"; x.fillRect(px | 0, py | 0, 2, 2); }
    else { const r = 2 + rnd() * 3.4; x.fillStyle = "rgba(60,40,26,.45)"; x.beginPath(); x.ellipse(px + 1, py + 1.5, r, r * 0.66, 0, 0, 6.3); x.fill(); x.fillStyle = ["#b39a72", "#96836a", "#c9ae80", "#8a8a80"][(rnd() * 4) | 0]; x.beginPath(); x.ellipse(px, py, r, r * 0.66, 0, 0, 6.3); x.fill(); }
  }
  return { ground: g, at };
}

// ---------------------------------------------------------------- B + C. planting
export function buildSliceWorld(h25, seed = 7) {
  const rnd = mulberry(seed * 7919 + 3), pick = (a) => a[(rnd() * a.length) | 0], { ground, at } = paintGround(mulberry(seed * 131 + 17));
  const blocked = new Uint8Array(COLS * ROWS), tiles = new Uint8Array(COLS * ROWS), props = [], stamps = []; let uid = 1;
  const block = (x, y, rx = 0, ry = 0) => { for (let r = Math.floor((y - ry) / TILE); r <= Math.floor((y + ry) / TILE); r++) for (let c = Math.floor((x - rx) / TILE); c <= Math.floor((x + rx) / TILE); c++) if (c >= 0 && r >= 0 && c < COLS && r < ROWS) blocked[r * COLS + c] = 1; };
  const shadowOf = (a, x, y, s) => { if (a.shadow) stamps.push({ img: a.shadow, x: x + a.sx * s, y: y + a.sy * s, w: a.sw * s, h: a.sh * s, z: -1 }); };
  /** stamped into the ground: always under the characters */
  const stamp = (name, x, y, s = 1, shadow = true) => { const a = h25[name]; if (!a) return; if (shadow) shadowOf(a, x, y, s); stamps.push({ img: a.img, x: x - (a.w * s) / 2, y: y - (a.h - a.foot) * s, w: a.w * s, h: a.h * s, z: y }); };
  /** a standing prop: y-sorted with the characters, its ground shadow baked into the terrain */
  const plant = (name, x, y, o = {}) => {
    const a = h25[name]; if (!a) return; const s = o.s || 1; shadowOf(a, x, y, s);
    props.push({ uid: uid++, name: (o.tree ? "tree_h25_" : "h25_") + name, sprite: a.img, x, y: y + a.foot * s, w: a.w * s, h: a.h * s, ph: rnd(), flip: false, shk: null, sway: o.sway || null, c: Math.floor(x / TILE), r: Math.floor(y / TILE), kind: "deco" });
    if (o.block) block(x, y - 4, o.block, o.block * 0.5);
  };
  const spots = [];   // big things keep their distance
  const free = (x, y, min) => spots.every((p) => Math.hypot(p.x - x, (p.y - y) * 1.3) > min + p.r);
  const claim = (x, y, r) => spots.push({ x, y, r });
  claim(850, 1900, 150);   // the entry clearing
  claim(BRIDGE.x, BRIDGE.y, 170);

  // trees: groups at the sides and the north, a few landmarks near the path
  const TREE_SWAY = { a: 0.006, n: 5, r: 0.8 };
  const groves = [[150, 2350, ["tree_oak", "tree_oak2"]], [1500, 2300, ["tree_lime", "tree_oak2"]], [200, 1760, ["tree_lime", "tree_oak"]], [1470, 1650, ["tree_fall", "tree_fall", "tree_oak2"]], [1420, 850, ["tree_pine", "tree_pine2"]],
    [190, 760, ["tree_pine", "tree_pine2", "tree_oak2"]], [1100, 360, ["tree_pine", "tree_pine2"]], [300, 180, ["tree_pine", "tree_oak"]], [1350, 120, ["tree_oak", "tree_pine"]], [480, 1980, ["tree_oak"]], [1150, 2080, ["tree_fall"]], [1130, 820, ["tree_oak2"]]];
  for (const [gx, gy, kinds] of groves) {
    const n = kinds.length === 1 ? 1 : 7;
    for (let i = 0, made = 0; i < 40 && made < n; i++) {
      const x = gx + (n === 1 ? 0 : (rnd() - 0.5) * 420), y = gy + (n === 1 ? 0 : (rnd() - 0.5) * 360);
      if (x < 40 || x > W - 40 || y < 90 || y > H - 20 || pathDist(x, y) < 110 || shoreDist(x, y) < 70 || !free(x, y, 48)) continue;
      const kind = pick(kinds); plant(kind, x, y, { s: pick([0.92, 1, 1.08]), tree: true, sway: TREE_SWAY, block: 20 }); claim(x, y, 52); made++;
      for (let k = 0; k < 3; k++) { const bx = x + (rnd() - 0.5) * 190, by = y + 14 + rnd() * 60; if (pathDist(bx, by) > 70 && shoreDist(bx, by) > 30) plant(pick(["bush_g", "bush_g", "bush_l", "fern1", "fern2", kind === "tree_fall" ? "bush_o" : "bush_b"]), bx, by, { sway: { a: 0.03, n: 3, r: 1 } }); }
      for (let k = 0; k < 4; k++) stamp(kind === "tree_fall" ? "leaves_a" : "leaves_g", x + (rnd() - 0.5) * 170, y + (rnd() - 0.3) * 80, 0.8 + rnd() * 0.4, false);
    }
  }
  // rocks: a stack in the north-east, clusters on the banks and beside the path
  for (const [x, y, n] of [[1300, 1030, "slab"], [1390, 1075, "rock_big2"], [1215, 1075, "rock_m"], [690, bankBot(690) + 34, "rock_big"], [600, bankTop(600) - 16, "rock_m2"], [1060, bankBot(1060) + 30, "rock_m"], [360, bankTop(360) - 20, "rock_big2"],
    [1540, bankBot(1540) + 26, "rock_m2"], [990, 1740, "rock_big"], [600, 2260, "rock_m"], [420, 880, "rock_big"], [990, 620, "rock_m2"]]) {
    plant(n, x, y, { block: n.startsWith("rock_m") ? 14 : 34 }); claim(x, y, 50);
    for (let k = 0; k < 4; k++) { const a = rnd() * 6.28, dx = Math.cos(a) * (46 + rnd() * 34), dy = Math.abs(Math.sin(a)) * (22 + rnd() * 26); if (shoreDist(x + dx, y + dy) > 8) stamp(pick(["rock_s", "rock_s2", "pebble1", "pebble2"]), x + dx, y + dy, 0.85 + rnd() * 0.3); }
  }
  // wooden things by the bridge and the path
  plant("sign", 728, bankBot(728) + 92, { block: 20 }); plant("lantern", 936, bankBot(936) + 44, { block: 12 }); plant("lantern", 728, bankTop(728) - 40, { block: 12 }); plant("log", 1050, 2000, { block: 28 }); plant("stump", 640, 1770, { block: 16 });
  for (let i = 0; i < 3; i++) plant("fence", 1000 + i * 86, 1620 + i * 6, { block: 34 });
  // stepping stones in the river (they make the rings)
  const stones = [];
  for (const [x, off] of [[420, -34], [452, 8], [496, 40], [1230, -8], [1262, 30]]) { const y = riverMid(x) + off; stones.push({ x, y: y + 2, r: 19 }); stamp("rock_s", x, y, 1.15, false); }
  // reeds and tall grass along the water
  for (let x = 20; x < W; x += 34) for (const [y, dir] of [[bankTop(x), -1], [bankBot(x), 1]]) {
    if (Math.abs(x - BRIDGE.x) < 110 || fbm(x / 90, y / 90, 83) < 0.5) continue; const px = x + (rnd() - 0.5) * 20, py = y + dir * (16 + rnd() * 18);
    plant(pick(["reed1", "grass_t2", "grass_m3", "grass_t1"]), px, py, { s: pick([0.9, 1]), sway: { a: 0.07, n: 3, r: 1 } });
  }
  // meadow: clumps planted by patch density, denser where the ground is dark and lush, none on the path
  for (let gy = 10; gy < H; gy += 30) for (let gx = 10; gx < W; gx += 30) {
    const x = gx + (rnd() - 0.5) * 26, y = gy + (rnd() - 0.5) * 26; if (x < 6 || x > W - 6) continue;
    const pd = pathDist(x, y), sd = shoreDist(x, y); if (pd < 46 || sd < 22 || Math.abs(x - BRIDGE.x) < 78 && Math.abs(y - BRIDGE.y) < 170) continue;
    const dense = fbm(x / 120, y / 120, 91), lush = fbm(x / 130, y / 130, 23), dry = fbm(x / 170, y / 170, 37) > 0.66, t = at(x, y);
    if (t === 1) { if (rnd() < 0.08) stamp("grass_s3", x, y, 0.8); continue; }
    if (rnd() > 0.28 + dense * 0.9) continue;
    if (dense > 0.6 && pd > 80 && rnd() < 0.3) { plant(dry ? "grass_d1" : lush > 0.55 ? "grass_t1" : pick(["grass_m1", "grass_m2", "grass_m3"]), x, y, { sway: { a: 0.08, n: 3, r: 1 } }); continue; }
    stamp(dry ? "grass_d2" : dense > 0.5 ? pick(["grass_m1", "grass_m2", "grass_s2"]) : pick(["grass_s1", "grass_s2", "grass_s3"]), x, y, 0.85 + rnd() * 0.3, dense > 0.52);
  }
  // flower patches: one colour per patch, never sprinkled evenly
  for (let n = 0, made = 0; n < 400 && made < 46; n++) {
    const x = 40 + rnd() * (W - 80), y = 40 + rnd() * (H - 80); if (pathDist(x, y) < 70 || shoreDist(x, y) < 40 || fbm(x / 120, y / 120, 91) < 0.42) continue;
    const kind = pick(["flower_w", "flower_y", "flower_r", "flower_b", "flower_p", "flower_y", "flower_w"]); made++;
    for (let i = 0, k = 2 + ((rnd() * 5) | 0); i < k; i++) stamp(kind, x + (rnd() - 0.5) * 92, y + (rnd() - 0.5) * 60, 0.8 + rnd() * 0.35, false);
  }
  // pebbles along the path edges
  for (let y = 30; y < H; y += 74) for (let k = 0; k < 2; k++) { const px = 300 + rnd() * 900, d = pathDist(px, y); if (d > 40 && d < 120 && shoreDist(px, y) > 20) stamp(pick(["pebble1", "pebble2"]), px, y, 0.7 + rnd() * 0.5, false); }

  // walls of the map and the river (the bridge is the crossing)
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const x = (c + 0.5) * TILE, y = (r + 0.5) * TILE, i = r * COLS + c; if (c < 1 || c >= COLS - 1 || r < 1) blocked[i] = 1;
    if (shoreDist(x, y) < 2 && !(Math.abs(x - BRIDGE.x) <= 40)) blocked[i] = 1; if (Math.abs(x - BRIDGE.x) <= 40 && Math.abs(y - BRIDGE.y) < 180) blocked[i] = 0;
    tiles[i] = pathDist(x, y) < 44 ? T.DIRT : T.GRASS;
  }
  const exits = [{ id: "south", side: "s", to: "village", label: "Village", c0: 11, r0: ROWS - 1, c1: 14, r1: ROWS - 1 }];
  for (const e of exits) for (let r = e.r0; r <= e.r1; r++) for (let c = e.c0; c <= e.c1; c++) blocked[r * COLS + c] = 0;

  // static stamps: shadows first, then bodies from back to front; bucketed so a ground piece only looks at its own
  stamps.sort((a, b) => a.z - b.z);
  const B = 384, buckets = new Map();
  for (const s of stamps) for (let j = Math.floor(s.y / B); j <= Math.floor((s.y + s.h) / B); j++) for (let i = Math.floor(s.x / B); i <= Math.floor((s.x + s.w) / B); i++) { const k = i + j * 4096; (buckets.get(k) || buckets.set(k, []).get(k)).push(s); }
  const decorate = (x, x0, y0, x1, y1) => {
    const seen = new Set(), list = [];
    for (let j = Math.floor(y0 / B); j <= Math.floor(y1 / B); j++) for (let i = Math.floor(x0 / B); i <= Math.floor(x1 / B); i++) for (const s of buckets.get(i + j * 4096) || []) if (!seen.has(s) && s.x < x1 && s.x + s.w > x0 && s.y < y1 && s.y + s.h > y0) { seen.add(s); list.push(s); }
    list.sort((a, b) => a.z - b.z); for (const s of list) x.drawImage(s.img, s.x, s.y, s.w, s.h);
  };

  const water = new FlatWater({ width: W, top: bankTop, bottom: bankBot, stones });
  const deck = h25.bridge, rail = h25.rail;
  for (const sx of [-62, 62]) if (rail) props.push({ uid: uid++, name: "h25_rail", sprite: rail.img, x: BRIDGE.x + sx, y: BRIDGE.y - 130 + (rail.h - rail.foot) + 0, w: rail.w, h: rail.h, ph: 0, flip: false, shk: null, sway: null, kind: "deco", c: 0, r: 0 });
  const overWater = (c) => { if (deck) c.drawImage(deck.img, BRIDGE.x - deck.w / 2, BRIDGE.y - (deck.h - deck.foot), deck.w, deck.h); };

  const fog = new LiveFog(W, H, (x, y) => { const nearWater = 1 - ramp(shoreDist(x, y), 20, 260); return ramp(fbm(x / 230, y / 230, 101), 0.54, 0.76) * 0.6 + nearWater * 0.25; });
  const glow = still(createCanvas(32, 32)); { const g = glow.getContext("2d"), r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, "rgba(255,255,214,1)"); r.addColorStop(0.25, "rgba(255,226,130,.75)"); r.addColorStop(1, "rgba(255,200,90,0)"); g.fillStyle = r; g.fillRect(0, 0, 32, 32); }
  /** drifting motes of light */
  const motes = (c, view, time) => {
    const vw = view.x1 - view.x0, vh = view.y1 - view.y0; c.save(); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 26; i++) {
      const sp = 5 + hh(i, 1, 3) * 9, x = view.x0 + (((hh(i, 2, 3) * 2000 + time * sp + Math.sin(time * 0.6 + i) * 18 - view.x0) % vw) + vw) % vw, y = view.y0 + (((hh(i, 4, 3) * 2000 - time * sp * 0.6 - view.y0) % vh) + vh) % vh, s = i % 3 === 0 ? 13 : 8;
      c.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(time * (0.7 + hh(i, 5, 3)) + i)); c.drawImage(glow, x - s / 2, y - s / 2, s, s);
    }
    c.restore();
  };

  return {
    areaId: SLICE_ID, zone: null, biome: "h25", mood: "2.5D slice", noMobs: true, cols: COLS, rows: ROWS, tile: TILE, width: W, height: H, ground, tiles, blocked, props, home: null, claim: null,
    exits, entries: { s: { c: 13, r: 31 } }, spawn: { c: 13, r: 31 }, fishSpots: [], lilies: [], grass: null, waterTypes: [], rev: 1,
    terrainAt: (c, r) => tiles[r * COLS + c], decorate, flatWater: water, overWater, liveFog: fog, motes,
    amb: { mode: "leaf", leaves: ["#e0a83a", "#9dbb3a", "#c9742a"], count: 10, shadow: 0, fog: 0, mist: 0.14, beam: 0.4, fogRgb: "255,238,206", tone: [255, 176, 80, 0.05] },
    test: { id: "h25", name: "2.5D environment slice", dev: true, weather: "day", hour: 10.5 },
  };
}
