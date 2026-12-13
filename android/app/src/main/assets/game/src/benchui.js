// V20-TEST-03 - developer panel of the test maps (shown only while world.test.dev): environment presets, time of day, crowd / survival settings, live readout, result + JSON copy.
// Plain DOM above the canvas (same parent as the Show-FPS readout); it never touches the save and is removed when the area is left.
import { PRESETS } from "./weather.js";

const CSS = `.bn-chip{position:absolute;left:0;top:47%;z-index:98;background:rgba(20,16,28,.82);color:#f2d889;border:1px solid #f2d88966;border-left:0;border-radius:0 8px 8px 0;font:700 11px/1 monospace;padding:9px 7px;letter-spacing:.5px;pointer-events:auto}
.bn-pan{position:absolute;left:0;top:8%;bottom:6%;width:min(292px,86%);z-index:99;overflow:auto;background:rgba(18,14,26,.93);color:#ece6d6;border:1px solid #f2d88955;border-left:0;border-radius:0 10px 10px 0;font:11px/1.35 monospace;padding:8px 9px;pointer-events:auto;-webkit-overflow-scrolling:touch}
.bn-pan h4{margin:8px 0 4px;font:700 11px monospace;color:#f2d889;letter-spacing:.6px}.bn-pan .row{display:flex;flex-wrap:wrap;gap:4px;margin:3px 0;align-items:center}
.bn-pan button{background:#2c2540;color:#ece6d6;border:1px solid #6d5f95;border-radius:5px;font:11px monospace;padding:6px 7px}.bn-pan button.on{background:#6d5f95;color:#fff}.bn-pan button.go{background:#2f6b4a;border-color:#7fe0ac}.bn-pan button.stop{background:#7a3030;border-color:#f08a8a}
.bn-pan input,.bn-pan select{background:#241e34;color:#ece6d6;border:1px solid #6d5f95;border-radius:4px;font:11px monospace;padding:4px;width:64px}.bn-pan input[type=range]{width:150px;padding:0}
.bn-live{white-space:pre;background:#0d0a14;border-radius:5px;padding:5px 6px;margin:4px 0}.bn-res{white-space:pre-wrap;word-break:break-word;background:#0d0a14;border-radius:5px;padding:5px 6px}.bn-ok{color:#7fe0ac}.bn-bad{color:#ff8a8a}`;
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

