// Merzkava Combat System Architecture v1.4 - the formulas, as pure functions (no DOM, no engine, no save access).
// Spec: docs/rpg/15_COMBAT_ARCHITECTURE_V1_4.md (owner file, 8 Dec 2026).  Section numbers in the comments refer to it.
// Everything the spec leaves open (mob stat curves, starting attribute value, per-point conversion of the Meridian Web stats ...) lives OUTSIDE this file
// (progression.js / mobs.js), so this file contains ONLY rules the document states.  All percentages are percentage points (divide by 100 for a multiplier).

export const ATTRS = ["str", "nei", "agi", "dex", "vit", "end", "lck"];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------- Paths (5.1-5.3): canonical Meridian Web v6 order; each Path beats the NEXT one in the list
export const PATH_IDS = ["canglong", "canglang", "beiming", "wanling", "taixu", "guixu"];
export const PATH_ADV = 0.20, PATH_DIS = -0.15, PATH_CAP = 50, PATH_MULT = [0.5, 1.5];
/** fixed six-Path matchup modifier (5.2): +0.20 advantage, -0.15 disadvantage, 0 neutral / either side Pathless */
export function pathMatchup(atk, def) {
  const a = PATH_IDS.indexOf(atk), d = PATH_IDS.indexOf(def); if (a < 0 || d < 0) return 0;
  const k = (d - a + 6) % 6; return k === 1 ? PATH_ADV : k === 5 ? PATH_DIS : 0;
}
/** Path Multiplier (5.3).  A Pathless attack is 1.0.  power / res are the attacker's Path Power and the defender's Path Resistance for the attack's Path (each capped at 50) */
export function pathMultiplier(atk, def, power = 0, res = 0) {
  if (!atk || PATH_IDS.indexOf(atk) < 0) return 1;
  return clamp(1 + pathMatchup(atk, def) + (clamp(power, 0, PATH_CAP) - clamp(res, 0, PATH_CAP)) / 100, PATH_MULT[0], PATH_MULT[1]);
}

// ---------------------------------------------------------------- Critical Rate, Capacity and Overflow Allocation (3.2)
export const OVERFLOW_COEF = 1.0;   // design parameter of the spec: 1 pp of overflow = 1 total attribute point
export const critCapacity = (L) => 100 + 0.03 * L * L;
/** pre = Pre-Overflow attributes ({lck, dex, ...}); the allocation is NEVER an input of Raw Critical Rate (no recursion) */
export function critState(L, pre, bonusCritRate = 0) {
  const raw = Math.max(0, 5 + 0.025 * pre.lck + 0.005 * pre.dex + bonusCritRate), cap = critCapacity(L), overflow = Math.max(0, raw - cap);
  return { raw, cap, overflow, effective: raw - overflow, perAttr: overflow * OVERFLOW_COEF / ATTRS.length };   // effective = min(raw, cap)
}
export const critChance = (eff) => Math.min(eff, 100);
/** Critical Chain Power: 1 below 100%, 1 + log2(rate / 100) from 100% up (fractional; no extra hits) */
export const critChain = (eff) => (eff >= 100 ? 1 + Math.log2(eff / 100) : 1);
export const critDamageOf = (bonus = 0) => clamp(100 + bonus, 100, 200);
/** Final Critical Multiplier: only the bonus portion above 1.0 is amplified by the Chain */
export function critMultiplier(eff, critDamage = 100) { const base = 1.5 * (critDamage / 100); return 1 + (base - 1) * critChain(eff); }

// ---------------------------------------------------------------- Deadly Damage (3.2): a rare Max-HP packet after an eligible successful Critical
export const DEADLY_CHANCE = 0.05;                               // percent, per eligible successful Critical hit
export const RANK_FACTOR = { mob: 1.0, elite: 0.5, boss: 0.2, raid: 0.1 };
export function deadlyRoll(targetMaxHp, rank, rnd = Math.random) { const f = RANK_FACTOR[rank] ?? 1; return Math.floor(targetMaxHp * ((3 + rnd() * 2) / 100) * f); }
export function deadlyRange(targetMaxHp, rank) { const f = RANK_FACTOR[rank] ?? 1; return [targetMaxHp * 0.03 * f, targetMaxHp * 0.05 * f]; }

