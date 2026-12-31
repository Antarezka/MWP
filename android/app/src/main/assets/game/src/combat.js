// Auto-Grind: the hero hunts the chosen mob species on its own (seek -> fight -> loot -> next), rests when hurt and stops when it keeps losing.
// Pure game logic + small canvas drawing; economy rules (items, wallet) go through GameEconomy, numbers live in data/mobs.js.
import { ART, ROSTER, speciesById, rollLevel, mobHp, rewards, heroStrike, mobStrike, getHero, addExp, sizeOf, hitBody, TIER_SIZE, TIER_RESPAWN, TIER_COUNT } from "./data/mobs.js";
import { statsOf, pointsOf, NODE_COST } from "./data/progression.js";
import { offerExtraction, resolveExtraction, gateOf, cult } from "./data/realms.js";
import { SKILL, CLASS, skillRec, usable, ownsClass, rollBooks, addBooks, qiCost, activeClass } from "./data/skills.js";
import { finalCast, finalCooldown, finalDelay, finalQiCost, finalHealing, healingReceived } from "./data/combat14.js";
import { buildRig, drawMob } from "./art/mobs.js";
import { drawMonster, monsterSprite, monsterShadow, drawShadow, topOf } from "./art/monsters.js";
import { zoneById, AREA_NAMES, isHunting } from "./data/areas.js";
import { KINDS, tickAuto, useSlot, autoRec } from "./auto.js";
import { PRS, foeStrength, prsEnv } from "./pressure.js";
import { drawPressureFx, loadPressureFx, pressureShake } from "./art/pressurefx.js";
import { makeTg, inTg, drawTg } from "./telegraph.js";


/** a copy of a monster's picture washed toward the foliage colour: drawn over it, faded in while it hides (camouflage) */
function camoOf(spr, col) {
  if (!spr.camo) { const cv = document.createElement("canvas"); cv.width = spr.img.width; cv.height = spr.img.height; const g = cv.getContext("2d"); g.drawImage(spr.img, 0, 0); g.globalCompositeOperation = "source-atop"; g.globalAlpha = 0.7; g.fillStyle = col; g.fillRect(0, 0, cv.width, cv.height); spr.camo = { ...spr, img: cv }; }
  return spr.camo;
}

// ---- HP bar drawing (world space) -------------------------------------------------------------------------------------------------
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, h / 2, w / 2))); };
const label = (c, s, x, y, font, fill, lw = 3) => { c.font = font; c.lineWidth = lw; c.strokeStyle = "rgba(30,20,36,.92)"; c.lineJoin = "round"; c.strokeText(s, x, y); c.fillStyle = fill; c.fillText(s, x, y); };
function fillBar(c, x, y, w, h, k, lag, g0, g1, r) {
  if (lag > k + 0.003) { c.fillStyle = "rgba(255,244,207,.88)"; rr(c, x, y, w * lag, h, r); c.fill(); }
  if (k > 0.002) { const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, g0); g.addColorStop(1, g1); c.fillStyle = g; rr(c, x, y, Math.max(1.5, w * k), h, r); c.fill(); c.fillStyle = "rgba(255,255,255,.3)"; rr(c, x + 1, y + 0.8, Math.max(0, w * k - 2), h * 0.36, r); c.fill(); }
}
function barMob(c, x, y, m, isTarget) {
  const w = 38, h = 5, k = Math.max(0, m.hp / m.max), lag = Math.max(0, m.lag / m.max);
  c.save(); c.textAlign = "center";
  rr(c, x - w / 2 - 1.5, y - 1.5, w + 3, h + 3, 4); c.fillStyle = "rgba(30,20,36,.86)"; c.fill(); c.strokeStyle = "rgba(255,243,220,.5)"; c.lineWidth = 1; c.stroke();
  fillBar(c, x - w / 2, y, w, h, k, lag, "#ff8a78", "#d9453b", 2.5);
  label(c, "Lv " + m.lv + (isTarget ? "  " + m.sp.name : ""), x, y - 5, "700 9px system-ui", "#fff", 2.6);
  c.restore();
}
function barSub(c, x, y, m) {
  const w = 92, h = 8, k = Math.max(0, m.hp / m.max), lag = Math.max(0, m.lag / m.max);
  c.save(); c.textAlign = "center";
  label(c, `Lv ${m.lv}  ${m.sp.name}`, x, y - 7, "800 11px system-ui", "#f9e4a6");
  rr(c, x - w / 2 - 3, y - 3, w + 6, h + 6, 7); c.fillStyle = "rgba(30,20,36,.92)"; c.fill(); c.strokeStyle = "#e9c46a"; c.lineWidth = 1.8; c.stroke();
  fillBar(c, x - w / 2, y, w, h, k, lag, "#ffd27a", "#e0653a", 4);
  c.strokeStyle = "rgba(30,20,36,.55)"; c.lineWidth = 1; c.beginPath(); for (let i = 1; i < 4; i++) { c.moveTo(x - w / 2 + w * i / 4, y); c.lineTo(x - w / 2 + w * i / 4, y + h); } c.stroke();
  for (const s of [-1, 1]) { c.fillStyle = "#e9c46a"; c.strokeStyle = "#3b2c36"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x + s * (w / 2 + 3), y + h / 2 - 5); c.lineTo(x + s * (w / 2 + 9), y + h / 2); c.lineTo(x + s * (w / 2 + 3), y + h / 2 + 5); c.lineTo(x + s * (w / 2 - 1), y + h / 2); c.closePath(); c.fill(); c.stroke(); }
  c.restore();
}
function barBoss(c, x, y, m, T) {
  const w = 158, h = 13, k = Math.max(0, m.hp / m.max), lag = Math.max(0, m.lag / m.max);
  c.save(); c.textAlign = "center";
  label(c, m.sp.name.toUpperCase(), x, y - 9, "800 13px system-ui", "#ffb4a8", 3.4); label(c, `BOSS · Lv ${m.lv}`, x, y - 22, "800 9px system-ui", "#f2d889", 2.6);
  c.shadowColor = "rgba(255,80,70,.55)"; c.shadowBlur = 8 + 4 * Math.sin(T * 3); rr(c, x - w / 2 - 4, y - 4, w + 8, h + 8, 9); c.fillStyle = "rgba(24,14,30,.94)"; c.fill(); c.shadowBlur = 0;
  c.strokeStyle = "#e9c46a"; c.lineWidth = 2; c.stroke(); rr(c, x - w / 2 - 1, y - 1, w + 2, h + 2, 7); c.strokeStyle = "rgba(255,243,220,.35)"; c.lineWidth = 1; c.stroke();
  fillBar(c, x - w / 2, y, w, h, k, lag, "#ff7a68", "#a8232f", 5);
  c.strokeStyle = "rgba(24,14,30,.5)"; c.lineWidth = 1; c.beginPath(); for (let i = 1; i < 10; i++) { c.moveTo(x - w / 2 + w * i / 10, y + 2); c.lineTo(x - w / 2 + w * i / 10, y + h - 2); } c.stroke();
  label(c, `${Math.ceil(m.hp)} / ${m.max}`, x, y + h - 2.6, "800 9px system-ui", "#fff", 2.4);
  for (const s of [-1, 1]) { const ex = x + s * (w / 2 + 4); c.fillStyle = "#e9c46a"; c.strokeStyle = "#3b2c36"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(ex, y - 6); c.lineTo(ex + s * 12, y - 12); c.lineTo(ex + s * 7, y + 2); c.lineTo(ex + s * 12, y + h + 12); c.lineTo(ex, y + h + 6); c.closePath(); c.fill(); c.stroke(); }
  c.beginPath(); c.arc(x - w / 2 - 16, y + h / 2, 9, 0, 6.3); c.fillStyle = "#32142a"; c.fill(); c.strokeStyle = "#e9c46a"; c.lineWidth = 2; c.stroke(); label(c, "★", x - w / 2 - 16, y + h / 2 + 4, "800 11px system-ui", "#ff9a8a", 1.6);
  c.restore();
}


