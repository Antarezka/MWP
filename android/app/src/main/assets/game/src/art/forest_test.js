// Forest Performance Test Map (V20-TEST-01) - a development / benchmark area in the REAL area pipeline (loader.areas.get("dev_forest")).
// NOT MAP-02, NOT a production territory.  Same top-down painterly style as every other map (no isometric art): procedural ground bake + the existing world sprites.
//   - elevation: per-tile height 0..3 (hollow / base / terrace / ridge), cliff tiles (blocked, painted rock faces on the ground bake), ramps (walkable slopes), banks, a sunken glade with a pond
//   - river: T.WATER / T.SHALLOW tiles -> art/liquid.js (legacy water deleted, replacement pending: see liquid.js) with a ford + stepping stones
//   - colour-family groves (orange-red, olive green, crimson-plum-pink, gold-amber, plum-violet, deep green), each several related shades (sprite ways + a few recolour variants)
//   - a reachability check (BFS from the entry) over the final blocked grid -> world.test.report
// The map is a reference implementation of the 32 x 48 benchmark world; the larger (>= 4x area) benchmark world is a separate task (V20-TEST-04).
import { createCanvas, mulberry32, fbm, TAU } from "./paint.js";
import { T, rgb, bakeGround, heightFor, WEED_PLANTS, FLOWER_PLANTS, REED_PLANTS } from "./world.js";
import { swayOf } from "./animate.js";
import { exitsOf, AREA_NAMES } from "../data/areas.js";
import { recolour } from "./zones.js";

export const FOREST_ID = "dev_forest";
export const FOREST_DIM = { cols: 32, rows: 48, tile: 64 };
const dk = (h, k) => { const [r, g, b] = rgb(h); const m = (v) => Math.round(v * k).toString(16).padStart(2, "0"); return `#${m(r)}${m(g)}${m(b)}`; };
const lite = (h) => { const [r, g, b] = rgb(h); const m = (v) => Math.min(255, Math.round(v + (255 - v) * 0.22)); return `rgb(${m(r)},${m(g)},${m(b)})`; };
const PAL = ["#7d8f4a", "#9b904e", "#b79861", "#6d5441", "#3f7f8f", "#86b6aa", "#a69a66", "#4c8c8c", "#bda27a", "#c4a67c", "#4d6838"];   // indexed by T.*

/** colour-family groves: weight field (ellipse) + tree ways/shapes + understory + ground-litter colours.  `fam` = the colour family the owner asked for (related shades) */
const GROVES = [
  { id: "ember", fam: "orange-red", cx: 9, cy: 12.5, rx: 7.8, ry: 4.4, dens: 0.5, ways: ["orange_dark", "orange_light", "rust", "gold", "crimson", "peach"], shapes: ["tree_round", "tree_round", "tree_blossom", "tree_bonsai"], under: ["bush_orange", "bush_flower_a", "leaf_pile", "@flower"], litter: ["#d9772b", "#c2501f", "#e8a44a", "#a8321f", "#e07a6a"] },
  { id: "pine", fam: "olive-green", cx: 23, cy: 12, rx: 6.6, ry: 4.6, dens: 0.5, ways: ["olive"], shapes: ["tree_pine", "tree_dark", "tree_pine"], under: ["bush_a", "bush_b", "mushroom_brown", "@weed"], litter: ["#6d7a3a", "#59682f", "#7f8c45", "#8a8f4a"] },
  { id: "crimson", fam: "crimson-plum-pink", cx: 8, cy: 22, rx: 5.8, ry: 3.2, dens: 0.5, ways: ["crimson", "plum", "peach", "rust"], shapes: ["tree_willow", "tree_round", "tree_blossom"], under: ["bush_flower_a", "bush_flower_b", "@flower"], litter: ["#a3283a", "#7e3a6c", "#d98aa0", "#c25068"] },
  { id: "gold", fam: "gold-amber", cx: 24.5, cy: 21.5, rx: 5.8, ry: 3.2, dens: 0.5, ways: ["gold", "orange_light", "orange_dark", "rust"], shapes: ["tree_round", "tree_bonsai", "tree_blossom"], under: ["bush_orange", "leaf_pile", "@weed"], litter: ["#e0b23a", "#d98a2b", "#f0cf6a", "#c98a2a"] },
  { id: "plum", fam: "plum-violet", cx: 22.5, cy: 44, rx: 6, ry: 3.2, dens: 0.46, ways: ["plum", "crimson", "peach"], shapes: ["tree_blossom", "tree_dark", "tree_round"], under: ["bush_flower_b", "mushroom_red", "@flower"], litter: ["#7e3a6c", "#9a5a8a", "#b8708f"] },
  { id: "deep", fam: "deep-green", cx: 7.5, cy: 42.5, rx: 6, ry: 3.4, dens: 0.5, ways: ["olive", "olive", "plum"], shapes: ["tree_dark", "tree_pine", "tree_willow"], under: ["bush_a", "mushroom_big", "mushroom_brown", "@weed"], litter: ["#4f6a3a", "#3f5a35", "#5d7a45"] },
  { id: "mesa", fam: "autumn mix", cx: 25.2, cy: 38, rx: 3.6, ry: 3.4, dens: 0.4, ways: ["rust", "gold", "olive", "orange_dark"], shapes: ["tree_bonsai", "tree_round"], under: ["bush_orange", "@flower", "@weed"], litter: ["#c2701f", "#d9a43a", "#7f8c45"] },
  { id: "willow", fam: "riverside gold-orange", river: true, dens: 0.5, ways: ["gold", "orange_light", "peach"], shapes: ["tree_willow", "tree_willow", "tree_round"], under: ["@reed", "@weed", "bush_b"], litter: ["#d9b24a", "#e8a44a", "#e0b080"] },
];
/** a few extra shades per sprite (recolour is memory-costly: ~1 MB per variant, so only these) */
const VARIANTS = {
  tree_pine_olive: ["brightness(.78) saturate(1.2)", "hue-rotate(-16deg) brightness(1.08)"], tree_dark_olive: ["hue-rotate(14deg) brightness(.85)"],
  tree_round_orange_light: ["hue-rotate(-12deg) saturate(1.2)"], tree_round_gold: ["hue-rotate(-14deg) brightness(.95)"], tree_blossom_peach: ["hue-rotate(-18deg) saturate(1.2)"],
  tree_willow_crimson: ["brightness(.8) saturate(1.2)"], tree_round_plum: ["hue-rotate(16deg) brightness(.9)"],
};

