// Monster puppets: most species are one clean still picture (game-art/monsters/<art>.png) animated procedurally; ART[...].anim species use real frames —
// breathing, walk hop + tilt, wind-up / lunge / recover attack, hit recoil + white flash, topple-and-fade death, pop-in spawn.
// Recolours (zones 7+, sub bosses, bosses) are made once with a canvas filter (hue / saturation / brightness).
import { createCanvas } from "./paint.js";
import { ART } from "../data/mobs.js";

const store = new Map();   // key -> sprite | "loading" | null
const LIFT = { vampire_bat: 30 };    // hovering creatures
const keyOf = (sp) => `${sp.art}|${sp.hue || 0}|${sp.sat || 1}|${sp.bri || 1}`;
const whiteOf = (src) => { const cc = createCanvas(src.width, src.height), x = cc.getContext("2d"); x.drawImage(src, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = "#fff"; x.fillRect(0, 0, src.width, src.height); return cc; };
const loadImg = (url) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });

function bake(img, sp) {
  const w = img.naturalWidth, h = img.naturalHeight, anim = ART[sp.art]?.anim;
  if (anim && !(sp.hue || sp.sat || sp.bri)) return { anim, img, white: null, w: anim.bw[1], h: anim.refH };   // untinted atlas: draw the image itself, no second copy in memory
  const base = createCanvas(w, h), bx = base.getContext("2d"), tint = (sp.hue || sp.sat || sp.bri) && "filter" in bx;
  if (tint) bx.filter = `hue-rotate(${sp.hue || 0}deg) saturate(${sp.sat || 1}) brightness(${sp.bri || 1})`;
  bx.drawImage(img, 0, 0); bx.filter = "none";
  if (anim) return { anim, img: base, white: null, w: anim.bw[1], h: anim.refH };   // frame atlas: w / h = body width / height inside one cell
  return { img: base, white: whiteOf(base), w, h };
}
/** load (and recolour) the portraits for these species; resolves when every one is ready */
export function loadMonsterArt(base, species) {
  const root = base + "game-art/monsters/", jobs = [], raw = new Map();
  const getRaw = (art) => { if (!raw.has(art)) raw.set(art, loadImg(ART[art]?.anim ? `${root}anim/${art}.webp` : `${root}${art}.png`)); return raw.get(art); };
  for (const sp of species) { const k = keyOf(sp); if (store.get(k) && store.get(k) !== "loading") continue; store.set(k, "loading"); jobs.push(getRaw(sp.art).then((img) => store.set(k, img ? bake(img, sp) : null))); }
  return Promise.all(jobs);
}
/** entering another area: forget the pictures its species do not use, so their memory is reclaimed (they load again on return) */
export function releaseMonsterArt(species = []) { const keep = new Set(species.map(keyOf)); for (const [k, v] of store) if (!keep.has(k) && v !== "loading") store.delete(k); }
export const monsterSprite = (sp) => { const s = store.get(keyOf(sp)); return s && s !== "loading" ? s : null; };

