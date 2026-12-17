// HUD lab (owner 17 Dec): boots the real game, enters an area WITH the HUD and takes full-page screenshots + hit-target measurements at several phone shapes.
// (booting code shared with water.js)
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
  const page = await ctx.newPage(), errors = []; page.on("pageerror", (e) => errors.push("pageerror: " + e.message)); page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(m.type() + ": " + m.text().slice(0, 400)); });
  await page.goto(ORIGIN + "/assets/_lab.html");
  let f; for (let i = 0; i < 60 && !(f = page.frames().find((x) => x.url().includes("/game/index.html"))); i++) await page.waitForTimeout(250);
  await f.waitForSelector(".gmm", { timeout: 90000 });
  await f.evaluate(async () => { const m = await import("/assets/game/src/engine.js"), o = m.GameEngine.prototype.start; m.GameEngine.prototype.start = function () { window.__eng = this; return o.apply(this, arguments); }; });
  await f.evaluate(() => document.querySelector('.gmm-b[aria-label=new]').click());
  await f.waitForSelector(".gs-foot .gm-btn:not(.alt)", { timeout: 20000 }); await f.evaluate(() => document.querySelector(".gs-foot .gm-btn:not(.alt)").click());
  await f.waitForSelector("canvas.gm-canvas:not(.gm-hidden)", { timeout: 60000 }); await page.waitForTimeout(1500);
  const info = await f.evaluate(async (area) => { const e = window.__eng; e.hudHide = false; await e.travel(area, "s", { instant: true }); await new Promise((r) => setTimeout(r, 600)); return { vw: e.vw, vh: e.vh, dpr: e.dpr }; }, area);
  console.log("info", JSON.stringify(info));
  const SIZES = (process.env.SIZES || "393x852;412x915;360x800").split(";").map((s) => s.split("x").map(Number));
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(900);
    const m = await f.evaluate(() => { const q = (s) => [...document.querySelectorAll(s)].map((e) => { const r = e.getBoundingClientRect(); return [s, Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }); return { W: innerWidth, H: innerHeight, sk: q(".hd-sk"), big: q(".hd-big"), skills: q(".hd-skills"), cons: q(".hd-cons"), auto: q(".hd-auto"), dock: q(".hd-dock"), log: q(".hd-log") }; });
    console.log(w + "x" + h, JSON.stringify(m));
    await page.screenshot({ path: path.join(out, `hud-${w}x${h}.png`) });
  }
  console.log("errors", JSON.stringify(errors)); await browser.close();
})();
