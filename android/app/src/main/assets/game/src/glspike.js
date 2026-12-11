// V20-PERF-06 - render technology spike (dev only): the SAME crowd scene drawn by Canvas 2D (old rotate/scale path, current aligned-strip path) and by one WebGL2 instanced draw.
// Every frame is forced to complete (2D getImageData / GL readPixels), loops are not vsync-capped, so ms/frame is the real cost of producing the frame on THIS device (CPU submit + GPU), not the display refresh.
// Headless Chromium uses software GL: its numbers are relative only. The number that decides is the one measured on the Galaxy A51 (open the DEV panel in the Forest Test Map -> RENDER SPIKE -> COPY).
import { blitStrips } from "./art/monsters.js";

const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const stat = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length, q = (p) => s[Math.min(n - 1, Math.floor(n * p))]; return { mean: +(a.reduce((x, y) => x + y, 0) / n).toFixed(2), p50: +q(0.5).toFixed(2), p95: +q(0.95).toFixed(2), max: +s[n - 1].toFixed(2) }; };
const tick = () => new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); });   // next macrotask without waiting for vsync

function makeArt(W, H, th) {
  const tw = Math.round(th * 1.33), sprites = [];
  for (let k = 0; k < 8; k++) {   // 8 species-like portraits at device size: body, head, ink outline, transparent corners
    const c = mk(tw, th), x = c.getContext("2d"); x.fillStyle = `hsl(${k * 43},45%,42%)`; x.strokeStyle = "#1a1424"; x.lineWidth = Math.max(2, th * 0.03);
    x.beginPath(); x.ellipse(tw / 2, th * 0.62, tw * 0.36, th * 0.34, 0, 0, 6.3); x.fill(); x.stroke(); x.beginPath(); x.arc(tw / 2, th * 0.28, th * 0.22, 0, 6.3); x.fill(); x.stroke();
    x.fillStyle = "#fff"; x.fillRect(tw * 0.38, th * 0.24, th * 0.07, th * 0.07); x.fillRect(tw * 0.56, th * 0.24, th * 0.07, th * 0.07); sprites.push(c);
  }
  const ground = mk(1024, 1536), g = ground.getContext("2d"); g.fillStyle = "#6a8f3a"; g.fillRect(0, 0, 1024, 1536); for (let i = 0; i < 900; i++) { g.fillStyle = `hsl(${70 + (i * 7) % 50},40%,${28 + (i * 13) % 22}%)`; g.fillRect((i * 97) % 1000, (i * 193) % 1500, 18 + i % 20, 18 + i % 14); }
  const vig = mk(128, 228), v = vig.getContext("2d"), gr = v.createRadialGradient(64, 114, 40, 64, 114, 150); gr.addColorStop(0, "rgba(10,12,30,0)"); gr.addColorStop(1, "rgba(10,12,30,.45)"); v.fillStyle = gr; v.fillRect(0, 0, 128, 228);
  const sh = mk(64, 24), s2 = sh.getContext("2d"); s2.fillStyle = "#1a1424"; s2.beginPath(); s2.ellipse(32, 12, 31, 11, 0, 0, 6.3); s2.fill();
  return { tw, th, sprites, ground, vig, sh };
}
function crowd(n, W, H, th) { const r = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })(); return Array.from({ length: n }, () => ({ x: r() * W, y: th + r() * (H - th), k: (r() * 8) | 0, ph: r() * 6.3, sp: 0.6 + r() * 0.8 })); }
const pose = (m, t) => { const w = Math.sin(t * 8.4 * m.sp + m.ph); return { rot: w * 0.045, sy: 1 + Math.sin(t * 6.4 + m.ph) * 0.014 + Math.cos(t * 16.8 * m.sp + m.ph) * 0.028 }; };