/** display-size copy of a portrait (+ its white flash twin), made by halving steps with the high-quality filter and cached per pixel height; null when the sprite is drawn near its own size */
function fitSprite(spr, dw, dh) {
  const th = Math.round(dh), tw = Math.round(dw); if (tw < 6 || th < 6 || tw > spr.w * 0.8) return null;
  const m = spr.fit || (spr.fit = new Map()); let f = m.get(th); if (f) return f;
  if (m.size >= 4) m.clear();   // zoom / adaptive-scale changes: keep only the recent sizes
  const step = (src) => { let cur = src, cw = src.width, ch = src.height; while (cw / 2 > tw) { const nw = Math.max(tw, Math.round(cw / 2)), nh = Math.max(th, Math.round(ch / 2)), cc = createCanvas(nw, nh), x = cc.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(cur, 0, 0, nw, nh); cur = cc; cw = nw; ch = nh; }
    const out = createCanvas(tw, th), ox = out.getContext("2d"); ox.imageSmoothingEnabled = true; ox.imageSmoothingQuality = "high"; ox.drawImage(cur, 0, 0, tw, th); return out; };
  f = { img: step(spr.img), white: step(spr.white), tw, th, imgM: null, whiteM: null }; m.set(th, f); return f;
}
const flipOf = (src) => { const cc = createCanvas(src.width, src.height), x = cc.getContext("2d"); x.translate(src.width, 0); x.scale(-1, 1); x.drawImage(src, 0, 0); return cc; };
/** device-space blit of a pre-scaled portrait leaning by `lean` px at its top and squashed by `dz` px: horizontal strips, each shifted by whole pixels and copied 1:1, so Skia keeps its aligned-copy fast path (a rotated / scaled drawImage costs ~4x more); the feet stay planted */
export function blitStrips(c, img, X, Y, tw, th, lean, dz) {
  const x0 = Math.round(X - tw / 2);
  if (Math.abs(lean) < 0.5 && Math.abs(dz) < 0.5) { c.drawImage(img, x0, Math.round(Y - th)); return; }
  const n = Math.max(3, Math.min(9, Math.round(th / 16))), sh = Math.ceil(th / n);
  for (let i = 0; i < n; i++) { const s0 = i * sh, h2 = Math.min(sh + 1, th - s0); if (h2 <= 0) break; const f = 1 - (s0 + h2 / 2) / th; c.drawImage(img, 0, s0, tw, h2, Math.round(x0 + lean * f), Math.round(Y - th + s0 - dz * f), tw, h2); }
}
// ---------------------------------------------------------------- frame-atlas monsters (ART[...].anim): real 4-direction idle / move frames instead of the puppet motion
const DIRV = [[0, 1], [1, 0], [0, -1], [-1, 0]];   // front (walking down), east, back (up), west
const dirOfS = (s) => s.dir ?? ((s.face || 1) > 0 ? 1 : 3);
/** which atlas cell shows now.  Rows come in blocks of four directions: idle, then move (a.mr), then attack (a.ar); either of the last two may be missing.
 *  A strike plays the attack block once over the swing; `hostile` art also keeps looping it while it fights and stands.  Walk loops forward, idle plays there and back so it never jumps */