// ---------------------------------------------------------------- Derived combat values (1.2, 2, 3.1, 3.4, 4, 7.1, 8.2)
/** a = EFFECTIVE attributes (pre-overflow + allocation); g = gear / source totals (direct values, all optional) */
export function derive(a, L, g = {}) {
  const v = (k) => g[k] || 0, potential = clamp(100 + v("potential"), 50, 150), dPot = clamp(100 + v("damagePotential"), 50, 150), fPot = clamp(100 + v("defensePotential"), 50, 150);
  const regenMult = 1 + Math.min(200, Math.max(0, v("regenPotential"))) / 100;
  return {
    physAtk: v("physWeapon") + 1.2 * a.str + 0.35 * a.dex + 0.35 * L,                               // 1.2
    mantraAtk: v("mantraFocus") + 1.2 * a.nei + 0.35 * L,
    physDef: v("physArmor") + 1.0 * a.vit + 0.25 * a.str + 0.15 * L,
    mantraDef: v("mantraWard") + 1.0 * a.nei + 0.15 * L,
    accuracy: 1.0 * a.dex + 0.25 * a.lck + 1.0 * L + v("accuracy"),                                  // 4.1
    evasion: 0.8 * a.agi + 0.25 * a.lck + 0.2 * L + v("evasion"),                                    // 4.2
    maxHp: 100 + 18 * a.vit + 6 * a.end + 2 * L + v("hp"),                                           // 2.1
    maxQi: 100 + 12 * a.end + 4 * a.dex + L + v("qi"),                                               // 2.2
    hpRegen: (0.5 + 0.02 * a.vit + 0.01 * a.end) * regenMult + v("hpRegen"),                         // 2.3 (per second)
    qiRegen: (1.0 + 0.02 * a.end + 0.01 * a.dex) * regenMult + v("qiRegen"),
    ctr: Math.min(50, a.dex * 0.01 + v("ctr")), sdr: Math.min(40, a.agi * 0.01 + v("sdr")), cdr: Math.min(40, a.end * 0.01 + v("cdr")),   // 3.1 (gear added BEFORE the cap)
    moveSpeedPct: a.agi * 0.02 + v("moveSpeed"),
    qiEff: clamp(v("qiEff"), 0, 50), piercing: clamp(v("piercing"), 0, 60),                           // 2.4 / 3.2
    potential, damagePotential: dPot, defensePotential: fPot,                                         // 3.4
    damagePotMult: potential / 100 * dPot / 100, defensePotMult: potential / 100 * fPot / 100,
    critDamage: critDamageOf(v("critDamage")),
    healingPower: 100 + 0.05 * a.vit + 0.05 * a.end + v("healingPower"),                             // 7.1
    statusAcc: 0.5 * L + 0.35 * a.dex + 0.65 * a.lck + v("statusAcc"),                              // 8.2
    statusRes: 0.5 * L + 0.65 * a.end + 0.35 * a.lck + v("statusRes"),
    lifesteal: clamp(v("lifesteal"), 0, 15),                                                         // 7.2
  };
}
/** Final Channel ATK = (Derived + Flat) x (1 + Net Modifier / 100) */
export const finalAtk = (derived, flat = 0, netPct = 0) => (derived + flat) * (1 + netPct / 100);

// ---------------------------------------------------------------- timing and cost (2.4, 3.1)
export const finalCast = (base, ctr) => (base > 0 ? Math.max(0.10, base * (1 - ctr / 100)) : 0);
export const finalDelay = (base, sdr) => (base > 0 ? Math.max(0.10, base * (1 - sdr / 100)) : 0);
export const finalCooldown = (base, cdr) => (base > 0 ? Math.max(0.50, base * (1 - cdr / 100)) : 0);
export const finalQiCost = (base, qiEff) => (base > 0 ? Math.max(1, Math.ceil(base * (1 - Math.min(50, qiEff) / 100) - 1e-9)) : 0);

// ---------------------------------------------------------------- accuracy / defence (4.3, 6.2, 6.3)
export const hitChance = (acc, eva) => clamp(95 + 50 * ((acc - eva) / (acc + eva + 1000)), 70, 100);
export const modifiedDefense = (base, flat = 0, netPct = 0, potMult = 1) => (base + flat) * (1 + Math.max(-100, netPct) / 100) * potMult;
export const trueDefense = (modDef, piercing = 0, shred = 0) => Math.max(0, modDef * (1 - clamp(piercing, 0, 60) / 100) - shred);
export const mitigation = (trueDef) => Math.max(0.25, 1000 / (1000 + trueDef));

/** One hit, in the order of 6.7.  Returns { hit, crit, normal, deadly, total, mult } (normal / deadly are separate floored packets; shields come after, see applyShields)
 *  atk: { accuracy, channelAtk:{physical,mantra}, outgoing:{global,physical,mantra} (pp), damagePotMult, critEff, critDamage, piercing, power:{pathId:pp} }
 *  hit: { channel:"physical"|"mantra"|"true", coef (this hit's coefficient = total x weight), flat, src:"physical"|"mantra"|"none" (true damage), path, canCrit, canDeadly, guaranteed, noVariance }
 *  tgt: { maxHp, evasion, def:{physical,mantra}, flatDef, defMod, defPotMult, shred, takenMod (pp), path, res:{pathId:pp}, rank, deadlyImmune } */
