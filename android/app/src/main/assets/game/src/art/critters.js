// Little wildlife around the water: frogs, snakes, dragonflies, butterflies (the fish live in water3d.js and follow the same rule).
// Every creature is a small state machine:   idle / wander / hover / flutter  ->  (alert)  ->  FLEE  ->  calm again
// FLEE is triggered when the hero - or any NPC - comes too close (each kind has its own nerve: frogs sit tight until you are almost on top of them, dragonflies and butterflies leave early, snakes first
// freeze and rear up, then slither away).  A frog that has water within a leap jumps in (ring + splash, back on the bank some seconds later); a dragonfly now and then dips and leaves a ring.
// They are drawn from a few pixel blocks in code (no art files), one world unit = one block, so they sit in the same pixel language as the water.  Only creatures near the camera exist.
import { T as TT } from "./world.js";
import { createCanvas } from "./paint.js";

const rnd = Math.random, TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const TARGET = { frog: 5, snake: 2, dragonfly: 4, butterfly: 5 }, WIN = 720, U = 2.1;

export function createCritters() {
  const C = { w: null, list: [], t: 0, first: true, L: null, W: null };
  const idx = (x, y) => { const w = C.w, c = Math.floor(x / w.tile), r = Math.floor(y / w.tile); return c < 0 || r < 0 || c >= w.cols || r >= w.rows ? -1 : r * w.cols + c; };
  const wet = (x, y) => { const i = idx(x, y); return i >= 0 && C.w.waterTypes.includes(C.w.tiles[i]); };
  const tileAt = (x, y) => { const i = idx(x, y); return i >= 0 ? C.w.tiles[i] : -1; };
  // a land creature (the snake) may SWIM: it can slither into the water and out again.  On a river map the water is entered / left only over the path (ROAD 9 / YARD 8), like the hero: the raised cliffed banks stay a wall
  const swimOk = (x, y) => wet(x, y) || ground(x, y);
  const crossOk = (x0, y0, x1, y1) => { const a = wet(x0, y0), b = wet(x1, y1); if (a === b || !C.w.pathOnlyWater) return true; const L = tileAt(a ? x1 : x0, a ? y1 : y0); return L === 9 || L === 8; };
  const ground = (x, y) => { const i = idx(x, y); return i >= 0 && !C.w.blocked[i] && !C.w.waterTypes.includes(C.w.tiles[i]) && C.w.tiles[i] !== TT.FOREST; };
  const ripple = (x, y, life = 1.3, dt = 0) => C.W?.addRipple?.(x, y, life, (C.W.time || 0) + dt);
  let actors = [];
  /** the nearest thing that is too close for this creature (k = its nerve: < 1 = brave, > 1 = jumpy), or null */
  const scare = (o, k) => { let best = null, bd = 1e9; for (const a of actors) { const rr = (a.r || 70) * k, dx = o.x - a.x, dy = (o.y - a.y) * 1.3, d = dx * dx + dy * dy; if (d < rr * rr && d < bd) { bd = d; best = a; } } return best; };

  /** index the area once: which tiles are bank (next to water), near-water land, meadow, water */
  C.setWorld = (world) => {
    C.w = world; C.list.length = 0; C.first = true; C.L = null; if (!world?.waterTypes) return;
    const { cols, rows, tiles } = world, isW = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && world.waterTypes.includes(tiles[r * cols + c]), L = { bank: [], near: [], meadow: [], water: [] };
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, t = tiles[i]; if (isW(c, r)) { L.water.push(i); continue; } if (world.blocked[i] || t === TT.FOREST) continue;
      let d = 9; for (let dr = -4; dr <= 4 && d > 1.5; dr++) for (let dc = -4; dc <= 4; dc++) if (isW(c + dc, r + dr)) d = Math.min(d, Math.hypot(dc, dr));
      if (d <= 1.5) L.bank.push(i); else if (d <= 3.3) L.near.push(i); if (d <= 5 && (t === TT.MEADOW || t === TT.GRASS)) L.meadow.push(i);
    }
    C.L = L.water.length ? L : null;
  };

  const spawn = (kind, x, y) => {
    const o = { kind, x, y, z: 0, t: rnd() * 9, st: "idle", dir: rnd() < 0.5 ? 1 : -1, pause: rnd() };
    if (kind === "frog") Object.assign(o, { jump: null, croak: 0, nextAct: 1 + rnd() * 3, fleeN: 0, gone: 0, away: 0 });
    else if (kind === "snake") { o.a = rnd() * TAU; o.pts = Array.from({ length: 10 }, (_, i) => ({ x: x - Math.cos(o.a) * i * 4.6 + Math.sin(i * 0.9) * 2.2, y: y - Math.sin(o.a) * i * 4.6 * 0.8 + Math.cos(i * 0.9) * 2.2 })); for (const q of o.pts) q.wk = 0; Object.assign(o, { rest: 2 + rnd() * 3, tongue: 0, alert: 0, calm: 0, sp: 0, rip: 0 }); }
    else if (kind === "dragonfly") Object.assign(o, { z: 12 + rnd() * 8, st: "hover", tx: x, ty: y, tt: 0.3 + rnd(), col: rnd() < 0.5 ? 0 : 1, a: rnd() * TAU });
    else Object.assign(o, { z: 8 + rnd() * 12, a: rnd() * TAU, col: (rnd() * 4) | 0, st: "flutter", ph: rnd() * 9, turn: 0 });
    C.list.push(o); return o;
  };
  const pick = (arr) => { const i = arr[(rnd() * arr.length) | 0], w = C.w; return { x: ((i % w.cols) + 0.15 + rnd() * 0.7) * w.tile, y: (((i / w.cols) | 0) + 0.15 + rnd() * 0.7) * w.tile }; };

  const jump = (f, x, y, dur, h, splash) => { f.jump = { x0: f.x, y0: f.y, x1: x, y1: y, u: 0, dur, h, splash: !!splash }; if (Math.abs(x - f.x) > 1) f.dir = x > f.x ? 1 : -1; };
  const frog = (f, dt, t) => {
    f.t += dt; if (f.st === "gone") { if ((f.gone -= dt) <= 0) f.dead = true; return; }
    if (f.jump) {
      const j = f.jump; j.u += dt / j.dur; const u = Math.min(1, j.u); f.x = j.x0 + (j.x1 - j.x0) * u; f.y = j.y0 + (j.y1 - j.y0) * u; f.z = Math.sin(u * Math.PI) * j.h;
      if (j.u >= 1) { f.jump = null; f.z = 0; f.pause = f.st === "flee" ? 0.04 : 0.35 + rnd() * 0.5; if (j.splash) { ripple(f.x, f.y, 1.6); ripple(f.x, f.y, 1.1, 0.12); C.W?.splash?.(f.x, f.y, 6); f.st = "gone"; f.gone = 7 + rnd() * 7; } }
      return;
    }
    if ((f.pause -= dt) > 0) return;
    const sc = scare(f, 0.78);
    if (sc && f.st !== "flee") { f.st = "flee"; f.fleeN = 0; f.away = Math.atan2(f.y - sc.y, (f.x - sc.x)); }
    if (f.st === "flee") {
      if (sc) f.away = Math.atan2(f.y - sc.y, f.x - sc.x);
      for (let k = 0; k < 10; k++) { const a = f.away + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.32, rr = 24 + rnd() * 30, x = f.x + Math.cos(a) * rr, y = f.y + Math.sin(a) * rr * 0.8; if (wet(x, y) && wet(x + Math.cos(a) * 5, y)) { jump(f, x, y, 0.42, 10, true); return; } }
      for (let k = 0; k < 10; k++) { const a = f.away + (rnd() - 0.5) * 1.5, rr = 20 + rnd() * 16, x = f.x + Math.cos(a) * rr, y = f.y + Math.sin(a) * rr * 0.8; if (ground(x, y)) { jump(f, x, y, 0.3, 7); break; } }
      f.fleeN++; if (!sc && f.fleeN > 1) { f.st = "idle"; f.nextAct = 2 + rnd() * 3; } f.pause = 0.04; return;
    }
    f.nextAct -= dt; f.croak = Math.max(0, f.croak - dt);
    if (f.nextAct <= 0) { f.nextAct = 2 + rnd() * 4; const r = rnd(); if (r < 0.3) f.croak = 0.7; else if (r < 0.55) { for (let k = 0; k < 6; k++) { const a = rnd() * TAU, rr = 14 + rnd() * 20, x = f.x + Math.cos(a) * rr, y = f.y + Math.sin(a) * rr * 0.8; if (ground(x, y)) { jump(f, x, y, 0.3, 6); break; } } } }
  };

  const snake = (s, dt, t) => {
    s.t += dt; s.tongue = Math.max(0, s.tongue - dt); const h = s.pts[0], sc = scare(s, 0.95), warn = scare(s, 1.5);
    let sp = 0;
    if (sc || (s.st === "flee" && warn)) { s.st = "flee"; s.calm = 0; s.a += clamp(wrap(Math.atan2(h.y - (sc || warn).y, h.x - (sc || warn).x) - s.a), -dt * 7, dt * 7); sp = 70; }
    else if (s.st === "flee") { s.calm += dt; sp = 36; if (s.calm > 1.6) { s.st = "slither"; s.rest = 1.5; } }
    else if (warn) { if (s.st !== "alert") { s.st = "alert"; s.alert = 0; } s.alert += dt; s.tongue = 0.1; if (s.alert > 1.6) { s.st = "flee"; } }   // freezes, rears up, flicks its tongue ... and goes if you keep coming
    else { if (s.st === "alert") s.st = "idle"; s.rest -= dt; if (s.st === "idle" && s.rest <= 0) { s.st = "slither"; s.rest = 2 + rnd() * 3; s.a += (rnd() - 0.5) * 2.4; } else if (s.st === "slither") { sp = 13; s.a += Math.sin(s.t * 0.9) * dt * 0.8; if (s.rest <= 0) { s.st = "idle"; s.rest = 2 + rnd() * 4; } if (rnd() < dt * 0.4) s.tongue = 0.25; } else if (rnd() < dt * 0.25) s.tongue = 0.3; }
    s.sp += (sp - s.sp) * Math.min(1, dt * 6);
    if (s.sp > 0.5) { const ca = Math.cos(s.a), sa = Math.sin(s.a), nx = h.x + ca * s.sp * dt, ny = h.y + sa * s.sp * dt * 0.8; if (swimOk(nx, ny) && swimOk(h.x + ca * 8, h.y + sa * 6) && crossOk(h.x, h.y, nx, ny) && crossOk(h.x, h.y, h.x + ca * 8, h.y + sa * 6)) { h.x = nx; h.y = ny; } else s.a += (s.st === "flee" ? 2.2 : 1.2) * dt * 3 * (s.dir || 1); if (rnd() < dt * 0.5) s.dir = -s.dir; }
    for (let i = 1; i < s.pts.length; i++) { const p = s.pts[i], q = s.pts[i - 1], dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1, L = 4.6; if (d > L) { p.x = q.x + dx / d * L; p.y = q.y + dy / d * L; } }
    // WATER (owner 19 Dec): every segment fades slowly to the black silhouette of the water creatures while it is in the water and regains its colour slowly, head first then the rest, as the body climbs out (never all at once)
    for (const p of s.pts) { const inW = wet(p.x, p.y) ? 1 : 0; p.wk += (inW - p.wk) * Math.min(1, dt * (inW > p.wk ? 0.75 : 0.42)); if (Math.abs(inW - p.wk) < 0.004) p.wk = inW; }
    s.rip -= dt; if (wet(h.x, h.y) && s.sp > 2 && s.rip <= 0 && C.W?.addRipple) { s.rip = 0.45; C.W.addRipple(h.x, h.y, 0.9); }
    s.x = h.x; s.y = h.y;
  };

  const dragonfly = (d, dt, t) => {
    d.t += dt; const sc = scare(d, 1.0);
    if (sc && d.st !== "flee") { d.st = "flee"; const a = Math.atan2(d.y - sc.y, d.x - sc.x) + (rnd() - 0.5) * 0.8, L = 150 + rnd() * 80; d.tx = d.x + Math.cos(a) * L; d.ty = d.y + Math.sin(a) * L * 0.7; d.tt = 2; }
    const sp = d.st === "flee" ? 150 : d.st === "dart" ? 105 : 0;
    if (d.st === "hover") { d.tt -= dt; d.x += Math.sin(d.t * 5.3) * 5 * dt; d.y += Math.cos(d.t * 4.1) * 3 * dt; d.z += (15 - d.z) * dt * 2;
      if (d.tt <= 0) { if (rnd() < 0.3 && wet(d.x, d.y)) { d.st = "dip"; d.tt = 0.5; } else { for (let k = 0; k < 8; k++) { const a = rnd() * TAU, L = 30 + rnd() * 55, x = d.x + Math.cos(a) * L, y = d.y + Math.sin(a) * L * 0.7; if (wet(x, y) || k === 7) { d.tx = x; d.ty = y; break; } } d.st = "dart"; } } }
    else if (d.st === "dip") { d.tt -= dt; d.z += ((d.tt > 0.25 ? 0.5 : 15) - d.z) * dt * 9; if (!d.dipped && d.z < 3) { d.dipped = true; ripple(d.x, d.y + 1, 1.3); } if (d.tt <= 0) { d.st = "hover"; d.tt = 0.6 + rnd() * 1.6; d.dipped = false; } }
    else { const dx = d.tx - d.x, dy = d.ty - d.y, L = Math.hypot(dx, dy); if (L < 3 || (d.st === "flee" && (d.tt -= dt) <= 0)) { d.st = "hover"; d.tt = 0.5 + rnd() * 1.2; } else { const s = Math.min(L, sp * dt); d.x += dx / L * s; d.y += dy / L * s; d.a = Math.atan2(dy, dx); d.dir = dx >= 0 ? 1 : -1; } d.z += ((d.st === "flee" ? 30 : 15) - d.z) * dt * 3; }
  };

  const butterfly = (b, dt, t) => {
    b.t += dt; const sc = scare(b, 0.9);
    if (sc) { b.st = "flee"; b.fl = 1.8; b.a += clamp(wrap(Math.atan2(b.y - sc.y, b.x - sc.x) - b.a), -dt * 8, dt * 8); } else if (b.st === "flee" && (b.fl -= dt) <= 0) b.st = "flutter";
    else { b.turn += (((Math.sin(b.t * 0.7 + b.ph) + Math.sin(b.t * 1.9)) * 0.9) - b.turn) * dt * 2; b.a += b.turn * dt * 2.2; }
    const sp = (b.st === "flee" ? 85 : 20) * (0.75 + 0.25 * Math.sin(b.t * 6)); b.x += Math.cos(b.a) * sp * dt; b.y += Math.sin(b.a) * sp * dt * 0.7; b.dir = Math.cos(b.a) >= 0 ? 1 : -1;
    b.z += ((b.st === "flee" ? 26 : 14 + Math.sin(b.t * 1.3 + b.ph) * 6) - b.z) * dt * 2;
  };

  /** every frame: who is near, spawn / despawn around the camera, run the state machines.  cam = {x0, y0, x1, y1}; W = the water layer (rings), optional */
  C.update = (dt, t, acts, cam, W) => {
    if (!C.L) return; C.W = W; actors = acts; C.t = t;
    const cx = (cam.x0 + cam.x1) / 2, cy = (cam.y0 + cam.y1) / 2, near = (o, m) => Math.abs(o.x - cx) < (cam.x1 - cam.x0) / 2 + m && Math.abs(o.y - cy) < (cam.y1 - cam.y0) / 2 + m, inView = (o) => near(o, 24);
    C.sp = (C.sp || 0) - dt;
    if (C.sp <= 0) {
      C.sp = C.first ? 0 : 0.7; const first = C.first; C.first = false;
      for (const kind of Object.keys(TARGET)) {
        const have = C.list.filter((o) => o.kind === kind && near(o, WIN)).length, src = kind === "frog" ? C.L.bank : kind === "snake" ? C.L.near : kind === "dragonfly" ? C.L.water : C.L.meadow; if (!src.length) continue;
        for (let n = have, tries = 0; n < TARGET[kind] && tries < 14; tries++) { const p = pick(src); if (!near(p, first ? 0 : WIN) || (!first && inView(p)) || actors.some((a) => Math.hypot(a.x - p.x, a.y - p.y) < 130)) continue; if (kind === "dragonfly" && !wet(p.x, p.y)) continue; spawn(kind, p.x, p.y); n++; }
      }
    }
    for (const o of C.list) { if (o.kind === "frog") frog(o, dt, t); else if (o.kind === "snake") snake(o, dt, t); else if (o.kind === "dragonfly") dragonfly(o, dt, t); else butterfly(o, dt, t); }
    C.list = C.list.filter((o) => !o.dead && near(o, WIN + 320));
  };

  // ---------------------------------------------------------------- drawing (pixel blocks)
  const R = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x * U, y * U, w * U, h * U); };
  const drawFrog = (c, f, t) => {
    if (f.st === "gone") return; c.save(); c.translate(Math.round(f.x), Math.round(f.y - f.z)); c.scale(f.dir, 1);
    c.fillStyle = "rgba(20,24,16,.25)"; c.beginPath(); c.ellipse(0, f.z, 7, 2.6, 0, 0, TAU); c.fill();
    c.translate(-5 * U, -6 * U);
    if (f.jump) { R(c, "#2f6a2a", -3, 5, 5, 1); R(c, "#2f6a2a", 8, 4, 3, 1); R(c, "#4f9a3c", 1, 2, 8, 3); R(c, "#9ccf62", 2, 2, 5, 1); R(c, "#4f9a3c", 8, 1, 3, 3); R(c, "#f4f0c8", 9, 0, 2, 2); R(c, "#1c1c1c", 10, 1, 1, 1); }
    else {
      const puff = f.croak > 0 ? Math.sin(f.croak / 0.7 * Math.PI * 4) * 0.5 + 0.5 : 0, br = Math.sin(f.t * 2.4) > 0.6 ? 1 : 0;
      R(c, "#2f6a2a", 0, 4, 3, 2); R(c, "#2f6a2a", 7, 5, 2, 2); R(c, "#4f9a3c", 1, 2, 8, 4); R(c, "#9ccf62", 2, 1, 5, 1); R(c, "#3d7f32", 3, 3, 2, 1); R(c, "#d8e8a0", 2, 5, 6 + (puff > 0.5 ? 1 : 0), 1 + (puff > 0.5 ? 1 : 0));
      R(c, "#4f9a3c", 8, 2, 2, 3); R(c, "#f4f0c8", 7, 0, 3, 2 - br * 0.6); R(c, "#1c1c1c", 9, br ? 1.2 : 1, 1, 1); R(c, "#2f6a2a", 7, 1, 1, 1);
    }
    c.restore();
  };
  const SIL = [6, 22, 31], hx = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const tint = (h, k) => { if (k <= 0.004) return h; const a = hx(h), m = (i) => Math.round(a[i] + (SIL[i] - a[i]) * k); return `rgb(${m(0)},${m(1)},${m(2)})`; };
  const drawSnake = (c, s, t) => {
    const P = s.pts, up = s.st === "alert" ? Math.min(1, s.alert * 3) : 0; c.save();
    for (let i = 0; i < P.length; i += 2) { if (P[i].wk > 0.95) continue; c.fillStyle = `rgba(20,20,14,${(0.22 * (1 - P[i].wk)).toFixed(3)})`; c.beginPath(); c.ellipse(Math.round(P[i].x), Math.round(P[i].y + 1), 3, 1.4, 0, 0, TAU); c.fill(); }
    const mv = clamp(s.sp / 40, 0, 1.6);
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i], q = P[Math.max(0, i - 1)], nx = -(q.y - p.y), ny = q.x - p.x, nl = Math.hypot(nx, ny) || 1, w = Math.sin(t * 9 - i * 0.9) * 1.5 * mv, k = i / P.length, sz = i === 0 ? 5 : 4.4 - k * 2, lift = i < 3 ? up * (6 - i * 2) : 0;
      const x = Math.round(p.x + nx / nl * w - sz / 2), y = Math.round(p.y + ny / nl * w * 0.7 - lift - sz / 2);
      const wk = p.wk || 0; c.fillStyle = tint(i === 0 ? "#86954b" : i % 3 === 1 ? "#4a5628" : "#6b7a3a", wk); c.fillRect(x, y, Math.ceil(sz), Math.ceil(sz)); if (i > 0 && i % 3 === 1) { c.fillStyle = tint("#c9c07a", wk); c.fillRect(x + 1, y + 1, 2, 1); }
      if (i === 0) { c.fillStyle = tint("#101010", wk); c.fillRect(x + (s.a > 1.57 || s.a < -1.57 ? 0 : 2), y, 1, 1); if (s.tongue > 0) { c.fillStyle = tint("#d63a3a", wk); const dx = Math.cos(s.a) * 4; c.fillRect(Math.round(x + 1.5 + dx), Math.round(y + 1 + Math.sin(s.a) * 3), 2, 1); } }
    }
    c.restore();
  };
  // flyers need a SILHOUETTE SHADOW on the ground / water below them (owner 18-19 Dec: "agar gak terasa menempel dengan air"): the creature's own shape in one dark colour (drawn opaque into a tiny scratch canvas so the
  // overlapping parts do not double-darken), laid flat (y squashed to ~60 %), shifted away from the light by its height z, fainter and softer the higher it hovers
  const SHC = createCanvas(48, 36), shc = SHC.getContext("2d"), SHADE = "#06161f";
  const shadowOf = (c, x, y, z, dir, parts, a) => {
    shc.clearRect(0, 0, 48, 36); shc.save(); shc.translate(24, 18); shc.scale(dir || 1, 1); parts(shc); shc.restore();
    c.save(); c.globalAlpha = a * clamp(1.15 - z / 60, 0.45, 1); c.drawImage(SHC, Math.round(x + z * 0.34) - 24, Math.round(y + 1 + z * 0.14) - 11, 48, 22); c.restore();
  };
  const dragonParts = (c, fl, body, wing, head, eye) => {
    if (wing) c.globalAlpha = 0.55; R(c, wing || body[0], 1, fl ? -4 : -3, 5, 1.5); R(c, wing || body[0], 1, fl ? 2 : 1, 5, 1.5); R(c, wing || body[0], -2, fl ? -3 : -2, 4, 1.2); R(c, wing || body[0], -2, fl ? 1.5 : 1, 4, 1.2); c.globalAlpha = 1;
    R(c, body[1], -8, -0.5, 3, 1); R(c, body[0], -6, -0.5, 3, 1); R(c, body[1], -3, -1, 2, 1.6); R(c, body[0], -1, -1.2, 3, 2); R(c, head || body[0], 2, -1.2, 2, 2); if (eye) R(c, eye, 3, -1, 1, 1);
  };
  const dragonBody = (c, d, t) => {
    const fl = Math.floor(t * 30) % 2;
    c.save(); c.translate(Math.round(d.x), Math.round(d.y - d.z)); c.scale(d.dir || 1, 1);
    dragonParts(c, fl, d.col ? ["#c24a4a", "#8e2f2f"] : ["#2aa8c8", "#146a8c"], "#e4f6fa", "#9be0ee", "#101820");
    c.restore();
  };
  const drawDragon = (c, d, t) => { const fl = Math.floor(t * 30) % 2; shadowOf(c, d.x, d.y, d.z, d.dir, (g) => dragonParts(g, fl, [SHADE, SHADE]), 0.5); dragonBody(c, d, t); };
  const COL = [["#f2c94c", "#b8872a"], ["#f4f0e6", "#c9c2b0"], ["#6db1f2", "#2f5fa8"], ["#f08a4b", "#a8451f"]];
  const butterflyParts = (c, a, d, w, body) => { R(c, a, -w - 0.5, -2.4, w, 2.4); R(c, a, 0.5, -2.4, w, 2.4); R(c, d, -w * 0.7 - 0.5, 0, w * 0.7, 1.8); R(c, d, 0.5, 0, w * 0.7, 1.8); R(c, body, -0.5, -2.2, 1, 4.2); };
  const drawButterfly = (c, b, t) => {
    const fl = Math.abs(Math.sin(t * (b.st === "flee" ? 22 : 13) + b.ph)), w = 1.2 + fl * 3.6, [a, d] = COL[b.col];
    shadowOf(c, b.x, b.y, b.z, 1, (g) => butterflyParts(g, SHADE, SHADE, w, SHADE), 0.42);
    c.save(); c.translate(Math.round(b.x), Math.round(b.y - b.z)); butterflyParts(c, a, d, w, "#2a2018");
    c.restore();
  };

  /** ground creatures as y-sorted entries for the engine's entity list */
  C.spawn = spawn;   // (tests / scripted scenes)
  const seen = (o, v) => !v || (o.x > v.x0 - 130 && o.x < v.x1 + 130 && o.y > v.y0 - 60 && o.y < v.y1 + 170);   // flyers hang above their ground point: a wide margin below
  C.entities = (c, t, v) => { const out = []; for (const o of C.list) { if (!seen(o, v)) continue; if (o.kind === "frog") out.push({ y: o.y, f: () => drawFrog(c, o, t) }); else if (o.kind === "snake") out.push({ y: o.y, f: () => drawSnake(c, o, t) }); } return out; };
  /** flyers: over everything else */
  C.drawFlyers = (c, t, v) => { for (const o of C.list) { if (!seen(o, v)) continue; if (o.kind === "dragonfly") drawDragon(c, o, t); else if (o.kind === "butterfly") drawButterfly(c, o, t); } };
  /** creatures that mirror in the water: [{x, y, w, h, draw(ctx)}], flipped at (x, y) = where they touch the ground; flyers are drawn z higher so their image hangs lower, like the real thing */
  C.reflectables = (t) => { const out = []; for (const o of C.list) { if (o.kind === "frog" && o.st !== "gone") out.push({ x: o.x, y: o.y, w: 24, h: 16, draw: (c) => drawFrog(c, o, t) }); else if (o.kind === "dragonfly") out.push({ x: o.x, y: o.y, w: 30, h: 40, draw: (c) => dragonBody(c, o, t) }); } return out; };
  return C;
}