function frameOf(a, s) {
  const dir = dirOfS(s), cnt = a.cnt || { idle: a.n, move: a.n }, sw = s.swing ?? -1, move = (s.mv || 0) > 0.5;
  const tick = (fps) => Math.floor(Math.max(0, s.t * fps + s.id * 3)), pong = (n, t) => { if (n < 2) return 0; const i = t % (2 * n - 2); return i < n ? i : 2 * n - 2 - i; };
  if (a.tr !== undefined && s.wind >= 0 && !(sw >= 0 && sw <= 1)) return { row: a.tr + dir, col: Math.min(cnt.trig - 1, Math.floor(s.wind * cnt.trig)) };   // its own picture while an attack is being charged
  if (a.ar !== undefined && sw >= 0 && sw <= 1) return { row: a.ar + dir, col: Math.min(cnt.atk - 1, Math.floor(sw * cnt.atk)) };
  if (move && a.mr !== undefined) { const row = a.mr + dir, [i0, i1] = a.loops?.[row] || [0, cnt.move]; return { row, col: i0 + (tick(a.moveFps) % (i1 - i0)) }; }
  if (a.hostile && s.ag && !move) return { row: a.ar + dir, col: pong(cnt.atk, tick(a.atkFps)) };
  if (a.idle2 !== undefined) {   // two idle pictures by the owner: each loop picks one at random
    const t = tick(a.idleFps), loop = Math.floor(t / (2 * cnt.idle - 2)), roll = Math.abs(Math.sin((loop + 1) * 12.9898 + s.id * 78.233) * 43758.5453) % 1;
    return { row: (roll > 0.5 ? a.idle2 : 0) + dir, col: pong(cnt.idle, t) };
  }
  return { row: dir, col: pong(cnt.idle, tick(a.idleFps)) };
}
/** a floating spirit: world px its picture is lifted above the ground (the shadow stays on the ground) */
const hoverOf = (a, s, k) => (a.hover ? a.hover + Math.sin((s.t + s.id) * 2.6) * 3 : a.mr === undefined && (s.mv || 0) > 0.5 ? Math.abs(Math.sin(s.t * 7 + s.id)) * 4 : 0) * Math.min(1.6, k * a.refH / 110);
/** one frame of a packed atlas: [sx, sy, w, h, dx, dy], the picture trimmed to its own pixels, placed at (dx, dy) inside the logical fw x fh cell */
const frameRect = (a, row, col) => a.f[row * a.n + col];
let flashPad = null;
/** white hit flash of one frame without keeping a white copy of every atlas in memory */
function flashFrame(c, img, f, X, Y, w, h) {
  flashPad = flashPad || createCanvas(256, 256);
  if (flashPad.width < f[2] || flashPad.height < f[3]) { flashPad.width = Math.max(flashPad.width, f[2]); flashPad.height = Math.max(flashPad.height, f[3]); }
  const x = flashPad.getContext("2d"); x.globalCompositeOperation = "source-over"; x.clearRect(0, 0, flashPad.width, flashPad.height); x.drawImage(img, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
  x.globalCompositeOperation = "source-in"; x.fillStyle = "#fff"; x.fillRect(0, 0, f[2], f[3]); c.drawImage(flashPad, 0, 0, f[2], f[3], X, Y, w, h);
}
function drawAnim(c, spr, s) {
  const a = spr.anim, k = s.h / a.refH, { row, col } = frameOf(a, s), dir = dirOfS(s), big = s.tier === "boss" || s.tier === "sub", tt = s.t + s.id * 3.1;
  const sw = s.swing ?? -1, born = s.born ?? 1, d = s.dead || 0, swinging = sw >= 0 && sw <= 1;
  if (!s.sh) drawShadow(c, monsterShadow(spr, s), (born < 1 ? born : 1) * (1 - d * d) * (1 + 0.1 * d));   // spawning / dying: the calm ones are drawn in the shared shadow pass
  if (s.tx !== undefined && !swinging && !(s.hit > 0) && born >= 1 && d === 0) {   // calm: one aligned device-space blit of the current frame
    const breathe = big ? 1 + Math.max(0, Math.sin(tt * 2.6)) * 0.03 : 1, f = frameRect(a, row, col); if (!f) return;   // bosses / sub-bosses also heave slowly: never static
    const z = k * s.ds, bz = z * breathe, X = Math.round(s.x * s.ds + s.tx - a.ax * z + f[4] * z), Y = Math.round((s.y - hoverOf(a, s, k)) * s.ds + s.ty - a.ay * bz + f[5] * bz), w = Math.max(1, Math.round(f[2] * z)), h = Math.max(1, Math.round(f[3] * bz));
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = z < 0.75 ? "medium" : "low";
    c.drawImage(spr.img, f[0], f[1], f[2], f[3], X, Y, w, h);
    if (s.flash > 0.02) { c.globalAlpha = Math.min(0.85, s.flash * 0.9); flashFrame(c, spr.img, f, X, Y, w, h); }
    c.restore(); return;
  }
  // wind-up -> lunge, hit recoil, pop-in and death run on top of the frames, along the facing direction
  const [vx, vy] = DIRV[dir]; let ox = 0, oy = -hoverOf(a, s, k), sx = 1, sy = 1, alpha = 1, push = 0;
  if (swinging && a.ar !== undefined) push = sw < 0.32 ? -4 * ease(sw / 0.32) : sw < 0.55 ? -4 + 20 * ease((sw - 0.32) / 0.23) : 16 * (1 - ease((sw - 0.55) / 0.45));   // real attack frames: only a short step in and back
  else if (swinging) {
    if (sw < 0.32) { const e = ease(sw / 0.32); push = -8 * e; sy *= 1 + 0.07 * e; sx *= 1 - 0.04 * e; }
    else if (sw < 0.55) { const e = ease((sw - 0.32) / 0.23); push = -8 + 34 * e; sx *= 0.96 + 0.16 * e; sy *= 1.07 - 0.13 * e; }
    else { const e = ease((sw - 0.55) / 0.45); push = 26 * (1 - e); sx *= 1.12 - 0.12 * e; sy *= 0.94 + 0.06 * e; }
  }
  if (s.hit > 0) { push -= 9 * s.hit; sy *= 1 - 0.07 * s.hit; sx *= 1 + 0.06 * s.hit; }
  ox += vx * push; oy += vy * push * 0.6;
  if (born < 1) { const e = Math.max(0, back(Math.min(1, born))); sx *= 0.5 + 0.5 * e; sy *= 0.5 + 0.5 * e; alpha = Math.min(1, born * 2.2); }
  if (d > 0) { const e = ease(d); sy *= 1 - 0.72 * e; sx *= 1 + 0.22 * e; oy = oy * (1 - e) + 6 * e; alpha *= 1 - d * d; }
  const f = frameRect(a, row, col); if (alpha <= 0.01 || !f) return;
  const X = (f[4] - a.ax) * k, Y = (f[5] - a.ay) * k, w = f[2] * k, h = f[3] * k;
  c.save(); c.globalAlpha = alpha; c.translate(s.x + ox, s.y + oy); c.scale(sx, sy); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = k * (s.ds || 1) < 0.75 ? "medium" : "low";
  c.drawImage(spr.img, f[0], f[1], f[2], f[3], X, Y, w, h);
  if (s.flash > 0.02) { c.globalAlpha = alpha * Math.min(0.85, s.flash * 0.9); flashFrame(c, spr.img, f, X, Y, w, h); }
  c.restore();
}

let blob = null;
/** one soft ground shadow (dark core, feathered rim) stretched to the creature's footprint */
export function drawShadow(c, sd, alpha = 1) {
  if (!(sd.rx > 0) || alpha <= 0.01) return;
  if (!blob) { blob = createCanvas(128, 128); const x = blob.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(26,20,36,1)"); g.addColorStop(0.55, "rgba(26,20,36,0.9)"); g.addColorStop(0.8, "rgba(26,20,36,0.45)"); g.addColorStop(1, "rgba(26,20,36,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  const rx = sd.rx * 1.2, ry = sd.ry * 1.2;
  c.save(); c.globalAlpha = Math.min(1, 0.42 * (sd.a / 0.28) * alpha); c.drawImage(blob, sd.x - rx, sd.y - ry, rx * 2, ry * 2); c.restore();
}
/** ground shadow of a calm monster (no spawn / death animation): shared by the batched shadow pass and the per-monster fallback */
export function monsterShadow(spr, s) {
  if (spr.anim) { const a = spr.anim, k = s.h / a.refH, d = a.sh[dirOfS(s)];   // shaped per creature and per facing from where it touches the ground (mobframes.js)
    return { x: s.x + d[0] * k, y: s.y + d[1] * k, rx: d[2] * k, ry: d[3] * k, a: 0.28 }; }
  const art = ART[s.art] || { face: 1 }, k = Math.min(s.h / spr.h, (s.h * 2.0) / spr.w), w = spr.w * k, h = spr.h * k, tt = s.t + s.id * 3.1, lift = (LIFT[s.art] || 0) * (s.h / (ART[s.art]?.h || s.h)), G = gaitOf(s.art), hop = Math.abs(Math.sin(tt * G.f * (0.8 + 0.4 * (s.mv || 0)))) * (s.mv || 0) * G.hop;
  return { x: s.x, y: s.y - 2, rx: w * 0.4, ry: Math.max(5, h * 0.09), a: 0.28 * (1 - hop * 0.35 - (lift ? 0.3 : 0)) };
}

/** MOB MOTION RULE (owner, 5 Dec): every normal mob has its own gait (no two look-alike families), walk speed changes the step rate, and bosses / sub-bosses are never static - they always breathe heavily, shift weight and pulse. f = step rate (rad/s), rot = lean per step, hop = vertical bounce (x1 = the old default), sq = squash per step, lat = sideways sway px, bob = hover bob px, bf/ba = breathing rate (rad/s) / depth, sw = idle sway.
 Breathing reference (owner video, measured): ~1.1 Hz, about +-1.2 % of the body height. */
export const GAIT = {
  waddle:   { f: 8.4, rot: 0.045, hop: 1.0, sq: 0.028, lat: 0.0, bob: 0, bf: 6.4, ba: 0.014, sw: 0.010 },
  bound:    { f: 11.5, rot: 0.032, hop: 1.9, sq: 0.050, lat: 0.0, bob: 0, bf: 7.6, ba: 0.016, sw: 0.008 },
  scuttle:  { f: 24, rot: 0.018, hop: 0.25, sq: 0.012, lat: 1.3, bob: 0, bf: 9.0, ba: 0.010, sw: 0.014 },
  slither:  { f: 5.2, rot: 0.080, hop: 0.0, sq: 0.010, lat: 3.2, bob: 0, bf: 4.6, ba: 0.016, sw: 0.020 },
  squelch:  { f: 6.0, rot: 0.0, hop: 0.7, sq: 0.130, lat: 0.0, bob: 0, bf: 5.2, ba: 0.040, sw: 0.0 },
  stomp:    { f: 4.4, rot: 0.020, hop: 0.45, sq: 0.040, lat: 0.0, bob: 0, bf: 4.2, ba: 0.014, sw: 0.006 },
  glide:    { f: 3.4, rot: 0.030, hop: 0.0, sq: 0.020, lat: 0.8, bob: 5, bf: 5.0, ba: 0.018, sw: 0.016 },
  flutter:  { f: 15, rot: 0.050, hop: 0.0, sq: 0.020, lat: 0.0, bob: 7, bf: 9.5, ba: 0.014, sw: 0.020 },
  stride:   { f: 7.2, rot: 0.028, hop: 0.7, sq: 0.020, lat: 0.0, bob: 0, bf: 6.6, ba: 0.013, sw: 0.010 },
  sway:     { f: 3.0, rot: 0.060, hop: 0.0, sq: 0.015, lat: 1.6, bob: 0, bf: 4.0, ba: 0.020, sw: 0.024 },
  stiffhop: { f: 5.0, rot: 0.010, hop: 2.4, sq: 0.050, lat: 0.0, bob: 0, bf: 4.8, ba: 0.010, sw: 0.004 },
};
export const gaitOf = (artId) => GAIT[ART[artId]?.gait] || GAIT.waddle;
/** art ids that have no gait of their own (must stay empty: tested by the bench report) */
export const gaitMissing = () => Object.keys(ART).filter((k) => !GAIT[ART[k].gait]);

const ease = (k) => k * k * (3 - 2 * k), back = (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);

/** s = { x, y (feet), h (world height), face (+1 moving right), t, id, mv (0..1), swing (-1 | 0..1), hit (0..1), flash (0..1), born (0..1), dead (0..1), art } */
export function drawMonster(c, spr, s) {
  if (spr.anim) return drawAnim(c, spr, s);
  const art = ART[s.art] || { face: 1 }, k = Math.min(s.h / spr.h, (s.h * 2.0) / spr.w), w = spr.w * k, h = spr.h * k, tt = s.t + s.id * 3.1, mv = s.mv || 0, lift = (LIFT[s.art] || 0) * (s.h / (ART[s.art]?.h || s.h));
  const G = gaitOf(s.art), big = s.tier === "boss" || s.tier === "sub", ph = tt * G.f * (0.8 + 0.4 * mv), sn = Math.sin(ph);   // step phase: walking faster steps faster
  const hover = lift ? lift + Math.sin(tt * 3.2) * 4 + G.bob * Math.sin(ph * 0.5) : (G.bob ? G.bob * (1 + Math.sin(ph * 0.5)) : 0), hop = Math.abs(sn) * mv * G.hop;
  // idle: breathing + weight shift (a boss / sub-boss breathes slower and deeper, shifts its weight and pulses every few seconds - never static)
  const bf = big ? G.bf * 0.5 : G.bf, ba = big ? G.ba * 2.2 : G.ba, pulse = big ? 1 + 0.9 * Math.max(0, Math.sin(tt * 1.25)) ** 6 : 1;
  const br = Math.sin(tt * bf);
  let sx = 1 - br * ba * 0.45, sy = 1 + br * ba * pulse, rot = Math.sin(tt * (big ? 0.9 : 1.3)) * (big ? G.sw * 2 + 0.008 : G.sw), ox = G.lat ? G.lat * sn * (0.25 + 0.75 * mv) : 0, oy = -hop * Math.min(7, h * 0.07) * (lift ? 0 : 1) - hover;
  if (big) oy -= Math.max(0, br) * h * 0.012;   // the chest rises on every breath
  rot += sn * G.rot * mv; sy *= 1 + (G.sq * Math.cos(ph * 2)) * mv; if (G.sq > 0.1) sx *= 1 - (sy - 1) * 0.8;   // slimes keep their volume
  const sw = s.swing ?? -1;
  if (sw >= 0 && sw <= 1) {                              // wind-up -> lunge -> recover
    if (sw < 0.32) { const e = ease(sw / 0.32); ox -= 8 * e; rot -= 0.14 * e; sy *= 1 + 0.07 * e; sx *= 1 - 0.04 * e; }
    else if (sw < 0.55) { const e = ease((sw - 0.32) / 0.23); ox += -8 + 34 * e; rot += -0.14 + 0.34 * e; sx *= 0.96 + 0.18 * e; sy *= 1.07 - 0.14 * e; }
    else { const e = ease((sw - 0.55) / 0.45); ox += 26 * (1 - e); rot += 0.2 * (1 - e); sx *= 1.14 - 0.14 * e; sy *= 0.93 + 0.07 * e; }
  }
  if (s.hit > 0) { ox -= 9 * s.hit; rot -= 0.12 * s.hit; sy *= 1 - 0.07 * s.hit; sx *= 1 + 0.06 * s.hit; }
  let alpha = 1; const born = s.born ?? 1;
  if (born < 1) { const e = Math.max(0, back(Math.min(1, born))); sx *= 0.5 + 0.5 * e; sy *= 0.5 + 0.5 * e; alpha = Math.min(1, born * 2.2); }
  const d = s.dead || 0; if (d > 0) { const e = ease(d); sy *= 1 - 0.72 * e; sx *= 1 + 0.22 * e; rot += 0.35 * e; oy += 6 * e; alpha *= 1 - d * d; }
  // ground shadow (skipped when the batched shadow pass already drew it)
  if (!s.sh) { c.save(); c.globalAlpha = 0.28 * alpha * (1 - hop * 0.35 - (lift ? 0.3 : 0)); c.fillStyle = "#1a1424"; c.beginPath(); c.ellipse(s.x, s.y - 2, w * 0.4 * (0.9 + 0.1 * sy) * (1 + 0.1 * d), Math.max(5, h * 0.09), 0, 0, 6.2832); c.fill(); c.restore(); }
  if (alpha <= 0.01) return;
  if (s.tx !== undefined && !(sw >= 0 && sw <= 1) && !(s.hit > 0) && born >= 1 && d === 0) {   // calm monster (walking / idle): aligned strip blit in device space, same lean + squash as the transform below
    const fit = fitSprite(spr, w * s.ds, h * s.ds);
    if (fit) {
      const fl = (s.face || 1) * (art.face || 1), tw = fit.tw, th = fit.th, X = Math.round(s.x * s.ds + s.tx), Y = Math.round((s.y + oy) * s.ds + s.ty), lean = fl * rot * th, dz = (sy - 1) * th, flip = fl < 0, XO = Math.round(fl * ox * s.ds);
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "low";
      blitStrips(c, flip ? (fit.imgM || (fit.imgM = flipOf(fit.img))) : fit.img, X + XO, Y, tw, th, lean, dz);
      if (s.flash > 0.02) { c.globalAlpha = Math.min(0.85, s.flash * 0.9); blitStrips(c, flip ? (fit.whiteM || (fit.whiteM = flipOf(fit.white))) : fit.white, X + XO, Y, tw, th, lean, dz); }
      c.restore(); return;
    }
  }
  c.save(); c.globalAlpha = alpha; c.translate(s.x, s.y + oy); c.scale((s.face || 1) * (art.face || 1), 1); c.translate(ox, 0); c.rotate(rot); c.scale(sx, sy);
  const fit = fitSprite(spr, w * (s.ds || 1), h * (s.ds || 1));   // pre-scaled once to the pixel size it is drawn at (V20-PERF-05): the per-frame blit is ~1:1, so the cheap filter is enough
  if (fit) { c.imageSmoothingQuality = "low"; c.drawImage(fit.img, -w / 2, -h, w, h); if (s.flash > 0.02) { c.globalAlpha = alpha * Math.min(0.85, s.flash * 0.9); c.drawImage(fit.white, -w / 2, -h, w, h); } }
  else { c.imageSmoothingQuality = "high"; c.drawImage(spr.img, -w / 2, -h, w, h); if (s.flash > 0.02) { c.globalAlpha = alpha * Math.min(0.85, s.flash * 0.9); c.drawImage(spr.white, -w / 2, -h, w, h); } }
  c.restore();
}
/** top of the body (world y) - used to place HP bars */
export const topOf = (s, h) => s.y - h - ((LIFT[s.art] || 0) * (h / (ART[s.art]?.h || h)));
