import { cultivationMods, cult, realmOf } from "./realms.js";
import { PATHS } from "./meridian.js";
import { SKILL } from "./skills.js";
import * as C from "./combat14.js";
// Character development (architecture v6 + Combat System v1.4): Level -> Stat Points -> Meridian Web -> Final Stats -> combat values (data/combat14.js).
//   * 17 allocatable stats, all starting at 9: seven Primary Attributes (STR NEI AGI DEX VIT END LCK) + ten modifiers (cast / skill-delay / cooldown reduction, critical rate / damage, piercing,
//     damage / defense potential, Qi efficiency, regen potential).  Max HP / Max Qi and the other resource values are DERIVED from the attributes by the v1.4 formulas (combat14.derive).
//   * Stat Points: +3 per level (1,995 at Lv 666) + independent extra allowances (Class 216, Specialist Weapons 216, Guanghuan Realm 210 = 642). A node costs 6.
//   * Meridian Web: six named paths x 133 nodes, one shared network. A node can be activated only when it touches an active node (the Origin is always active);
//     only ACTIVE nodes add their stat. The Node System (cultivation) is NOT a point source; it is the realm / breakthrough interface.
//   * Attributes enter the v1.4 formulas with their TOTAL value (start 9 + points; the spec does not state a start value - Q-44).  A modifier stat converts its points above 9 into the spec's
//     bonus through PER (provisional per-point values - the spec defines the caps, not how a Web point maps onto them).
// Pure data + maths: no DOM, no engine imports.
export const LEVEL_CAP = 666, POINTS_PER_LEVEL = 3, NODE_COST = 6;
export const levelPoints = (lv) => POINTS_PER_LEVEL * Math.max(0, Math.min(LEVEL_CAP, lv) - 1);          // 1995 at the cap
export const TOTAL_LEVEL_POINTS = levelPoints(LEVEL_CAP);
export const EXTRA_BUDGET = { class: 216, weapon: 216, realm: 210 };                                      // provisional allowances from the document (642 combined)
export const REALM_POINTS = [24, 24, 24, 23, 23, 23, 23, 23, 23];                                         // 210, awarded on entering each Guanghuan Realm

// ---------------------------------------------------------------- the 17 allocatable stats (v1.4)
export const ATTRS = ["str", "nei", "agi", "dex", "vit", "end", "lck"];
export const MODS = ["ctr", "sdr", "cdr", "crt", "cdm", "pie", "dpo", "fpo", "qef", "rgp"];
export const STAT_IDS = [...ATTRS, ...MODS];
/** percentage points of the v1.4 bonus per Web point above 9 (PROVISIONAL, Q-44).  Caps are the spec's: CTR 50, SDR 40, CDR 40, Critical Damage 200% total (+100), Piercing 60, Potential 50-150 (+50), Qi Efficiency 50, Regen Potential 200 */
export const PER = { ctr: 0.45, sdr: 0.5, cdr: 0.4, crt: 0.2, cdm: 1.2, pie: 0.4, dpo: 0.5, fpo: 0.5, qef: 0.5, rgp: 1.0 };
export const STAT = {
  str: ["Strength", "", "Physical ATK +1.20 · Physical DEF +0.25"], nei: ["Nei (Internal Force)", "", "Mantra ATK +1.20 · Mantra DEF +1.00"],
  agi: ["Agility", "", "Evasion +0.80 · Skill delay −0.01% · Move speed +0.02%"], dex: ["Dexterity", "", "Accuracy +1.00 · Physical ATK +0.35 · Cast time −0.01% · Crit rate +0.005%"],
  vit: ["Vitality", "", "Max HP +18 · Physical DEF +1.00 · HP regen +0.02/s · Healing +0.05%"], end: ["Endurance", "", "Max Qi +12 · Max HP +6 · Qi regen +0.02/s · Cooldown −0.01% · Healing +0.05%"],
  lck: ["Luck", "", "Crit rate +0.025% · Accuracy / Evasion +0.25 · Status accuracy +0.65 · Status resistance +0.35"],
  ctr: ["Cast Time Reduction", "", "Cast time −0.45% per point (max 50%). Never touches cooldowns"], sdr: ["Skill Delay Reduction", "", "Recovery after a skill or swing −0.5% per point (max 40%): faster chaining"],
  cdr: ["Cooldown Reduction", "", "Skill cooldowns −0.4% per point (max 40%)"], crt: ["Critical Rate", "", "Crit rate +0.2% per point (Capacity 100 + 0.03·Lv²; the excess becomes attributes)"],
  cdm: ["Critical Damage", "", "Crit damage +1.2% per point (max 200% = ×3.0)"], pie: ["Piercing", "", "Ignores 0.4% of the target's DEF per point (max 60%)"],
  dpo: ["Damage Potential", "", "Damage Potential +0.5% per point (50–150%)"], fpo: ["Defense Potential", "", "Defense Potential +0.5% per point (50–150%)"],
  qef: ["Qi Efficiency", "", "Qi cost −0.5% per point (max 50%)"], rgp: ["Regen Potential", "", "HP and Qi regeneration +1% per point (max +200%)"],
  // non-combat / legacy keys used by other sources
  expPct: ["EXP gain", "%"], dropPct: ["Loot & book luck", "%"],
  atk: ["ATK", "%"], maxHp: ["Max HP", "%"], def: ["DEF", "%"], qi: ["Qi cap", "%"],
};
const PCT_KEYS = new Set(["atk", "maxHp", "def", "qi"]);

