// Water lab (owner order 14 Dec 2026): boots the REAL game in headless Chromium (WebGL2 via SwiftShader), jumps into a test area and steps the engine frame by frame
// (update(dt) + draw(), no wall-clock), saving the world canvas as JPEG frames. ffmpeg then turns the frames into an mp4.
// Run: node water.js ../../android/app/src/main/assets <outdir> [seconds=6] [fps=30] [area=dev_forest] [scenario=ford|still]
//   still  -> one screenshot per scenario spot (exploration);  ford -> hero wades through the ford, rain starts at 2/3 of the clip
const fs = require("fs"), path = require("path"), { chromium } = require("playwright");
const ORIGIN = "https://appassets.androidplatform.net", TYPES = { ".html": "text/html; charset=utf-8", ".json": "application/json", ".webp": "image/webp", ".js": "text/javascript", ".png": "image/png", ".css": "text/css", ".ogg": "audio/ogg", ".mp3": "audio/mpeg" };
const [assets, out, secs = "6", fps = "30", area = "dev_forest", scenario = "ford"] = process.argv.slice(2);
const LAB = `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1,maximum-scale=1"><body style="margin:0;background:#000"><iframe id=g src="/assets/game/index.html" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe><script>
window.MWPActivePlayerId='lab';window.MWPSessionRole='developer';window.MWPExitGame=()=>{};
window.MWPCallNative=async(n)=>n==='gameProfile'?{ok:true,profile:{playerId:'lab',ign:'Tester',gameSave:{schema:1}}}:{ok:true};</script>`;
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(ORIGIN + "/**", (route) => {
    const u = new URL(route.request().url()); if (u.pathname === "/assets/_lab.html") return route.fulfill({ status: 200, contentType: TYPES[".html"], body: LAB });
    const file = path.join(assets, decodeURIComponent(u.pathname.replace(/^\/assets\//, ""))); if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: "nf" });
    route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || "application/octet-stream", body: fs.readFileSync(file) });
  });
  const page = await ctx.newPage(), errors = []; globalThis.__errs = errors; page.on("pageerror", (e) => errors.push("pageerror: " + e.message)); page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(m.type() + ": " + m.text().slice(0, 400)); });
  await page.goto(ORIGIN + "/assets/_lab.html");
  let f; for (let i = 0; i < 60 && !(f = page.frames().find((x) => x.url().includes("/game/index.html"))); i++) await page.waitForTimeout(250);
  await f.waitForSelector(".gmm", { timeout: 90000 });
  await f.evaluate(async () => { const m = await import("/assets/game/src/engine.js"), o = m.GameEngine.prototype.start; m.GameEngine.prototype.start = function () { window.__eng = this; return o.apply(this, arguments); }; });
  await f.evaluate(() => document.querySelector('.gmm-b[aria-label=new]').click());
  await f.waitForSelector(".gs-foot .gm-btn:not(.alt)", { timeout: 20000 }); await f.evaluate(() => document.querySelector(".gs-foot .gm-btn:not(.alt)").click());
  await f.waitForSelector("canvas.gm-canvas:not(.gm-hidden)", { timeout: 60000 }); await page.waitForTimeout(1500);
  const info = await f.evaluate(async (area) => { const e = window.__eng; e.hudHide = true; await e.travel(area, "s", { instant: true }); await new Promise((r) => setTimeout(r, 300)); e.pauseLoop(); const w = e.world; return { cols: w.cols, rows: w.rows, tile: w.tile, test: w.test ? { ford: w.test.ford, hour: w.test.hour } : null, water: !!e.water, ready: !!e.water?.ready, zoom: e.zoom, vw: e.vw, vh: e.vh, dpr: e.dpr, pos: [e.player.x, e.player.y] }; }, area);
  console.log("info", JSON.stringify(info));
  const grab = (name) => process.env.PAGESHOT ? page.screenshot({ path: path.join(out, name), type: "jpeg", quality: 93 }) : f.evaluate(() => document.querySelector("canvas.gm-canvas").toDataURL("image/jpeg", 0.93)).then((u) => fs.writeFileSync(path.join(out, name), Buffer.from(u.split(",")[1], "base64")));
  const step = (n, dt) => f.evaluate(([n, dt]) => { const e = window.__eng; for (let i = 0; i < n; i++) { e.update(dt); } e.draw(); }, [n, dt]);
  const put = (c, r) => f.evaluate(([c, r]) => { const e = window.__eng, T = e.world.tile; e.player.x = (c + 0.5) * T; e.player.y = (r + 0.5) * T; e.player.path = []; e.player.moving = false; const vw = e.vw / e.zoom, vh = e.vh / e.zoom; e.cam.x = Math.max(0, Math.min(e.world.width - vw, e.player.x - vw / 2)); e.cam.y = Math.max(0, Math.min(e.world.height - vh, e.player.y - 40 - vh / 2)); }, [c, r]);
  if (process.env.PRE) console.log("pre", JSON.stringify(await f.evaluate(process.env.PRE)));   // PRE: js run after the area is loaded (e.g. clone a tree onto the bank)
  if (scenario === "still") {
    if (process.env.WEATHER) await f.evaluate((n) => window.__eng.weather.preset(n, true), process.env.WEATHER);
    const spots = (process.env.SPOTS || "16,24;16,27;8,38;24,27").split(";").map((s) => s.split(",").map(Number));
    for (const [i, [c, r]] of spots.entries()) { await put(c, r); if (process.env.PUTEVAL) console.log("puteval", JSON.stringify(await f.evaluate(process.env.PUTEVAL))); await step(40, 1 / 30); await grab(`still-${i}-${c}x${r}.jpg`); }
    if (process.env.EVAL) console.log("eval", JSON.stringify(await f.evaluate(process.env.EVAL)));
    if (process.env.DUMP) { const u = await f.evaluate(process.env.DUMP); fs.writeFileSync(path.join(out, "dump.png"), Buffer.from(u.split(",")[1], "base64")); }   // DUMP: js returning a data URL (e.g. the baked ground)
    if (process.env.GLDUMP) { const u = await f.evaluate(() => { const e = window.__eng; e.draw(); return e.water.canvas.toDataURL("image/png"); }); fs.writeFileSync(path.join(out, "gl.png"), Buffer.from(u.split(",")[1], "base64")); }
  } else {
    const TL = JSON.parse(process.env.TL || "[]"); const [c0, r0] = (process.env.START || "16,25").split(",").map(Number), [c1, r1] = (process.env.GOAL || "16,30").split(",").map(Number), N = Math.round(+secs * +fps), dt = 1 / +fps;
    await put(c0, r0); if (process.env.WEATHER) await f.evaluate((n) => window.__eng.weather.preset(n, true), process.env.WEATHER);
    await f.evaluate(([c, r]) => window.__eng.walkTo(c, r), [c1, r1]);
    for (let i = 0; i < N; i++) {
      if (!process.env.TL && i === Math.round(N * 2 / 3)) await f.evaluate(() => window.__eng.weather.preset("rain"));
      for (const [fi, js] of TL) if (fi === i) await f.evaluate(js);   // TL = [[frame, js], ...]: scripted events (weather, creatures, hero orders)
      await step(1, dt); await grab(`f${String(i).padStart(4, "0")}.jpg`);
    }
  }
  if (scenario !== "still" && process.env.EVAL) console.log("eval", JSON.stringify(await f.evaluate(process.env.EVAL)));
  const bad = errors.filter((e) => !/GL Driver Message|favicon|404/i.test(e)); console.log("errors", JSON.stringify(bad.slice(0, 8)));
  await browser.close();
})().catch((e) => { console.error("FAILED", e, JSON.stringify((globalThis.__errs || []).slice(0, 6))); process.exit(1); });
