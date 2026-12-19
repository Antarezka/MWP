// Path-mouth landform (owner's marked reference, 18-19 Dec 2026: "cliff area bawah" where a path meets a river from the south).
// THE OWNER'S RULE (19 Dec, 04:35): "Langsung ambil dari gambar kedua, jangan gambar ulang karena jadi salah" - the cliff pieces are CUT OUT of the owner's own marked reference (game-art/world/sprites/pathmouth_R.png and
// pathmouth_L.png, pixel-exact, alpha-keyed with a feathered polygon, the red marker line inpainted away) and laid onto the REAL landform.  Never redraw them procedurally.
//
// WHAT THE REFERENCE SHOWS (a landform, not a wall, not a prop stack):
//   * one side (the reference: RIGHT) is a broad raised earthen PLATEAU that projects inward toward the beach: flat warm soil (the path's soil), a nearly horizontal dry water edge (thin dark outline - the water
//     shader's hidden-bank lip), a rounded far end.  At its beach-facing front corner the raised ground is cut: a leaf-shaped earth wall on the path-facing end, two flat lip stones on the rim and ONE outcrop of
//     chunky stone columns standing in the cut (lit pale tops, grey-green faces).  Soil -> earth -> stone is one body (pathmouth_R.png carries all of it, soil included).
//   * the other side (the reference: LEFT) is a compact vegetated rock bank: a tiered stone stack with moss/grass and a curved earth wall hugging its path-facing side (pathmouth_L.png).
//   * the two are NEVER mirrored copies; the opening between them is ~1.9 tiles (121 world px) and stays low: wet sand + the shader's swash.
// HOW IT IS BUILT: carveTerraces() changes the REAL tile footprint (the bay beside the path becomes raised ground, one bank tile on the other side) so the water shader, the hidden-bank lip and the blocked grid
// follow; terraceDecals() lays the two cut-outs on that footprint as ground decals (drawn right after the ground bake, under water/entities, crisp) and blocks the tiles the stone stands on.
// PATH_CLIFF holds what a map may vary (which side, how long, how deep) while the logic stays the reference's.
import { createCanvas } from "./paint.js";

export const PATH_CLIFF = {
  grade: { sat: 0.7, gain: [1.08, 1.13, 1.08] },                // the reference's soil is a touch more orange than the engine's ground: the cut-outs are graded once to sit in the area's soil (pixels are otherwise untouched)
  side: "R",                                              // "R" | "L" | "auto" (by seed): which side carries the plateau; the other side gets the rock bank
  plateau: { len: 5, depth: 2, start: 0 },                // tiles along the water edge away from the path / tiles of depth (south) / 0 = the plateau starts on the path's soil shoulder (its west end is over the path edge, like the reference)
  ref: {                                                  // the reference's measurements (screenshot px; the world is 2.35 screenshot px per world px there)
    s: 2.35,
    R: { x: 512, y: 803, w: 245, h: 213, ax: 535, ay: 843, dy: 3, block: [555, 905, 741, 1000] },   // cut-out origin/size in the reference, anchor = the plateau's path-facing tip at its rim slab, stones' box
    L: { x: 42, y: 762, w: 224, h: 228, ax: 535, ay: 843, dy: 3, block: [56, 830, 250, 975] },      // same anchor: the rock bank sits 121 world px from the plateau tip, 28 px lower (the reference's composition)
    // the OWNER'S OWN CORRECTION of the finished landform (19 Dec, his edited image): cut out of his image only where it differs from my render, land only (left earth wall, plateau blend, outcrop edge).  Its own scale/frame, same anchor.
    fix: { s: 2.347, x: 228, y: 124, w: 851, h: 464, ax: 614.9, ay: 220.7, dy: 3 },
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
    const bc = dir > 0 ? m.c0 - 1 : m.c1 + 1, br = m.r - 1;   // the rock bank's footing on the other side of the opening
    if (bc >= 2 && bc < cols - 2 && isWet(tiles[br * cols + bc])) { tiles[br * cols + bc] = T.GRASS; cells.push([bc, br]); }
    out.push({ ...m, side, dir, x0, edgeX: (dir > 0 ? x0 : x0 + 1) * 64, cells, cfg });
  }
  return out;
}

/** lay the two cut-outs on the carved footprint.  Returns { decals, block } - decals are {img,x,y,w,h,flip} in world px (drawn right after the ground), block = [[col,row]] the stone stands on */
function graded(img) {
  const { sat, gain } = PATH_CLIFF.grade, cv = createCanvas(img.width, img.height), c = cv.getContext("2d"); c.drawImage(img, 0, 0);
  const im = c.getImageData(0, 0, cv.width, cv.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, (l + (d[i + k] - l) * sat) * gain[k])); }
  c.putImageData(im, 0, 0); return cv;
}
export function terraceDecals(plans, tile, sprites, props) {
  const decals = [], block = [], { s, R, L } = PATH_CLIFF.ref;
  for (const pl of plans) {
    const d = pl.dir, ex = pl.edgeX, yw = pl.r * tile;
    for (const [key, ref] of [["R", R], ["L", L], ["fix", PATH_CLIFF.ref.fix]]) {
      const raw = sprites["pathmouth_" + key]; if (!raw) continue; const img = key === "fix" ? raw : ((sprites._pmGraded ||= {})[key] ||= graded(raw));   // the owner's correction is already in the engine's tone: no grading
      // reference px -> world px, relative to the anchor (the plateau's path-facing tip at the water line); mirrored when the plateau sits on the left
      const sc = ref.s || s, wx = (rx) => ex + d * (rx - ref.ax) / sc, wy = (ry) => yw + ref.dy + (ry - ref.ay) / sc;
      const xa = wx(ref.x), xb = wx(ref.x + ref.w);
      const dc = { img, x: Math.min(xa, xb), y: wy(ref.y), w: ref.w / sc, h: ref.h / sc, flip: d < 0 }; decals.push(dc);
      if (key === "fix") continue;   // a correction layer on top of the two cut-outs: no prop clearing, no collision of its own
      if (props) for (let i = props.length - 1; i >= 0; i--) { const p = props[i]; if (p.x > dc.x + 4 && p.x < dc.x + dc.w - 4 && p.y > dc.y + 4 && p.y < dc.y + dc.h - 4) props.splice(i, 1); }   // clutter standing inside the cut-out's footprint would hide it
      const [bx0, by0, bx1, by1] = ref.block, xs = [wx(bx0), wx(bx1)].sort((a, b) => a - b);
      for (let r = Math.floor(wy(by0) / tile); r <= Math.floor((wy(by1) - 2) / tile); r++) for (let c = Math.floor((xs[0] + 6) / tile); c <= Math.floor((xs[1] - 8) / tile); c++) block.push([c, r]);
    }
  }
  return { decals, block };
}