// ---------------------------------------------------------------- Meridian Web (generated, deterministic): six wedges of 133 nodes around the Origin
export const BRANCHES = PATHS, PATH = Object.fromEntries(PATHS.map((p) => [p.id, p]));
export const PATH_NODES = 133;
export const MAG = { core: 1.0, support: 1.6, low: 2.2, weak: 3.0 };   // Base Stat points per node (rarer nodes are worth more); the last node of every Core run is a "Seal" worth double
const S = 46, R0 = 84, DR = 40, WEDGE = 0.9;
function build() {
  const nodes = [{ id: "origin", x: 0, y: 0, path: null, branch: null, ring: 0, name: "Origin · Dantian", fx: { flat: {}, pct: {} }, links: [], free: true }], by = { origin: nodes[0] }, rows = {};
  const link = (a, b) => { if (!a || !b || a === b) return; a.links.includes(b.id) || a.links.push(b.id); b.links.includes(a.id) || b.links.push(a.id); };
  PATHS.forEach((P, pi) => {
    const th = (-90 + 60 * pi) * Math.PI / 180, seq = []; for (const [st, cnt, tier] of P.runs) for (let i = 0; i < cnt; i++) seq.push({ st, tier, i, last: i === cnt - 1, cnt });
    const rr = []; let rem = PATH_NODES, k = 1; while (rem > 0) { const R = R0 + (k - 1) * DR, full = Math.max(2, Math.floor(WEDGE * R / S) + 1), c = Math.min(full, rem); rr.push({ R, c }); rem -= c; k++; }
    let n = 0; rows[P.id] = [];
    rr.forEach(({ R, c }, ri) => { const row = [], W = Math.min(WEDGE, (c - 1) * S / R);
      for (let j = 0; j < c; j++) { const a = th + (c === 1 ? 0 : (j / (c - 1) - 0.5) * W), q = seq[n++], seal = q.tier === "core" && q.last, v = MAG[q.tier] * (seal ? 2 : 1), id = `${P.id}-${n}`;
        const nd = { id, n, path: P.id, branch: P.id, pi, ring: ri + 1, x: Math.round(Math.cos(a) * R), y: Math.round(Math.sin(a) * R), stat: q.st, tier: q.tier, key: seal, name: seal ? `${STAT[q.st][0]} Seal` : `${STAT[q.st][0]} ${String(q.i + 1).padStart(2, "0")}`, fx: { flat: { [q.st]: v }, pct: {} }, links: [], j, c };
        nodes.push(nd); by[id] = nd; row.push(nd); if (j) link(row[j - 1], nd); }
      if (ri === 0) row.forEach((nd) => link(nd, by.origin)); else { const prev = rows[P.id][ri - 1]; row.forEach((nd, j) => { const f = nd.c === 1 ? 0.5 : j / (nd.c - 1), pos = f * (prev.length - 1); link(nd, prev[Math.floor(pos)]); link(nd, prev[Math.ceil(pos)]); }); }
      rows[P.id].push(row); });
  });
  PATHS.forEach((P, pi) => { const Q = PATHS[(pi + 1) % 6]; for (const row of rows[P.id].slice(2)) { const a = row[row.length - 1]; let best = null, bd = S * 1.5; for (const r2 of rows[Q.id].slice(2)) { const b = r2[0], d = Math.hypot(a.x - b.x, a.y - b.y); if (d < bd) { bd = d; best = b; } } if (best) link(a, best); } });   // seam links: one web, not six trees
  return { nodes, by };
}
const WEB = build();
export const NODES = WEB.nodes, NODE = WEB.by;
export const branchOf = (id) => PATH[id] || null;
export const WEB_RADIUS = Math.max(...NODES.map((n) => Math.hypot(n.x, n.y)));

