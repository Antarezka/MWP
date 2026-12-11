// Portrait in-game HUD built on the owner's HUD art (master zip 24/11 16:30–16:49, revision zip 24/11 17:35–21:37 — the revision replaces the same parts of the master; public/game-art/hud/*.webp + layout.json, wired through --i-* CSS vars set by index.js).
// Layout box 941x1671 (1u = --u = UI width / 941; positions = the owner's art positions). name plate (portrait disc, flexible name, Day, HP/Qi/Sat, clock, AWAKEN/realm tag) · level badge (grows for 3 digits) · minimap ring + zone / coordinate plates (owner layer priority 25/11: portrait + map canvases sit UNDER their art, live text sits on the blank plates)
// · quest panel (Quest / Stats / Log art states, fold) · mob plates · AUTO tag · skill cluster (4 skill discs + ATK disc + tap fx) · Dash fwd/back · Pressure · Skills / Nodes diamonds · navigation · thin EXP bar.
// Baked text stays visible only while the live value equals the sample; otherwise a patch covers it and live text is drawn at the sample position. Styles: hud.css
import { minuteOfDay, dayIndex } from "./data/clock.js";
import { getHero, expToNext, MAX_LEVEL, speciesById } from "./data/mobs.js";
import { statsOf, pointsOf, powerOf, NODE_COST } from "./data/progression.js";
import { SKILLS, SKILL, skillRec, canUnlock, setAuto, SLOT_COUNT } from "./data/skills.js";
import { uiIcon, skillIcon } from "./art/icons.js";
import { zoneById, AREA_NAMES } from "./data/areas.js";
import { gateOf, gateReady, cult, SAT, title as realmTitle } from "./data/realms.js";
import { KINDS, autoRec, slotInfo } from "./auto.js";

