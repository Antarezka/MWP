// Pressure — a screen-space atmospheric effect (NOT a character aura).
// This file holds the tunable rules (owner D-096: "everything is decided" -> documented defaults, all in PRS).  The picture and its camera
// shake are the owner's GIF (29 Dec 2026): art/pressurefx.js.
// Who is affected by the visuals (owner paste 23/11):
//   by "player" -> the WORLD canvas only. No UI element is touched (HP/Qi plate, skill buttons, ATK, quest UI, tabs, menus, minimap stay as they are).
//   by "foe"    -> the WORLD canvas + the HP/Qi plate + the four skill buttons + the ATK button (hud.css `.prs-foe`). Quest tab/panels, inventory, settings, navigation and the minimap are NOT touched.

export const PRS = {
  // --- player-emitted (field: every weaker monster in range; village / town: ONE selected NPC)
  cd: 30, cdMin: 18, radius: 340,          // cooldown 30 s - 0.4 x Origin power (never below cdMin); area radius in world px
  qiPct: 10,                               // field cost, % of the Qi cap
  townQiPct: 20, townRange: 260,           // targeted Pressure needs "control": more Qi, and the NPC must be close
  defDown: 0.15, defDur: 6,                // automatic Defense debuff on every monster weaker than you: it takes +15 % damage for 6 s (+ gap/2 s, max 12 s)
  // --- foe-emitted (monsters above you, higher-grade NPCs / beasts): same visuals, plus a Defense debuff on the player
  foe: { gapMob: 4, gapSub: 0, gapBoss: -2,   // emits when its level is at least this far above yours (sub boss: same level or higher; boss: from 2 below)
    chance: 0.5, cd: 24, dur: 4.2, minDur: 2, resist: 0.015, defDown: 0.2 },   // 50 % when a fight starts; 24 s between; 4.2 s; each point of your Origin power shortens it by 1.5 % (max 60 %); you take its blows with -20 % Defense
  fadeIn: 0.05, fadeOut: 0.5, playerDur: 2.8,   // 2.8 s = one pass of the GIF
};

/** does monster m (level m.lv, tier m.sp.tier) bear down on a hero of level lv?  -> strength 0..1 or 0 */
export function foeStrength(m, lv) {
  const g = m.sp.tier === "boss" ? PRS.foe.gapBoss : m.sp.tier === "sub" ? PRS.foe.gapSub : PRS.foe.gapMob, gap = m.lv - lv;
  return gap >= g ? Math.max(0.35, Math.min(1, 0.45 + 0.08 * gap)) : 0;
}

/** 0..1 envelope of an active pressure s ({t, dur}) */
export function prsEnv(s) { if (!s) return 0; const a = Math.min(1, s.t / PRS.fadeIn), b = Math.min(1, Math.max(0, (s.dur + PRS.fadeOut - s.t) / PRS.fadeOut)); return Math.max(0, Math.min(a, b)); }