/** readable text of what a node gives */
export function describeFx(fx) {
  const out = []; for (const [k, v] of Object.entries(fx.flat || {})) if (v) out.push(`+${Math.round(v * 100) / 100}${STAT[k]?.[1] === "%" ? "%" : STAT[k]?.[1] === "%/s" ? "%/s" : ""} ${STAT[k]?.[0] || k}`);
  for (const [k, v] of Object.entries(fx.pct || {})) if (v) out.push(`${v > 0 ? "+" : ""}${Math.round(v * 100) / 100}% ${STAT[k]?.[0] || k}`); return out;
}

// ---------------------------------------------------------------- saved state (inside flags.hero)
export function heroRec(eco) { const f = eco.state.flags; const h = (f.hero ||= { lv: 1, exp: 0, hp: null, kills: 0, species: null }); h.nodes ||= []; if (h.nodes.some((id) => !NODE[id])) h.nodes = h.nodes.filter((id) => NODE[id]); h.bonusPts ||= 0; h.spentRespec ||= 0; return h; }
/** extra Stat Point allowances (provisional budget 216 + 216 + 210): Class mastery (3 per Class Skill Tree skill, 15 per Ultimate), Specialist Weapons (hook: hero.weaponPts), Guanghuan Realm (on entering a realm) */
export function extraPoints(eco) {
  const h = heroRec(eco), owned = eco.state.flags?.skills?.owned || {}; let cp = 0; for (const id of Object.keys(owned)) { const s = SKILL[id]; if (s && s.cls !== "basic") cp += s.ult ? 15 : 3; }
  const n = realmOf(h.lv).n, awake = h.lv > 1; let rp = 0; for (let i = 0; i < n; i++) if (i || awake) rp += REALM_POINTS[i];   // Guanghuan Initiate (and its points) opens with Slot 1 at Lv 2
  return { class: Math.min(EXTRA_BUDGET.class, cp), weapon: Math.min(EXTRA_BUDGET.weapon, h.weaponPts || 0), realm: Math.min(EXTRA_BUDGET.realm, rp) };
}
/** { total, spent, free, nodes, src } stat points */
export function pointsOf(eco) { const h = heroRec(eco), x = extraPoints(eco), lvl = levelPoints(h.lv), total = lvl + x.class + x.weapon + x.realm + (h.bonusPts || 0), spent = h.nodes.length * NODE_COST; return { total, spent, free: Math.max(0, total - spent), nodes: h.nodes.length, src: { level: lvl, ...x } }; }
export const isActive = (eco, id) => id === "origin" || heroRec(eco).nodes.includes(id);
/** a node can be activated when it is next to an active one and there are enough free points */
export function canActivate(eco, id) {
  const n = NODE[id]; if (!n || id === "origin") return { ok: false, reason: "invalid" }; if (isActive(eco, id)) return { ok: false, reason: "active" };
  if (!n.links.some((l) => isActive(eco, l))) return { ok: false, reason: "locked" };
  if (pointsOf(eco).free < NODE_COST) return { ok: false, reason: "points" }; return { ok: true };
}
export function activate(eco, id) { const c = canActivate(eco, id); if (!c.ok) return c; heroRec(eco).nodes.push(id); eco.changed?.(); return { ok: true }; }
/** a node can be refunded when it is a "leaf": nothing active depends on it for its connection to the Origin */
export function canRefund(eco, id) {
  if (id === "origin" || !isActive(eco, id)) return false; const act = new Set(["origin", ...heroRec(eco).nodes]); act.delete(id);
  const seen = new Set(["origin"]), q = ["origin"]; while (q.length) { const n = NODE[q.pop()]; for (const l of n.links) if (act.has(l) && !seen.has(l)) { seen.add(l); q.push(l); } } return seen.size === act.size;
}
export const respecCost = (eco) => Math.round(heroRec(eco).nodes.length * 0.6 * 100) / 100;   // xc, so wandering back and forth is possible but not free
export function refund(eco, id, free = false) {
  if (!canRefund(eco, id)) return { ok: false, reason: "needed" }; const cost = free ? 0 : 0.6; if (!free && eco.wallet() + 1e-9 < cost) return { ok: false, reason: "no_funds" };
  if (cost) eco.state.wallet_xc = Math.round((eco.state.wallet_xc - cost) * 100) / 100; const h = heroRec(eco); h.nodes = h.nodes.filter((x) => x !== id); eco.changed?.(); return { ok: true, cost };
}
export function resetNodes(eco) {
  const h = heroRec(eco), cost = respecCost(eco); if (!h.nodes.length) return { ok: false, reason: "empty" }; if (eco.wallet() + 1e-9 < cost) return { ok: false, reason: "no_funds", cost };
  eco.state.wallet_xc = Math.round((eco.state.wallet_xc - cost) * 100) / 100; h.nodes = []; eco.changed?.(); return { ok: true, cost };
}

