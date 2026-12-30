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
    full.tree = { ...m, id }; full.leaf = leaf; out["tree_art_" + id] = full;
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
