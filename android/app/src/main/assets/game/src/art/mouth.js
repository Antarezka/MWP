// Main-menu wallpaper: the colossal beast slowly opens and closes its jaw.
// One WebGL quad draws the wallpaper and a small fragment-shader displacement drops the lower jaw: front of the mouth moves most, the hinge (right) stays,
// the stretched cavity darkens a little. Heavy and slow on purpose (about a 9 s breath), not a snap.
// Sharpness: the canvas backing store is the wallpaper window's REAL size in device pixels (CSS size x menu scale x devicePixelRatio, never more than the
// texture can fill), and the object-fit:cover crop is done in the shader, so the picture is resampled exactly once, 1 texel : ~1 pixel, instead of being
// drawn at the art's own size and stretched again by the compositor. Coordinates run in highp where the GPU has it (mediump UVs would jitter on a 2658 px texture).
// If WebGL is missing, the context is lost, or the user asks for reduced motion, the plain <img> stays.
const VS = "attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}";
const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;uniform sampler2D t;uniform float o;uniform float a;uniform vec2 s;uniform vec2 q;
float sm(float e0,float e1,float x){x=clamp((x-e0)/(e1-e0),0.,1.);return x*x*(3.-2.*x);}
void main(){
  vec2 u=q+v*s;                                      // canvas position -> wallpaper UV (cover crop)
  float wx=sm(.33,.38,u.x)*(1.-sm(.46,.82,u.x));   // jaw tip (left) .. hinge (right), in wallpaper UV
  float wy=sm(.31,.355,u.y)*(1.-sm(.385,.43,u.y)); // from the tooth line down to the chin
  float w=wx*wy, d=a*o*w;
  vec4 c=texture2D(t,vec2(u.x,u.y-d));
  c.rgb*=1.-.16*o*w;                                 // the opened gap is deeper
  gl_FragColor=c;
}`;

const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
/** 0..1 jaw opening for time t (seconds): open 3.1 s, hold, close 3.0 s, rest. */
export function jawOpen(t, period = 9) {
  const u = (t % period) / period;
  if (u < 0.34) return smooth(u / 0.34);
  if (u < 0.48) return 1;
  if (u < 0.82) return 1 - smooth((u - 0.48) / 0.34);
  return 0;
}

/** Backing-store size + cover crop for a window of (rw x rh) device pixels showing an (iw x ih) image at object-position (px, py). Pure, so it can be tested. */
export function coverPlan(rw, rh, iw, ih, px = 0.5, py = 0.55, maxPx = 4.6e6) {
  const aw = rw / rh, ai = iw / ih;
  const sx = aw > ai ? 1 : aw / ai, sy = aw > ai ? ai / aw : 1;        // visible share of the image (uv)
  let f = Math.min(1, (sx * iw) / rw, (sy * ih) / rh);                  // never render more pixels than the texture has
  f = Math.min(f, Math.sqrt(maxPx / (rw * rh)));
  return { w: Math.max(2, Math.round(rw * f)), h: Math.max(2, Math.round(rh * f)), sx, sy, ox: (1 - sx) * px, oy: (1 - sy) * py };
}

/** img: the loaded wallpaper <img>. Returns { stop, canvas } (stop is also called automatically when the menu leaves the DOM). */
export function startMouth(img, { amp = 0.0085, period = 9, fps = 30 } = {}) {
  const none = { stop() {} };
  try {
    if (!img || !img.parentNode || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches)) return none;
    const iw = img.naturalWidth || 643, ih = img.naturalHeight || 1329;
    const canvas = document.createElement("canvas");
    canvas.width = 2; canvas.height = 2; canvas.className = img.className; canvas.setAttribute("aria-hidden", "true");
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power", preserveDrawingBuffer: false });
    if (!gl) return none;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.uniform1i(gl.getUniformLocation(prog, "t"), 0); gl.uniform1f(gl.getUniformLocation(prog, "a"), amp);
    const uo = gl.getUniformLocation(prog, "o"), us = gl.getUniformLocation(prog, "s"), uq = gl.getUniformLocation(prog, "q");
    let open = 0;
    const draw = () => { gl.uniform1f(uo, open); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); canvas.dataset.open = open.toFixed(2); };
    /** Match the backing store to the window's real on-screen size (menu scale and devicePixelRatio included). */
    const sync = () => {
      const r = canvas.getBoundingClientRect(); if (!(r.width > 8 && r.height > 8)) return;
      const dpr = Math.min(3, window.devicePixelRatio || 1), pl = coverPlan(r.width * dpr, r.height * dpr, iw, ih);
      if (canvas.width !== pl.w || canvas.height !== pl.h) { canvas.width = pl.w; canvas.height = pl.h; }
      gl.viewport(0, 0, pl.w, pl.h); gl.uniform2f(us, pl.sx, pl.sy); gl.uniform2f(uq, pl.ox, pl.oy);
      canvas.dataset.px = `${pl.w}x${pl.h}`; draw();
    };
    img.parentNode.replaceChild(canvas, img);
    sync();

    let raf = 0, stopped = false, last = 0; const t0 = performance.now(), gap = 1000 / fps;
    const root = canvas.closest(".gmm") || canvas.parentNode, ro = typeof ResizeObserver === "function" ? new ResizeObserver(sync) : null; ro?.observe(root);
    const onResize = () => sync(); window.addEventListener("resize", onResize);
    const settle = setTimeout(sync, 750);                                  // after the card's entrance animation has finished scaling
    const stop = () => { if (stopped) return; stopped = true; cancelAnimationFrame(raf); clearTimeout(settle); ro?.disconnect(); window.removeEventListener("resize", onResize); try { gl.getExtension("WEBGL_lose_context")?.loseContext(); } catch { /* already gone */ } };
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); stop(); if (canvas.parentNode) canvas.parentNode.replaceChild(img, canvas); });
    const frame = (now) => {
      if (stopped) return;
      if (!canvas.isConnected) { stop(); return; }
      raf = requestAnimationFrame(frame);
      if (document.hidden || now - last < gap) return;
      last = now; open = jawOpen((now - t0) / 1000, period); draw();
    };
    raf = requestAnimationFrame(frame);
    return { stop, canvas };
  } catch (e) {
    console.warn("jaw animation unavailable", e);
    return none;
  }
}
