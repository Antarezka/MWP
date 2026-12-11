// V20-VFX-03 / ADR-009 water renderer.  The legacy water (art/water.js bake + animate.drawWater) was deleted on the owner's order (6 Dec 2026).
// Pipeline (owner order): 1 author frames with the PixelLab VFX tools  ->  2 render here + compare with the reference videos (match gate)  ->  3 stress test 60 / 300 mobs  ->  4 remap areas.
//
// What this file draws (V19 23.3, three layers, NO fluid simulation; reference = SpriteCook "6 cheap layers" + the painterly RPG-editor showcase):
//   waterbed / body  static posterised depth bands (distance to the bank, 8 px cells, flat palette measured from the reference), a dark back bank on the far (north) side, a light near-bank band (sky light)
//   surface frames   PixelLab atlas sheets (public/game-art/water/*.png, 10 fps pixel cadence, whole-pixel blits only):
//                    flow (river current streaks, seamless, 4 directions), ripple (flattened rings), glint (blinking cyan ticks), shore (lapping foam dashes + damp film),
//                    fall (waterfall columns, seamless vertical), wake (broken concentric swim wake; exported as drawWake for the hero / mobs)
// Everything is 1:1 integer blits from pre-rotated strips -> stays on the Skia aligned fast path.  Never scales or rotates per frame.
export const LIQUID = { status: "atlas-v1", source: "pixellab-vfx" };

const FPS = 10, CS = 8;                                   // pixel cadence of the reference (about 10 fps) and the body-band cell size (px)
const BODY = ["#5b9da8", "#367d83", "#1d4a57", "#133844", "#0e2a33"];   // light near-bank, mid, deep, deepest, dark back bank (measured from the reference final frame)
const SHEETS = { flow: ["flow.png", 64, 64, 4, 16], fall: ["fall.png", 64, 64, 3, 8], glint: ["glint.png", 48, 32, 4, 16], ripple: ["ripple.png", 128, 72, 5, 24], shore: ["shore.png", 64, 16, 4, 16], wake: ["wake.png", 96, 48, 4, 16] };
const Q = { ready: false, flow: null, fall: null, glint: null, ripple: null, shore: null, wake: null };
const img = (url) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });

/** a strip canvas: every frame of a sheet laid out in one row, rotated by `rot` (0/90/180/270, exact) and mirrored in output space */
function strip(im, def, rot, mx = 1, my = 1) {
  const [, fw, fh, cols, n] = def, sw = rot % 180 !== 0, rw = sw ? fh : fw, rh = sw ? fw : fh;
  const cv = document.createElement("canvas"); cv.width = rw * n; cv.height = rh; const g = cv.getContext("2d"); g.imageSmoothingEnabled = false;
  for (let i = 0; i < n; i++) {
    g.save(); g.translate(i * rw + rw / 2, rh / 2); g.scale(mx, my); g.rotate(rot * Math.PI / 180);
    g.drawImage(im, (i % cols) * fw, Math.floor(i / cols) * fh, fw, fh, -fw / 2, -fh / 2, fw, fh); g.restore();
  }
  return { cv, w: rw, h: rh, n };
}

/** load the PixelLab water sheets (called once from loader.js).  Without them the renderer falls back to the flat body bands only. */
export async function loadLiquid(artBase) {
  const base = artBase + "water/", ims = {};
  await Promise.all(Object.entries(SHEETS).map(async ([k, d]) => { ims[k] = await img(base + d[0]); }));
  if (ims.flow) Q.flow = [0, 90, 180, 270].map((r) => [strip(ims.flow, SHEETS.flow, r), strip(ims.flow, SHEETS.flow, r, r % 180 ? -1 : 1, r % 180 ? 1 : -1)]);   // [dir E,S,W,N][plain, mirrored across the flow]
  if (ims.shore) Q.shore = { S: strip(ims.shore, SHEETS.shore, 0), N: strip(ims.shore, SHEETS.shore, 180), E: strip(ims.shore, SHEETS.shore, 270), W: strip(ims.shore, SHEETS.shore, 90) };
  for (const k of ["fall", "glint", "ripple", "wake"]) if (ims[k]) Q[k] = strip(ims[k], SHEETS[k], 0);
  Q.ready = !!(Q.flow || Q.shore || Q.ripple);
}