// ---- skill effects (world space).  f = { kind, x, y, px, py, t, col, R }, k = t / 1.1
const glow = (c, col, a, w) => { c.globalAlpha = a; c.strokeStyle = `rgba(${col},1)`; c.shadowColor = `rgba(${col},.95)`; c.shadowBlur = 14; c.lineWidth = w; c.lineCap = "round"; };
function dmgPopup(c, f, k) {   // three identities: normal (red + white) · critical (black + maroon, glowing) · deadly (white glow + purple demonic aura)
  const y = f.y - k * 38 - (f.dk === "n" ? 0 : 8), pop = f.dk === "n" ? 1 : 1 + Math.max(0, 0.5 - f.t * 2.4) * (f.dk === "deadly" ? 1.4 : 1), T = f.t;
  c.save(); c.translate(f.x, y); c.scale(pop, pop); c.lineJoin = "round"; c.textAlign = "center";
  if (f.dk === "deadly") { const g = c.createRadialGradient(0, -8, 2, 0, -8, 40 + Math.sin(T * 14) * 4); g.addColorStop(0, "rgba(190,110,255,.75)"); g.addColorStop(0.55, "rgba(120,40,200,.35)"); g.addColorStop(1, "rgba(80,20,140,0)"); c.fillStyle = g; c.fillRect(-60, -60, 120, 100);
    c.fillStyle = "rgba(160,80,255,.7)"; for (let i = 0; i < 7; i++) { const a = i * 0.9 + T * 2.2, r = 20 + (i % 3) * 5; c.beginPath(); c.moveTo(Math.cos(a) * r, -8 + Math.sin(a) * r * 0.7); c.lineTo(Math.cos(a + 0.16) * (r + 12 + Math.sin(T * 12 + i) * 4), -8 + Math.sin(a + 0.16) * (r + 12) * 0.7); c.lineTo(Math.cos(a + 0.32) * r, -8 + Math.sin(a + 0.32) * r * 0.7); c.fill(); }
    c.font = "900 27px system-ui"; c.lineWidth = 4; c.strokeStyle = "#5a1ea0"; c.shadowColor = "#c46bff"; c.shadowBlur = 16; c.strokeText(f.txt, 0, 0); c.fillStyle = "#ffffff"; c.fillText(f.txt, 0, 0); }
  else if (f.dk === "crit") { c.font = "900 22px system-ui"; c.lineWidth = 4.2; c.strokeStyle = "#8a1230"; c.shadowColor = "#ff3050"; c.shadowBlur = 12; c.strokeText(f.txt + "!", 0, 0); c.shadowBlur = 0; c.fillStyle = "#12070b"; c.fillText(f.txt + "!", 0, 0); }
  else { c.font = "800 15px system-ui"; c.lineWidth = 3.4; c.strokeStyle = "#8a1a1a"; c.strokeText(f.txt, 0, 0); c.fillStyle = "#fff3ee"; c.fillText(f.txt, 0, 0); }
  c.restore();
}
const SKFX = {
  shock(c, f, k) { const cols = f.cols; cols.forEach((col, i) => { const kk = Math.max(0, Math.min(1, k * 1.6 - i * 0.06)), R = 30 + (f.R - 30) * kk; c.globalAlpha = (1 - kk) * 0.85; c.strokeStyle = col; c.lineWidth = 5 - 3 * kk; c.shadowColor = col; c.shadowBlur = 10; c.beginPath(); c.ellipse(f.x, f.y, R, R * 0.38, 0, 0, 6.3); c.stroke(); }); },
  vslash(c, f, k) { const q = Math.min(1, f.t / 0.28), a = 1 - Math.max(0, (f.t - 0.28) / 0.5); if (a <= 0) return; glow(c, f.col, a, 7 * (1 - f.t * 0.8)); for (const s of [-1, 1]) { c.beginPath(); c.moveTo(f.x + s * 46, f.y - 120); c.lineTo(f.x + s * 46 * (1 - q), f.y - 120 + 96 * q); c.stroke(); } },
  crescent(c, f, k) { const q = Math.min(1, f.t / 0.35), a = 1 - Math.max(0, (f.t - 0.3) / 0.6); if (a <= 0) return; const R = (f.R || 118) * (0.7 + 0.3 * q); glow(c, f.col, a, 9 * (1 - q * 0.5)); c.beginPath(); c.ellipse(f.x, f.y - 30, R, R * 0.5, 0, -2.6, -2.6 + 5.2 * q); c.stroke(); },
  dash(c, f, k) { const a = 1 - Math.min(1, f.t / 0.5); if (a <= 0) return; glow(c, f.col, a, 10 * a); c.beginPath(); c.moveTo(f.px ?? f.x - 80, (f.py ?? f.y) - 60); c.lineTo(f.x, f.y - 60); c.stroke(); c.lineWidth = 3; c.beginPath(); c.moveTo((f.px ?? f.x - 80) - 10, (f.py ?? f.y) - 74); c.lineTo(f.x + 14, f.y - 52); c.stroke(); },
  thunder(c, f, k) { const a = 1 - Math.min(1, f.t / 0.7); if (a <= 0) return; glow(c, f.col, a, 4); for (let i = 0; i < 5; i++) { const ang = i * 1.256 + 0.4, r = (f.R || 130) * 0.8; let x = f.x + Math.cos(ang) * r, y = f.y - 190; c.beginPath(); c.moveTo(x, y); for (let j = 1; j <= 5; j++) { x += Math.sin(f.t * 40 + i * 7 + j * 3) * 14 + (f.x + Math.cos(ang) * r * 0.9 - x) * 0.2; y += (f.y + Math.sin(ang) * r * 0.35 - 10 - y) / (6 - j + 1); c.lineTo(x, y); } c.stroke(); } const R = (f.R || 130) * Math.min(1, f.t / 0.4); c.lineWidth = 5; c.beginPath(); c.ellipse(f.x, f.y - 4, R, R * 0.36, 0, 0, 6.3); c.stroke(); },
  flurry(c, f, k) { const a = 1 - Math.min(1, f.t / 0.8); if (a <= 0) return; for (let i = 0; i < 6; i++) { const q = Math.min(1, Math.max(0, (f.t - i * 0.07) / 0.14)); if (q <= 0) continue; const ang = i * 1.9, r = 34 + (i % 3) * 8; glow(c, f.col, a, 5); c.beginPath(); c.moveTo(f.x - Math.cos(ang) * r, f.y - 70 - Math.sin(ang) * r * 0.8); c.lineTo(f.x - Math.cos(ang) * r + Math.cos(ang) * 2 * r * q, f.y - 70 - Math.sin(ang) * r * 0.8 + Math.sin(ang) * 2 * r * 0.8 * q); c.stroke(); } },
  aura(c, f, k) { const q = Math.min(1, f.t / 0.55), a = 1 - Math.max(0, (f.t - 0.25) / 0.85); if (a <= 0) return; const R = (f.R || 170) * q; glow(c, f.col, a, 10 * (1 - q * 0.6)); c.beginPath(); c.ellipse(f.x, f.y - 6, R, R * 0.4, 0, 0, 6.3); c.stroke(); c.lineWidth = 4; for (let i = 0; i < 10; i++) { const ang = i * 0.628; c.beginPath(); c.moveTo(f.x + Math.cos(ang) * R * 0.55, f.y - 6 + Math.sin(ang) * R * 0.22); c.lineTo(f.x + Math.cos(ang) * R, f.y - 6 + Math.sin(ang) * R * 0.4); c.stroke(); } },
  rain(c, f, k) { const a = 1 - Math.max(0, (f.t - 0.6) / 0.5); if (a <= 0) return; glow(c, f.col, a, 4); for (let i = 0; i < 16; i++) { const q = Math.min(1, Math.max(0, (f.t - (i % 8) * 0.05) / 0.3)); if (q <= 0 || q >= 1) continue; const ang = i * 2.4, r = (f.R || 200) * (0.25 + 0.75 * ((i * 37) % 10) / 10), x = f.x + Math.cos(ang) * r, y = f.y + Math.sin(ang) * r * 0.4, yy = y - 220 * (1 - q); c.beginPath(); c.moveTo(x, yy - 46); c.lineTo(x, yy); c.stroke(); } },
  heal(c, f, k) { const a = 1 - Math.min(1, f.t / 1.0); if (a <= 0) return; glow(c, f.col, a, 5); const R = 24 + 36 * Math.min(1, f.t / 0.5); c.beginPath(); c.ellipse(f.x, f.y - 4, R, R * 0.36, 0, 0, 6.3); c.stroke(); c.fillStyle = `rgba(${f.col},1)`; for (let i = 0; i < 6; i++) { const yy = f.y - 20 - ((f.t * 90 + i * 40) % 170), xx = f.x + Math.sin(i * 2 + f.t * 3) * 34; c.globalAlpha = a * 0.9; c.fillRect(xx - 1.5, yy - 5, 3, 10); c.fillRect(xx - 5, yy - 1.5, 10, 3); } },
  guard(c, f, k) { const a = 1 - Math.min(1, f.t / 1.0); if (a <= 0) return; glow(c, f.col, a, 5); for (let j = 0; j < 2; j++) { const R = 34 + j * 14 + 12 * Math.min(1, f.t / 0.4); c.beginPath(); for (let i = 0; i <= 6; i++) { const ang = i * 1.047 + 0.5; c.lineTo(f.x + Math.cos(ang) * R, f.y - 60 + Math.sin(ang) * R * 1.3); } c.stroke(); } },
  rage(c, f, k) { const a = 1 - Math.min(1, f.t / 1.0); if (a <= 0) return; glow(c, f.col, a, 5); for (let i = 0; i < 9; i++) { const xx = f.x + (i - 4) * 9, h0 = 30 + ((i * 13) % 5) * 12 + f.t * 60; c.beginPath(); c.moveTo(xx, f.y - 6); c.quadraticCurveTo(xx + Math.sin(f.t * 12 + i) * 8, f.y - h0 * 0.6, xx, f.y - h0 - 20); c.stroke(); } },
};

const REACH = 54, MOB_SWING = 1.7;
const reachOf = (sp) => ART[sp.art]?.reach || REACH;   // wide bodies are struck from farther out
// Tunable defaults (RQ — not canon; V15/V19 define no Dash): shared by all dash inputs (Approach button, Retreat button, manual "+" destination)
const KNOCKDOWN = 0.18;   // share of max HP taken by ONE blow that floors the hero (a Deadly blow always does)
const DASH = { cd: 3, qi: 6, dur: 0.16, stopAt: REACH * 0.8, retreat: 150, maxMove: 300, maxRange: 360, minMove: 24 }, ATK_WEAVE = 0.5;   // ATK button: allowed once the auto swing timer is below this fraction of the swing interval
export class Grinder {
  constructor(engine) {
    this.e = engine; this.on = false; this.mobs = []; this.fx = []; this.status = "off"; this.target = null; this.atkT = 0; this.repathT = 0; this.respawn = []; this.dying = []; this.rigs = new Map();
    this.retreats = 0; this.session = { kills: 0, exp: 0, xc: 0 }; this.listeners = new Set(); this.lootWarn = 0; this.restLabel = "";
    this.rnd = Math.random; this.cd = {}; this.cdMax = {}; this.buffs = []; this.chant = null; this._st = null; this._stT = -1; this.prs = null; this.heroDd = 0; this._pk = 0;
  }
  get eco() { return this.e.eco; }
  get hero() { return getHero(this.eco); }
  /** final attributes incl. temporary skill buffs (recomputed at most once per frame) */
  get st() { if (!this._st || this._stT !== this.e.time) { const b = { atk: 0, def: 0 }; for (const x of this.buffs) { b.atk += x.atk || 0; b.def += x.def || 0; } this._st = statsOf(this.eco, b); this._stT = this.e.time; } return this._st; }
  get species() { return speciesById(this.hero.species); }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit() { for (const f of this.listeners) f(); }
  setSpecies(id) { const h = this.hero; if (h.species === id) return; h.species = id; this.retreats = 0; if (this.on) { if (this.e.areaId !== this.species.z) { this.setOn(false); this.toggle(); } else { this.clearMobs(); this._fill(true); } } else { this.clearMobs(); this.populate(); } this._emit(); }
  toggle() {
    if (this.e.meditating) { this.e.ui.toast?.("You are absorbing an Origin."); return; }
    if (this.on) return this.setOn(false, "manual"); const sp = this.species, e = this.e;
    if (e.busy) return; if (e.areaId !== sp.z) { e.ui.toast?.(`Travelling to ${AREA_NAMES[sp.z] || sp.z}…`); e.travel(sp.z, "s", { then: () => this.setOn(true) }); return; }
    this.setOn(true);
  }
  setOn(on, why) {
    if (on === this.on) return; this.on = on; this.target = null; this.retreats = 0; this.e.cancelAction(); this.e.player.path = [];
    if (on) { this.session = { kills: 0, exp: 0, xc: 0 }; this.status = "seek"; this._fill(true); this.e.ui.toast?.(`Auto-grind on · ${this.species.name}`); }
    else { this.status = "off"; for (const m of this.mobs) m.tg = null; if (why === "manual") this.e.ui.toast?.("Auto-grind stopped."); }   // Auto off no longer removes the monsters (Build 434 P0-02): they stay in the zone
    this._emit();
  }
  clearMobs() { for (const m of this.mobs) this.fx.push({ x: m.x, y: m.y - 20, t: 0, txt: "✦", col: "#fff4cf", puff: true }); this.mobs = []; this.dying = []; this.respawn = []; this.target = null; }

