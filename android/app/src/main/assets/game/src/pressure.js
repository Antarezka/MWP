// Pressure — a screen-space atmospheric effect (NOT a character aura). Visual reference: the crushing "weight of the air" presentation.
// This file holds the tunable rules (owner D-096: "everything is decided" -> documented defaults, all in PRS) and the Canvas 2D renderer.
// Who is affected by the visuals (owner paste 23/11):
//   by "player" -> the WORLD canvas only. No UI element is touched (HP/Qi plate, skill buttons, ATK, quest UI, tabs, menus, minimap stay as they are).
//   by "foe"    -> the WORLD canvas + the HP/Qi plate + the four skill buttons + the ATK button (hud.css `.prs-foe`). Quest tab/panels, inventory, settings, navigation and the minimap are NOT touched.
// No new art or VFX is invented: it is drawn from gradients, rings and thin streaks; the existing "shock" ring VFX and the Guanghuan parts are left alone.

export const PRS = {
  // --- player-emitted (field: every weaker monster in range; village / town: ONE selected NPC)
  cd: 30, cdMin: 18, radius: 340,          // cooldown 30 s - 0.4 x Origin power (never below cdMin); area radius in world px
  qiPct: 10,                               // field cost, % of the Qi cap
  townQiPct: 20, townRange: 260,           // targeted Pressure needs "control": more Qi, and the NPC must be close
  defDown: 0.15, defDur: 6,                // automatic Defense debuff on every monster weaker than you: it takes +15 % damage for 6 s (+ gap/2 s, max 12 s)
  // --- foe-emitted (monsters above you, higher-grade NPCs / beasts): same visuals, plus a Defense debuff on the player
  foe: { gapMob: 4, gapSub: 0, gapBoss: -2,   // emits when its level is at least this far above yours (sub boss: same level or higher; boss: from 2 below)
    chance: 0.5, cd: 24, dur: 4.2, minDur: 2, resist: 0.015, defDown: 0.2 },   // 50 % when a fight starts; 24 s between; 4.2 s; each point of your Origin power shortens it by 1.5 % (max 60 %); you take its blows with -20 % Defense
  fadeIn: 0.35, fadeOut: 0.7, playerDur: 3.2,
};

/** does monster m (level m.lv, tier m.sp.tier) bear down on a hero of level lv?  -> strength 0..1 or 0 */
export function foeStrength(m, lv) {
  const g = m.sp.tier === "boss" ? PRS.foe.gapBoss : m.sp.tier === "sub" ? PRS.foe.gapSub : PRS.foe.gapMob, gap = m.lv - lv;
  return gap >= g ? Math.max(0.35, Math.min(1, 0.45 + 0.08 * gap)) : 0;
}

/** 0..1 envelope of an active pressure s ({t, dur}) */
export function prsEnv(s) { if (!s) return 0; const a = Math.min(1, s.t / PRS.fadeIn), b = Math.min(1, Math.max(0, (s.dur + PRS.fadeOut - s.t) / PRS.fadeOut)); return Math.max(0, Math.min(a, b)); }

const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const STREAKS = Array.from({ length: 26 }, (_, i) => ({ x: hash(i), y: hash(i + 40), len: 36 + hash(i + 80) * 70, sp: 0.5 + hash(i + 120) * 0.9, w: 0.8 + hash(i + 160) * 1.6 }));

/** Ground pass (world space, under the sprites): the same pressure waves, lying flat on the floor as squashed ellipses that spread from the emitter's feet (gx, gy).
 *  World canvas only, so a player-emitted Pressure still never touches the HUD.  squash = the world's oblique ground ratio (same as the hit-area zones). */
export function drawPressureGround(c, s, time, squash = 0.7) {
  const a0 = prsEnv(s); if (a0 < 0.01) return; const k = s.k ?? 0.7, a = a0 * (0.5 + 0.5 * k), rgb = s.rgb || (s.by === "foe" ? [150, 40, 70] : [170, 190, 230]), R = (s.by === "foe" ? 300 : PRS.radius) * (0.8 + 0.4 * k), gx = s.gx ?? s.x, gy = s.gy ?? s.y;
  c.save(); c.translate(gx, gy); c.scale(1, squash); c.lineCap = "round";
  // a dark, heavy patch of floor under the emitter
  const g = c.createRadialGradient(0, 0, 4, 0, 0, R * 0.55); g.addColorStop(0, `rgba(${s.by === "foe" ? "40,4,22" : "10,12,34"},${(0.42 * a).toFixed(3)})`); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R * 0.55, 0, 6.2832); c.fill();
  for (let i = 0; i < 3; i++) { const q = (time * 0.42 + i / 3) % 1, r = Math.max(2, q * R), al = Math.min(1, (1 - q) * 0.8 * a); if (al < 0.01) continue;
    c.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${al.toFixed(3)})`; c.lineWidth = 4 + 14 * (1 - q); c.beginPath(); c.arc(0, 0, r, 0, 6.2832); c.stroke();
    c.strokeStyle = `rgba(255,255,255,${(al * 0.35).toFixed(3)})`; c.lineWidth = 1.2; c.beginPath(); c.arc(0, 0, r, 0, 6.2832); c.stroke(); }
  c.restore();
}

/** Screen-space pass, drawn after the world, the time-of-day tint and the vignette.  c: the engine context with the dpr transform; (W, H) in CSS px; src = source point in screen px */
export function drawPressure(c, W, H, s, time, src) {
  const a0 = prsEnv(s); if (a0 < 0.01) return;
  const k = s.k ?? 0.7, a = a0 * (0.5 + 0.5 * k), foe = s.by === "foe", rgb = s.rgb || (foe ? [150, 40, 70] : [170, 190, 230]);
  const wave = 0.5 + 0.5 * Math.sin(time * 5.2), base = Math.min(W, H);
  c.save();
  // 1. the air gets heavy: the whole picture sinks toward a cold, dark tone (multiply = cheap and keeps the world readable)
  const t = foe ? [118, 92, 124] : [128, 138, 168]; c.globalCompositeOperation = "multiply";
  c.fillStyle = `rgb(${Math.round(255 - (255 - t[0]) * a)},${Math.round(255 - (255 - t[1]) * a)},${Math.round(255 - (255 - t[2]) * a)})`; c.fillRect(0, 0, W, H); c.globalCompositeOperation = "source-over";
  // 2. a heavy vignette that closes in and breathes
  const r0 = base * (0.62 - 0.30 * a - 0.03 * wave), g = c.createRadialGradient(W / 2, H / 2, Math.max(0, r0), W / 2, H / 2, Math.max(W, H) * 0.78);
  g.addColorStop(0, "rgba(6,3,14,0)"); g.addColorStop(1, `rgba(${foe ? "26,4,16" : "6,6,22"},${(0.78 * a).toFixed(3)})`); c.fillStyle = g; c.fillRect(0, 0, W, H);
  // 3. (owner 28/11) the round pressure waves are NOT drawn on the screen any more: they were replaced by the flat rings on the ground (drawPressureGround), for player- AND foe-emitted Pressure.  `src` stays in the signature for callers.
  // 4. the air presses down: thin dark streaks sinking through the picture
  c.strokeStyle = `rgba(${foe ? "30,6,20" : "8,10,30"},${(0.2 * a).toFixed(3)})`; for (const q of STREAKS) { const y = ((time * 70 * q.sp + q.y * (H + 120)) % (H + 120)) - 60, x = q.x * W; c.lineWidth = q.w; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + q.len); c.stroke(); }
  c.restore();
}