export function buildForestTestWorld(sprites, o = {}) {
  const { cols, rows, tile } = FOREST_DIM, W = cols * tile, H = rows * tile, seed = o.seed || 2026;
  const rnd = mulberry32(seed * 977 + 13), prnd = mulberry32(seed * 31 + 5), at = (c, r) => r * cols + c, inb = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows;
  const tiles = new Uint8Array(cols * rows).fill(T.GRASS), blocked = new Uint8Array(cols * rows), elev = new Uint8Array(cols * rows).fill(1), ramp = new Uint8Array(cols * rows), cliff = new Uint8Array(cols * rows), resv = new Uint8Array(cols * rows), occ = new Uint8Array(cols * rows), props = [];
  const nz = (c, r, s = 0.3, sd = 11) => fbm(c * s, r * s, sd, 3), pick = (a) => a[Math.floor(rnd() * a.length)], ppick = (a) => a[Math.floor(prnd() * a.length)];
  // ---- landforms (tile units, cell centre = c + .5)
  // every height boundary is a straight, tile-aligned run (the tileset's walls are straight strips; a curved boundary rasterises into one-tile steps that read as broken boxes)
  const RF = (c) => c < 4 || c > 27 ? -1 : c <= 6 || c >= 25 ? 7 : 9;                                      // ridge (level 3): last ridge row per column - flat front in the middle, a step at each flank
  const tb0 = (x) => 17.4 + 1.5 * Math.sin(x * 0.27 + 1.9) + 0.8 * Math.sin(x * 0.7 + 0.5), TB = (c) => Math.round(tb0(Math.floor(c / 4) * 4 + 2));   // terrace-2 / base boundary: first BASE row, constant over 4-column blocks
  const MESA = { c0: 19, c1: 26, r0: 33, r1: 39 }, HOLLOW = { c0: 4, c1: 11, r0: 34, r1: 41 };                       // mesa (level 2, south of the river) and the glade hollow (level 0): plain rectangles
  const inR = (R, c, r) => c >= R.c0 && c <= R.c1 && r >= R.r0 && r <= R.r1;
  const rc = (x) => 27.6 + 1.7 * Math.sin(x * 0.38 + 0.7) + 0.75 * Math.sin(x * 0.9);                       // river centre row
  const FORD = [14, 18], POND = { x: 7.9, y: 38.6, rx: 1.9, ry: 1.4 };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = c + 0.5, y = r + 0.5; let t = nz(c, r) > 0.58 ? T.MEADOW : T.GRASS, e = 1;
    if (r >= 3 && r <= RF(c)) e = 3; else if (r < TB(c)) e = 2; else if (inR(MESA, c, r)) e = 2; else if (inR(HOLLOW, c, r)) e = 0;
    elev[at(c, r)] = e; if (e === 3 && nz(c, r, 0.35, 70) > 0.5) t = T.DIRT; if (e === 2 && nz(c, r, 0.3, 80) > 0.74) t = T.DIRT;
    const edge = 1 + Math.floor(nz(c, r, 0.5, 40) * 2.2), top = 2 + Math.floor(nz(c, r, 0.5, 60) * 2);
    if (c <= edge || c >= cols - 1 - edge || r <= top || (r >= rows - 2 && Math.abs(x - 16) > 3.4)) t = T.FOREST;
    tiles[at(c, r)] = t;
  }
  // river (+ ford, banks) and the glade pond
  for (let r = 4; r < rows - 4; r++) for (let c = 0; c < cols; c++) { const x = c + 0.5, d = Math.abs(r + 0.5 - rc(x)); if (d < 1.3) tiles[at(c, r)] = c >= FORD[0] && c <= FORD[1] ? T.SHALLOW : T.WATER; else if (d < 2.0) tiles[at(c, r)] = T.SHALLOW; else if (d < 2.9 && tiles[at(c, r)] !== T.FOREST) tiles[at(c, r)] = T.BANK; }
  for (let r = 33; r < 44; r++) for (let c = 1; c < 13; c++) { const d = Math.hypot((c + 0.5 - POND.x) / POND.rx, (r + 0.5 - POND.y) / POND.ry); if (d < 0.7) tiles[at(c, r)] = T.POND; else if (d < 1.05) tiles[at(c, r)] = T.BANK; else if (d < 1.7 && elev[at(c, r)] === 0) tiles[at(c, r)] = T.MUD; }
  const isWet = (t) => t === T.WATER || t === T.POND || t === T.SHALLOW, land = (i) => !isWet(tiles[i]) && tiles[i] !== T.FOREST;
  // ---- ramps (walkable slopes through each step) and the trail network (kept free of blocking props)
  const rampOf = (c0, r0, c1, r1) => { const R = { c0, r0, c1, r1 }; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (inb(c, r)) ramp[at(c, r)] = 1; return R; };
  const RAMPS = [   // every ramp is a 3-wide flight of stairs facing south (the owner's tileset only has south-facing stairs): higher ground NORTH, lower ground SOUTH; r0 = the last higher row (the stairs row)
    { id: "B-west", ...rampOf(13, TB(13) - 1, 15, TB(13)) }, { id: "B-east", ...rampOf(24, TB(24) - 1, 26, TB(24)) },
    { id: "A-west", ...rampOf(8, RF(8), 10, RF(8) + 1) }, { id: "A-east", ...rampOf(20, RF(20), 22, RF(20) + 1) },
    { id: "mesa-south", ...rampOf(22, MESA.r1, 24, MESA.r1 + 1) }, { id: "glade-north", ...rampOf(7, HOLLOW.r0 - 1, 9, HOLLOW.r0) },
  ];
  const TRAIL = [[[16, 46], [16, 38], [16, 31], [16, 27.5], [15, 22], [14, 17], [14, 12.5], [18, 11.5], [21, 10.5], [21, 7], [16, 5.5]], [[16, 41], [20, 42], [23, 41.6], [23, 37]], [[16, 33], [12, 31], [8, 31.5], [8, 37]], [[14, 13], [9, 12], [9, 8.5]], [[21, 11], [25, 15], [25, 21], [27, 22]]];
  const seg = (ax, ay, bx, by, px, py) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1, k = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)); return Math.hypot(px - ax - dx * k, py - ay - dy * k); };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = c + 0.5, y = r + 0.5; let dm = 9; for (const P of TRAIL) for (let i = 0; i + 1 < P.length; i++) dm = Math.min(dm, seg(P[i][0], P[i][1], P[i + 1][0], P[i + 1][1], x, y)); const i = at(c, r);
    if (dm < 2.2) resv[i] = 1; if (dm < 0.9 && !isWet(tiles[i]) && tiles[i] !== T.FOREST && tiles[i] !== T.BANK) tiles[i] = (r >= rows - 4 && Math.abs(x - 16) < 2.6) ? T.ROAD : T.DIRT; }
  for (let c = 15; c <= 16; c++) for (let r = Math.floor(rc(c + 0.5)) - 4; r <= Math.floor(rc(c + 0.5)) + 4; r++) { const i = at(c, r); if (!isWet(tiles[i]) && tiles[i] !== T.FOREST) { tiles[i] = T.ROAD; resv[i] = 1; } }   // the ford's path mouth on both banks (the only way across)
  for (const R of RAMPS) for (let r = R.r0 - 1; r <= R.r1 + 1; r++) for (let c = R.c0 - 1; c <= R.c1 + 1; c++) if (inb(c, r)) resv[at(c, r)] = 1;
  for (let r = rows - 4; r < rows; r++) for (let c = 13; c <= 19; c++) { tiles[at(c, r)] = T.ROAD; resv[at(c, r)] = 1; }
  // ---- cliffs: a higher land tile with a lower land neighbour (8-neighbourhood, so nothing slips through a corner) that is not inside a ramp; the tile itself becomes the (blocked) rock face
  const N8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) { const i = at(c, r); if (!land(i) || ramp[i]) continue;
    for (const [dx, dy] of N8) { const j = at(c + dx, r + dy); if (land(j) && !ramp[j] && elev[j] < elev[i]) { cliff[i] = 1; break; } } }
  for (let i = 0; i < cols * rows; i++) { const t = tiles[i]; if (t === T.WATER || t === T.POND || t === T.FOREST || cliff[i]) blocked[i] = 1; }
  // ---- props
  let uid = 90000; const used = new Set(), missing = new Set(), bySprite = {};
  const spr = (name, variant) => { const img = sprites[name]; if (!img) { missing.add(name); return null; } return variant ? recolour(img, variant, name) : img; };
  const add = (name, x, y, op = {}) => {
    const img = spr(name, op.variant); if (!img) return null; const h = (op.h || heightFor(name)) * (op.s || 1), w = img.width * h / img.height, c = Math.floor(x / tile), r = Math.floor(y / tile);
    const p = { uid: uid++, kind: op.kind || "deco", variant: op.vname || name, name, x, y, w, h, sprite: img, c, r, blocking: !!op.blocking, node: null, removable: false, flip: !!op.flip, sway: swayOf(name), ph: ((uid * 2654435761) >>> 0) / 4294967295 * TAU, grove: op.grove || null };
    props.push(p); used.add(name + (op.variant || "")); bySprite[name] = (bySprite[name] || 0) + 1; if (p.blocking && inb(c, r)) { blocked[at(c, r)] = 1; occ[at(c, r)] = 1; } return p;
  };
  const gw = (g, x, y) => g.river ? (() => { const d = Math.abs(y - rc(x)); return d > 2.9 && d < 5.6 && !(x > FORD[0] - 1 && x < FORD[1] + 2) ? 1 - (d - 2.9) / 2.7 : 0; })() : Math.max(0, 1 - Math.sqrt(((x - g.cx) / g.rx) ** 2 + ((y - g.cy) / g.ry) ** 2));
  const groveAt = (x, y) => { let best = null, bw = 0; for (const g of GROVES) { const w = gw(g, x, y); if (w > bw) { bw = w; best = g; } } return [best, bw]; };
  const nearest = (x, y) => { let best = GROVES[0], bd = 1e9; for (const g of GROVES) { const d = g.river ? Math.abs(y - rc(x)) : Math.hypot((x - g.cx) / g.rx, (y - g.cy) / g.ry); if (d < bd) { bd = d; best = g; } } return best; };
  const tree = (x, y, g, big = 1) => {
    const shape = pick(g.shapes), way = pick(g.ways), name = `${shape}_${way}`, vs = VARIANTS[name], variant = vs && rnd() < 0.55 ? pick(vs) : null;
    return add(sprites[name] ? name : `tree_round_${way}`, x, y, { kind: "tree", s: big * (0.82 + rnd() * 0.42), flip: rnd() < 0.5, blocking: true, variant, grove: g.id });
  };
  const tt = (c, r) => (inb(c, r) ? tiles[at(c, r)] : -1), dry = (c, r) => { const t = tt(c, r); return t >= 0 && !isWet(t) && t !== T.FOREST && t !== T.BANK && !cliff[at(c, r)]; };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {   // trees: forest wall + grove fields (non-repetitive: density x noise, jittered, neighbour-thinned)
    const i = at(c, r), x = c + 0.5, y = r + 0.5, px = (c + 0.2 + rnd() * 0.6) * tile, py = (r + 0.6 + rnd() * 0.3) * tile;
    if (tiles[i] === T.FOREST) { if (r < rows - 1 && rnd() < 0.9) tree(px, py, nearest(x, y), 1.12); continue; }
    if (!dry(c, r) || resv[i] || ramp[i] || r < 4 || r > rows - 5 || c < 2 || c > cols - 3) continue;
    const [g, w] = groveAt(x, y); const p = (g ? g.dens * Math.pow(w, 0.7) * (0.55 + 0.9 * nz(c, r, 0.4, 33)) : 0) + 0.035; if (rnd() >= p) continue;
    let near = 0; for (const [dx, dy] of N8) if (inb(c + dx, r + dy) && occ[at(c + dx, r + dy)]) near++; if (near > 3 || (near > 1 && rnd() < 0.5)) continue;
    tree(px, py, g || nearest(x, y), 1);
  }
  const treeProps = props.filter((p) => p.kind === "tree");
  // understory + ground cover per grove: bushes, grass-like plants, flowers, mushrooms, leaf piles
  const under = (tok) => tok === "@flower" ? pick(FLOWER_PLANTS) : tok === "@weed" ? pick(WEED_PLANTS) : tok === "@reed" ? pick(REED_PLANTS) : tok;
  for (let r = 4; r < rows - 3; r++) for (let c = 2; c < cols - 2; c++) {
    const i = at(c, r); if (!dry(c, r) || resv[i] || occ[i]) continue; const x = c + 0.5, y = r + 0.5, [g, w] = groveAt(x, y), ox = (c + 0.2 + rnd() * 0.6) * tile, oy = (r + 0.55 + rnd() * 0.4) * tile, q = rnd(), t = tiles[i];
    const nearCliff = N8.some(([dx, dy]) => inb(c + dx, r + dy) && cliff[at(c + dx, r + dy)]);
    if (nearCliff && q < 0.2) { add(pick(["rock_big_moss", "rock_cluster", "rock_tall", "rock_m1", "rock_m2"]), ox, oy, { kind: "boulder", blocking: !resv[i], grove: "cliff" }); continue; }
    if (g && w > 0.05) { const k = 0.2 + 0.5 * w; if (q < 0.16 * k + 0.05) add(under(pick(g.under)), ox, oy, { kind: "herb", grove: g.id }); else if (q < 0.2 * k + 0.1) add(pick(["rock_s1", "rock_s2", "pebble_big", "plant_16"]), ox, oy, { kind: "deco", grove: g.id }); else if (q < 0.5 * k + 0.12 && w > 0.3) add(under(pick(["@flower", "@weed", "leaf_pile", "mushroom_red"])), ox, oy, { kind: "herb", grove: g.id }); }
    else if (q < 0.08) add(pick(["@weed", "@weed", "@flower"].map(under)), ox, oy, { kind: "weed" });
    if (t === T.MUD && q > 0.9) add(pick(REED_PLANTS), ox, oy, { kind: "reed" });
  }
  for (const tp of treeProps) { if (tp.name.indexOf("tree_") !== 0 || rnd() > 0.34) continue; const a = rnd() * TAU, d = 34 + rnd() * 36, x = tp.x + Math.cos(a) * d, y = tp.y + Math.sin(a) * d * 0.6, c = Math.floor(x / tile), r = Math.floor(y / tile);
    if (!dry(c, r) || resv[at(c, r)] || occ[at(c, r)]) continue; const k = rnd(); if (k < 0.45) add(pick(["log", "log_hollow", "branch_dead", "sticks"]), x, y, { kind: "log", flip: rnd() < 0.5, grove: tp.grove }); else if (k < 0.7) add("stump", x, y, { kind: "stump", blocking: true, grove: tp.grove }); else add("leaf_pile", x, y, { kind: "deco", grove: tp.grove }); }
  for (let c = 0; c < cols; c++) { const y = rc(c + 0.5) * tile + (rnd() - 0.5) * 18; if (rnd() < 0.5) add(pick(["rock_s1", "rock_s2", "rock_flat", "pebble_big"]), (c + rnd()) * tile, y, { kind: "river_rock" }); }
  for (let c = FORD[0]; c <= FORD[1]; c++) if (c % 2 === 0) add(pick(["rock_flat", "rock_s1", "pebble_big"]), (c + 0.5) * tile, (rc(c + 0.5) + (c % 4 === 0 ? 0.55 : -0.55)) * tile, { kind: "stepping_stone" });   // the stepping stones beside the ford
  // ---- exits / entries (south = back to the Village; the test map is a dead end otherwise) and the animated-environment data
  const ex = exitsOf(FOREST_ID), exits = []; if (ex.south) exits.push({ id: "south", side: "s", to: ex.south, label: AREA_NAMES[ex.south], c0: 14, r0: rows - 1, c1: 18, r1: rows - 1 });
  for (const e of exits) for (let r = e.r0; r <= e.r1; r++) for (let c = e.c0; c <= e.c1; c++) blocked[at(c, r)] = 0;
  const entries = { s: { c: 16, r: rows - 4 }, n: { c: 16, r: 6 }, e: { c: cols - 4, r: 22 }, w: { c: 3, r: 22 } };
  const lilies = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (tt(c, r) === T.POND && tt(c - 1, r) === T.POND && tt(c, r - 1) === T.POND && rnd() < 0.5) lilies.push({ x: (c + 0.5) * tile, y: (r + 0.5) * tile, r: 10 + rnd() * 6, flower: rnd() < 0.25, ph: rnd() * 6, rot: rnd() * 6 });
  // ---- ground bake + relief overlay (height tint, grove litter, roots, ramps, cliff faces + foot shadows)
  const col = PAL, colb = col.map((h) => dk(h, 0.85)), ground = bakeGround(tiles, { dim: FOREST_DIM, col, colb, seed: 5 }), g2 = ground.getContext("2d");
  { const tc = createCanvas(cols, rows), tx = tc.getContext("2d"), im = tx.createImageData(cols, rows);   // soft height tint: hollow cool-dark, terrace warm-light, ridge lighter
    for (let i = 0; i < cols * rows; i++) { const e = elev[i], k = i * 4, [R, G, B, A] = e === 0 ? [30, 52, 80, 40] : e === 2 ? [255, 238, 196, 22] : e === 3 ? [255, 246, 220, 40] : [0, 0, 0, 0]; im.data[k] = R; im.data[k + 1] = G; im.data[k + 2] = B; im.data[k + 3] = A; }
    tx.putImageData(im, 0, 0); g2.save(); g2.imageSmoothingEnabled = true; g2.imageSmoothingQuality = "high"; g2.drawImage(tc, 0, 0, W, H); g2.restore(); }
  for (const g of GROVES) { const n = g.river ? 46 : 38; for (let k = 0; k < n; k++) {   // fallen-leaf litter in the grove's own colour family
    let x, y, tries = 0; do { const a = prnd() * TAU, d = Math.sqrt(prnd()); x = g.river ? prnd() * cols : g.cx + Math.cos(a) * g.rx * d; y = g.river ? rc(x) + (prnd() < 0.5 ? -1 : 1) * (3 + prnd() * 2.2) : g.cy + Math.sin(a) * g.ry * d; } while (!dry(Math.floor(x), Math.floor(y)) && ++tries < 6);
    const px = x * tile, py = y * tile, rad = 34 + prnd() * 56, c0 = ppick(g.litter), gr = g2.createRadialGradient(px, py, 0, px, py, rad); gr.addColorStop(0, c0 + "55"); gr.addColorStop(1, c0 + "00"); g2.fillStyle = gr; g2.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    for (let m = 0; m < 7; m++) { g2.save(); g2.translate(px + (prnd() - 0.5) * rad * 1.5, py + (prnd() - 0.5) * rad * 1.1); g2.rotate(prnd() * TAU); g2.fillStyle = ppick(g.litter) + "99"; g2.beginPath(); g2.ellipse(0, 0, 5 + prnd() * 3, 2.4 + prnd() * 1.4, 0, 0, TAU); g2.fill(); g2.restore(); } } }
  g2.lineCap = "round"; for (const tp of treeProps) { if (tp.name.indexOf("tree_") !== 0 || tp.h < 120) continue; const n = 3 + Math.floor(prnd() * 3), base = prnd() * TAU;   // roots (no root sprite exists): baked strokes radiating from the trunk base
    for (let k = 0; k < n; k++) { const a = base + k * TAU / n + (prnd() - 0.5) * 0.5, L = 22 + prnd() * 26; g2.strokeStyle = "rgba(58,40,26,.5)"; g2.lineWidth = 5 + prnd() * 3; g2.beginPath(); g2.moveTo(tp.x, tp.y - 2); g2.quadraticCurveTo(tp.x + Math.cos(a) * L * 0.5 + (prnd() - 0.5) * 8, tp.y + Math.sin(a) * L * 0.3 + 3, tp.x + Math.cos(a) * L, tp.y + Math.sin(a) * L * 0.55); g2.stroke(); g2.strokeStyle = "rgba(150,120,84,.28)"; g2.lineWidth = 1.6; g2.stroke(); } }
  // cliff faces + stairs from the owner's "Terrain Tileset - Cliff & Height Transition" sheet (art/world/cliff/*.png, cut by hand; top-down 3/4, not isometric)
  const CL = (n) => sprites["cliff_" + n], WALLS = ["wall_a", "wall_b", "wall_c"].map(CL).filter(Boolean), CAPS = ["cap_a", "cap_b", "cap_c"].map(CL).filter(Boolean), STAIRS = ["stairs_a", "stairs_b", "stairs_c"].map(CL).filter(Boolean), haveArt = WALLS.length === 3 && STAIRS.length === 3;
  const lowerAt = (c, r, dx, dy) => { const nc = c + dx, nr = r + dy; if (!inb(nc, nr)) return false; const j = at(nc, nr), i = at(c, r); return land(j) && !ramp[j] && elev[j] < elev[i]; };
  const faces = new Map();   // cliff tile -> which sides drop away
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (cliff[at(c, r)]) { const f = { S: lowerAt(c, r, 0, 1), W: lowerAt(c, r, -1, 0), E: lowerAt(c, r, 1, 0), N: lowerAt(c, r, 0, -1) }; f.front = f.S || (!f.W && !f.E && !f.N && (lowerAt(c, r, -1, 1) || lowerAt(c, r, 1, 1))); faces.set(at(c, r), f); }
  const NW = 53, USE0 = 8, USE1 = 236, shadeBand = (x, y, w, h, a) => { g2.fillStyle = `rgba(22,14,8,${a})`; g2.fillRect(x, y, w, h); };
  const soft = (x, y, w, h, axis, fade, paint) => { const s = createCanvas(Math.ceil(w), Math.ceil(h)), sx = s.getContext("2d"), L = axis === "x" ? s.width : s.height; paint(sx, s.width, s.height);   // paints a band on a scratch canvas, feathers its two ends along `axis`, stamps it on the ground: no per-tile seams, no hard ends
    sx.globalCompositeOperation = "destination-in"; const m = axis === "x" ? sx.createLinearGradient(0, 0, L, 0) : sx.createLinearGradient(0, 0, 0, L), f = Math.min(0.5, fade / L); m.addColorStop(0, "rgba(0,0,0,0)"); m.addColorStop(f, "#000"); m.addColorStop(1 - f, "#000"); m.addColorStop(1, "rgba(0,0,0,0)"); sx.fillStyle = m; sx.fillRect(0, 0, s.width, s.height); g2.drawImage(s, x, y); };
  const runsOf = (pred, alongX, fn) => { const A = alongX ? cols : rows, B = alongX ? rows : cols; for (let b = 0; b < B; b++) { let a0 = -1; for (let a = 0; a <= A; a++) { const on = a < A && pred(alongX ? a : b, alongX ? b : a); if (on && a0 < 0) a0 = a; if (!on && a0 >= 0) { fn(alongX ? a0 : b, alongX ? b : a0, a - a0); a0 = -1; } } } };
  const backs = new Set();
  if (haveArt) {
    const hStrip = (img) => img.height;   // wall strips are ~53 px tall = one tile; slices are NW px wide (one tile), taken from the strip's interior so its own end shading never shows
    for (let r = 0; r < rows; r++) { let seg = null, used = 0;   // runs of front-facing tiles read as one continuous wall: consecutive tiles take consecutive slices of the same strip
      for (let c = 0; c < cols; c++) { const f = faces.get(at(c, r)); if (!f || !f.front) { seg = null; continue; }
        if (!seg || seg.off + used * NW + NW > USE1) { seg = { img: WALLS[Math.floor(prnd() * 3)], off: USE0 + Math.floor(prnd() * 40) }; used = 0; } const sx = seg.off + used * NW; used++;
        g2.drawImage(seg.img, sx, 0, NW, hStrip(seg.img), c * tile, r * tile, tile, tile);
        if (f.W) g2.drawImage(CAPS[(c + r) % 3], 0, 0, CAPS[(c + r) % 3].width, CAPS[(c + r) % 3].height, c * tile - 6, (r + 1) * tile - CAPS[(c + r) % 3].height * 1.2, CAPS[(c + r) % 3].width * 1.2, CAPS[(c + r) % 3].height * 1.2);
        if (f.E) { g2.save(); g2.translate((c + 1) * tile + 6, 0); g2.scale(-1, 1); const cp = CAPS[(c + r + 1) % 3]; g2.drawImage(cp, 0, 0, cp.width, cp.height, 0, (r + 1) * tile - cp.height * 1.2, cp.width * 1.2, cp.height * 1.2); g2.restore(); } }
    }
    for (const [i, f] of faces) { const c = i % cols, r = (i / cols) | 0; if (f.front) continue;   // side-only and back-only edges
      if (f.W || f.E) { const st = WALLS[(c * 3 + r) % 3], wd = 28, x = f.W ? c * tile : (c + 1) * tile - wd; for (let k = 0; k < 2; k++) g2.drawImage(st, 20 + ((c * 31 + k * 57) % 150), 16, 23, 36, x, r * tile + k * 32, wd, 32); shadeBand(x, r * tile, wd, tile, 0.22); shadeBand(f.W ? x : x + wd - 3, r * tile, 3, tile, 0.3); }
      else backs.add(i);   // a plateau's back edge: nothing of the wall shows from the south - only the ledge's own shade, painted below as one feathered band per run
    }
    for (const R of RAMPS) { R.stairs = []; for (let c = R.c0; c <= R.c1; c++) for (let r = R.r0; r <= R.r1; r++) if (elev[at(c, r)] > elev[at(c, r + 1)] && land(at(c, r + 1))) { const st = STAIRS[(c - R.c0) % 3]; g2.drawImage(st, c * tile - 1, r * tile - 2, tile + 2, tile + 2); R.stairs.push([c, r]); break; } }   // stairs sit on the last higher row of the ramp, one tile wide each
  } else for (const [i] of faces) { const c = i % cols, r = (i / cols) | 0; g2.fillStyle = "#6e6050"; g2.fillRect(c * tile, r * tile, tile, tile); }   // art missing (loader could not read art/world/cliff): flat rock so the map still reads
  runsOf((c, r) => backs.has(at(c, r)), true, (c, r, n) => soft(c * tile, r * tile - 2, n * tile, tile * 0.55, "x", 30, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "rgba(30,40,14,.34)"); gr.addColorStop(0.3, "rgba(30,40,14,.15)"); gr.addColorStop(1, "rgba(30,40,14,0)"); x.fillStyle = gr; x.fillRect(0, 0, w, h); x.fillStyle = "rgba(235,230,150,.16)"; x.fillRect(0, 5, w, 2); }));   // the lip sits on the tile's top edge (the drop is hidden behind the plateau from this camera): a soft dark ledge line fading inward plus a faint sun-catch just under it
  for (const [ox, oy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {   // foot shadow of a cliff on the lower tile beside it: one band per run along the wall, ends feathered so it never stops on a tile edge
    const D = 36, shaded = (c, r) => { const i = at(c, r); if (!land(i) || cliff[i]) return false; const nc = c + ox, nr = r + oy; if (!inb(nc, nr)) return false; const j = at(nc, nr); return !!cliff[j] && elev[j] > elev[i]; };
    runsOf(shaded, oy !== 0, (c, r, n) => { const horiz = oy !== 0, w = horiz ? n * tile : D, h = horiz ? D : n * tile, x0 = horiz ? c * tile : (ox < 0 ? c * tile : (c + 1) * tile - D), y0 = horiz ? (oy < 0 ? r * tile : (r + 1) * tile - D) : r * tile;
      soft(x0, y0, w, h, horiz ? "x" : "y", 22, (x, W2, H2) => { const gr = horiz ? (oy < 0 ? x.createLinearGradient(0, 0, 0, 34) : x.createLinearGradient(0, H2, 0, H2 - 34)) : (ox < 0 ? x.createLinearGradient(0, 0, 34, 0) : x.createLinearGradient(W2, 0, W2 - 34, 0)); gr.addColorStop(0, "rgba(20,14,8,.42)"); gr.addColorStop(1, "rgba(20,14,8,0)"); x.fillStyle = gr; x.fillRect(0, 0, W2, H2); }); }); }
  // ---- reachability (BFS over the FINAL blocked grid from the entry): every landmark must be reachable, and walkable pockets that are not are counted
  const seen = new Uint8Array(cols * rows), q = [at(entries.s.c, entries.s.r)]; seen[q[0]] = 1; for (let h = 0; h < q.length; h++) { const i = q[h], c = i % cols, r = (i / cols) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nc = c + dx, nr = r + dy; if (!inb(nc, nr)) continue; const j = at(nc, nr); if (!seen[j] && !blocked[j]) { seen[j] = 1; q.push(j); } } }
  const LAND = [["ford", 16, 27], ["north bank", 14, 22], ["terrace-2 west", 10, 14], ["terrace-2 east", 27, 15], ["ridge crest", 16, 6], ["mesa top", 25, 38], ["glade (hollow floor)", 6, 41], ["south meadow", 16, 40], ["east bank", 26, 31]].map(([id, c, r]) => ({ id, c, r, ok: !!seen[at(c, r)], elev: elev[at(c, r)] }));
  let open = 0, pockets = 0; const pocketTiles = []; for (let i = 0; i < cols * rows; i++) if (!blocked[i]) { open++; if (!seen[i]) { pockets++; pocketTiles.push([i % cols, (i / cols) | 0]); } }
  for (const [pc, pr] of pocketTiles) blocked[at(pc, pr)] = 1;   // walkable fringe tiles sealed inside the forest wall (not reachable from any landmark): blocked so nothing can spawn or be stranded there; counted in the report
  const stat = { tiles: cols * rows, open: open - pockets, reachable: q.length, sealedPockets: pockets, landmarks: LAND, ramps: RAMPS.map((R) => ({ id: R.id, stairs: (R.stairs || []).length })), cliffArt: haveArt, props: props.length, trees: treeProps.length, cliffTiles: cliff.reduce((a, b) => a + b, 0), spriteKinds: used.size, recolourVariants: [...used].filter((n) => /filter|brightness|hue/.test(n)).length, missing: [...missing], groves: GROVES.map((g) => ({ id: g.id, family: g.fam, ways: [...new Set(g.ways)], trees: treeProps.filter((p) => p.grove === g.id).length })), byTerrain: Object.fromEntries([...new Set(tiles)].map((t) => [t, tiles.reduce((a, b) => a + (b === t ? 1 : 0), 0)])) };
  const col2 = (h) => lite(h), grass = { [T.GRASS]: [col2(col[0]), colb[0], 5], [T.MEADOW]: [col2(col[1]), colb[1], 5], [T.FOREST]: [col2(col[10]), colb[10], 3], [T.BANK]: [col2(col[6]), colb[6], 2] };   // denser + taller blades (grassH) that bend with the wind
  // cliff walls and the land right beside them: a tap on a wall walks up to it and shows the "no way over the cliff" bubble (owner 21 Dec: only at cliff boundaries)
  const cliffTiles = new Set(), cliffEdge = new Set(); for (let i = 0; i < cols * rows; i++) if (cliff[i]) cliffTiles.add(i);
  for (const i of cliffTiles) { const c = i % cols, r = (i / cols) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nc = c + dx, nr = r + dy; if (inb(nc, nr) && !blocked[at(nc, nr)] && ![T.WATER, T.SHALLOW, T.POND].includes(tiles[at(nc, nr)])) cliffEdge.add(at(nc, nr)); } }
  return {
    cliffTiles, cliffEdge,
    areaId: FOREST_ID, zone: null, biome: "forest_test", mood: "Benchmark forest", noMobs: false, cols, rows, tile, width: W, height: H, ground, tiles, blocked, props, home: null, claim: null, exits, entries, spawn: entries.s, fishSpots: [],
    terrainAt: (c, r) => tt(c, r), lilies, grass, grassH: 2.1, waterTypes: [T.WATER, T.SHALLOW, T.POND],
    amb: { mode: "leaf", leaves: ["#d9772b", "#c2501f", "#e8a44a", "#7f8c45", "#a3283a"], count: 22, shadow: 0.55, fog: 0, fogRgb: "255,230,210", tone: [40, 30, 16, 0.06] }, roadC: () => 16,
    elev, ramp, cliff, test: { id: "forest", name: "Forest Performance Test Map", dev: true, seed, report: stat, ford: FORD, river: rc, weather: "day", hour: 10.5, patrol: [[16, 41], [21, 42], [13, 37], [17, 33], [12, 42]], spawnRegions: [{ c0: 3, r0: 30, c1: 29, r1: 44 }, { c0: 3, r0: 18, c1: 29, r1: 24 }], arena: { c: 16, r: 40 } },
  };
}