export function mountBenchPanel(bench, host) {
  if (!document.getElementById("bn-css")) { const s = document.createElement("style"); s.id = "bn-css"; s.textContent = CSS; document.head.append(s); }
  const chip = el("button", "bn-chip", "DEV"), pan = el("div", "bn-pan"); pan.hidden = true; let open = false;
  const stop = (e) => e.stopPropagation(); for (const ev of ["pointerdown", "pointerup", "click", "touchstart"]) { chip.addEventListener(ev, stop); pan.addEventListener(ev, stop); }
  chip.onclick = () => { open = !open; pan.hidden = !open; };
  const e = bench.e, cfg = bench.cfg, btn = (label, fn, cls) => { const b = el("button", cls, label); b.onclick = fn; return b; };
  // ---- environment
  pan.append(el("h4", "", "ENVIRONMENT"));
  const wrow = el("div", "row"), wbtns = {}; for (const k of Object.keys(PRESETS)) { const b = btn(PRESETS[k].label.split(" (")[0], () => { bench.setWeather(k); sync(); }); wbtns[k] = b; wrow.append(b); } pan.append(wrow);
  const hrow = el("div", "row"), hs = Object.assign(el("input"), { type: "range", min: 0, max: 24, step: 0.5, value: e.world?.test?.hour ?? 10.5 }), hl = el("span", "", ""), hp = Object.assign(el("input"), { type: "checkbox", checked: true }); hp.style.width = "auto";
  hs.oninput = () => { bench.setHour(+hs.value); hp.checked = true; hl.textContent = `${hs.value} h`; }; hp.onchange = () => { bench.setHour(hp.checked ? +hs.value : null); hl.textContent = hp.checked ? `${hs.value} h` : "clock"; }; hl.textContent = `${hs.value} h`;
  hrow.append(hs, hl, hp, el("span", "", "pin")); pan.append(hrow);
  // ---- crowd + survival
  pan.append(el("h4", "", "CROWD / SURVIVAL"));
  const num = (label, key, min, max, step = 1) => { const i = Object.assign(el("input"), { type: "number", min, max, step, value: cfg[key] }); i.onchange = () => { cfg[key] = Math.max(min, Math.min(max, +i.value || cfg[key])); i.value = cfg[key]; }; const r = el("div", "row"); r.append(el("span", "", label), i); return r; };
  pan.append(num("monsters (40-60 = spec)", "count", 1, 200), num("measured seconds", "duration", 10, 600), num("seed", "seed", 1, 99999), num("warm-up s (not measured)", "warm", 0, 30), num("skill cooldown x", "skillCd", 0.1, 2, 0.05));
  const lq = Object.assign(el("input"), { type: "checkbox", checked: cfg.lockQuality }); lq.style.width = "auto"; lq.onchange = () => { cfg.lockQuality = lq.checked; }; const lr = el("div", "row"); lr.append(lq, el("span", "", "lock adaptive canvas scale during the run")); pan.append(lr);
  const go = btn("START SURVIVAL", () => { if (bench.active) bench.stop(); else { res.textContent = ""; bench.start(); } }, "go"), arow = el("div", "row"); arow.append(go); pan.append(arow);
  const liveEl = el("div", "bn-live", ""), res = el("div", "bn-res", ""), crow = el("div", "row"); pan.append(liveEl);
  const copy = btn("COPY RESULT JSON", async () => { if (!bench.result) return; const t = JSON.stringify(bench.result, null, 1); try { await navigator.clipboard.writeText(t); copy.textContent = "COPIED"; } catch { window.prompt?.("Result JSON", t); } setTimeout(() => (copy.textContent = "COPY RESULT JSON"), 1500); }); crow.append(copy); pan.append(crow, res);
  // ---- sync
  function sync() { for (const k in wbtns) wbtns[k].classList.toggle("on", e.weather.name === k); go.textContent = bench.active ? "STOP" : "START SURVIVAL"; go.className = bench.active ? "stop" : "go"; }
  const fmt = (L) => `${L.state.toUpperCase()}  ${bench.state === "warm" ? "forming up " + Math.ceil(-L.t) + " s" : bench.active ? "left " + Math.ceil(L.left) + " s" : ""}\nfps ${L.fps} · ${L.ms} ms · worst ${L.worst} ms\nmobs ${L.alive} (screen ${L.vis}) · winding up ${L.tok}\nkills ${L.kills} · hero HP ${L.hp}%${L.floor ? " (floor x" + L.floor + ")" : ""}`;
  const showResult = (r) => { const v = r.verdict, c = r.crowd; res.replaceChildren(); const head = el("div", v.pass ? "bn-ok" : "bn-bad", v.pass ? "PASS - no 1-s window below 59.5 fps" : "FAIL - " + v.reasons.join("; ")); res.append(head, document.createTextNode(
    `\n${r.seconds} s · ${r.frames} frames · avg ${r.fps.avg} fps · min 1-s ${r.fps.min1s} · 1% low ${r.fps.low1pct}\nframe ms  p50 ${r.frameMs.p50} · p95 ${r.frameMs.p95} · p99 ${r.frameMs.p99} · max ${r.frameMs.max}\n>16.7 ms ${r.slow.gt16_7.n} (${r.slow.gt16_7.pct}%) · >33.4 ${r.slow.gt33_4.n} · >50 ${r.slow.gt50.n}\nJS ms  update ${r.jsMs.update.mean}/${r.jsMs.update.p99} · draw ${r.jsMs.draw.mean}/${r.jsMs.draw.p99} · bench-AI ${r.jsMs.benchAi.mean}\nrest (raster/compositor/vsync) ${r.jsMs.rest.mean}/${r.jsMs.rest.p99}  (mean/p99)\nlong tasks ${r.longTasks.count} (max ${r.longTasks.maxMs} ms) · heap ${r.heap.startMB}->${r.heap.endMB} MB\nmobs alive avg ${c.alive.avg} (min ${c.alive.min}) · on screen avg ${c.visible.avg} · wind-ups avg ${c.windups.avg}\nkills ${c.kills} · swings ${c.swings} · hits on hero ${c.hits} · dodged ${c.dodged} · HP-floor ${c.floor}`)); };
  const note = (t) => { liveEl.textContent = t; }; host.append(chip, pan); sync();
  return { refresh: sync, note, live: (L) => { if (!pan.hidden) liveEl.textContent = fmt(L); }, showResult, destroy: () => { chip.remove(); pan.remove(); } };
}
