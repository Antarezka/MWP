// Performance meter (owner 31 Dec): boots the REAL game headless, holds fixed scenes and reports per draw phase: ms (software raster, forced flush), canvas calls and pixels written; plus a JS CPU
// profile.  Math.random is seeded and time is stepped, so two runs draw the same picture: the saved PNGs are the "nothing visible changed" check (node perf.js ... then diff.py / cmp).
// Usage: node perf.js ../../android/app/src/main/assets <outdir> [scenes]     scenes = village,water,fight (default all)
// NOTE: the ms here are a SOFTWARE renderer on a server, not a phone.  Use them only to compare before/after; the counts (calls, pixels) are the same on every device.
const fs = require("fs"), path = require("path"), { chromium } = require("playwright");
const ORIGIN = "https://appassets.androidplatform.net", TYPES = { ".html": "text/html; charset=utf-8", ".json": "application/json", ".webp": "image/webp", ".js": "text/javascript", ".png": "image/png", ".css": "text/css", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".gif": "image/gif", ".jpg": "image/jpeg" };
const [assets, out, list = "village,water,fight"] = process.argv.slice(2);
const OLD = process.env.OLD;   // OLD=<older copy of assets/game>: the same frozen frame is drawn by the old code too and the two pictures are compared (exact A/B)
const SCENES = { village: { area: "village" }, water: { area: "z3", at: [20, 12] }, fight: { area: "dev_forest", bench: true }, slice: { area: "dev_25d" }, river: { area: "dev_25d", at: [12.4, 22] }, north: { area: "dev_25d", at: [16, 13] } };
const LAB = `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1,maximum-scale=1"><body style="margin:0;background:#000"><iframe id=g src="/assets/game/index.html" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe><script>
window.MWPActivePlayerId='lab';window.MWPSessionRole='developer';window.MWPExitGame=()=>{};
window.MWPCallNative=async(n)=>n==='gameProfile'?{ok:true,profile:{playerId:'lab',ign:'Tester',gameSave:{schema:1}}}:{ok:true};</script>`;
const INIT = `(() => {
  let s = 1234567; window.__seed = (n) => { s = n | 0; }; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const K = window.__k = { on: false, c: {} }, add = (k, v) => { K.c[k] = (K.c[k] || 0) + v; };
  const area = (x, X, Y, W, H) => { const m = x.getTransform(); let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [px, py] of [[X, Y], [X + W, Y], [X, Y + H], [X + W, Y + H]]) { const u = m.a * px + m.c * py + m.e, v = m.b * px + m.d * py + m.f; a = Math.min(a, u); b = Math.max(b, u); c = Math.min(c, v); d = Math.max(d, v); }
    return Math.max(0, Math.min(x.canvas.width, b) - Math.max(0, a)) * Math.max(0, Math.min(x.canvas.height, d) - Math.max(0, c)); };
  for (const P of [window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype, window.OffscreenCanvasRenderingContext2D && OffscreenCanvasRenderingContext2D.prototype]) {
    if (!P) continue;
    const wrap = (n, f) => { const o = P[n]; P[n] = function (...a) { if (K.on) f(this, a); return o.apply(this, a); }; };
    wrap("drawImage", (x, a) => { const i = a[0], r = a.length === 3 ? [a[1], a[2], i.width, i.height] : a.length === 5 ? a.slice(1) : a.slice(5); add("drawImage", 1); add("drawPx", area(x, ...r)); });
    wrap("fillRect", (x, a) => { add("fillRect", 1); add("fillPx", area(x, ...a)); });
    for (const n of ["fill", "stroke", "save", "clip", "createRadialGradient", "createLinearGradient", "createPattern", "putImageData"]) wrap(n, () => add(n, 1));
    wrap("getImageData", (x, a) => { if (!(a[2] === 1 && a[3] === 1)) add("getImageData", 1); });
    for (const n of ["filter", "globalCompositeOperation", "shadowBlur"]) { const d = Object.getOwnPropertyDescriptor(P, n); if (d) Object.defineProperty(P, n, { get: d.get, set(v) { if (K.on && v && v !== "none" && v !== "source-over") add(n, 1); d.set.call(this, v); }, configurable: true }); }
  }
})();`;
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: (process.env.ARGS || "").split(" ").filter(Boolean) }), ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(INIT);
  await ctx.route(ORIGIN + "/**", (route) => {
    const u = new URL(route.request().url()); if (u.pathname === "/assets/_lab.html") return route.fulfill({ status: 200, contentType: TYPES[".html"], body: LAB });
    const file = OLD && u.pathname.startsWith("/assets/game_old/") ? path.join(OLD, decodeURIComponent(u.pathname.slice("/assets/game_old/".length))) : path.join(assets, decodeURIComponent(u.pathname.replace(/^\/assets\//, ""))); if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: "nf" });
    route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || "application/octet-stream", body: fs.readFileSync(file) });
  });
  const page = await ctx.newPage(), errors = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(ORIGIN + "/assets/_lab.html");
  let f; for (let i = 0; i < 80 && !(f = page.frames().find((x) => x.url().includes("/game/index.html"))); i++) await page.waitForTimeout(250);
  await f.waitForSelector(".gmm", { timeout: 90000 });
  await f.evaluate(async () => { const m = await import("/assets/game/src/engine.js"), o = m.GameEngine.prototype.start; m.GameEngine.prototype.start = function () { window.__eng = this; return o.apply(this, arguments); }; });
  await f.evaluate(() => document.querySelector(".gmm-b[aria-label=new]").click());
  await f.waitForSelector(".gs-foot .gm-btn:not(.alt)", { timeout: 20000 }); await f.evaluate(() => document.querySelector(".gs-foot .gm-btn:not(.alt)").click());
  await f.waitForSelector("canvas.gm-canvas:not(.gm-hidden)", { timeout: 60000 }); await page.waitForTimeout(1500);
  const cdp = await ctx.newCDPSession(page); await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 250 });
  const report = {};
  for (const name of list.split(",")) {
    const sc = SCENES[name]; if (!sc) continue;
    await f.evaluate(async (sc) => {
      const e = window.__eng; document.querySelector(".dg-skip")?.click(); e.hudHide = true; e.start();   // travel needs the loop running
      for (let i = 0; i < 100 && e.busy; i++) await new Promise((r) => setTimeout(r, 100));
      if (e.areaId !== sc.area) await e.travel(sc.area, "s", { instant: true });
      await new Promise((r) => setTimeout(r, 1500)); e.pauseLoop(); if (e.areaId !== sc.area) throw new Error("travel failed: " + e.areaId + " != " + sc.area);
      window.__seed(777); e.time = 100;
      e.grind.setOn(false); e._hour = () => 10; e.water?.setLevel(0, true); e.player.path = []; e.player.moving = false;
      const w = e.world, T = w.tile; if (sc.at) { e.player.x = (sc.at[0] + 0.5) * T; e.player.y = (sc.at[1] + 0.5) * T; }
      e.cam.x = Math.max(0, Math.min(w.width - e.vw / e.zoom, e.player.x - e.vw / e.zoom / 2)); e.cam.y = Math.max(0, Math.min(w.height - e.vh / e.zoom, e.player.y - e.vh / e.zoom * 0.55));
      if (sc.bench && !e.bench.start({ warm: 3, duration: 999 })) throw new Error("bench did not start: " + e.bench.why);
      for (let i = 0; i < (sc.bench ? 300 : 60); i++) { e.update(1 / 60); if (i % 10 === 0) e.draw(); } e.draw();
    }, sc);
    if (OLD) {
      const r = await f.evaluate(async () => {
        const e = window.__eng, cv = e.cv, x = e.ctx, Old = (await import("/assets/game_old/src/engine.js")).GameEngine.prototype, keys = Object.getOwnPropertyNames(Old).filter((k) => k !== "constructor" && typeof Object.getOwnPropertyDescriptor(Old, k).value === "function");
        (await import("/assets/game_old/src/art/animate.js")).WIND && Object.assign((await import("/assets/game_old/src/art/animate.js")).WIND, (await import("/assets/game/src/art/animate.js")).WIND);   // the old copy has its own module state
        e.shake = 0; e.shakeOff = true;   // camera shake is random per draw
        const shot = () => { e.dt = 1e-9; e.draw(); e.dt = 1e-9; e.draw(); return { d: x.getImageData(0, 0, cv.width, cv.height).data, url: cv.toDataURL("image/png") }; };
        const mine = keys.filter((k) => !Object.prototype.hasOwnProperty.call(e, k));   // keep the meter's own overrides (the pinned hour)
        const now = shot(); for (const k of mine) e[k] = Old[k]; const old = shot(); for (const k of mine) delete e[k]; e.shakeOff = false;
        const W = cv.width, H = cv.height, mark = new ImageData(new Uint8ClampedArray(now.d), W, H); let over2 = 0, over12 = 0, max = 0;
        for (let i = 0; i < now.d.length; i += 4) { const d = Math.max(Math.abs(now.d[i] - old.d[i]), Math.abs(now.d[i + 1] - old.d[i + 1]), Math.abs(now.d[i + 2] - old.d[i + 2])); if (d > max) max = d; if (d > 2) over2++; if (d > 12) { over12++; mark.data[i] = 255; mark.data[i + 1] = 0; mark.data[i + 2] = 255; } }
        const c2 = document.createElement("canvas"); c2.width = W; c2.height = H; c2.getContext("2d").putImageData(mark, 0, 0);
        return { over2pct: +(over2 / (W * H) * 100).toFixed(3), over12pct: +(over12 / (W * H) * 100).toFixed(3), max, now: now.url, old: old.url, mark: c2.toDataURL("image/png") };
      });
      for (const k of ["now", "old", "mark"]) fs.writeFileSync(path.join(out, `${name}-${k}.png`), Buffer.from(r[k].split(",")[1], "base64"));
      console.log("ab", name, JSON.stringify({ over2pct: r.over2pct, over12pct: r.over12pct, max: r.max }));
      if (process.env.ABONLY) { await f.evaluate(() => { const e = window.__eng; if (e.bench.active) e.bench.stop(); }); continue; }
    }
    if (process.env.PROBE) { console.log("probe", name, JSON.stringify(await f.evaluate(fs.readFileSync(process.env.PROBE, "utf8")))); await f.evaluate(() => { const e = window.__eng; if (e.bench.active) e.bench.stop(); }); continue; }
    if (process.env.LOADTEST) {   // the in-game phone test, end to end, plus a look at the Options row that starts it
      await f.evaluate(() => { const e = window.__eng; e.start(); e.loadTest.start(); });
      for (let i = 0; i < 100; i++) { await page.waitForTimeout(1500); if (!(await f.evaluate(() => window.__eng.loadTest.running))) break; }
      await page.screenshot({ path: path.join(out, "loadtest.png") });
      console.log("loadtest", JSON.stringify(await f.evaluate(() => window.__eng.loadTest.result?.cost || null)), "aces", await f.evaluate(() => window.__eng.cv.style.filter), "off", await f.evaluate(() => JSON.stringify(window.__eng.off)));
      continue;
    }
    const m = await f.evaluate((N) => {
      const e = window.__eng, K = window.__k, c = e.ctx, phases = {}; let last = {}; const delta = (n) => { const p = (phases[n] ||= {}); for (const k in K.c) { p[k] = (p[k] || 0) + K.c[k] - (last[k] || 0); } last = { ...K.c }; };
      K.c = {}; K.on = true; let tu = 0, td = 0;
      for (let i = 0; i < N; i++) {
        const t0 = performance.now(); e.update(1 / 60); const t1 = performance.now(); tu += t1 - t0;
        const P = e.prof && e.prof.__mine ? e.prof : (e.prof = { __mine: true, n: 0, l: 0, sync: true, t: new Proxy({}, { set(o, k, v) { delta(k); o[k] = v; return true; } }) });
        last = { ...K.c }; e.draw(); c.getImageData(0, 0, 1, 1); td += performance.now() - t1;
      }
      K.on = false; const P = e.prof; e.prof = null;
      const ms = {}; for (const k of Object.keys(P.t)) ms[k] = +(P.t[k] / N).toFixed(2);
      const per = {}; for (const [n, o] of Object.entries(phases)) { per[n] = {}; for (const [k, v] of Object.entries(o)) if (v / N >= 0.05) per[n][k] = k.endsWith("Px") ? +(v / N / 1e6).toFixed(2) : +(v / N).toFixed(1); }
      const total = {}; for (const [k, v] of Object.entries(K.c)) total[k] = k.endsWith("Px") ? +(v / N / 1e6).toFixed(2) : +(v / N).toFixed(1);
      return { area: e.areaId, mobs: e.grind.mobs.length, updateMs: +(tu / N).toFixed(2), drawMs: +(td / N).toFixed(2), canvasMpx: +(e.cv.width * e.cv.height / 1e6).toFixed(2), ms, total, per };
    }, 40);
    await cdp.send("Profiler.start");
    await f.evaluate(() => { const e = window.__eng; for (let i = 0; i < 60; i++) { e.update(1 / 60); e.draw(); e.ctx.getImageData(0, 0, 1, 1); } });
    const { profile } = await cdp.send("Profiler.stop");
    const self = new Map(), dt = profile.timeDeltas, byId = new Map(profile.nodes.map((n) => [n.id, n]));
    profile.samples.forEach((id, i) => { const n = byId.get(id), cf = n.callFrame, key = `${cf.functionName || "(anon)"} ${cf.url.split("/game/")[1] || cf.url}:${cf.lineNumber + 1}`; self.set(key, (self.get(key) || 0) + (dt[i] || 0)); });
    m.cpuTopMsPerFrame = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => [k, +(v / 1000 / 60).toFixed(2)]);
    const png = await f.evaluate(() => document.querySelector("canvas.gm-canvas").toDataURL("image/png"));
    fs.writeFileSync(path.join(out, name + ".png"), Buffer.from(png.split(",")[1], "base64"));
    await f.evaluate(() => { const e = window.__eng; if (e.bench.active) e.bench.stop(); });
    report[name] = m; console.log(name, JSON.stringify(m));
  }
  fs.writeFileSync(path.join(out, "perf.json"), JSON.stringify(report, null, 1));
  console.log("errors", JSON.stringify(errors.filter((e) => !/favicon|404|GL Driver/i.test(e)).slice(0, 6)));
  await browser.close();
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