const fmt = (n) => (Math.round(n * 100) / 100).toString();
const fmtPow = (n) => (n >= 999950 ? (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : n >= 1e4 ? (n / 1e3).toFixed(1).replace(/\.0$/, "") + "k" : String(n));   // Battle Power in the small plate slot: 12.3k above 9,999
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export function buildHud({ h, hud, eco, audio, api, getEngine }) {
  const log = []; let tab = "quest", open = true, avatarKey = "";
  const mk = (tag, cls, ...kids) => h(tag, { class: cls }, ...kids);
  // ---- name plate: portrait in the disc, flexible name, Day, HP / Qi / Satiety (dark cover over the empty part + patch for the baked "100 %"), clock chip, AWAKEN / realm tag
  // Day panel (top-right corner, brown): "Day" at the left, six odometer cells with thin dividers, a divider, then the cycle counter x that fills when the six digits are full (Day 1,000,000 shows 000000 | 1)
  const dayDig = Array.from({ length: 6 }, () => h("i", { class: "hd-dc" })), dayX = mk("span", "hd-dx", ""); let dayLast = -1;
  const av = h("canvas", { class: "hd-av", width: 128, height: 128 }), nm = mk("b", "hd-nm", eco.state.profile.name), dayT = mk("div", "hd-day", mk("span", "hd-dl", "Day"), mk("span", "hd-dg", ...dayDig), mk("b", "hd-dv", ""), dayX), pwT = mk("span", "hd-pw", ""), clkT = mk("span", "hd-clk", ""), tagT = mk("span", "hd-tag", "");
  const bar = (cls) => { const t = mk("em", ""); return { t, el: mk("div", "hd-bar full " + cls, mk("i", "hd-cov"), mk("i", "hd-pp"), t) }; };
  const hpB = bar("hp"), qiB = bar("qi"), satB = bar("sat");
  const hero = mk("div", "hd-hero hd-keep", mk("div", "hd-avw", av), mk("i", "hd-nart"), nm, pwT, hpB.el, qiB.el, satB.el, clkT, tagT);
  hero.addEventListener("click", () => { audio.tap(); api.openCharacter(); });
  const lvB = mk("b", "hd-lvb", "1"), lvD = mk("div", "hd-lvd hd-keep", lvB);
  // text must always fit: shrink the font step by step down to a floor, then ellipsis (full text stays in the title). Re-fits when the HUD box resizes.
  const shrink = (el, min = 8, step = 0.5) => { el.title = el.textContent; el.style.fontSize = ""; let px = parseFloat(getComputedStyle(el).fontSize) || 12, g = 0; while (el.scrollWidth > el.clientWidth && px > min && g++ < 40) { px -= step; el.style.fontSize = px + "px"; } };
  const setDay = (d) => { if (d === dayLast) return; dayLast = d; const x = Math.floor(d / 1e6), t = String(d % 1e6).padStart(6, "0"), lead = t.search(/[1-9]/); dayDig.forEach((c, i) => { c.textContent = t[i]; c.classList.toggle("z", lead < 0 || i < lead); }); dayX.textContent = x > 0 ? String(x) : ""; dayX.classList.toggle("on", x > 0); dayT.title = `Day ${d.toLocaleString("en")}` + (x ? ` · cycle ${x}` : ""); dayT.setAttribute("aria-label", dayT.title); };
  const fits = [];
  const mkFit = (el, min = 8, step = 0.6) => { let last = null; const run = (txt) => { last = txt; el.textContent = txt; el.title = txt; el.style.fontSize = ""; let px = parseFloat(getComputedStyle(el).fontSize) || 12, g = 0; while (el.scrollWidth > el.clientWidth && px > min && g++ < 40) { px -= step; el.style.fontSize = px + "px"; } }; const f = (txt) => { if (txt !== last) run(txt); }; f.refit = () => { if (last != null) run(last); }; fits.push(f); return f; };
  const fitName = mkFit(nm, 8, 0.75), fitPw = mkFit(pwT, 6.5, 0.4), fitTag = mkFit(tagT, 6, 0.4);
  // ---- bottom edge: thin EXP bar
  const xpI = h("i"), exp = mk("div", "hd-exp hd-keep", mk("s", "", xpI, mk("u", ""))), xpT = { set textContent(v) { exp.setAttribute("aria-label", "EXP " + v); exp.title = v; } };
  // ---- minimap: live map under the ring, HOME plate + coordinate plate patched
  const mm = h("canvas", { class: "hd-mm", width: 168, height: 168 }), zName = mk("b", "", ""), zLv = mk("small", "", "");
  const zPlate = mk("div", "hd-zone", zName), zXY = mk("div", "hd-xyp", zLv);
  const mini = mk("div", "hd-mini hd-keep", mk("div", "hd-mmf", mm), mk("i", "hd-mart"), zPlate, zXY, dayT); mini.addEventListener("click", () => { audio.tap(); api.openMap(); });
  const fitZone = mkFit(zName, 7, 0.6), fitXY = mkFit(zLv, 7, 0.4); { const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => fits.forEach((f) => f.refit())) : null; ro?.observe(hud); }
  // ---- quest panel: three art states cross-fade; body paper patch + live rows (scroll, snap); chevron folds the panel; claim badge on the Quest tab
  const TABS = [["quest", "Quest"], ["hero", "Stats"], ["log", "Log"]];
  const bodyEl = mk("div", "hd-qbody"), fold = h("button", { type: "button", class: "hd-fold hd-press", "aria-label": "Fold / unfold the tracker", onclick: () => { audio.tap(); open = !open; renderTabs(); } });
  const badge = h("button", { type: "button", class: "hd-qbadge", "aria-label": "Quests", title: "Quests", onclick: () => { audio.tap(); api.openQuests(); } }, "!");
  const tabBtns = mk("div", "hd-tabs", ...TABS.map(([id, label]) => h("button", { type: "button", class: "hd-tab", "aria-label": label, onclick: () => { audio.tap(); if (tab === id && open) return; tab = id; open = true; renderTabs(true); } })));
  const quest = mk("div", "hd-quest hd-keep", mk("i", "hd-qa q0"), mk("i", "hd-qa q1"), mk("i", "hd-qa q2"), mk("i", "hd-qpatch"), tabBtns, badge, fold, mk("div", "hd-qpan", bodyEl));
  let bodyKey = null;   // signature of what the quest/hero/log panel currently shows: the panel is rebuilt only when it changed (it used to be rebuilt + re-measured every 4th frame = DOM churn + forced layout)
  function renderTabs(swap) {
    quest.classList.toggle("folded", !open); quest.dataset.tab = String(TABS.findIndex(([id]) => id === tab)); bodyKey = null; renderBody();
    if (swap) { bodyEl.scrollTop = 0; bodyEl.classList.remove("sw"); void bodyEl.offsetWidth; bodyEl.classList.add("sw"); }
  }
  function renderBody() {
    if (!open) { bodyEl.replaceChildren(); bodyKey = null; return; }
    const top = bodyEl.scrollTop;
    if (tab === "quest") {
      const list = eco.questList().filter((q) => !q.claimed).slice(0, 12), key = "q" + list.map((q) => `${q.title}~${q.done ? 1 : 0}~${q.tutorial ? 1 : 0}~${Math.min(q.progress, q.target)}~${q.target}`).join("|"); if (key === bodyKey) return; bodyKey = key;
      bodyEl.replaceChildren(...(list.length ? list.map((q) => h("div", { class: "hd-q" + (q.done ? " done" : "") + (q.tutorial ? " tut" : ""), onclick: () => { audio.tap(); api.openQuests(); } }, mk("span", "hd-qt", q.title), mk("em", "", q.done ? "READY" : `${fmt(Math.min(q.progress, q.target))}/${q.target}`))) : [mk("p", "hd-none", "All quests claimed.")]));
      for (const t of bodyEl.querySelectorAll(".hd-qt")) shrink(t, 8);
    } else if (tab === "hero") {
      const hr = getHero(eco), st = statsOf(eco), pt = pointsOf(eco), g = getEngine()?.grind;
      const rows = [["Realm", realmTitle(hr.lv)], ["Power", powerOf(st)], ["Wallet", fmt(eco.wallet()) + " xc"], ["Satiety", Math.round(cult(eco).sat) + "%"], ["Stat points", `${pt.free} free`], ["ATK / DEF", `${Math.round(Math.max(st.physAtk, st.mantraAtk))} / ${Math.round(st.def)}`], ["Max HP", st.maxHp], ["Qi", `${Math.floor(hr.qi ?? st.qiCap)} / ${st.qiCap}`], ["Crit", `${st.critRate.toFixed(1)}% ×${st.critMult.toFixed(2)}`], ["Piercing", `${st.piercing.toFixed(1)}%`], ["Cast −", `${st.ctr.toFixed(1)}%`], ["Delay −", `${st.sdr.toFixed(1)}%`], ["Cooldown −", `${st.cdr.toFixed(1)}%`], ["Qi eff.", `${st.qiEff.toFixed(1)}%`], ["This run", g?.on ? `${g.session.kills} kills · +${g.session.exp} exp` : `${hr.kills || 0} kills total`]]; const key = "h" + JSON.stringify(rows); if (key === bodyKey) return; bodyKey = key;
      bodyEl.replaceChildren(...rows.map(([k, v]) => mk("div", "hd-stat", mk("span", "", k), mk("b", "", String(v)))));
    } else { const key = "l" + log.length + (log.length ? log[log.length - 1].t : ""); if (key === bodyKey) return; bodyKey = key; bodyEl.replaceChildren(...(log.length ? log.slice(-12).reverse().map((l) => mk("p", "hd-ll", l.t)) : [mk("p", "hd-none", "Nothing yet.")])); }
    bodyEl.style.scrollBehavior = "auto"; bodyEl.scrollTop = top; bodyEl.style.scrollBehavior = "";   // a refresh keeps the scroll position
  }
  // ---- target list (right edge, red plates)
  const targets = mk("div", "hd-targets"); targets.addEventListener("click", () => { audio.tap(); api.openHunt(); });
  // ---- activity log (left, above the dash row)
  const logEl = mk("div", "hd-log");
  // ---- skill cluster: V / crescent / potion / mountain discs = skill slots 1-4 (live skill icon over a dark patch), SURGE disc = ATK (one basic blow on the current target), tap fx on every basic hit
  const slotEls = [], slotIds = [];
  const slotBtn = (i) => { const ic = mk("span", "hd-ic"), t = mk("em", "");
    const b = h("button", { type: "button", class: "hd-sk s" + i + " empty", "aria-label": "Skill slot " + (i + 1), onclick: () => { audio.tap(); const g = getEngine()?.grind, id = skillRec(eco).slots[i]; if (!id) { api.openSkills(); return; } if (g && !g.cast(id) && g.why) api.toast(g.why); } }, mk("i", "hd-dsc"), ic, mk("i", "hd-cdo"), t);
    slotEls[i] = { b, ic, t }; return b; };
  const atkB = h("button", { type: "button", class: "hd-big", "aria-label": "Attack", onclick: () => { audio.tap(); const g = getEngine()?.grind; if (!g?.attackNow) return; if (!g.attackNow() && g.why) api.toast(g.why); } });
  const tapEl = mk("div", "hd-tapfx hd-keep"); const tapFlash = () => { tapEl.classList.remove("go"); void tapEl.offsetWidth; tapEl.classList.add("go"); };
  const pan = mk("div", "hd-pan", mk("i", "hd-spin"), ...[0, 1, 2, 3].map(slotBtn), atkB);
  api.side = mk("div", "hd-skills hd-keep", pan);
  // ---- AUTO tag: tap = Auto-grind on/off, hold = Automation menu; the cream AUTO tag shows only while Auto is on
  let autoTimer = 0, autoLong = false;
  const autoB = h("button", { type: "button", class: "hd-auto hd-keep", "aria-label": "Auto (hold: Automation menu)" }, mk("i", ""), mk("b", "", "AUTO"));
  autoB.addEventListener("pointerdown", () => { autoLong = false; clearTimeout(autoTimer); autoTimer = setTimeout(() => { autoLong = true; audio.tap(); api.openAuto?.(); }, 550); });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) autoB.addEventListener(ev, () => clearTimeout(autoTimer));
  autoB.addEventListener("click", () => { if (autoLong) { autoLong = false; return; } audio.tap(); getEngine()?.grind.toggle(); });
  // ---- Auto / Item Consumption (owner zip 25/11): layer 1 base art, 2 live quick-slot icon over the square socket, 3 two label plates. Upper circle + connector = Auto Consumption master switch (api.autoMaster);
  //      lower circle = the selected quick slot (HP -> Qi -> Meal; tap = use, hold = Automation menu); the "Item Consumption" label plate cycles the slot. Nothing of the art is removed.
  const cIcon = mk("span", "hd-cico"), cNum = mk("em", "hd-cnum");
  const cTog = h("button", { type: "button", class: "hd-ct hd-press", "aria-label": "Auto Consumption on / off", onclick: () => { api.autoMaster?.(); } });
  const cItem = h("button", { type: "button", class: "hd-ci hd-press", "aria-label": "Use quick item (hold: Automation menu)" }, mk("i", "hd-cpatch"), cIcon, cNum);
  let cTimer = 0, cLong = false;
  cItem.addEventListener("pointerdown", () => { cLong = false; clearTimeout(cTimer); cTimer = setTimeout(() => { cLong = true; audio.tap(); api.openAuto?.(); }, 550); });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) cItem.addEventListener(ev, () => clearTimeout(cTimer));
  cItem.addEventListener("click", () => { if (cLong) { cLong = false; return; } const r = api.autoUse?.(autoRec(eco).sel); if (r?.ok) { cItem.classList.remove("used"); void cItem.offsetWidth; cItem.classList.add("used"); } });
  const cons = mk("div", "hd-cons hd-keep", mk("i", "hd-cb"), cTog, mk("i", "hd-cdim"), mk("i", "hd-cglow"), cItem,
    h("button", { type: "button", class: "hd-cp1", "aria-label": "Item Consumption: next quick slot", onclick: () => { api.autoCycle?.(); } }), h("button", { type: "button", class: "hd-cp2", "aria-label": "Auto Consumption on / off", onclick: () => { api.autoMaster?.(); } }));
  // ---- Dash forward / backward (toward / away from the current target; shared rules in grind.dash) + Pressure
  const dashB = (kind, cls, label) => h("button", { type: "button", class: "hd-art hd-press hd-keep " + cls, "aria-label": label, onclick: () => { audio.tap(); const g = getEngine()?.grind; if (!g?.dash) { api.toast("Dash is not available here."); return; } if (!g.dash(kind) && g.why) api.toast(g.why); } });
  const dashF = dashB("approach", "hd-dashf", "Dash forward"), dashBk = dashB("retreat", "hd-dashb", "Dash backward");
  const prsB = h("button", { type: "button", class: "hd-art hd-press hd-keep hd-prs", "aria-label": "Pressure", onclick: () => { audio.tap(); getEngine()?.grind.pressure(true); } });
  // ---- Skills / Nodes diamonds
  const bookDot = h("i", { class: "dot gm-hidden" }), treeDot = h("i", { class: "dot gm-hidden" });
  const bookB = h("button", { type: "button", class: "hd-art hd-press hd-keep hd-dia d0", "aria-label": "Skill Library", onclick: () => { audio.tap(); api.openSkills(); } }, bookDot);
  const treeB = h("button", { type: "button", class: "hd-art hd-press hd-keep hd-dia d1", "aria-label": "Node System", onclick: () => { audio.tap(); api.openTree(); } }, treeDot);
  // ---- navigation: baked icons + labels (owner art), five transparent hit areas
  const dot = h("i", { class: "dot gm-hidden" });
  api.bar = mk("div", "hd-dock hd-keep", ...[["BAG", () => api.openBag()], ["BUILD", () => api.openBuild()], ["HOME", () => api.openHome()], ["QUESTS", () => api.openQuests(), dot], ["MENU", () => api.openPause()]]
    .map(([label, fn, extra]) => h("button", { type: "button", "aria-label": label, onclick: () => { audio.tap(); fn(); } }, extra)));
  api.placeBox = mk("div", "gh-place gm-hidden");
  hud.append(hero, lvD, mini, quest, targets, logEl, cons, autoB, tapEl, dashF, dashBk, prsB, api.side, bookB, treeB, api.bar, exp, api.placeBox);
  renderTabs();

  // ---- helpers
  function drawAvatar() {
    const e = getEngine(), app = e?.appSpec; if (!e?.kit || !app) return; const key = JSON.stringify(app); if (key === avatarKey) return; avatarKey = key;
    const spr = e.kit.render(app, "S"), c = av.getContext("2d"), S = av.width; c.clearRect(0, 0, S, S); c.save(); c.beginPath(); c.arc(S / 2, S / 2, S / 2 - 1, 0, 6.2832); c.clip();
    const g = c.createLinearGradient(0, 0, 0, S); g.addColorStop(0, "#3d7186"); g.addColorStop(1, "#244b5c"); c.fillStyle = g; c.fillRect(0, 0, S, S); c.imageSmoothingQuality = "high"; c.drawImage(spr, 82, 52, 124, 124, 0, 6, S, S); c.restore();
  }
  const mmBase = new WeakMap(), tcol = (w) => (w.pal || ["#8d9a55", "#b3a65c", "#b98f63", "#7d5c47", "#3f7f8f", "#7fb0a4", "#a39663", "#4c8c8c", "#bda27a", "#c4a67c", "#66713f"]).map(rgbOf);
  function minimap(e) {
    const w = e.world, c = mm.getContext("2d"), S = mm.width; if (!mmBase.has(w)) { const b = document.createElement("canvas"); b.width = w.cols; b.height = w.rows; const x = b.getContext("2d"), im = x.createImageData(w.cols, w.rows), col = tcol(w);
      for (let i = 0; i < w.cols * w.rows; i++) { const t = w.tiles[i], k = col[t] || col[0], dark = w.blocked[i] && t !== 4 && t !== 7 ? 0.82 : 1; im.data[i * 4] = k[0] * dark; im.data[i * 4 + 1] = k[1] * dark; im.data[i * 4 + 2] = k[2] * dark; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); mmBase.set(w, b); }
    const T = w.tile, V = 21, pc = e.player.x / T, pr = e.player.y / T, sx = Math.max(0, Math.min(w.cols - V, pc - V / 2)), sy = Math.max(0, Math.min(w.rows - V, pr - V / 2));
    c.imageSmoothingEnabled = false; c.clearRect(0, 0, S, S); c.drawImage(mmBase.get(w), sx, sy, V, V, 0, 0, S, S); const k = S / V;
    for (const ex of w.exits || []) { if (!ex.to) continue; c.fillStyle = "rgba(255,244,207,.9)"; c.fillRect((ex.c0 - sx) * k, (ex.r0 - sy) * k, (ex.c1 - ex.c0 + 1) * k, (ex.r1 - ex.r0 + 1) * k); }
    for (const m of e.grind.mobs) { c.fillStyle = m.sp.tier === "boss" ? "#ff5a4a" : m.sp.tier === "sub" ? "#ffb04a" : "#e8584a"; c.beginPath(); c.arc((m.x / T - sx) * k, (m.y / T - sy) * k, m.sp.tier === "mob" ? 3 : 5, 0, 6.3); c.fill(); }
    c.fillStyle = "#fff"; c.strokeStyle = "#1d1722"; c.lineWidth = 2; c.beginPath(); c.arc((pc - sx) * k, (pr - sy) * k, 5, 0, 6.3); c.fill(); c.stroke();
  }
  api.logLine = (t, kind) => { log.push({ t, kind }); if (log.length > 40) log.shift(); const d = mk("p", "hd-ll " + (kind || ""), t); logEl.append(d); while (logEl.children.length > 4) logEl.firstChild.remove(); setTimeout(() => d.classList.add("old"), 5000); setTimeout(() => d.remove(), 9000); if (tab === "log" && open) renderBody(); };
  // area banner
  const banner = mk("div", "hd-area gm-hidden"); hud.append(banner); let bt = 0;
  api.areaTitle = (id, w) => { const z = zoneById(id); banner.replaceChildren(mk("small", "", z ? `Lv ${z.lv[0]}–${z.lv[1]}` : w?.test ? "Dev test area" : "Safe area"), mk("b", "", AREA_NAMES[id] || id), mk("small", "", w?.mood || "")); banner.classList.remove("gm-hidden"); banner.classList.remove("show"); void banner.offsetWidth; banner.classList.add("show"); clearTimeout(bt); bt = setTimeout(() => banner.classList.add("gm-hidden"), 3200); api.logLine(`Entered ${AREA_NAMES[id] || id}.`, "sys"); };

  let slow = 0, lastKey = {};
  const setT = (el, key, v) => { if (lastKey[key] !== v) { lastKey[key] = v; el.textContent = v; } };           // touch the DOM only when a value changed (cheap on low-end GPUs)
  const setW = (el, key, pct) => { const v = Math.max(0, Math.min(100, pct)).toFixed(1) + "%"; if (lastKey[key] !== v) { lastKey[key] = v; el.style.width = v; } };
  const setBar = (b, key, p) => { const k = Math.max(0, Math.min(1, p)), s = k.toFixed(3); if (lastKey[key] !== s) { lastKey[key] = s; b.el.style.setProperty("--p", s); b.el.classList.toggle("full", k >= 0.995); } setT(b.t, key + "t", Math.round(k * 100) + " %"); };
  api.frame = () => {
    const e = getEngine(), sim = eco.now(), m = minuteOfDay(sim), hr = getHero(eco), st = statsOf(eco), g = e?.grind, need = expToNext(hr.lv), cu = cult(eco);
    if (lastKey.lv !== hr.lv) { lastKey.lv = hr.lv; lvB.textContent = String(hr.lv); lvD.classList.toggle("l3", hr.lv >= 100); lvD.classList.toggle("l2", hr.lv >= 10 && hr.lv < 100); } fitName(eco.state.profile.name);
    const gate = gateOf(eco), ready = !!gate && gateReady(eco); setW(xpI, "xp", hr.lv >= MAX_LEVEL ? 100 : Math.min(100, hr.exp / need * 100)); xpI.classList.toggle("gate", ready);   // the bar fills with EXP; the gate label shows only at EXP MAX
    setT(xpT, "xpt", hr.lv >= MAX_LEVEL ? "MAX" : ready ? (gate === "awaken" ? "AWAKEN" : "BREAKTHROUGH") : gate ? "EXP " + Math.min(100, hr.exp / need * 100).toFixed(1) + "%" : (hr.exp / need * 100).toFixed(1) + "%");
    hero.classList.toggle("gated", ready); fitTag(ready ? (gate === "awaken" ? "AWAKEN" : gate === "slot1" ? "ABSORB" : "BREAK") : realmTitle(hr.lv).split(" · ")[0].toUpperCase());
    setBar(hpB, "hp", hr.hp / st.maxHp); { const q = hr.qi ?? st.qiCap; setBar(qiB, "qi", q / st.qiCap); }
    { const sat = Math.max(0, Math.min(100, cu.sat ?? 100)); setBar(satB, "sat", sat / 100); satB.el.classList.toggle("low", sat <= SAT.low && sat > 0); }
    setDay(dayIndex(sim) + 1); fitPw(fmtPow(powerOf(st))); setT(clkT, "clk", `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.floor(m % 60)).padStart(2, "0")}`);
    const q = eco.questList(), claim = q.some((x) => x.done && !x.claimed); dot.classList.toggle("gm-hidden", !claim); badge.classList.toggle("hot", claim);
    if (e) {
      const w = e.world, z = zoneById(e.areaId), an = AREA_NAMES[e.areaId] || "Area"; fitZone(an); fitXY(`X:${Math.floor(e.player.x / w.tile)} Y:${Math.floor(e.player.y / w.tile)}`); zPlate.title = z ? `${an} · Lv ${z.lv[0]}–${z.lv[1]}` : `${an} · Safe area`; drawAvatar(); minimap(e);   /* coordinates only (readable at every width); the level range is in the plate tooltip and the area banner */
      const on = !!g?.on, rec = skillRec(eco);
      if (g && g.tapHook !== tapFlash) g.tapHook = tapFlash;
      autoB.classList.toggle("on", on); autoB.classList.toggle("rest", on && g.status === "rest"); pan.classList.toggle("auto", on);
      { const P = g?.originPower?.() || 0, c2 = g?.cd?._aura || 0; prsB.classList.toggle("off", P <= 0); prsB.classList.toggle("cd", c2 > 0); prsB.classList.toggle("ready", P > 0 && c2 <= 0 && !!g?.pressureReady?.()); }
      { const dc = g?.dashCd || 0; dashF.classList.toggle("cd", dc > 0); dashBk.classList.toggle("cd", dc > 0); }
      { const ar = autoRec(eco), kd = KINDS.find((k) => k.id === ar.sel) || KINDS[0], cur = slotInfo(eco, kd.id), key = `${kd.id}|${cur.item?.item_id || ""}|${cur.qty}|${ar.on}`;
        if (lastKey.cons !== key) { lastKey.cons = key; const has = !!cur.item && cur.qty >= 1; cIcon.innerHTML = has ? uiIcon(kd.ic) : ""; cNum.textContent = has ? "×" + (cur.qty > 99 ? "99+" : cur.qty) : ""; cItem.classList.toggle("has", has); cItem.title = has ? `${kd.full}: ${cur.item.name} ×${cur.qty}` : `${kd.full}: empty slot`; cons.classList.toggle("off", !ar.on); cTog.setAttribute("aria-pressed", String(!!ar.on)); } }
      for (let i = 0; i < SLOT_COUNT; i++) { const id = rec.slots[i], sk = SKILL[id], el = slotEls[i], cd = (id && g?.cd[id]) || 0, ch = g?.chant && g.chant.id === id;
        if (slotIds[i] !== (id || "")) { slotIds[i] = id || ""; el.ic.innerHTML = sk ? skillIcon(sk, 64, { bare: true }) : ""; el.b.classList.toggle("empty", !sk); el.b.style.setProperty("--tc", sk ? `rgb(${sk.col})` : "#fff"); }
        setT(el.t, "sk" + i, ch ? "…" : cd > 0 ? String(Math.ceil(cd)) : ""); el.b.classList.toggle("cd", cd > 0); el.b.classList.toggle("chant", !!ch); el.b.style.setProperty("--k", cd > 0 ? (cd / (g.cdMax[id] || cd)).toFixed(3) : "0"); el.b.classList.toggle("ready", !!sk && cd <= 0 && !ch && on); }
      // targets: only while Auto is hunting (mob HP stays hidden when nothing is fighting)
      const list = on ? [...g.mobs].sort((a, b) => Math.hypot(a.x - e.player.x, a.y - e.player.y) - Math.hypot(b.x - e.player.x, b.y - e.player.y)).slice(0, 4) : [];
      const tkey = list.map((t) => `${t.sp.id}${t.lv}${(t.hp / t.max * 50) | 0}${t === g.target ? "*" : ""}`).join("|");
      if (lastKey.tg !== tkey) { lastKey.tg = tkey; targets.replaceChildren(...list.map((t) => mk("div", "hd-t" + (t === g.target ? " cur" : "") + " " + t.sp.tier, h("i", { class: "hd-td", style: `background-image:url("${new URL(`${hud.dataset.mbase || ""}${t.sp.art}.png`, document.baseURI).href}")` }), mk("b", "", `Lv ${t.lv}`), mk("span", "", t.sp.name), mk("div", "hd-tb", h("i", { style: `width:${Math.max(0, t.hp / t.max * 100).toFixed(0)}%` }))))); for (const n of targets.querySelectorAll(".hd-t span")) shrink(n, 8); }
      hud.classList.toggle("prs-foe", !!g?.prsFoe);   // a monster / NPC presses YOU: HP/Qi plate + skill buttons + ATK react (hud.css .prs-foe); a player-emitted Pressure never touches the HUD
      hud.classList.toggle("boss-on", !!(g?.on && g.target && g.target.sp.tier !== "mob" && g.mobs.includes(g.target)));
    }
    if (++slow % 4 === 0) { treeDot.classList.toggle("gm-hidden", pointsOf(eco).free < NODE_COST); bookDot.classList.toggle("gm-hidden", !SKILLS.some((k) => k.cls !== "basic" && canUnlock(eco, k.id, eco.catalog, hr.lv).ok)); hud.classList.toggle("hd-compact", hud.clientHeight > 0 && hud.clientHeight < 650); }
    if (slow % 4 === 0 && open && (tab === "quest" || tab === "hero")) renderBody();
  };
  return { frame: api.frame };
}
