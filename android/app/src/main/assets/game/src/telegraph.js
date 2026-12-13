// Red hit area (owner 27/11): every monster shows WHERE its next attack will land before it lands — a red zone on the ground with a "wave timer" that fills it from the inside out.
// The blow only hurts if the player is still inside the zone when the wave reaches the rim, so stepping out (or a Dash backward) dodges it.  Defaults are tunable in TG (owner D-096).
// Shape variants follow the rig kind of each species (data/mobs.js ART[...].kind); boss / sub boss zones are bigger and wind up slower.  This is the ATTACK hit area;
// the body hit area used by Dash (`hitR`) is a separate, still-future hook.  Nothing is drawn with new art: gradients and strokes only.

export const TG = {
  wind: { mob: 0.75, sub: 0.95, boss: 1.15 },       // seconds of wind-up (the swing timer is shortened by the same amount, so DPS is unchanged)
  scale: { mob: 1, sub: 1.15, boss: 1.35 },
  squash: 0.7,                                       // the world is drawn obliquely: ground shapes are squashed vertically; the hit test uses the same ellipse
  pr: 14,                                            // player body radius
  minR: 70,                                          // zones around the mob are never smaller than REACH + 16, so a player standing still in melee is hit
};

/** variant per rig kind: "self" circle around the monster | "front" small circle in front of it | "cone" fan toward the player | "slam" circle where the player stands | "big" large circle around it */
const VARIANT = { slime: "self", critter: "front", beast: "cone", spirit: "slam", golem: "big" };

/** build the zone for monster m (world px) aimed at the player at (px, py).  body = nominal body height of the species (sizeOf) */
export function makeTg(m, px, py, kind, body) {
  const tier = m.sp.tier, k = TG.scale[tier] || 1, v = VARIANT[kind] || "cone", ang = Math.atan2((py - m.y) / TG.squash, px - m.x);
  const base = { v, tier, t: 0, dur: TG.wind[tier] || TG.wind.mob, ang };
  switch (v) {
    case "self": return { ...base, x: m.x, y: m.y, r: Math.max(TG.minR, body * 0.62) * k };
    case "front": { const r = Math.max(TG.minR * 0.92, body * 0.5) * k; return { ...base, x: m.x + Math.cos(ang) * r * 0.55, y: m.y + Math.sin(ang) * r * 0.55 * TG.squash, r }; }
    case "slam": return { ...base, x: px, y: py, r: 56 * k };
    case "big": return { ...base, x: m.x, y: m.y, r: Math.max(TG.minR + 14, body * 0.78) * k };
    default: return { ...base, x: m.x, y: m.y, r: Math.max(TG.minR + 8, body * 0.95) * k, half: 0.95 };   // cone: ~110 degree fan
  }
}

/** is the player (px, py) inside zone z?  (ellipse test with the player's own radius added; the fan also checks the angle) */
export function inTg(z, px, py) {
  const dx = px - z.x, dy = (py - z.y) / TG.squash, d = Math.hypot(dx, dy), lim = z.r + TG.pr; if (d > lim) return false;
  if (z.v !== "cone") return true; if (d < TG.pr + 6) return true;
  let da = Math.abs(Math.atan2(dy, dx) - z.ang); if (da > Math.PI) da = 2 * Math.PI - da; return da <= z.half + Math.atan(TG.pr / Math.max(d, 1));
}

/** ground layer: soft red zone, hazard rim, and the wave (the filled part grows from the middle to the rim as the timer runs); tier colours stay red, sub boss / boss get a heavier rim */
export function drawTg(c, z, time) {
  const prog = Math.min(1, z.t / z.dur), e = prog * prog * (3 - 2 * prog), pulse = 0.5 + 0.5 * Math.sin(time * 14), heavy = z.tier === "boss" ? 1.6 : z.tier === "sub" ? 1.25 : 1;
  c.save(); c.translate(z.x, z.y); c.scale(1, TG.squash);
  const path = (R) => { c.beginPath(); if (z.v === "cone") { c.moveTo(0, 0); c.arc(0, 0, R, z.ang - z.half, z.ang + z.half); c.closePath(); } else c.arc(0, 0, R, 0, 6.2832); };
  // base zone
  path(z.r); const g = c.createRadialGradient(0, 0, z.r * 0.1, 0, 0, z.r); g.addColorStop(0, "rgba(255,60,50,0.10)"); g.addColorStop(1, "rgba(220,30,40,0.30)"); c.fillStyle = g; c.fill();
  // wave: the red fill rising to the rim
  path(Math.max(1, z.r * e)); c.fillStyle = `rgba(255,64,52,${(0.30 + 0.28 * e).toFixed(3)})`; c.fill(); c.lineWidth = 3.2 * heavy; c.strokeStyle = `rgba(255,190,170,${(0.9 * (1 - e) + 0.2).toFixed(3)})`; c.stroke();
  // rim (blinks faster as it is about to land)
  path(z.r); c.lineWidth = 2.6 * heavy; c.strokeStyle = `rgba(255,${Math.round(70 + 60 * pulse * e)},60,${(0.75 + 0.25 * pulse * e).toFixed(3)})`; c.setLineDash(prog > 0.82 ? [] : [10, 6]); c.stroke(); c.setLineDash([]);
  c.restore();
}