function arm2D(canvas, art, mobs, mode) {   // mode "old" = rotate/scale per sprite + per-mob shadow, "strips" = aligned strip blits + batched shadows
  const c = canvas.getContext("2d", { alpha: false }), W = canvas.width, H = canvas.height, { tw, th } = art, ord = mobs.map((_, i) => i);
  return (t) => {
    c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "low"; c.globalAlpha = 1; c.drawImage(art.ground, 0, 0, 1024, 1536, 0, 0, W, H);
    ord.sort((a, b) => mobs[a].y - mobs[b].y);
    if (mode === "strips") { c.globalAlpha = 0.28; c.fillStyle = "#1a1424"; const P = new Path2D(); for (const i of ord) { const m = mobs[i]; P.moveTo(m.x + tw * 0.4, m.y); P.ellipse(m.x, m.y, tw * 0.4, th * 0.09, 0, 0, 6.2832); } c.fill(P); c.globalAlpha = 1; }
    for (const i of ord) { const m = mobs[i], p = pose(m, t), spr = art.sprites[m.k];
      if (mode === "old") { c.save(); c.globalAlpha = 0.28; c.fillStyle = "#1a1424"; c.beginPath(); c.ellipse(m.x, m.y, tw * 0.4, th * 0.09, 0, 0, 6.2832); c.fill(); c.restore(); c.save(); c.translate(m.x, m.y); c.rotate(p.rot); c.scale(1, p.sy); c.drawImage(spr, -tw / 2, -th); c.restore(); }
      else blitStrips(c, spr, Math.round(m.x), Math.round(m.y), tw, th, p.rot * th, (p.sy - 1) * th); }
    c.globalAlpha = 1; c.drawImage(art.vig, 0, 0, 128, 228, 0, 0, W, H); c.getImageData(0, 0, 1, 1);
  };
}

function armGL(canvas, art, mobs) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" }); if (!gl) return null;
  const W = canvas.width, H = canvas.height, n = mobs.length, { tw, th } = art, ord = mobs.map((_, i) => i);
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, `#version 300 es
in vec2 aQ; in vec4 iPos; in vec4 iUV; in vec4 iPose; uniform vec2 uRes; out vec2 vUV; out float vA;
void main(){ float fy = 1.0 - aQ.y; float x = iPos.x + (aQ.x - 0.5) * iPos.z + iPose.x * fy; float y = iPos.y - fy * iPos.w * iPose.y;
  vUV = vec2(mix(iUV.x, iUV.z, aQ.x), mix(iUV.y, iUV.w, aQ.y)); vA = iPose.z; gl_Position = vec4(x / uRes.x * 2.0 - 1.0, 1.0 - y / uRes.y * 2.0, 0.0, 1.0); }`));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `#version 300 es
precision mediump float; uniform sampler2D uTex; in vec2 vUV; in float vA; out vec4 o; void main(){ o = texture(uTex, vUV) * vA; }`)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr);
  // atlas: 8 sprites in a row-shelf + vignette + shadow blob
  const AW = 2048, rows = Math.ceil(8 * tw / AW) + 1, AH = Math.max(256, (rows * th) + 260), atlas = mk(AW, AH), ax = atlas.getContext("2d"), uv = []; let px = 0, py = 0;
  for (const s of art.sprites) { if (px + tw > AW) { px = 0; py += th; } ax.drawImage(s, px, py); uv.push([px / AW, py / AH, (px + tw) / AW, (py + th) / AH]); px += tw; } py += th; ax.drawImage(art.vig, 0, py); const uvV = [0, py / AH, 128 / AW, (py + 228) / AH]; ax.drawImage(art.sh, 130, py); const uvS = [130 / AW, py / AH, 194 / AW, (py + 24) / AH];
  const tex = (src) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const tAtlas = tex(atlas), tGround = tex(art.ground);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const aQ = gl.getAttribLocation(pr, "aQ"); gl.enableVertexAttribArray(aQ); gl.vertexAttribPointer(aQ, 2, gl.FLOAT, false, 0, 0);
  const MAXI = 2 * n + 4, F = 12, data = new Float32Array(MAXI * F), ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  for (const [name, off] of [["iPos", 0], ["iUV", 4], ["iPose", 8]]) { const l = gl.getAttribLocation(pr, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, F * 4, off * 4); gl.vertexAttribDivisor(l, 1); }
  gl.uniform2f(gl.getUniformLocation(pr, "uRes"), W, H); gl.uniform1i(gl.getUniformLocation(pr, "uTex"), 0); gl.viewport(0, 0, W, H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const px1 = new Uint8Array(4);
  const put = (i, x, y, w, h, u, lean, sy, a) => { const o = i * F; data[o] = x; data[o + 1] = y; data[o + 2] = w; data[o + 3] = h; data[o + 4] = u[0]; data[o + 5] = u[1]; data[o + 6] = u[2]; data[o + 7] = u[3]; data[o + 8] = lean; data[o + 9] = sy; data[o + 10] = a; data[o + 11] = 0; };
  const info = gl.getExtension("WEBGL_debug_renderer_info"); art.glInfo = { renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), vendor: info ? gl.getParameter(info.UNMASKED_VENDOR_WEBGL) : "", maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE), version: gl.getParameter(gl.VERSION) };
  const draw = (t) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, ib); put(0, W / 2, H, W, H, [0, 0, 1, 1], 0, 1, 1); gl.bindTexture(gl.TEXTURE_2D, tGround); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, F); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);   // ground
    ord.sort((a, b) => mobs[a].y - mobs[b].y); let k = 0;
    for (const i of ord) { const m = mobs[i]; put(k++, m.x, m.y + th * 0.09, tw * 0.8, th * 0.18, uvS, 0, 1, 0.28); }   // shadows first (under every sprite)
    for (const i of ord) { const m = mobs[i], p = pose(m, t); put(k++, m.x, m.y, tw, th, uv[m.k], p.rot * th, p.sy, 1); }
    put(k++, W / 2, H, W, H, uvV, 0, 1, 1);   // vignette
    gl.bindTexture(gl.TEXTURE_2D, tAtlas); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, k * F); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, k);   // all of it in ONE draw call
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1);
  };
  draw.dispose = () => { gl.getExtension("WEBGL_lose_context")?.loseContext(); };
  return draw;
}

