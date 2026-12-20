// Path-mouth landform: "cliff area bawah" where a path meets a river from the south.
// THE OWNER'S RULE (19-20 Dec 2026): the cliff art is HIS image, used directly - never redrawn, never re-outlined, no extra outline/effect on top.  Since 20 Dec the definitive artwork is his 1695x928 reference
// (tools/art/ref/pathmouth_reference.png); tools/art/cut_pathmouth.py cuts the two pieces out of it (pixel-exact, GrabCut-refined polygon so the reference's own dark outline stays and its painted
// water/foam is dropped, artificial cut edges feathered) into game-art/world/sprites/pathmouth_R.png (plateau + outcrop) and pathmouth_L.png (vegetated rock stack + earth wall).  The older cut-outs, the
// "correction" decal (pathmouth_fix) and the hand-stroked outline decal are REMOVED: nothing of the previous cliff output remains.
//
// WHAT THE ARTWORK SHOWS: one side (R) a broad raised earthen plateau whose rim rises away from the path, a leaf-shaped earth wall on its path-facing end and ONE outcrop of chunky stone columns; the other side (L)
// a compact vegetated rock bank with a diagonal earth wall hugging the opening.  The two are never mirrored copies; the opening between them is the mouth (2 tiles = 128 world px) and stays low: wet sand + swash.
// HOW IT IS BUILT: carveTerraces() changes the REAL tile footprint (plateau on the carved DIRT, one bank tile on the other side) so the blocked grid follows; terraceDecals() lays the two pieces on it as ground decals
// (under water/entities, crisp), flagged `land`: the water shader stamps their opaque pixels into its land mask (water3d.buildData) so the water's edge follows the artwork's own contour; the tiles the stone stands on are blocked.
export const PATH_CLIFF = {
  side: "R",                                              // "R" | "L" | "auto" (by seed): which side carries the plateau; the other side gets the rock bank
  plateau: { len: 5, depth: 2, start: 0 },                // tiles along the water edge away from the path / tiles of depth (south) / 0 = the plateau starts on the path's soil shoulder (its west end is over the path edge, like the reference)
  ref: {                                                  // measurements of the sprite (px; s = sprite px per world px) - written by tools/art/cut_pathmouth.py
    s: 3.0, x: 0, y: 0, w: 944, h: 520, dy: 3,
    // ax/ay = the plateau's path-facing tip (where its rim meets the earth wall's top) in sprite px = the engine's anchor (plateau edge x, water line): the opening between the banks is then exactly the artwork's (734 ref px = the 2-tile mouth)
    ax: 680.5, ay: 317.4,
    blocks: [[684, 348, 874, 486], [0, 6, 179, 442]],     // the stones' boxes: right outcrop, left rock stack (they block movement)
    // the new shoreline of the cove right of the rock stack (owner 20 Dec 19:18, yellow line on his render): sprite px, WATER side polygon - the earth wedge at the stack's tip is erased from the sprite (cut_pathmouth.py WEDGE),
    // the water now reaches the fern's edge and follows the yellow line (tip -> existing shoreline).  Stamped as water BEFORE the artwork's own land, so the artwork's opaque pixels stay land.
    cove: [[236, 282], [330, 282], [470, 282], [470, 298], [445, 308], [420, 314], [402, 320], [373, 325], [347, 327], [326, 329], [306, 336], [293, 345], [277, 352], [262, 360], [246, 352], [238, 318], [231, 300]],
  },
};

/** runs of ROAD/YARD tiles with water directly above them (the camera cannot see that bank's face); DIRT beside the run is part of the path */
export function findMouths(tiles, cols, rows, T) {
  const isWet = (t) => t === T.WATER || t === T.SHALLOW || t === T.POND, road = (t) => t === T.ROAD || t === T.YARD, out = [];
  const ok = (c, r) => c >= 0 && c < cols && r > 0 && r < rows && road(tiles[r * cols + c]) && isWet(tiles[(r - 1) * cols + c]);
  for (let r = 1; r < rows - 3; r++) for (let c = 0; c < cols; c++) {
    if (!ok(c, r) || ok(c - 1, r)) continue; let c0 = c, c1 = c; while (ok(c1 + 1, r)) c1++;
    while (c1 + 1 < cols && tiles[r * cols + c1 + 1] === T.DIRT) c1++; while (c0 > 0 && tiles[r * cols + c0 - 1] === T.DIRT) c0--;
    out.push({ r, c0, c1 }); c = c1;
  }
  return out;
}

