import { createCanvas } from "./paint.js";
// The owner's seven trees (29 Dec; cut-outs built by tools/trees/build.py): sizes read from the size mockups (x the character's height), every
// variant may be 30 % smaller or larger.  A tree is its still cut-out plus a leaves layer that moves gently in the breeze (art/animate.js).
export const CHAR = 118;   // hero height in world units (engine CHAR_H)
export const TREE_ART = {
  redbonsai: { x: 5.9, pine: false, leaf: "#c2431f" },
  goldpine: { x: 3.6, pine: true, leaf: "#e0b23a" },
  spruce: { x: 2.8, mid: 5.9, giant: 9.2, pine: true, leaf: "#d9a43a" },   // three sizes in the mockups: small (usual), medium, giant (the landmark only)
  maple: { x: 5.7, pine: false, leaf: "#b52a22" },
  dead: { x: 8.0, pine: false, leaf: null },
  ginkgo: { x: 3.6, pine: false, leaf: "#eda15a" },
  conifer: { x: 3.6, pine: true, leaf: "#c8621f" },
};
/** which trees grow where: wall = the closed forest band, inner = lone trees on open ground, hero = the one landmark of the map */
export const TREE_BIOMES = {
  outskirts: { wall: ["goldpine", "ginkgo", "conifer"], inner: ["ginkgo", "goldpine", "spruce"], hero: "redbonsai" },
  forest: { wall: ["conifer", "spruce", "maple"], inner: ["conifer", "maple", "spruce"], hero: "maple" },
  stream: { wall: ["goldpine", "maple", "ginkgo", "spruce"], inner: ["ginkgo", "goldpine", "spruce"], hero: "redbonsai" },
  marsh: { wall: ["dead", "maple", "dead"], inner: ["dead"], hero: "dead" },
  mountain: { wall: ["spruce", "goldpine", "conifer"], inner: ["goldpine", "dead"], hero: "spruce" },
  spirit: { wall: ["maple", "ginkgo", "redbonsai"], inner: ["maple", "ginkgo"], hero: "redbonsai" },
  crimson: { wall: ["redbonsai", "maple", "dead"], inner: ["dead", "maple"], hero: "dead" },
  frozen: { wall: ["spruce", "dead"], inner: ["spruce", "dead"], hero: "dead" },
  sunken: { wall: ["maple", "ginkgo", "conifer"], inner: ["ginkgo"], hero: "maple" },
  ashen: { wall: ["dead"], inner: ["dead"], hero: "dead" },
  heaven: { wall: ["spruce", "goldpine", "ginkgo"], inner: ["goldpine", "ginkgo"], hero: "spruce" },
};

export async function loadTrees(dir, img) {
  const out = {}; let meta = null; try { meta = await (await fetch(dir + "trees.json")).json(); } catch { return out; }
  await Promise.all(Object.keys(TREE_ART).map(async (id) => {
    const m = meta[id]; if (!m) return; const [full, leaf] = await Promise.all([img(`${dir}${id}.webp`), m.leaf ? img(`${dir}${id}_leaf.webp`) : null]); if (!full) return;
    full.tree = { ...m, id, ...rootsOf(full) }; full.leaf = leaf; out["tree_art_" + id] = full;
  }));
  return out;
}

/** spacing keeper so the big crowns do not pile up: spots keep (d1 + d2) / 2 apart */
export function spacing() { const all = []; return { fits: (x, y, d) => all.every((q) => Math.hypot(q.x - x, (q.y - y) * 1.3) >= (d + q.d) / 2), take: (x, y, d) => all.push({ x, y, d }) }; }

/** plant tree `id` with its TRUNK at (x, y).  o: { add, sprite, rnd, tile, cols, rows, blocked, scale, size: "x"|"mid"|"giant" }.  The prop keeps its image centred on p.x; p.gx is the trunk, p.tiles its footprint */
export function plantTree(id, x, y, o) {
  const spec = TREE_ART[id], img = o.sprite("tree_art_" + id); if (!spec || !img) return null;
  const h = (spec[o.size || "x"] || spec.x) * CHAR * (0.7 + 0.6 * o.rnd()) * (o.scale || 1), w = img.width * h / img.height, flip = o.rnd() < 0.5, shift = (img.tree.foot - 0.5) * w * (flip ? -1 : 1);
  const p = o.add("tree_art_" + id, x - shift, y, { kind: "tree", h, flip, node: { kind: "tree", variant: spec.pine ? "pine" : "broadleaf" } }); if (!p) return null;
  const half = Math.min(72, img.tree.base * w * 0.28), r = Math.floor(y / o.tile), tiles = [];
  for (let c = Math.floor((x - half) / o.tile); c <= Math.floor((x + half) / o.tile); c++) if (c >= 0 && r >= 0 && c < o.cols && r < o.rows) { tiles.push([c, r]); o.blocked[r * o.cols + c] = 1; }
  p.blocking = true; p.gx = x; p.c = Math.floor(x / o.tile); p.r = r; p.tiles = tiles; p.trunkW = img.tree.base * w; return p;
}