  // ---------------------------------------------------------------- spawning
  _rig(sp) { const k = sp.id; if (!this.rigs.has(k)) { const a = ART[sp.art] || {}; this.rigs.set(k, buildRig(sp.kind || a.kind || "slime", sp.tint || a.tint || "#9a9aa8", TIER_SIZE[sp.tier], sp.tier)); } return this.rigs.get(k); }   // fallback puppet while the portrait loads: kind/tint live in ART[sp.art]
  _spot(reach = REACH) {
    const e = this.e, w = e.world, T = w.tile, p = e.player, zoned = !w.home, en = w.entries?.s;
    for (let i = 0; i < 80; i++) {
      const c = zoned ? 3 + Math.floor(Math.random() * (w.cols - 6)) : 2 + Math.floor(Math.random() * (w.cols - 4)), r = zoned ? 7 + Math.floor(Math.random() * (w.rows - 13)) : 16 + Math.floor(Math.random() * (w.rows - 17)); if (!e.walkable(c, r)) continue;
      const t = w.terrainAt(c, r); if (t === 4 || t === 5 || t === 7 || (!zoned && (t === 3 || t === 9)) || (zoned && t === 10)) continue; const x = (c + 0.5) * T, y = (r + 0.5) * T;
      if (w.home && Math.hypot(x - w.home.x, y - w.home.y) < 260) continue; if (zoned && en && Math.hypot(x - (en.c + 0.5) * T, y - (en.r + 0.5) * T) < 240) continue;
      if (Math.hypot(x - p.x, y - p.y) < 130) continue; if (this.mobs.some((m) => Math.hypot(m.x - x, m.y - y) < Math.max(90, reach + reachOf(m.sp) - 20))) continue;
      if (e._facBlocked?.[r * w.cols + c]) continue; return { x, y };
    }
    return null;
  }
  _spawn(sp) { const s = this._spot(reachOf(sp)); return s ? this._spawnAt(sp, s.x, s.y) : false; }
  /** one monster at (x, y); rnd = Math.random normally, the seeded generator while the V20-TEST-03 benchmark runs */
  _spawnAt(sp, x, y, rnd = Math.random) {
    const lv = rollLevel(sp, rnd), hp = mobHp(lv, sp.tier), m = { sp, lv, hp, max: hp, x, y, hx: x, hy: y, ph: rnd() * 6.3, t: rnd() * 20, id: rnd() * 10, lag: hp, mv: 0, swingAt: -9, hitAt: -9, flash: 0, dead: 0, wanderT: rnd() * 3, vx: 0, vy: 0, face: rnd() < 0.5 ? 1 : -1, born: 0, atkT: 0.8 };
    this.mobs.push(m); return m;
  }
  /** population does NOT depend on Auto (Build 434 P0-02) and belongs to the AREA the hero is in: a hunting zone holds TIER_COUNT.mob ordinary monsters of ITS OWN species (the hero's selected species first, then the zone's others, round-robin)
   *  with Auto on or off; the village and other non-hunting areas stay empty; leaving the area clears them (engine._applyWorld), so a left area costs nothing */
  populate() {
    const e = this.e; if (!e.world || e.world.home || !isHunting(e.areaId)) return;
    const pool = ROSTER.filter((sp) => sp.z === e.areaId && sp.tier === "mob"); if (!pool.length) return;
    const sel = this.species, i0 = Math.max(0, pool.findIndex((sp) => sp.id === sel.id)); this.respawn = [];
    for (let i = 0, n = 0; n < TIER_COUNT.mob && i < TIER_COUNT.mob * 3; i++) { if (this._spawn(pool[(i0 + i) % pool.length])) n++; }
  }
  _fill(first) { const sp = this.species, n = this.mobs.filter((m) => m.sp.id === sp.id).length; for (let i = n; i < TIER_COUNT[sp.tier]; i++) { if (!this._spawn(sp)) break; } if (first) this.respawn = []; }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    for (const f of this.fx) f.t += dt; this.fx = this.fx.filter((f) => f.t < 1.1);
    const T = this.e.time, p = this.e.player, h = this.hero, st = this.st;
    for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt); this.recover = Math.max(0, (this.recover || 0) - dt); h.qi = Math.min(st.qiCap, (h.qi ?? st.qiCap) + st.qiRegen * dt);   // Qi regenerates all the time; recovery = the pause after a skill this.buffs = this.buffs.filter((b) => b.until > T);
    if (st.hpRegen > 0) h.hp = Math.min(st.maxHp, h.hp + st.hpRegen * dt); for (const b of this.buffs) if (b.regen) h.hp = Math.min(st.maxHp, h.hp + st.maxHp * b.regen / 100 * dt);
    p.lunge = Math.max(0, (p.lunge || 0) - dt * 5); this.dashCd = Math.max(0, (this.dashCd || 0) - dt);
    if (this.dashTw) { const d = this.dashTw; d.t += dt; const k = Math.min(1, d.t / d.dur), q = 1 - (1 - k) * (1 - k); p.x = d.x0 + (d.x1 - d.x0) * q; p.y = d.y0 + (d.y1 - d.y0) * q; p.path = []; p.moving = false; if (k >= 1) { this.dashTw = null; if (d.cliff) this.e._cliffBubble?.({ x: p.x + d.dx * 40, y: p.y + d.dy * 40 }); } }
    this._prsTick(dt);
    if (this.e.bench?.active) { this.e.bench.update(dt); return; }   // V20-TEST-03: the crowd / survival benchmark drives the monsters and the hero (test maps only)
    if (!this.on) { if (h.hp < st.maxHp) { h.hp = Math.min(st.maxHp, h.hp + st.maxHp * 0.012 * dt); } this._mobsTick(dt); return; }
    // Automation (AUTOMATION menu): quick slots drink / eat by themselves while hunting; optional "stop when the bag is full"
    this._at = (this._at || 0) + dt; if (this._at >= 0.4) { this._acd ||= {}; tickAuto(this.eco, this._acd, this._at, (k, r) => this._autoUsed(k, r)); this._at = 0; }
    if (autoRec(this.eco).stopFull && this.eco.bagUsed() >= this.eco.state.bag.slots) { this.setOn(false); this.e.ui.toast?.("Bag is full — Auto stopped."); return; }
    this._mobsTick(dt);
    if (p.down) {   // floored: no walking, no attacks of hers; the monster she was fighting keeps striking while she has HP
      const m = this.target; if (m && this.mobs.includes(m) && m.hp > 0 && Math.hypot(m.x - p.x, m.y - p.y) <= reachOf(m.sp) + 30) { m.atkT -= dt; this._tgStep(m, dt, true); }
      return;
    }
    // resting
    if (this.status === "rest") {
      p.moving = false; p.path = []; h.hp = Math.min(st.maxHp, h.hp + st.maxHp * 0.05 * dt);
      if (h.hp >= st.maxHp * 0.8) { this.status = "seek"; this._emit(); } return;
    }
    if (h.hp < st.maxHp * 0.3) { this._retreat("low"); return; }
    // pick a target
    if (this.target?.fear > 0 && this.mobs.some((x) => x !== this.target && x.sp.id === this.species.id && !(x.fear > 0))) this.target = null;   // don't chase a cowed monster while others are still standing
    if (!this.target || !this.mobs.includes(this.target)) {
      this.target = null; let best = null, bd = 1e9; for (const m of this.mobs) { if (m.sp.id !== this.species.id) continue; const d = Math.hypot(m.x - p.x, m.y - p.y) + (m.fear > 0 ? 400 : 0); if (d < bd) { bd = d; best = m; } }
      if (!best) { this._fill(false); this.status = "seek"; p.moving = false; return; } this.target = best; this.status = "seek"; this.repathT = 0;
    }
    const m = this.target, dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy);
    const R = reachOf(m.sp);
    if (d > R) {
      if (m.tg && this._tgStep(m, dt, false)) return;   // a wind-up already under way still lands (or is dodged) even if you stepped out of reach
      this.status = "seek"; this.repathT -= dt; if (this.repathT <= 0 || !p.path.length) { this.repathT = 0.6; const T = this.e.world.tile; const path = this.e.findPath(p.x, p.y, Math.floor(m.x / T), Math.floor(m.y / T)); if (path) p.path = path.filter((n, i) => i < path.length - 1 || Math.hypot(n.x - m.x, n.y - m.y) > R * 0.6); else { m.hx = m.x = p.x + 200 * (Math.random() - 0.5); this.target = null; } }
      return;
    }
    // in reach: fight
    p.path = []; p.moving = false; this.status = "fight"; p.dir = this.e.dirFrom(dx, dy); this.atkT -= dt; m.atkT -= dt; m.face = dx < 0 ? 1 : -1;
    if (cult(this.eco).autoAura !== false && this.pressureReady()) this.pressure(false);
    this._foePressure(m);
    if (this.chant) { this.chant.t += dt; if (this.chant.t >= this.chant.dur) { const id = this.chant.id; this.chant = null; this._fire(id); if (m.hp <= 0 || !this.mobs.includes(m)) return; } }
    else if (skillRec(this.eco).auto && !(this.recover > 0) && this._autoCast(m, st)) { if (m.hp <= 0 || !this.mobs.includes(m)) return; }
    if (this.atkT <= 0 && !this.chant && !(this.recover > 0)) { this.atkT = st.speed; const r = this._strike(m, { channel: this.channel() }); this.tapHook?.(); if (this._hit(m, r)) return; }
    if (this._tgStep(m, dt, true)) return;   // wind-up -> the blow (red hit area, telegraph.js)
  }
  /** respawn queue + idle wandering + death clean-up: runs with Auto on AND off (the population is independent of Auto) */
  _mobsTick(dt) {
    const T = this.e.time, p = this.e.player, h = this.hero, st = this.st;
    // respawn queue
    for (const r of this.respawn) r.t -= dt; const due = this.respawn.filter((r) => r.t <= 0); if (due.length) { this.respawn = this.respawn.filter((r) => r.t > 0); for (const r of due) this._spawn(r.sp); }
    // mob idle wander
    const zm = this.e.zoom || 1, R = Math.max(700, 1.6 * Math.hypot(this.e.vw / zm, this.e.vh / zm) / 2), R2 = R * R;   // active radius around the hero (1.6x the half diagonal of the view)
    for (const m of this.mobs) {
      if ((m.x - p.x) * (m.x - p.x) + (m.y - p.y) * (m.y - p.y) > R2 && m !== this.target) continue;   // dormant: beyond the radius a monster is neither updated nor drawn; it wakes (unchanged) when the hero comes back
      if (m.prov > 0) m.prov -= dt; if (m.dd > 0) m.dd -= dt; if (m.tg && m !== this.target) m.tg = null;   // a wind-up only lives on the monster that is fighting you
      if (m.fear > 0 && !ART[m.sp.art]?.rooted) { m.fear -= dt; const ax = m.x - p.x, ay = m.y - p.y, L = Math.hypot(ax, ay) || 1, T0 = this.e.world.tile, nx = m.x + ax / L * 56 * dt, ny = m.y + ay / L * 40 * dt; if (Math.hypot(nx - m.hx, ny - m.hy) < 320 && this.e.walkable(Math.floor(nx / T0), Math.floor(ny / T0))) { m.x = nx; m.y = ny; } m.face = ax > 0 ? 1 : -1; m.mv += (1 - m.mv) * Math.min(1, dt * 6); m.t += dt; m.born = Math.min(1, m.born + dt * 2.2); m.lag = Math.max(m.hp, m.lag - m.max * 0.7 * dt); m.flash = Math.max(0, m.flash - dt * 4); continue; }
      m.t += dt; m.flash = Math.max(0, m.flash - dt * 4); m.born = Math.min(1, m.born + dt * 2.2); m.lag = Math.max(m.hp, m.lag - m.max * 0.7 * dt);
      if (m === this.target && this.status === "fight") { m.mv += (0 - m.mv) * Math.min(1, dt * 8); continue; }
      if (ART[m.sp.art]?.rooted) { m.mv = 0; continue; }   // rooted species (Yoren) never leave their spot
      m.wanderT -= dt; if (m.wanderT <= 0) { m.wanderT = 1.5 + Math.random() * 2.5; const a = Math.random() * 6.3, d = Math.random() < (ART[m.sp.art]?.camo ? 0.85 : 0.45) ? 0 : 14 + Math.random() * 20; m.vx = Math.cos(a) * d; m.vy = Math.sin(a) * d * 0.7; }
      const nx = m.x + m.vx * dt, ny = m.y + m.vy * dt, T = this.e.world.tile; if (Math.hypot(nx - m.hx, ny - m.hy) < 110 && (this.e.walkable(Math.floor(nx / T), Math.floor(ny / T)) || (ART[m.sp.art]?.aqua && this.e._wetAt?.(nx, ny))) && !this.e._cliffBetween?.(m.x, m.y, nx, ny)) { m.x = nx; m.y = ny; if (Math.abs(m.vx) > 2) m.face = m.vx > 0 ? 1 : -1; } else { m.vx = -m.vx; m.vy = -m.vy; }
      m.mv += ((Math.hypot(m.vx, m.vy) > 2 ? 1 : 0) - m.mv) * Math.min(1, dt * 6);
    }
    this.dying = this.dying.filter((d) => this.e.time - d.t0 < 1.0);
  }
  /** a monster's attack: wind-up (the red hit area appears where the blow will land) -> the blow lands only if the player is still inside it.  start = may a new wind-up begin (only while in reach).  true = the hero fainted */
  _tgStep(m, dt, start) {
    const p = this.e.player, h = this.hero, st = this.st;
    if (m.fear > 0) { m.atkT = Math.max(m.atkT, 0.4); m.tg = null; return false; }   // a cowed monster does not strike back
    if (!m.tg && start && m.atkT <= 0) m.tg = makeTg(m, p.x, p.y, ART[m.sp.art]?.kind, hitBody(m.sp));
    if (!m.tg) return false; m.tg.t += dt; if (m.tg.t < m.tg.dur) return false;
    const z = m.tg; m.tg = null; m.atkT = Math.max(0.3, MOB_SWING * (m.prov > 0 ? 0.8 : 1) - z.dur); m.swingAt = this.e.time;
    if (!inTg(z, p.x, p.y)) { this.fx.push({ x: p.x, y: p.y - 130, t: 0, txt: "Dodged", col: "#bfe3d0" }); return false; }
    const r = mobStrike(m, st, { outgoing: m.prov > 0 ? 35 : 0, defMod: this.heroDd > 0 ? -PRS.foe.defDown * 100 : 0 });
    if (!r.hit) { this.fx.push({ x: p.x, y: p.y - 130, t: 0, txt: "Miss", col: "#bfe3d0" }); return false; }
    const dmg = r.total; h.hp -= dmg; p.hurtAt = this.e.time; this.e.kick?.(Math.min(6, 2 + 8 * dmg / st.maxHp)); this.fx.push({ x: p.x, y: p.y - 130, t: 0, txt: "-" + dmg, col: "#ff9a8a" });
    if (h.hp <= 0) { this._faint(); return true; }
    if (dmg >= st.maxHp * KNOCKDOWN || r.deadly > 0) this.e.knockDown?.();   // a heavy blow floors her (tap to get up)
    return false;
  }
  /** one blow on mob m; returns true when it killed it */
  _hit(m, r) {   // r = a combat14 hit result { hit, crit, normal, deadly, total } (data/mobs.js heroStrike)
    const p = this.e.player; if (!r.hit) { this.fx.push({ x: m.x, y: m.y - sizeOf(m.sp) * 0.8, t: 0, txt: "Miss", col: "#bfe3d0" }); return false; }
    const dmg = r.total, crit = r.crit, deadly = r.deadly > 0; m.hp -= dmg; m.flash = 1; m.hitAt = this.e.time; m.engT = this.e.time + 3.5; p.lunge = 1;
    this.fx.push({ x: m.x + (Math.random() - 0.5) * 16, y: m.y - sizeOf(m.sp) * 0.8, t: 0, txt: String(dmg), col: crit ? "#ffd27a" : "#fff4cf", big: !!crit, dk: deadly ? "deadly" : crit ? "crit" : "n" }); this.e.ui.audio?.thud?.(); this.e.kick?.(deadly ? 5 : crit ? 3 : Math.min(2.2, 0.9 + 3 * dmg / (this.st.maxHp + 1)));
    if (m.hp <= 0) { this._kill(m); return true; } return false;
  }
  /** damage channel of the hero's own attacks (v1.4: Physical or Mantra).  Grimoire users (Saviour Scriptor) strike with Mantra, every other class with Physical; a skill may override with sk.channel */
  channel(sk) { return sk?.channel || ((sk?.cls && sk.cls !== "basic" ? sk.cls : activeClass(this.eco)?.id) === "scriptor" ? "mantra" : "physical"); }
  /** one hero hit on m: Pressure's defence-down on the monster is its Damage-Taken modifier (v1.4 6.4) */
  _strike(m, hit) { return heroStrike(this.st, m, { takenMod: m.dd > 0 ? PRS.defDown * 100 : 0, ...hit }, this.rnd); }
  // ---------------------------------------------------------------- skills (4 quick slots; see data/skills.js)
  // ---------------------------------------------------------------- Pressure (rules + tunables in pressure.js; a screen-space effect, not an aura)
  //   P = Origin power = sum over bound slots of grade x (0.6 + quality / 100)      (one grade-1 Origin ~ 1, a full crown of high-grade Origins ~ 40)
  //   FIELD (monsters around you): every monster in range is pressed. Level below yours (gap d >= 1): automatic DEFENSE DEBUFF (+15 % damage taken, 6 s + d/2) and cowed with
  //     p = min(97%, 45% + 7% x d + 1.5% x P) for 4 + d/2 s (flees, cannot strike back).  Same level: small chance to flee (6% + 0.4% x P, max 25%) or to be PROVOKED instead (+35% damage, +20% swing speed, 8 s).
  //     Higher level, sub bosses and bosses: unaffected.
  //   VILLAGE / TOWN: directed at ONE selected NPC (tap the NPC first).  Requirements: your level >= theirs, your Origin power >= theirs, and control (20 % of your Qi).  NPCs carry optional
  //     `pressure: { lv, power, hidden?, sparring? }` (data/npcs.js); an NPC without that record does not react (no cost).  Result goes to ui.onPressureNpc(npc, res) -> hidden quests / sparring.
  //   FOE -> PLAYER: a monster well above you (pressure.js foeStrength) may bear down on you at the start of a fight: same screen effect + the HP/Qi plate, skill buttons and ATK button react,
  //     and you take its blows with -20 % Defense while it lasts (shorter with more Origin power).
  //   Cost: 10 % of the Qi cap (field) / 20 % (town); cooldown 30 s - 0.4 x P (never below 18 s).  Auto fires the field Pressure when a fight starts (setting in the Character menu) or from the HUD button.
  originPower() { const c = this.eco.state.flags?.cult; let p = 0; for (const r of c?.slots || []) if (r) p += (r.tier + 1) * (0.6 + r.quality / 100); return p; }
  pressureReady() { return !this.prs && this.originPower() > 0 && !((this.cd._aura || 0) > 0) && (this.hero.qi ?? this.st.qiCap) >= this.st.qiCap * PRS.qiPct / 100 && this.mobs.some((m) => m.sp.tier === "mob" && Math.hypot(m.x - this.e.player.x, m.y - this.e.player.y) <= PRS.radius && this.hero.lv >= m.lv); }
  /** red hit area of the monster that is attacking you (ground layer, under the sprites) */
  drawTelegraphs(c) { if (this.e.bench?.active) return this.e.bench.drawTelegraphs(c); const m = this.target; if (m?.tg && this.on) drawTg(c, m.tg, this.e.time); }
  get prsFoe() { return !!this.prs && this.prs.by === "foe"; }
  _prsStart(by, o) { loadPressureFx(); this.prs = { by, t: 0, dur: o.dur, k: o.k, x: o.x, y: o.y, gx: o.gx ?? o.x, gy: o.gy ?? o.y }; this._emit(); }
  _prsTick(dt) {
    if (this.heroDd > 0) this.heroDd = Math.max(0, this.heroDd - dt); if ((this.cd._foe || 0) > 0) this.cd._foe = Math.max(0, this.cd._foe - dt);
    const s = this.prs; if (!s) return; s.t += dt;
    if (s.t > s.dur + PRS.fadeOut) { this.prs = null; this._emit(); }
  }
  /** where the Pressure comes from, on screen (CSS px): the hero's feet for yours, the foe / NPC's for theirs */
  _prsAnchor(E) { const s = this.prs, z = E.zoom, p = E.player, x = s.by === "player" ? p.x : s.gx, y = s.by === "player" ? p.y : s.gy; return [(x - E.cam.x) * z, (y - E.cam.y) * z]; }
  drawPressure(c, e) { const s = this.prs; if (!s) return; const E = e || this.e, [x, y] = this._prsAnchor(E); drawPressureFx(c, E.vw, E.vh, s, x, y, 118 * E.zoom, prsEnv(s)); }
  /** the camera shake of this frame of the effect, in screen px (null when there is none) */
  pressureShake(e) { const s = this.prs; if (!s) return null; const [x, y] = this._prsAnchor(e); return pressureShake(s, e.vw, e.vh, x, y, 118 * e.zoom); }
  /** a monster above you bears down on you (called while it fights you) */
  _foePressure(m) {
    if (this.prs || (this.cd._foe || 0) > 0 || m.fear > 0) return; const k = foeStrength(m, this.hero.lv); if (!k) return;
    this.cd._foe = PRS.foe.cd; if (Math.random() > PRS.foe.chance) return;
    const P = this.originPower(), dur = Math.max(PRS.foe.minDur, PRS.foe.dur * (1 - Math.min(0.6, PRS.foe.resist * P)));
    this.heroDd = dur; this._prsStart("foe", { dur, k, x: m.x, y: m.y - sizeOf(m.sp) * 0.5, gx: m.x, gy: m.y }); this.e.ui.audio?.pressure?.();
    this.fx.push({ x: m.x, y: m.y - sizeOf(m.sp) - 6, t: 0, txt: "PRESSURE", col: "#ff9a8a", wide: true }); this.e.ui.toast?.(`${m.sp.name} bears down on you — Defense down!`);
  }
  /** an NPC of higher level / grade presses the player (hidden quests, sparring): npc.pressure = { lv, power } -> same screen effect and Defense debuff as a monster */
  npcPressure(npc, o = {}) { if (this.prs) return false; const rt = npc.pressure || {}, gap = (rt.lv || 1) - this.hero.lv, k = Math.max(0.35, Math.min(1, 0.5 + 0.08 * gap)), dur = Math.max(PRS.foe.minDur, (o.dur || PRS.foe.dur) * (1 - Math.min(0.6, PRS.foe.resist * this.originPower()))); this.heroDd = dur; this._prsStart("foe", { dur, k, x: npc.x, y: npc.y - 80, gx: npc.x, gy: npc.y }); this.e.ui.audio?.pressure?.(); return true; }
  /** ATK disc: one immediate basic blow on the current target (same blow as the auto swing; allowed once the swing timer is below ATK_WEAVE of its interval). */
  attackNow() {
    const e = this.e, p = e.player, m = this.target, st = this.st; this.why = "";
    if (!this.on) { this.why = "Start Auto-grind first."; return false; }
    if (!m || !this.mobs.includes(m)) { this.why = "No target yet."; return false; }
    if (e.busy || this.chant || p.down || (this.recover || 0) > 0) return false;
    if (Math.hypot(m.x - p.x, m.y - p.y) > REACH + 14) { this.why = "Move closer to a target first."; return false; }
    if (this.atkT > st.speed * ATK_WEAVE) return false;
    this.atkT = st.speed; p.dir = e.dirFrom(m.x - p.x, m.y - p.y); const r = this._strike(m, { channel: this.channel() }); this.tapHook?.(); this._hit(m, r); this._emit(); return true;
  }
  /** Target-based dash (owner paste 23/11: three inputs, ONE rule set). kind: "approach" (toward the target) | "retreat" (away from it) | "to" (manual: the double-tapped "+" point).
   *  The input only chooses the target / destination; cooldown, Qi, HP, range, walkability and "busy" checks below are shared by all three and are never bypassed.
   *  Target = dest || current hunting target || nearest monster || the last object / NPC the player picked (engine.pick).  hitR = future hit-area radius, 0 until a hit area exists (the destination
   *  is computed from target position + hitR, so the Hit Area system can plug in later).  No AGI / END / CDR / Recovery effect is applied (V15/V19 define none; owner: do not invent). */
  dash(kind, dest) {
    const e = this.e, p = e.player, h = this.hero, st = this.st; this.why = "";
    if (e.busy || this.chant || this.dashTw || p.down) return false;
    if ((this.dashCd || 0) > 0) { this.why = `Dash ready in ${Math.ceil(this.dashCd)}s.`; return false; }
    if (h.hp <= st.maxHp * 0.08) { this.why = "Too wounded to dash."; return false; }
    let t = dest || (this.on ? this.target : null); if (!t && this.on) { let bd = 1e9; for (const m of this.mobs) { const d = Math.hypot(m.x - p.x, m.y - p.y); if (d < bd) { bd = d; t = m; } } }
    if (!t && e.pick && performance.now() - e.pick.at < 20000) t = e.pick;      // objects / NPCs: the last one the player tapped
    if (!t) { this.why = kind === "to" ? "Tap a spot twice to dash there." : "No target to dash by — start Auto or tap an NPC / object first."; return false; }
    const dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy) || 1, hr = t.hitR || 0; if (d > DASH.maxRange) { this.why = "Target is too far."; return false; }
    const ux = dx / d, uy = dy / d; let move = kind === "approach" ? Math.min(DASH.maxMove, d - (DASH.stopAt + hr)) : kind === "to" ? Math.min(DASH.maxMove, d) : DASH.retreat;
    if (kind !== "retreat" && move < DASH.minMove) { this.why = kind === "to" ? "That spot is too close to dash to." : "Already within reach."; return false; }
    const s = kind === "retreat" ? -1 : 1, T0 = e.world.tile; let ok = 0, cliff = false, pc = Math.floor(p.x / T0), pr = Math.floor(p.y / T0);
    for (let L = 8; L <= move; L += 8) { const tc = Math.floor((p.x + s * ux * L) / T0), tr = Math.floor((p.y + s * uy * L) / T0); if (e._cliffBetween?.(p.x + s * ux * (L - 8), p.y + s * uy * (L - 8), p.x + s * ux * L, p.y + s * uy * L)) { cliff = true; ok = Math.max(0, L - 32); break; } if (!e.walkable(tc, tr)) { ok = Math.max(0, L - 32); cliff = !!e.world.cliffTiles?.has(tr * e.world.cols + tc); break; } if ((tc !== pc || tr !== pr) && !e._canStep(pc, pr, tc, tr)) { cliff = true; ok = Math.max(0, L - 32); break; } pc = tc; pr = tr; ok = L; }   // owner 21 Dec: a dash obeys the same water rule as walking - the river is entered over the path only; stopped at the boundary -> the cliff bubble.  It ends ~28 px SHORT of any boundary or obstacle: the bank / cliff face is drawn on the last strip of a tile, and walking (tile centres) never stands there either
    if (ok < DASH.minMove) { this.why = "Path blocked."; if (cliff) e._cliffBubble?.(); return false; }
    if ((h.qi ?? st.qiCap) < DASH.qi) { this.why = `Not enough Qi (${DASH.qi}).`; return false; }
    h.qi = (h.qi ?? st.qiCap) - DASH.qi; this.dashCd = DASH.cd; p.path = []; p.moving = false; p.dashAt = e.time; p.dir = e.dirFrom(dx, dy);
    this.dashTw = { x0: p.x, y0: p.y, x1: p.x + s * ux * ok, y1: p.y + s * uy * ok, t: 0, dur: DASH.dur, cliff, kind, dx: ux * s, dy: uy * s }; this.fx.push({ kind: "dash", x: this.dashTw.x1, y: this.dashTw.y1, px: p.x, py: p.y, t: 0, col: "170,230,255" }); if (kind === "to") e.markers.push({ x: dest.x, y: dest.y, t: 0, plus: true }); e.kick?.(1.2); this._emit(); return true;
  }
  /** Pressure from the HUD button / auto: FIELD = every monster in range; village / town = ONE selected NPC (see the rules above).  Returns true when it was used. */
  pressure(manual) {
    const e = this.e, p = e.player, h = this.hero, st = this.st, P = this.originPower(), lv = h.lv; this.why = "";
    const no = (t) => { this.why = t; if (manual) e.ui.toast?.(t); return false; };
    if (P <= 0) return no("Absorb an Origin to use Pressure."); if (e.busy || this.chant || p.down) return false;
    if (this.prs) return no("Pressure is already in the air.");   // one Pressure effect at a time (a foe's and yours never overlap)
    if ((this.cd._aura || 0) > 0) return no(`Pressure — ready in ${Math.ceil(this.cd._aura)}s`);
    const town = !zoneById(e.areaId) && !this.mobs.length, qi = h.qi ?? st.qiCap, need = st.qiCap * (town ? PRS.townQiPct : PRS.qiPct) / 100;
    const cdv = Math.max(PRS.cdMin, PRS.cd - 0.4 * P), cu = this.eco.state.flags.cult;
    if (town) {   // ---- ONE selected target (a tapped NPC, else the nearest NPC in range)
      const pk = e.pick && performance.now() - e.pick.at < 20000 ? e.pick.npc : null; let npc = pk || null, bd = PRS.townRange;
      if (!npc) for (const n of e.world.npcs || []) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (n.x != null && d < bd) { bd = d; npc = n; } }
      if (!npc) return no("Tap an NPC first — Pressure is aimed at one person here.");
      if (Math.hypot(npc.x - p.x, npc.y - p.y) > PRS.townRange) return no(`${npc.name} is too far away.`);
      const rt = npc.pressure; if (!rt) return no(`${npc.name} does not react.`);
      if (lv < (rt.lv || 1)) return no(`${npc.name} is beyond your level (Lv ${rt.lv}).`); if (P < (rt.power || 0)) return no(`Your Pressure is too weak for ${npc.name}.`);
      if (qi < need) return no(`Not enough Qi to hold it steady (${Math.ceil(need)}).`);
      h.qi = qi - need; this.cd._aura = this.cdMax._aura = cdv; this._prsStart("player", { dur: PRS.playerDur, k: Math.min(1, 0.45 + 0.02 * P), x: p.x, y: p.y }); p.auraAt = e.time;
      e.ui.audio?.pressure?.(); e.ui.toast?.(`${npc.name} feels your Pressure.`); e.ui.onPressureNpc?.(npc, { ok: true, power: P, lv }); return true;
    }
    const near = this.mobs.filter((m) => Math.hypot(m.x - p.x, m.y - p.y) <= PRS.radius); if (!near.length) return no(this.on ? "Nothing close enough to press." : "Nothing to press — start AUTO so monsters gather first.");
    if (qi < need) return no(`Not enough Qi (${Math.ceil(need)}).`);
    h.qi = qi - need; this.cd._aura = this.cdMax._aura = cdv; let cowed = 0, riled = 0, weak = 0;
    for (const m of near) { const say = (t, col) => this.fx.push({ x: m.x, y: m.y - sizeOf(m.sp) - 6, t: 0, txt: t, col, wide: true });
      if (m.sp.tier !== "mob") { say("Unshaken", "#c9c3d6"); continue; } const d = lv - m.lv;
      if (d >= 1) { m.dd = Math.min(12, PRS.defDur + d / 2); weak++;   // automatic Defense debuff on every weaker target
        if (Math.random() < Math.min(0.97, 0.45 + 0.07 * d + 0.015 * P)) { m.fear = Math.min(12, 4 + d / 2); cowed++; say("COWED", "#9fd8ff"); } else say("Weakened", "#c9c3d6"); }
      else if (d === 0) { const r = Math.random(), pf = Math.min(0.25, 0.06 + 0.004 * P), pt = Math.max(0.03, 0.12 - 0.003 * P); if (r < pf) { m.fear = 3.5; cowed++; say("FLEES", "#9fd8ff"); } else if (r < pf + pt) { m.prov = 8; riled++; say("PROVOKED!", "#ff6a5a"); } }
      else say("Unfazed", "#c9c3d6"); }
    e.originFlash = e.time; p.auraAt = e.time; this._prsStart("player", { dur: PRS.playerDur, k: Math.min(1, 0.45 + 0.02 * P), x: p.x, y: p.y }); e.ui.audio?.pressure?.();
    e.ui.toast?.(weak || cowed || riled ? `Pressure — ${weak} weakened, ${cowed} cowed${riled ? `, ${riled} provoked!` : ""}` : "Pressure — nothing stirs."); this._emit(); return true;
  }
  /** Origin Devourer: an Origin Beast that fell may yield its Origin.  Forced Extraction (can fail) or Voluntary Surrender (always works).  On Auto the technique is used without interrupting the hunt. */
  async _extractOffer(offer, m) {
    const e = this.e, c = cult(this.eco), auto = this.on && c.autoExtract !== false; let take = true;
    if (!auto) { const pct = Math.round(offer.odds * 100), r = await e.ui.say?.([{ text: offer.surrender ? `The ${m.sp.name} lowers its head and offers up its Origin.` : `Something still burns inside the fallen ${m.sp.name}. Origin Devourer — Forced Extraction: ${pct}% to take it whole.`, choices: [offer.surrender ? "Accept its Origin" : `Extract it (${pct}%)`, "Leave it"] }]); take = r === 0; }
    const res = resolveExtraction(this.eco, offer, take);
    if (res.ok) { e.ui.audio?.ok?.(); e.ui.toast?.(offer.surrender ? `${m.sp.name} surrendered its Origin — see the Guanghuan menu.` : `Origin extracted from ${m.sp.name} — see the Guanghuan menu.`); }
    else if (res.why === "dissipated") { e.ui.audio?.no?.(); e.ui.toast?.(`The Origin of ${m.sp.name} dissipated before you could take it.`); }
    this._emit();
  }
  /** auto-use: heal when hurt, buffs before a fight, attacks when ready.  Returns true when something was started. */
  _autoCast(m, st) {
    const h = this.hero, r = skillRec(this.eco);
    for (const id of r.slots) { const sk = SKILL[id]; if (!sk || (this.cd[id] || 0) > 0 || !usable(this.eco, id).ok) continue;
      if (sk.type === "heal" && h.hp > st.maxHp * 0.55) continue; if (sk.type === "buff" && this.buffs.some((b) => b.id === id)) continue;
      if (this.cast(id)) return true; }
    return false;
  }
  slotSkill(i) { return SKILL[skillRec(this.eco).slots[i]] || null; }
  /** start a skill (manual tap or auto).  Returns false (with a reason in this.why) when it cannot be used right now. */
  cast(id) {
    const e = this.e, p = e.player, h = this.hero, st = this.st, sk = SKILL[id]; this.why = "";
    const u = usable(this.eco, id); if (!u.ok) { this.why = u.why; return false; } if (e.busy || p.down) { this.why = ""; return false; }
    if (this.chant) { this.why = "Already chanting."; return false; } if ((this.cd[id] || 0) > 0) { this.why = "Not ready yet."; return false; }
    if (sk.type === "heal" && h.hp >= st.maxHp) { this.why = "HP is already full."; return false; }
    if (sk.type === "hit") { const m = this.target; if (!this.on || !m || !this.mobs.includes(m) || Math.hypot(m.x - p.x, m.y - p.y) > REACH + 14) { this.why = this.on ? "Move closer to a target first." : "Start Auto-grind first."; return false; } }
    if (sk.type === "aoe" && !(this.on && this.mobs.some((o) => Math.hypot(o.x - p.x, o.y - p.y) <= sk.radius + 20))) { this.why = this.on ? "No enemy in range." : "Start Auto-grind first."; return false; }
    if ((this.recover || 0) > 0) { this.why = "Recovering…"; return false; } const cost = finalQiCost(qiCost(sk), st.qiEff); if ((h.qi ?? st.qiCap) + 1e-9 < cost) { this.why = `Not enough Qi (${cost}).`; return false; } h.qi = (h.qi ?? st.qiCap) - cost;
    const dur = finalCast(sk.chant, st.ctr); p.path = []; p.moving = false;
    if (dur < 0.15) this._fire(id); else { this.chant = { id, t: 0, dur }; this.fx.push({ ring: true, x: p.x, y: p.y, t: 0, col: sk.col, small: true }); }
    this._emit(); return true;
  }
  _fire(id) {
    const e = this.e, p = e.player, h = this.hero, st = this.st, sk = SKILL[id]; if (!sk) return;
    this.cd[id] = this.cdMax[id] = finalCooldown(sk.cd, st.cdr); this.recover = finalDelay(0.55, st.sdr); this.atkT = Math.max(this.atkT, 0.35);
    if (sk.type === "heal") { const n = Math.floor(Math.min(st.maxHp - h.hp, finalHealing({ base: st.maxHp * sk.heal, healingPower: st.healingPower, received: healingReceived() }))); h.hp = Math.min(st.maxHp, h.hp + n); if (sk.regen) this.buffs.push({ id, regen: sk.regen, until: e.time + 10 }); this.fx.push({ x: p.x, y: p.y - 150, t: 0, txt: "+" + n, col: "#9be5a8" }, { kind: "heal", x: p.x, y: p.y, t: 0, col: sk.col }); e.ui.audio?.ok?.(); }
    else if (sk.type === "buff") { this.buffs = this.buffs.filter((b) => b.id !== id); this.buffs.push({ id, atk: sk.buff.atk, def: sk.buff.def, until: e.time + sk.buff.dur, col: sk.col }); this.fx.push({ kind: sk.fx, x: p.x, y: p.y, t: 0, col: sk.col }, { x: p.x, y: p.y - 150, t: 0, txt: sk.name, col: "#f2d889", wide: true }); e.ui.audio?.ok?.(); }
    else if (sk.type === "hit") {
      const m = this.target; if (!m || !this.mobs.includes(m)) return; this.fx.push({ kind: sk.fx, x: m.x, y: m.y, px: p.x, py: p.y, t: 0, col: sk.col });
      const w = sk.weights || Array(sk.hits).fill(1 / sk.hits), tot = sk.coef ?? sk.mult * sk.hits;   // coefficient = TOTAL over the hits, split by the hit weights (v1.4 11.4); a skill authored as mult-per-hit keeps its damage
      for (let i = 0; i < sk.hits && this.mobs.includes(m); i++) this._hit(m, this._strike(m, { channel: this.channel(sk), coef: tot * w[i], path: sk.path || null }));
    } else if (sk.type === "aoe") {
      this.fx.push({ kind: sk.fx, x: p.x, y: p.y, t: 0, col: sk.col, R: sk.radius });
      for (const o of [...this.mobs]) { if (Math.hypot(o.x - p.x, o.y - p.y) > sk.radius + 20) continue; this._hit(o, this._strike(o, { channel: this.channel(sk), coef: sk.coef ?? sk.mult, path: sk.path || null })); }
    }
    e.ui.audio?.thud?.(); this._emit();
  }
  _retreat(why) {
    const m = this.target; if (m) { m.hp = m.max; } this.target = null; this.retreats++; this.e.player.path = [];
    if (this.retreats >= 4 && why === "low") { this.setOn(false); this.e.ui.toast?.("Auto-grind stopped — that target is too tough. Try a lower-level one."); return; }
    this.status = "rest"; this.fx.push({ x: this.e.player.x, y: this.e.player.y - 140, t: 0, txt: "Resting…", col: "#bfe3d0" }); this._emit();
  }
  _faint() {
    const e = this.e, h = this.hero; this.setOn(false); this.chant = null; e.player.down = null; h.hp = Math.round(this.st.maxHp * 0.6); e.ui.toast?.("You fainted and were carried home. Auto-grind stopped.");
    e.travel("home", "s", { spot: "homeDoor", force: true });
  }
  /** a kill inside a test map: the monster dies and animates out, nothing is rewarded, saved or queued for respawn (the benchmark spawner replaces it) */
  _killTest(m) {
    this.mobs = this.mobs.filter((x) => x !== m); this.dying.push({ m, t0: this.e.time }); if (this.target === m) this.target = null;
    this.fx.push({ x: m.x, y: m.y - 20, t: 0, txt: "✦", col: "#fff4cf", puff: true }); this.e.bench?.onKill?.(m); this._emit();
  }
  _kill(m) {
    if (this.e.world?.test) return this._killTest(m);
    const e = this.e, h = this.hero, st = this.st, rw = rewards(m.sp, m.lv, h.lv, e.catalog, Math.random, 1 + st.dropPct / 100), parts = []; rw.exp = Math.round(rw.exp * (1 + st.expPct / 100)); parts.push(`+${rw.exp} exp`);
    this.mobs = this.mobs.filter((x) => x !== m); this.dying.push({ m, t0: this.e.time }); this.target = null; this.retreats = 0; h.kills = (h.kills || 0) + 1; (h.dex ||= {})[m.sp.id] = (h.dex[m.sp.id] || 0) + 1; this.session.kills++; this.session.exp += rw.exp;
    this.fx.push({ x: m.x, y: m.y - 20, t: 0, txt: "✦", col: "#fff4cf", puff: true });
    if (rw.xc > 0) { this.eco.state.wallet_xc = Math.round((this.eco.state.wallet_xc + rw.xc) * 100) / 100; this.session.xc += rw.xc; this.eco.ledger?.("hunt", rw.xc, m.sp.name); parts.push(`+${rw.xc} xc`); e.ui.audio?.coin?.(); }
    let lost = false; for (const it of rw.items) { const r = this.eco.addItem(it.item_id, it.quantity); if (r.ok) parts.push(`+${it.quantity} ${e.catalog.itemName(it.item_id)}`); else lost = true; }
    if (lost && performance.now() - this.lootWarn > 8000) { this.lootWarn = performance.now(); e.ui.toast?.("Your bag is full — some loot was left behind."); }
    for (const b of rollBooks(m.sp, st.dropPct)) { addBooks(this.eco, b.id, b.n); parts.push(ownsClass(this.eco, SKILL[b.id].cls) || SKILL[b.id].cls === "basic" ? `+${b.n} ${SKILL[b.id].name} book` : `+${b.n} skill book`); e.ui.audio?.ok?.(); }
    const offer = offerExtraction(this.eco, m.sp, ART, st.dropPct, m.lv); if (offer) this._extractOffer(offer, m);
    const wasGate = gateOf(this.eco), up = addExp(this.eco, rw.exp); if (wasGate && !this.eco.state.flags.cult.toldGate?.[wasGate]) { (this.eco.state.flags.cult.toldGate ||= {})[wasGate] = 1; e.ui.toast?.(wasGate === "awaken" ? "Your EXP is full — visit the Awakening Facility in the Village to awaken your Origin." : wasGate === "slot1" ? "Guanghuan Slot 1 is open — defeat an Origin Beast and take its Origin with Origin Devourer, then absorb it to open Guanghuan Initiate (Lv 2)." : "Realm cap reached — EXP is banked. The next Guanghuan slot is open: defeat an Origin Beast, take its Origin with Origin Devourer, then absorb it."); } this.fx.push({ x: e.player.x, y: e.player.y - 150, t: 0, txt: parts.join("  "), col: "#f2d889", wide: true });
    if (up) { e.ui.toast?.(`Level up! Lv ${h.lv} · +${up * 3} stat points` + (pointsOf(this.eco).free >= NODE_COST ? " — open the Node System" : "")); e.ui.audio?.ok?.(); this.fx.push({ x: e.player.x, y: e.player.y - 170, t: 0, txt: "LEVEL UP  +" + up * 3 + " pts", col: "#9be5a8", wide: true }); const fl = this.eco.state.flags; if (!fl.toldPoints && pointsOf(this.eco).free >= NODE_COST) { fl.toldPoints = true; e.ui.say?.([{ who: "player", text: "My meridians are stirring… I should spend these stat points." }, "Open the Node System (the node button, right side) and activate a node next to the glowing centre. Each node costs 6 points; levelling never raises a stat by itself."]); } }
    this.respawn.push({ sp: m.sp, t: TIER_RESPAWN[m.sp.tier] * (0.7 + Math.random() * 0.6) }); this.eco.changed?.(); this._emit();
  }

  // ---------------------------------------------------------------- drawing
  /** 4-way facing (0 down / front, 1 east, 2 up / back, 3 west) from how the monster actually moved since its last frame; while it fights it looks at the hero.  Only frame-atlas art uses it */
  _ag(m) { return !!m.tg || (m === this.target && this.status === "fight"); }
  _dirOf(m) {
    const p = this.e.player, fighting = this._ag(m);
    let dx = m.x - (m.px ?? m.x), dy = m.y - (m.py ?? m.y); m.px = m.x; m.py = m.y;
    if (fighting) { dx = p.x - m.x; dy = p.y - m.y; }
    const ax = Math.abs(dx), ay = Math.abs(dy), cur = m.dir ?? 0; if (ax + ay < 0.05) return cur;
    const horiz = cur === 1 || cur === 3, useX = horiz ? ax * 1.3 >= ay : ax > ay * 1.3;   // hysteresis: no flicker on diagonals
    return (m.dir = useX ? (dx > 0 ? 1 : 3) : (dy > 0 ? 0 : 2));
  }
  entities(c) {
    const out = [], e = this.e, T = e.time, ds = (e.zoom || 1) * (e.dpr || 1), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const one = (m, d) => ({ y: m.y, f: () => {
      const spr = monsterSprite(m.sp), sz = spr ? sizeOf(m.sp) : TIER_SIZE[m.sp.tier], atk = (T - m.swingAt) / 0.55, hit = clamp(1 - (T - m.hitAt) / 0.35, 0, 1);
      if (!d && m.sp.tier === "boss") { c.save(); c.globalAlpha = 0.28 + Math.sin(T * 3) * 0.08; c.strokeStyle = "#ff6a5a"; c.lineWidth = 5; c.beginPath(); c.ellipse(m.x, m.y - 4, sz * 0.62, sz * 0.18, 0, 0, 6.3); c.stroke(); c.restore(); }
      else if (!d && m.sp.tier === "sub") { c.save(); c.globalAlpha = 0.32 + Math.sin(T * 2.4) * 0.08; c.strokeStyle = "#f2d889"; c.lineWidth = 3.5; c.beginPath(); c.ellipse(m.x, m.y - 3, sz * 0.5, sz * 0.14, 0, 0, 6.3); c.stroke(); c.restore(); }
      const st = { x: m.x, y: m.y, face: m.face, dir: this._dirOf(m), ag: this._ag(m), t: m.t, id: m.id, mv: m.mv, swing: atk >= 0 && atk <= 1 ? atk : -1, wind: !d && m.tg ? Math.min(0.999, m.tg.t / m.tg.dur) : -1, hit, flash: m.flash, born: m.born, dead: d ? clamp((T - d.t0) / 0.8, 0, 1) : 0, art: m.sp.art, tier: m.sp.tier, ds: ds, tx: -e.cam.x * ds, ty: -e.cam.y * ds, sh: !d && spr && m.born >= 1 ? 1 : 0 };
      if (!spr) return drawMob(c, this._rig(m.sp), { ...st, sz });
      const art = ART[m.sp.art] || {};
      if (!d) this._inWater(m, sz, art, spr);
      if (m.wd > 1.2) {   // owner 27 Dec: the water depth applies to every monster, like the hero; land beasts also darken to a silhouette (21 Dec)
        const s2 = { ...st, h: sz, tx: undefined, sh: 1 };
        e.water.drawSubmerged(c, (sc) => { drawMonster(sc, spr, s2); if (m.wk > 0.02) { sc.save(); sc.globalCompositeOperation = "source-atop"; sc.fillStyle = `rgba(14,16,26,${(0.9 * m.wk).toFixed(3)})`; sc.fillRect(m.x - sz * 2, m.y - sz * 2, sz * 4, sz * 3); sc.restore(); } }, m.x, m.y, m.wd, sz * 1.6, sz * 1.4, T, { ring: { n: 2, rx0: sz * 0.24, spread: 14, rate: 0.5, a: 0.55 }, wob: 0.7, ghost: 0.18 });
        return;
      }
      drawMonster(c, spr, { ...st, h: sz });
      if (art.camo && !d && m.cm > 0.02 && st.swing < 0 && !(hit > 0) && m.born >= 1) { c.save(); c.globalAlpha = m.cm; drawMonster(c, camoOf(spr, art.camo), { ...st, h: sz, flash: 0 }); c.restore(); }
    } });
    const z = e.zoom || 1, pd = 170, x0 = e.cam.x - pd, x1 = e.cam.x + e.vw / z + pd, y0 = e.cam.y - pd, y1 = e.cam.y + e.vh / z + pd + 120, vis = (m) => m.x >= x0 && m.x <= x1 && m.y >= y0 && m.y <= y1;   // view culling (radius activity)
    for (const d of this.dying) if (vis(d.m)) out.push(one(d.m, d)); for (const m of this.mobs) if (vis(m)) out.push(one(m, null));
    this.nVis = out.length; return out;
  }
  /** how deep a monster stands in the water (eases in and out, like the hero's wading), its silhouette fade, ripples, and its camouflage among trees */
  _inWater(m, sz, art, spr) {
    const e = this.e, dt = Math.min(0.05, e.dt || 0.016), W = e._waterOn ? e.water : null, wet = !!W && !spr.anim?.hover && e._wetAt(m.x, m.y);
    const want = wet ? Math.min(Math.max(W.wadeDepth(m.x, m.y), sz * (art.aqua ? 0.22 : 0.1)), sz * 0.45) : 0;   // water creatures always stand in it, not on it
    m.wd = m.wd === undefined ? want : m.wd + (want - m.wd) * Math.min(1, dt * 6);
    const dark = wet && !art.aqua && m.wd > 1.2 ? 1 : 0; m.wk = (m.wk || 0) + (dark - (m.wk || 0)) * Math.min(1, dt * (dark ? 0.75 : 0.42));
    if (m.wd > 1.2 && (m.mv || 0) > 0.4) { m.ripT = (m.ripT || 0) - dt; if (m.ripT <= 0) { m.ripT = 0.45; W.addRipple(m.x, m.y - m.wd + 2, 1); } }
    if (art.camo) {
      const p = e.player, hide = Math.hypot(p.x - m.x, p.y - m.y) > 150 && (e.world.props || []).some((q) => /^tree_/.test(q.name) && Math.hypot(q.x - m.x, q.y - m.y) < 180);
      m.cm = (m.cm || 0) + ((hide ? 1 : 0) - (m.cm || 0)) * Math.min(1, dt * (hide ? 0.9 : 3));
    }
  }
  /** every monster's picture for the water's mirror (no rings, shadows or state changes): on land flipped about its feet, wading ones about the waterline */
  mirrorables(W, view) {
    const e = this.e, T = e.time;
    for (const m of this.mobs) {
      const spr = monsterSprite(m.sp); if (!spr) continue; const sz = sizeOf(m.sp), wade = m.wd > 1.2 ? m.wd : 0, foot = m.y - wade;
      if (!W.mirrorSees(m.x, foot, sz * 1.6, sz * 1.3, view)) continue;
      const st = { x: m.x, y: m.y, face: m.face, dir: m.dir ?? 0, ag: this._ag(m), t: m.t, id: m.id, mv: m.mv, swing: -1, wind: -1, hit: 0, flash: 0, born: m.born, dead: 0, art: m.sp.art, tier: m.sp.tier, ds: 1, sh: 1, h: sz };
      W.mirror((c) => { c.globalAlpha = 0.85 * Math.min(1, m.born ?? 1); if (wade) { c.beginPath(); c.rect(m.x - sz * 2, foot - sz * 3, sz * 4, sz * 3); c.clip(); } drawMonster(c, spr, st); }, foot);
    }
  }
  /** ground shadows of every calm visible monster, drawn before any body so no shadow ever lies over another monster; spawning / dying monsters keep their own shadow */
  drawMobShadows(c) {
    const e = this.e, z = e.zoom || 1, pd = 170, x0 = e.cam.x - pd, x1 = e.cam.x + e.vw / z + pd, y0 = e.cam.y - pd, y1 = e.cam.y + e.vh / z + pd + 120;
    for (const m of this.mobs) {
      if (m.x < x0 || m.x > x1 || m.y < y0 || m.y > y1 || m.born < 1 || m.wd > 1.2 /* no ground shadow on the water */) continue; const spr = monsterSprite(m.sp); if (!spr) continue;
      drawShadow(c, monsterShadow(spr, { x: m.x, y: m.y, dir: m.dir, face: m.face, t: m.t, id: m.id, mv: m.mv, art: m.sp.art, h: sizeOf(m.sp) }));
    }
  }
  /** per-monster HP bars, drawn above everything: small for ordinary mobs, wider gold-framed for sub bosses, large ornate for bosses */
  drawBars(c) {
    const T = this.e.time, testMap = !!this.e.world?.test;
    for (const m of this.mobs) {
      if (m.born < 0.6) continue; if (testMap && !(m.engT > T)) continue; const E = this.e; if (m.x < E.cam.x - 100 || m.x > E.cam.x + E.vw / E.zoom + 100 || m.y < E.cam.y - 60 || m.y > E.cam.y + E.vh / E.zoom + 320) continue;   // nothing for a monster off the screen   // test maps: a bar only on a monster that is attacking you / being attacked (owner video, Q-39)
      const spr = monsterSprite(m.sp), tier = m.sp.tier, isT = m === this.target; let top;
      if (spr) top = topOf({ y: m.y, art: m.sp.art }, sizeOf(m.sp)) + 6; else { const rig = this._rig(m.sp), sz = TIER_SIZE[tier]; top = m.y - sz + 4 + rig.top * sz - (rig.kind === "spirit" ? 10 : 0); }
      if (tier === "mob") barMob(c, m.x, top - 9, m, isT); else if (tier === "sub") barSub(c, m.x, top - 11, m); else barBoss(c, m.x, top - 13, m, T);
    }
  }
  _flashSprite() { return null; }
  /** quick-slot use (AUTOMATION menu / manual). returns { ok, reason, name, gain, kind } */
  useItem(kind, manual) { const r = useSlot(this.eco, kind); if (r.ok) this._autoUsed(KINDS.find((k) => k.id === kind), r, manual); return r; }
  _autoUsed(k, r, manual) { const p = this.e.player; this.fx.push({ ring: true, x: p.x, y: p.y, t: 0, col: k.id === "hp" ? "255,90,90" : k.id === "qi" ? "74,163,255" : "255,200,90", small: true }); this.e.ui.audio?.ok?.(); this.e.ui.toast?.(`${manual ? "" : "Auto · "}${r.name} (+${r.gain} ${k.id === "meal" ? "Satiety" : k.unit})`); this._emit?.(); }
  /** Auto Draw feedback: a gold ring around the hero */
  drawBurst() { const p = this.e.player; this.fx.push({ ring: true, x: p.x, y: p.y, t: 0, col: "255,214,110", big: false }); }
  drawFx(c) {
    c.save(); c.textAlign = "center"; c.lineJoin = "round";
    for (const f of this.fx) { const k = f.t / 1.1; c.globalAlpha = 1 - k * k; if (f.kind) { c.save(); SKFX[f.kind]?.(c, f, k); c.restore(); continue; }
      if (f.ring) { const kk = Math.min(1, f.t / 0.6), R = (f.small ? 36 : f.big ? 96 : 60) * (0.35 + 0.65 * kk); c.globalAlpha = 0.9 * (1 - kk); c.lineWidth = 4 + 3 * (1 - kk); c.strokeStyle = `rgba(${f.col},1)`; c.shadowColor = `rgba(${f.col},.9)`; c.shadowBlur = 12; c.beginPath(); c.ellipse(f.x, f.y - 4, R, R * 0.36, 0, 0, 6.3); c.stroke(); c.shadowBlur = 0; continue; }
      if (f.dk) { dmgPopup(c, f, k); continue; }
      if (f.puff) { c.fillStyle = f.col; c.font = "700 22px system-ui"; c.fillText("✦", f.x - 14 - k * 18, f.y - k * 30); c.fillText("✦", f.x + 14 + k * 18, f.y - k * 24); continue; }
      c.font = (f.wide ? "700 12px system-ui" : f.big ? "900 20px system-ui" : "800 15px system-ui"); c.lineWidth = 3.5; c.strokeStyle = "rgba(30,20,36,.9)"; c.strokeText(f.txt, f.x, f.y - k * 38); c.fillStyle = f.col; c.fillText(f.txt, f.x, f.y - k * 38); }
    c.restore();
    const p = this.e.player, T = this.e.time;
    if (this.chant) { const q = Math.min(1, this.chant.t / this.chant.dur), sk = SKILL[this.chant.id]; c.save(); c.lineCap = "round"; c.lineWidth = 5; c.strokeStyle = "rgba(30,20,36,.6)"; c.beginPath(); c.arc(p.x, p.y - 62, 40, 0, 6.2832); c.stroke(); c.strokeStyle = `rgba(${sk.col},1)`; c.shadowColor = `rgba(${sk.col},.9)`; c.shadowBlur = 10; c.beginPath(); c.arc(p.x, p.y - 62, 40, -1.5708, -1.5708 + 6.2832 * q); c.stroke(); c.shadowBlur = 0; c.textAlign = "center"; label(c, sk.name, p.x, p.y - 112, "800 11px system-ui", "#f9e4a6"); c.restore(); }
    for (const b of this.buffs) if (b.col) { c.save(); c.globalAlpha = 0.35 + Math.sin(T * 5) * 0.12; c.strokeStyle = `rgba(${b.col},1)`; c.lineWidth = 3; c.beginPath(); c.ellipse(p.x, p.y - 3, 30, 10, 0, 0, 6.3); c.stroke(); c.restore(); break; }
  }
}