const hash = (a, b, k = 0) => { let h = (Math.imul(a + 374761393, 668265263) ^ Math.imul(b + 1274126177, 2246822519) ^ Math.imul(k + 97, 3266489917)) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const prepared = new WeakMap();

/** per-world, built once: distance field in 8 px cells, band runs per cell row, ripple / glint / shore instance lists */
function prep(world) {
  const T = world.tile, cols = world.cols, rows = world.rows, tiles = world.tiles, W = world.waterTypes, N = T / CS, cw = cols * N, ch = rows * N;
  const isW = (c, r) => c < 0 || r < 0 || c >= cols || r >= rows || W.includes(tiles[r * cols + c]);   // outside the map counts as water: no bank there
  const INF = 1e8, d = new Int32Array(cw * ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) d[y * cw + x] = isW((x / N) | 0, (y / N) | 0) ? INF : 0;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = y * cw + x; let v = d[i]; if (!v) continue; if (x) v = Math.min(v, d[i - 1] + 3); if (y) { v = Math.min(v, d[i - cw] + 3); if (x) v = Math.min(v, d[i - cw - 1] + 4); if (x < cw - 1) v = Math.min(v, d[i - cw + 1] + 4); } d[i] = v; }
  for (let y = ch - 1; y >= 0; y--) for (let x = cw - 1; x >= 0; x--) { const i = y * cw + x; let v = d[i]; if (!v) continue; if (x < cw - 1) v = Math.min(v, d[i + 1] + 3); if (y < ch - 1) { v = Math.min(v, d[i + cw] + 3); if (x < cw - 1) v = Math.min(v, d[i + cw + 1] + 4); if (x) v = Math.min(v, d[i + cw - 1] + 4); } d[i] = v; }
  // bands: 0 light near-bank (<= 3 cells), 1 mid (<= 8), 2 deep (<= 16), 3 deepest, 4 dark back bank (bank within 3 cells NORTH of the cell)
  const band = new Uint8Array(cw * ch), lastLand = new Int32Array(cw).fill(-99);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const i = y * cw + x, v = d[i]; if (!v) { lastLand[x] = y; band[i] = 255; continue; }
    band[i] = y - lastLand[x] <= 3 ? 4 : v <= 9 ? 0 : v <= 24 ? 1 : v <= 48 ? 2 : 3;
  }
  const runs = []; for (let y = 0; y < ch; y++) { const rr = []; let x = 0; while (x < cw) { const b = band[y * cw + x]; if (b === 255) { x++; continue; } let x1 = x + 1; while (x1 < cw && band[y * cw + x1] === b) x1++; rr.push(x, x1, b); x = x1; } runs.push(Int32Array.from(rr)); }
  // instance lists (tile lattice + deterministic jitter, so the picture never changes between visits)
  const ripples = [], glints = [], shore = [], flowTiles = [], distAt = (px, py) => d[Math.min(ch - 1, Math.max(0, (py / CS) | 0)) * cw + Math.min(cw - 1, Math.max(0, (px / CS) | 0))] / 3 * CS;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const t = tiles[r * cols + c]; if (!W.includes(t)) continue;
    const pond = t === 7, river = t === 4, x0 = c * T, y0 = r * T;
    if (hash(c, r, 1) < (pond ? 0.2 : 0.07)) { const x = x0 + hash(c, r, 2) * T, y = y0 + hash(c, r, 3) * T; if (distAt(x, y) >= 76) ripples.push({ x: Math.round(x), y: Math.round(y), ph: Math.floor(hash(c, r, 4) * 24) }); }
    if (hash(c, r, 5) < 0.3) { const x = x0 + hash(c, r, 6) * T, y = y0 + hash(c, r, 7) * T; if (distAt(x, y) >= 14) glints.push({ x: Math.round(x), y: Math.round(y), ph: Math.floor(hash(c, r, 8) * 16) }); }
    const lS = !isW(c, r + 1), lN = !isW(c, r - 1), lE = !isW(c + 1, r), lW = !isW(c - 1, r);
    if (lS) shore.push({ k: "S", x: x0, y: y0 + T - 16, ph: Math.floor(hash(c, r, 9) * 16) }); if (lN) shore.push({ k: "N", x: x0, y: y0, ph: Math.floor(hash(c, r, 10) * 16) });
    if (lE) shore.push({ k: "E", x: x0 + T - 16, y: y0, ph: Math.floor(hash(c, r, 11) * 16) }); if (lW) shore.push({ k: "W", x: x0, y: y0, ph: Math.floor(hash(c, r, 12) * 16) });
    if (river && !lS && !lN && !lE && !lW) flowTiles.push({ x: x0, y: y0, m: hash(c, r, 13) < 0.5 ? 0 : 1 });
  }
  return { cw, ch, runs, ripples, glints, shore, flowTiles };
}