/** where the roots really are, read from the cut-out: `rootL/rootR` = their spread (fraction of the width) in the lowest 11 %, `under` = [x, y] points (fractions) of the lowest opaque pixel along that spread */
function rootsOf(img) {
  const fall = { rootL: 0.3, rootR: 0.7, under: [] };
  if (typeof document === "undefined" && typeof OffscreenCanvas === "undefined") return fall;
  const W = 120, H = Math.max(2, Math.round(img.height * W / img.width)), cv = createCanvas(W, H), x = cv.getContext("2d"); x.drawImage(img, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, y0 = Math.floor(H * 0.89); let l = W, r = -1; const under = [];
  for (let i = 0; i < W; i++) { for (let j = H - 1; j >= y0; j--) if (d[(j * W + i) * 4 + 3] > 120) { l = Math.min(l, i); r = Math.max(r, i); if (i % 4 === 0) under.push([(i + 0.5) / W, (j + 1) / H]); break; } }
  return r < 0 ? fall : { rootL: l / W, rootR: (r + 1) / W, under };
}

/** the ground the roots of a standing tree cover (world px) */
export function rootBox(p) {
  const t = p.sprite.tree, a = p.flip ? 1 - t.rootR : t.rootL, b = p.flip ? 1 - t.rootL : t.rootR, rh = Math.min(130, p.h * 0.115);
  return { x0: p.x - p.w / 2 + a * p.w, x1: p.x - p.w / 2 + b * p.w, y0: p.y - rh, y1: p.y + 6 };
}
const hit = (a, b, m = 0) => a.x0 - m < b.x1 && a.x1 + m > b.x0 && a.y0 - m < b.y1 && a.y1 + m > b.y0;
const SOLID = /^(rock|boulder|log|stump|branch|sticks|bush|fence|pebble)/;

/**
 * Embed every tree in the ground it stands on (owner 30 Dec).  The ROOTS need flat, dry, open ground: no water within a tile (that is the bank / cliff edge), no road, yard or bank tile, no path-mouth artwork, no
 * rock, boulder, log, stump or bush under them and no other tree's roots.  A tree that fails moves to the nearest spot that passes (within about 5 tiles); if there is none it is taken out.
 * o: { props, tiles, cols, rows, tile, blocked, T, ground, decals, avoid: [{x0,y0,x1,y1}] }
 */
export function settleTrees(o) {
  const { props, tiles, cols, rows, tile, blocked, T } = o, wet = [T.WATER, T.SHALLOW, T.POND], soft = [T.GRASS, T.MEADOW, T.DIRT, T.FOREST], type = (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows ? T.FOREST : tiles[r * cols + c]);
  const trees = props.filter((p) => p.kind === "tree" && p.sprite.tree).sort((a, b) => b.h - a.h), solids = props.filter((p) => p.kind !== "tree" && (SOLID.test(p.name) || p.kind === "river_rock" || p.blocking));
  const sbox = solids.map((q) => ({ x0: q.x - q.w * 0.46, x1: q.x + q.w * 0.46, y0: q.y - q.h * 0.92, y1: q.y }));
  const art = (o.decals || []).map((d) => ({ x0: d.x, x1: d.x + d.w, y0: d.y, y1: d.y + d.h })), placed = [], stats = { kept: 0, moved: 0, removed: 0 };
  const allTiles = (box, mx, my, test) => { for (let r = Math.floor((box.y0 - my) / tile); r <= Math.floor((box.y1 + my) / tile); r++) for (let c = Math.floor((box.x0 - mx) / tile); c <= Math.floor((box.x1 + mx) / tile); c++) if (!test(type(c, r))) return false; return true; };
  const ok = (box) => box.x0 > -160 && box.x1 < cols * tile + 160 && box.y0 > -40 && box.y1 < rows * tile
    && allTiles(box, tile * 0.95, tile * 0.95, (t) => !wet.includes(t)) && allTiles(box, 12, 8, (t) => soft.includes(t))
    && !art.some((a) => hit(box, a, 16)) && !(o.avoid || []).some((a) => hit(box, a)) && !sbox.some((q) => hit(box, q, 8)) && !placed.some((q) => hit(box, q, -28));
  const free = (p) => { for (const [c, r] of p.tiles || []) if (!wet.includes(type(c, r)) && type(c, r) !== T.FOREST && !solids.some((q) => q.blocking && q.c === c && q.r === r)) blocked[r * cols + c] = 0; };
  trees.forEach(free);
  const offsets = [[0, 0]]; for (let R = 32; R <= 320; R += 32) for (let k = 0; k < 16; k++) offsets.push([Math.round(Math.cos(k * Math.PI / 8) * R), Math.round(Math.sin(k * Math.PI / 8) * R * 0.75)]);
  for (const p of trees) {
    const b = rootBox(p), off = offsets.find(([dx, dy]) => ok({ x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0 + dy, y1: b.y1 + dy }));
    if (!off) { props.splice(props.indexOf(p), 1); stats.removed++; continue; }
    const [dx, dy] = off; p.x += dx; p.y += dy; p.gx += dx; stats[dx || dy ? "moved" : "kept"]++;
    const half = Math.min(72, (p.trunkW || 80) * p.w / p.sprite.width * 0.28), r = Math.floor(p.y / tile); p.c = Math.floor(p.gx / tile); p.r = r; p.tiles = [];
    for (let c = Math.floor((p.gx - half) / tile); c <= Math.floor((p.gx + half) / tile); c++) if (c >= 0 && r >= 0 && c < cols && r < rows) { p.tiles.push([c, r]); blocked[r * cols + c] = 1; }
    placed.push(rootBox(p));
  }
  if (o.ground) for (const p of props) if (p.kind === "tree" && p.sprite.tree) embed(o.ground, p);
  props.treeStats = stats; return stats;
}

let sampler = null;
/** sink a tree into its ground: a soft patch of shaded soil under the roots (baked), and short blades of the ground's own colour that grow over their lower edge (drawn after the trunk) */
function embed(ground, p) {
  const g = ground.getContext("2d"), b = rootBox(p), cx = (b.x0 + b.x1) / 2, rx = Math.max(24, (b.x1 - b.x0) * 0.66), cy = p.y - rx * 0.07, ry = Math.max(9, rx * 0.24);
  let col = [86, 108, 54];
  // the ground's colour in front of the roots, read through a tiny side canvas (reading the big ground canvas itself would push it off the GPU)
  try { const sm = sampler || (sampler = createCanvas(8, 8).getContext("2d", { willReadFrequently: true })); sm.clearRect(0, 0, 8, 8); sm.drawImage(ground, Math.max(0, Math.min(ground.width - 8, Math.round(cx) - 4)), Math.max(0, Math.min(ground.height - 8, Math.round(p.y) + 6)), 8, 8, 0, 0, 8, 8); const s = sm.getImageData(0, 0, 8, 8).data; let r = 0, gg = 0, bl = 0; for (let i = 0; i < s.length; i += 4) { r += s[i]; gg += s[i + 1]; bl += s[i + 2]; } col = [r / 64, gg / 64, bl / 64]; } catch { /* keep the default */ }
  g.save(); g.translate(cx, cy); g.scale(1, ry / rx); const soil = g.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx);
  soil.addColorStop(0, "rgba(34,24,14,0.55)"); soil.addColorStop(0.6, "rgba(52,38,20,0.34)"); soil.addColorStop(1, "rgba(52,38,20,0)"); g.globalCompositeOperation = "multiply"; g.fillStyle = soil; g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.fill(); g.restore();
  const tone = (k) => `rgb(${col.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(",")})`, t = p.sprite.tree, tufts = [];
  let seed = Math.round(p.x * 7 + p.y * 13); const rnd = () => ((seed = (seed * 48271 + 11) % 2147483647) / 2147483647);
  for (const [fx, fy] of t.under) {
    const x = fx * p.w - p.w / 2, y = -p.h * (1 - fy);   // relative to the tree's anchor (centre bottom); drawProp mirrors it with the tree
    for (let k = 0; k < 2; k++) if (rnd() < 0.85) tufts.push({ x: x + (rnd() - 0.5) * p.w * 0.04, y: y + 2 + rnd() * 6, h: 6 + rnd() * 8, lean: (rnd() - 0.5) * 6 });
  }
  p.tufts = { list: tufts, dark: tone(0.93), light: tone(1.2) };
}

/** the blades over the root line (called by drawProp, origin = the tree's anchor) */
export function drawTufts(c, p, time) {
  const T = p.tufts; if (!T) return; const sway = Math.sin(time * 1.6 + p.ph) * 1.2;
  for (let pass = 0; pass < 2; pass++) {
    c.fillStyle = pass ? T.light : T.dark; c.beginPath();
    for (let i = pass; i < T.list.length; i += 2) {   // three thin curved blades to a tuft
      const b = T.list[i];
      for (let k = -1; k <= 1; k++) { const x = b.x + k * 2.2, h = b.h * (k ? 0.7 : 1), tx = x + k * 3.5 + b.lean + sway; c.moveTo(x - 0.9, b.y); c.quadraticCurveTo(x + (tx - x) * 0.2 - 0.5, b.y - h * 0.6, tx, b.y - h); c.quadraticCurveTo(x + (tx - x) * 0.35 + 0.7, b.y - h * 0.5, x + 0.9, b.y); c.closePath(); }
    }
    c.fill();
  }
}
