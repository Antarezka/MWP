// Main-menu wallpaper: the colossal beast slowly opens and closes its jaw.
// One WebGL quad draws the wallpaper (same placement as the <img>: the canvas takes its class, so object-fit / object-position still apply) and a small
// fragment-shader displacement drops the lower jaw: front of the mouth moves most, the hinge (right) stays, the stretched cavity darkens a little.
// Heavy and slow on purpose (about a 9 s breath), not a snap. If WebGL is missing, the context is lost, or the user asks for reduced motion, the plain <img> stays.
const VS = "attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}";
const FS = `precision mediump float;varying vec2 v;uniform sampler2D t;uniform float o;uniform float a;
float sm(float e0,float e1,float x){x=clamp((x-e0)/(e1-e0),0.,1.);return x*x*(3.-2.*x);}
void main(){
  float wx=sm(.33,.38,v.x)*(1.-sm(.46,.82,v.x));   // jaw tip (left) .. hinge (right), in wallpaper UV
  float wy=sm(.31,.355,v.y)*(1.-sm(.385,.43,v.y)); // from the tooth line down to the chin
  float w=wx*wy, d=a*o*w;
  vec4 c=texture2D(t,vec2(v.x,v.y-d));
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

/** img: the loaded wallpaper <img>. Returns { stop } (stop is also called automatically when the menu leaves the DOM). */
export function startMouth(img, { amp = 0.0085, period = 9, fps = 30 } = {}) {
  const none = { stop() {} };
  try {
    if (!img || !img.parentNode || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches)) return none;
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || 643; canvas.height = img.naturalHeight || 1329; canvas.className = img.className; canvas.setAttribute("aria-hidden", "true");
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
    const uo = gl.getUniformLocation(prog, "o");
    gl.viewport(0, 0, canvas.width, canvas.height);
    const draw = (open) => { gl.uniform1f(uo, open); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); canvas.dataset.open = open.toFixed(2); };
    draw(0);
    img.parentNode.replaceChild(canvas, img);

    let raf = 0, stopped = false, last = 0; const t0 = performance.now(), gap = 1000 / fps;
    const stop = () => { if (stopped) return; stopped = true; cancelAnimationFrame(raf); try { gl.getExtension("WEBGL_lose_context")?.loseContext(); } catch { /* already gone */ } };
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); stopped = true; cancelAnimationFrame(raf); if (canvas.parentNode) canvas.parentNode.replaceChild(img, canvas); });
    const frame = (now) => {
      if (stopped) return;
      if (!canvas.isConnected) { stop(); return; }
      raf = requestAnimationFrame(frame);
      if (document.hidden || now - last < gap) return;
      last = now; draw(jawOpen((now - t0) / 1000, period));
    };
    raf = requestAnimationFrame(frame);
    return { stop, canvas };
  } catch (e) {
    console.warn("jaw animation unavailable", e);
    return none;
  }
}