/** change the REAL footprint: the bay beside each path mouth becomes a raised soil plateau (rounded far end), the opposite side gets one bank tile for the rock bank to stand on.  Call before `blocked` is derived. */
export function carveTerraces(tiles, cols, rows, T, rnd, cfg = {}) {
  const out = [], isWet = (t) => t === T.WATER || t === T.SHALLOW || t === T.POND;
  for (const m of findMouths(tiles, cols, rows, T)) {
    const sd = cfg.side || PATH_CLIFF.side, side = sd === "auto" ? (rnd() < 0.5 ? "L" : "R") : sd, dir = side === "R" ? 1 : -1, P = { ...PATH_CLIFF.plateau, ...cfg.plateau };
    const x0 = dir > 0 ? m.c1 - P.start + 0 : m.c0 + P.start, cells = [];
    for (let k = 0; k < P.len; k++) for (let d = 0; d < P.depth; d++) {
      if (d === P.depth - 1 && k === P.len - 1) continue;   // rounded outer end
      const c = x0 + dir * k, r = m.r + d; if (c < 2 || c >= cols - 2 || r >= rows - 3) continue;
      const t = tiles[r * cols + c]; if (t === T.FOREST || t === T.ROAD || t === T.YARD) continue;
      if (t !== T.DIRT) { tiles[r * cols + c] = T.DIRT; } cells.push([c, r]);
    }
    // (owner 20 Dec: "remove the land that blocks the water ... it is WATER".)  The old single GRASS "footing" tile on the other side of the opening is GONE: in the reference that spot is open water up to the rock bank's own earth wall, and
    // the bank itself comes from the artwork (its opaque pixels are land for the water shader).  Tiles there stay what the map made them: water.
    out.push({ ...m, side, dir, x0, edgeX: (dir > 0 ? x0 : x0 + 1) * 64, cells, cfg });
  }
  return out;
}

/** lay the two pieces on the carved footprint.  Returns { decals, block, removed, wet } - wet = polygons [[x,y]..] in world px that are water regardless of the tiles (the cove's shoreline); decals are {img,x,y,w,h,flip,land} in world px (drawn right after the ground; `land` = the water shader treats their opaque pixels as land), block = [[col,row]] the stone stands on */
export function terraceDecals(plans, tile, sprites, props) {
  const decals = [], block = [], removed = [], wet = [], ref = PATH_CLIFF.ref, img = sprites.pathmouth;   // the owner's own pixels, no grading, no outline added
  if (!img) return { decals, block, removed, wet };
  for (const pl of plans) {
    const d = pl.dir, ex = pl.edgeX, yw = pl.r * tile, sc = ref.s;
    // sprite px -> world px, relative to the anchor (the plateau's path-facing tip at the water line); mirrored when the plateau sits on the left
    const wx = (rx) => ex + d * (rx - ref.ax) / sc, wy = (ry) => yw + ref.dy + (ry - ref.ay) / sc;
    const xa = wx(ref.x), xb = wx(ref.x + ref.w);
    const dc = { img, x: Math.min(xa, xb), y: wy(ref.y), w: ref.w / sc, h: ref.h / sc, flip: d < 0, land: true }; decals.push(dc);
    if (ref.cove) wet.push(ref.cove.map(([cx, cy]) => [wx(cx), wy(cy)]));
    // nothing may stand on or hang over the artwork: a prop goes when its base is inside the artwork's footprint OR its whole sprite box (crowns!) overlaps it - the olive trees on the bank used to hide the rock stack
    if (props) for (let i = props.length - 1; i >= 0; i--) {
      const p = props[i]; if (p.npc || p.kind === "river_rock" || p.node?.quest) continue;   // (ordinary resource nodes - rocks, herbs, stumps - may go: they are scenery)
      const bx0 = p.x - (p.w || 0) / 2, bx1 = p.x + (p.w || 0) / 2, by0 = p.y - (p.h || 0), by1 = p.y, m = 6;
      const inside = p.x > dc.x - 8 && p.x < dc.x + dc.w + 8 && p.y > dc.y + 4 && p.y < dc.y + dc.h + 16;      // base on (or hugging) the artwork
      const hangs = (p.kind === "tree") && bx1 > dc.x + m * 2 && bx0 < dc.x + dc.w - m && by1 > dc.y + m && by0 < dc.y + dc.h - m && p.y < dc.y + dc.h + 170;   // a crown reaching over it
      if (inside || hangs) removed.push(...props.splice(i, 1));
    }
    for (const [bx0, by0, bx1, by1] of ref.blocks) {
      const xs = [wx(bx0), wx(bx1)].sort((a, b) => a - b);
      for (let r = Math.floor(wy(by0) / tile); r <= Math.floor((wy(by1) - 2) / tile); r++) for (let c = Math.floor((xs[0] + 6) / tile); c <= Math.floor((xs[1] - 8) / tile); c++) block.push([c, r]);
    }
  }
  return { decals, block, removed, wet };
}