export function resolveHit(atk, hit, tgt, rnd = Math.random) {
  if (!hit.guaranteed && rnd() * 100 >= hitChance(atk.accuracy ?? 1e9, tgt.evasion ?? 0)) return { hit: false, crit: false, normal: 0, deadly: 0, total: 0 };   // 2. hit check
  const ch = hit.channel, srcAtk = ch === "true" ? (hit.src === "none" ? 0 : atk.channelAtk[hit.src || "physical"]) : atk.channelAtk[ch];                       // 3-4.
  const out = atk.outgoing || {}, outMult = 1 + ((out.global || 0) + (ch === "true" ? 0 : out[ch] || 0)) / 100;                                                   // 5.
  let d = (srcAtk * (hit.coef ?? 1) + (hit.flat || 0)) * outMult * (atk.damagePotMult ?? 1);                                                                       // 6.
  const pm = pathMultiplier(hit.path, tgt.path, atk.power?.[hit.path], tgt.res?.[hit.path]); d *= pm;                                                              // 7.
  let crit = false; if (hit.canCrit !== false) { crit = rnd() * 100 < critChance(atk.critEff || 0); if (crit) d *= critMultiplier(atk.critEff || 0, atk.critDamage ?? 100); }   // 8.
  if (ch !== "true") { const base = tgt.def[ch] || 0, td = trueDefense(modifiedDefense(base, tgt.flatDef, tgt.defMod, tgt.defPotMult), atk.piercing, tgt.shred); d *= mitigation(td); }   // 9.
  d *= Math.max(0.10, 1 + (tgt.takenMod || 0) / 100);                                                                                                              // 10.
  if (!hit.noVariance) d *= 0.95 + rnd() * 0.10;                                                                                                                   // 11.
  let deadly = 0; if (crit && hit.canDeadly && !tgt.deadlyImmune && rnd() * 100 < DEADLY_CHANCE) deadly = deadlyRoll(tgt.maxHp, tgt.rank, rnd);                   // 12.
  let normal = Math.floor(d); if (d > 0 && normal < 1) normal = 1;                                                                                                // 13.
  return { hit: true, crit, normal, deadly, total: normal + deadly, mult: { path: pm, mitigated: ch !== "true" } };
}
/** shields absorb in order of earliest expiry (14); returns the HP loss and the remaining shields */
export function applyShields(shields, dmg) { const list = [...shields].sort((a, b) => a.until - b.until).map((s) => ({ ...s })); let left = dmg; for (const s of list) { const t = Math.min(s.value, left); s.value -= t; left -= t; if (left <= 0) break; } return { hpLoss: left, shields: list.filter((s) => s.value > 0) }; }
export const shieldCap = (maxHp) => 0.5 * maxHp;
/** same shield effect re-applied: refresh the duration, keep the LARGER value (never add) */
export const reapplyShield = (old, fresh, maxHp) => ({ ...fresh, value: Math.min(shieldCap(maxHp), Math.max(old?.value || 0, fresh.value)) });

// ---------------------------------------------------------------- healing, lifesteal, recovery (7)
export const healingReceived = (bonus = 0, reduction = 0) => Math.max(25, 100 + bonus - reduction);
export const finalHealing = ({ base = 0, srcAtk = 0, coef = 0, healingPower = 100, received = 100 }) => (base + srcAtk * coef) * (healingPower / 100) * (received / 100);
export const lifestealHeal = (actualHpDamage, ratePct) => actualHpDamage * Math.min(15, Math.max(0, ratePct)) / 100;
/** hit-recovery of one skill action is capped at 5% of max HP / Qi */
export const capEventRecovery = (total, max) => Math.min(total, 0.05 * max);

// ---------------------------------------------------------------- status effects (8)
export const statusChance = (base, acc, res) => clamp(base + 0.02 * (acc - res), 5, 95);
export const statusDurationMult = (res) => clamp(1 - res / 5000, 0.5, 1);
export const CC_DR = [1, 0.6, 0.3, 0], CC_WINDOW = 12;
/** crowd-control diminishing returns on one target: state = { n, until }.  Returns the duration multiplier (0 = immune) and updates the state.  The window resets 12 s after the last control ENDS. */
export function ccApply(state, now, duration) {
  if (now >= (state.until ?? 0)) state.n = 0; const m = CC_DR[Math.min(state.n || 0, 3)]; if (m > 0) { state.n = (state.n || 0) + 1; state.until = now + duration * m + CC_WINDOW; } return m;
}
/** Damage-over-time defaults (8.6): same-ID stacking up to 5 when Stackable */
export const DOT_MAX_STACKS = 5;