/** runs every arm for every crowd size; returns the result object (also resolves progress via cb(text)) */
export async function runSpike(e, host, cb = () => {}, o = {}) {
  const ns = o.ns || [60, 300, 600, 1200], secs = o.secs || 2.2, cssW = e.vw, cssH = e.vh, dpr = o.dpr || window.devicePixelRatio || 1, W = Math.round(cssW * dpr), H = Math.round(cssH * dpr), th = Math.round((o.spriteCss || 100) * dpr);
  const wasRunning = e.running; e.running = false; cancelAnimationFrame(e._raf); const art = makeArt(W, H, th);
  const out = { when: new Date().toISOString(), ua: navigator.userAgent, canvasPx: [W, H], dpr, spritePx: [art.tw, th], secsPerCase: secs, rows: [], gl: null, note: "ms = one full frame forced to complete (not vsync capped). 60 fps needs <= 16.67 ms. Only the A51 numbers decide." };
  const holder = document.createElement("div"); holder.style.cssText = "position:absolute;inset:0;z-index:96;background:#000"; host.append(holder);
  try {
    for (const arm of ["2D-old (rotate/scale)", "2D-strips (current)", "WebGL2 (instanced)"]) {
      for (const n of ns) {
        const cv = mk(W, H); cv.style.cssText = "width:100%;height:100%;display:block"; holder.replaceChildren(cv); const mobs = crowd(n, W, H, th); let draw;
        try { draw = arm.startsWith("WebGL2") ? armGL(cv, art, mobs) : arm2D(cv, art, mobs, arm.startsWith("2D-old") ? "old" : "strips"); } catch (err) { out.rows.push({ arm, n, error: String(err.message || err) }); continue; }
        if (!draw) { out.rows.push({ arm, n, error: "WebGL2 not available" }); continue; }
        if (arm.startsWith("WebGL2") && !out.gl) out.gl = art.glInfo;
        cb(`${arm}  ${n} mobs ...`); const ms = [], sub = []; let t = 0; const t0 = performance.now();
        for (let i = 0; performance.now() - t0 < secs * 1000; i++) { t += 1 / 60; const a = performance.now(); draw(t); const b = performance.now(); if (performance.now() - t0 > 400) ms.push(b - a); await tick(); }
        draw.dispose?.(); out.rows.push({ arm, n, frames: ms.length, frameMs: stat(ms), fpsEquiv: +(1000 / (ms.reduce((x, y) => x + y, 0) / ms.length)).toFixed(1) });
      }
    }
  } finally { holder.remove(); if (wasRunning) e.start(); }
  return out;
}