// ---------------------------------------------------------------- stat sources
/** every source returns { flat: {stat: n}, pct: {stat: %} }.  Nodes and cultivation (Guanghuan Realm / Origin / Rings) are live; the rest are hooks for the coming systems. */
export const SOURCES = {
  nodes(eco) {
    const o = { flat: {}, pct: {} }; for (const id of heroRec(eco).nodes) { const n = NODE[id]; if (!n) continue; for (const [k, v] of Object.entries(n.fx.flat || {})) o.flat[k] = (o.flat[k] || 0) + v; for (const [k, v] of Object.entries(n.fx.pct || {})) o.pct[k] = (o.pct[k] || 0) + v; } return o;
  },
  equipment: (eco) => eco.state.flags?.hero?.equipment || { flat: {}, pct: {} },       // weapons / armour / accessories (not implemented yet)
  class: (eco) => eco.state.flags?.hero?.classMods || { flat: {}, pct: {} },            // direct class bonuses (the class Stat Point allowance is counted in pointsOf)
  specialist: (eco) => eco.state.flags?.hero?.weaponMods || { flat: {}, pct: {} },      // Specialist Weapon bonuses
  realm: (eco) => cultivationMods(eco),                                                 // Guanghuan Realm stages / breakthroughs, Origin, Guanghuan, hunger
  pets: (eco) => eco.state.flags?.hero?.petMods || { flat: {}, pct: {} },
};
export const BASE_STAT = 9;   // every stat starts at 9 (Strength 9 + a +3 node = 12)
export const BASE = { speed: 0.95 };   // basic swing interval in seconds, before Skill Delay Reduction
/** direct (non-Web) bonus keys a source may put in `flat`, all named `d_<key>` and fed straight into combat14.derive(): physWeapon mantraFocus physArmor mantraWard hp qi hpRegen qiRegen accuracy evasion
 *  ctr sdr cdr qiEff piercing potential damagePotential defensePotential regenPotential critRate critDamage healingPower statusAcc statusRes lifesteal moveSpeed (+ globalDamage physDamage mantraDamage
 *  flatAtk flatDef flatShred takenMod).  `pp_<path>` / `pr_<path>` = Path Power / Path Resistance (capped at 50).  `atk` / `def` in `pct` = Net Channel ATK / Net DEF modifier. */