/** @param {CanvasRenderingContext2D} c world-space context  @param world area world (tiles, cols, rows, tile, waterTypes[, flowDir "E"|"S"|"W"|"N", falls[{x,y,w,h}]])  @param {number} time  @param view {x0,y0,x1,y1} */
export function drawLiquid(c, world, time, view) {
  const W = world.waterTypes, tiles = world.tiles; if (!W || !tiles) return;
  let P = prepared.get(world); if (!P) { P = prep(world); prepared.set(world, P); }
  const f = Math.floor(time * FPS), vx0 = view.x0, vx1 = view.x1, vy0 = view.y0, vy1 = view.y1;
  // waterbed + depth bands (one fill per band)
  const cx0 = Math.max(0, Math.floor(vx0 / CS)), cx1 = Math.min(P.cw, Math.ceil(vx1 / CS)), cy0 = Math.max(0, Math.floor(vy0 / CS)), cy1 = Math.min(P.ch, Math.ceil(vy1 / CS));
  for (let b = 0; b < BODY.length; b++) {
    c.fillStyle = BODY[b]; c.beginPath(); let any = false;
    for (let y = cy0; y < cy1; y++) { const rr = P.runs[y]; for (let k = 0; k < rr.length; k += 3) if (rr[k + 2] === b && rr[k + 1] > cx0 && rr[k] < cx1) { c.rect(rr[k] * CS, y * CS, (rr[k + 1] - rr[k]) * CS, CS); any = true; } }
    if (any) c.fill();
  }
  if (!Q.ready) return;
  const blit = (S, fi, dx, dy) => c.drawImage(S.cv, (fi % S.n) * S.w, 0, S.w, S.h, dx, dy, S.w, S.h);
  // river current (all tiles share one phase so the streaks run on across tile borders)
  if (Q.flow) { const dir = { E: 0, S: 1, W: 2, N: 3 }[world.flowDir || "S"] ?? 1, fi = f % 16; for (const t of P.flowTiles) if (t.x + 64 > vx0 && t.x < vx1 && t.y + 64 > vy0 && t.y < vy1) blit(Q.flow[dir][t.m], fi, t.x, t.y); }
  if (Q.shore) for (const s of P.shore) { const S = Q.shore[s.k]; if (s.x + S.w > vx0 && s.x < vx1 && s.y + S.h > vy0 && s.y < vy1) blit(S, f + s.ph, s.x, s.y); }
  if (Q.ripple) for (const s of P.ripples) if (s.x + 64 > vx0 && s.x - 64 < vx1 && s.y + 36 > vy0 && s.y - 36 < vy1) blit(Q.ripple, f + s.ph, s.x - 64, s.y - 36);
  if (Q.glint) for (const s of P.glints) if (s.x + 24 > vx0 && s.x - 24 < vx1 && s.y + 16 > vy0 && s.y - 16 < vy1) blit(Q.glint, f + s.ph, s.x - 24, s.y - 16);
  if (Q.fall && world.falls) for (const F of world.falls) for (let y = F.y; y < F.y + F.h; y += 64) for (let x = F.x; x < F.x + F.w; x += 64) if (x + 64 > vx0 && x < vx1 && y + 64 > vy0 && y < vy1) blit(Q.fall, f, x, y);
}

/** broken concentric swim wake centred on (x, y) (hero / mob in deep water).  `ph` offsets the loop. */
export function drawWake(c, x, y, time, ph = 0) { if (Q.wake) c.drawImage(Q.wake.cv, ((Math.floor(time * FPS) + ph) % 16) * 96, 0, 96, 48, Math.round(x) - 48, Math.round(y) - 24, 96, 48); }