/** combine everything -> final stats, then the v1.4 combat values.  buffs = { atk, def } temporary multipliers from skills (optional, 0.5 = +50%) */
export function statsOf(eco, buffs = {}) {
  const flat = {}, pct = {}; for (const f of Object.values(SOURCES)) { const s = f(eco); for (const [k, v] of Object.entries(s.flat || {})) flat[k] = (flat[k] || 0) + v; for (const [k, v] of Object.entries(s.pct || {})) pct[k] = (pct[k] || 0) + v; }
  const L = heroRec(eco).lv, f = (k) => flat[k] || 0, p = (k) => 1 + (pct[k] || 0) / 100;
  const pre = {}; for (const a of ATTRS) pre[a] = Math.max(0, (BASE_STAT + f(a)) * p(a));                                   // Pre-Overflow Primary Attributes (permanent growth + equipment + buffs)
  const X = {}; for (const m of MODS) X[m] = Math.max(0, (BASE_STAT + f(m)) * p(m) - BASE_STAT);                              // modifier points above 9
  const g = {}; for (const [k, v] of Object.entries(flat)) if (k.startsWith("d_")) g[k.slice(2)] = v;                        // direct bonuses
  const add = (k, v) => { g[k] = (g[k] || 0) + v; };
  add("ctr", X.ctr * PER.ctr); add("sdr", X.sdr * PER.sdr); add("cdr", X.cdr * PER.cdr); add("critRate", X.crt * PER.crt); add("critDamage", X.cdm * PER.cdm); add("piercing", X.pie * PER.pie);
  add("damagePotential", X.dpo * PER.dpo); add("defensePotential", X.fpo * PER.fpo); add("qiEff", X.qef * PER.qef); add("regenPotential", X.rgp * PER.rgp);
  const cs = C.critState(L, pre, g.critRate || 0), A = {}; for (const a of ATTRS) A[a] = pre[a] + cs.perAttr;                  // Critical Overflow Allocation: equal share on all seven, live (never stored)
  const d = C.derive(A, L, g), netAtk = (pct.atk || 0) + (buffs.atk || 0) * 100, netDef = (pct.def || 0) + (buffs.def || 0) * 100;
  const physAtk = C.finalAtk(d.physAtk, g.flatAtk, netAtk), mantraAtk = C.finalAtk(d.mantraAtk, g.flatAtk, netAtk);
  const maxHp = Math.round(d.maxHp * p("maxHp")), qiCap = Math.round(d.maxQi * p("qi"));   // p("maxHp") / p("qi"): % of the cap from cultivation (an extension of the spec's flat-only formula - Q-44)
  const power = {}, res = {}; for (const id of C.PATH_IDS) { power[id] = C.clamp(f("pp_" + id), 0, C.PATH_CAP); res[id] = C.clamp(f("pr_" + id), 0, C.PATH_CAP); }
  const out = { global: g.globalDamage || 0, physical: g.physDamage || 0, mantra: g.mantraDamage || 0 };
  const path = eco.state.flags?.hero?.defPath || null;                                                                      // Defense Path ID: comes with the equipment Path configuration (not built yet)
  const st = {
    L, attrs: A, pre, crit: cs, critRate: cs.effective, critChance: C.critChance(cs.effective), critChain: C.critChain(cs.effective), critDamage: d.critDamage, critMult: C.critMultiplier(cs.effective, d.critDamage),
    physAtk, mantraAtk, physDef: d.physDef, mantraDef: d.mantraDef, accuracy: d.accuracy, evasion: d.evasion, maxHp, qiCap, hpRegen: d.hpRegen, qiRegen: d.qiRegen,
    ctr: d.ctr, sdr: d.sdr, cdr: d.cdr, qiEff: d.qiEff, piercing: d.piercing, potential: d.potential, damagePotential: d.damagePotential, defensePotential: d.defensePotential, damagePotMult: d.damagePotMult, defensePotMult: d.defensePotMult,
    healingPower: d.healingPower, statusAcc: d.statusAcc, statusRes: d.statusRes, lifesteal: d.lifesteal, moveSpeedPct: d.moveSpeedPct, outgoing: out, pathPower: power, pathRes: res, defPath: path, netAtk, netDef,
    speed: C.finalDelay(BASE.speed, d.sdr), expPct: f("expPct"), dropPct: f("dropPct"),
  };
  st.atk = physAtk; st.def = d.physDef * (1 + Math.max(-100, netDef) / 100) * d.defensePotMult;                           // headline ATK / DEF (Physical channel) for HUD, bench and Power
  st.atkProfile = { accuracy: d.accuracy, channelAtk: { physical: physAtk, mantra: mantraAtk }, outgoing: out, damagePotMult: d.damagePotMult, critEff: cs.effective, critDamage: d.critDamage, piercing: d.piercing, power };
  st.defProfile = { maxHp, evasion: d.evasion, def: { physical: d.physDef, mantra: d.mantraDef }, flatDef: g.flatDef || 0, defMod: netDef, defPotMult: d.defensePotMult, shred: g.flatShred || 0, takenMod: g.takenMod || 0, path, res, rank: "mob" };
  return st;
}
export const powerOf = (st) => Math.round(Math.max(st.physAtk, st.mantraAtk) * 12 + st.maxHp * 0.35 + (st.physDef + st.mantraDef) * 5 + st.critChance * 4 + (st.critMult - 1) * 40 + (st.damagePotMult - 1) * 200);
