// Water layer (owner decision 14 Dec 2026): three.js + WebGL2 fragment shader, rendered at WORLD-PIXEL resolution (1 canvas px = 1 world unit) and blitted into the 2D world canvas with
// smoothing OFF, so the water is real pixel art (crisp blocks) and costs about 0.45 MP of fragment work per frame, whatever the screen density is.
//
// How the mirror works (owner's recipe, 14 Dec):
//   1. the game draws every reflecting object a SECOND time, upside down, into an extra picture (reflection canvas, world-pixel size). Each object is flipped at its OWN bottom line (its feet),
//      so the top of a tree ends up lowest in the water.
//   2. no water under the feet = no mirror image; the farther the water is below the feet, the weaker the image (strengthAt); the image also fades with its own depth (per-object gradient).
//   3. the shader reads that picture with a WHOLE-PIXEL wave offset  roff = floor(N.xy * vec2(5, 2) * amp + 0.5)  and a Schlick fresnel weight, so the mirror moves but stays pixel art.
//   4. rings: a leaf that falls into the water, a fish now and then, every footstep in the water, and rain (hashed rings all over the surface) each make a ring that also pushes the mirror.
// Everything else in the shader is the water itself: depth bands with ordered dithering, a visible riverbed in the shallows, caustic lines, drifting streaks, sparkles, lapping foam, wet bank.
// The data it needs from the area is one RGBA texture (R = signed distance to the shore in px, G = depth class, B = current speed) built from the tile grid by buildData().
import * as THREE from "../vendor/three/three.module.js";
import { T as TT } from "./world.js";
import { leafColourOf } from "./animate.js";

export const WATER3D = { status: "three-r187-webgl2", reflect: "flip-at-feet" };
const CS = 8, PAD = 8, MAXRIP = 16, MAXFISH = 4, SCR = 768;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// ------------------------------------------------------------------------------------------------ shader
const VERT = `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `
layout(location = 0) out highp vec4 fragColor;
uniform sampler2D uData; uniform sampler2D uRefl;
uniform vec2 uOrigin; uniform vec2 uSize; uniform vec2 uWorld; uniform vec4 uReflXf;
uniform float uTime; uniform float uRain; uniform float uSun; uniform float uFx; uniform float uRefK;
uniform vec2 uFlow; uniform vec4 uRip[${MAXRIP}]; uniform vec4 uFish[${MAXFISH}]; uniform vec3 uPal[6];
float h11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1.,0.)), f.x), mix(h21(i+vec2(0.,1.)), h21(i+vec2(1.,1.)), f.x), f.y); }
float fbm(vec2 p){ return vn(p)*.55 + vn(p*2.03+11.7)*.3 + vn(p*4.1+3.3)*.15; }
float bayer(vec2 p){ ivec2 q = ivec2(mod(p, 4.)); int i = q.x + q.y*4; float m[16] = float[16](0.,8.,2.,10., 12.,4.,14.,6., 3.,11.,1.,9., 15.,7.,13.,5.); return (m[i]+.5)/16.; }
void main(){
  vec2 px = vec2(floor(gl_FragCoord.x), uSize.y - 1. - floor(gl_FragCoord.y));
  vec2 wp = uOrigin + px;                                              // world pixel (integer)
  vec4 dt = texture(uData, (wp + .5) / uWorld);
  float sd = dt.r*255. - 128.;                                         // px, + = inside the water
  sd += (vn(wp*.045) - .5)*20. + (vn(wp*.13 + 7.) - .5)*7.;           // organic shoreline (tiles are only the coarse shape)
  if (sd < -11.) { fragColor = vec4(0.); return; }
  float cls = dt.g, spd = dt.b;
  float tq = floor(uTime*8.)/8., ts = floor(uTime*2.)/2.;               // pixel cadence
  // ---- rings (leaf / fish / step / splash) + rain rings
  float rb = 0.; vec2 rg = vec2(0.);
  for (int i = 0; i < ${MAXRIP}; i++) {
    vec4 r = uRip[i]; if (r.w <= 0.) continue; float age = uTime - r.z; if (age < 0. || age > r.w) continue;
    vec2 dd = (wp + .5 - r.xy)*vec2(1., 1.7); float rr = length(dd), rad = age*(13. + r.w*7.) + 1.5, fade = 1. - age/r.w; fade *= fade;
    float a = max(step(abs(rr - rad), 1.25), step(abs(rr - (rad - 5.5)), 1.0)*.6*step(6., rad)) * fade;
    rb += a; rg += dd/(rr + .001)*a;
  }
  if (uRain > .01) {
    vec2 cg = floor(wp/28.); float hh = h21(cg);
    if (hh < uRain) {
      float per = 1.1 + hh*1.4, ph = fract(uTime/per + h21(cg + 3.7));
      vec2 c = (cg + .5 + (vec2(h21(cg + 1.3), h21(cg + 9.1)) - .5)*.55)*28.;
      vec2 dd = (wp + .5 - c)*vec2(1., 1.7); float rr = length(dd), a = step(abs(rr - (ph*9. + .8)), 1.15)*(1. - ph);
      rb += a*.9; rg += dd/(rr + .001)*a*.8;
    }
  }
  // ---- body: depth bands (noise-warped, 3 px cells, ordered dither), flowing with the current
  vec2 drift = uFlow*spd*uTime*5.;
  float depth = min(clamp(sd/64., 0., 1.)*1.25, cls);
  vec2 qc = floor((wp - drift)/3.);
  float n1 = fbm(qc*.045 + ts*.07), n2 = vn(qc*.12 + vec2(ts*.11, 3.));
  float n3 = fbm(qc*.03 + 40. - ts*.03), q = depth*4.3 + (n1 - .5)*2.3 + (n2 - .5)*.9, fq = fract(q);
  float b = clamp(floor(q) + step(bayer(floor(wp/2.)), smoothstep(.5, 1., fq)), 0., 5.);
  vec3 col = uPal[int(b)];
  col = mix(col, vec3(.30, .66, .42), smoothstep(.6, .8, n3)*.28*(1. - depth*.6));
  // riverbed in the shallows (sand + gravel + pebbles), seen through the water
  float bedA = clamp(1. - depth/.36, 0., 1.);
  if (bedA > 0.) {
    vec2 bc = floor(wp/3.); float pb = h21(bc), gv = step(.7, vn(bc*.17)*.65 + pb*.35), peb = step(.93, h21(floor(wp/5.) + 4.1));
    vec3 bed = mix(vec3(.80, .74, .54), vec3(.55, .52, .43), gv); bed *= .84 + pb*.26; bed = mix(bed, vec3(.40, .38, .34), peb*.7);
    col = mix(col, bed*mix(vec3(1.), col*1.7, .3), bedA*.82);
  }
  // underwater plants (dark green clusters in the mid depths)
  float pl = step(.72, fbm(floor(wp/3.)*.07 + 40.))*step(.16, depth)*(1. - step(.6, depth));
  col = mix(col, vec3(.07, .30, .17), pl*.6);
  // fish shadows: a body ellipse + a tail wedge, pixel-quantised, only over water that is deep enough
  for (int i = 0; i < ${MAXFISH}; i++) {
    vec4 fs = uFish[i]; if (fs.w <= 0.) continue; vec2 d = wp + .5 - fs.xy; float ca = cos(fs.z), sa = sin(fs.z); vec2 l = vec2(ca*d.x + sa*d.y, -sa*d.x + ca*d.y)/fs.w;
    float body = step(length(vec2(l.x/7.5, l.y/2.8)), 1.), tail = step(-13., l.x)*step(l.x, -5.5)*step(abs(l.y), mix(.7, 3.2, clamp((-l.x - 5.5)/7., 0., 1.)));
    col = mix(col, uPal[5]*.55, max(body, tail)*.5*step(.22, depth));
  }
  // lily pads (one candidate per 56 px cell, some with a flower) - drawn before the mirror so the mirror and rings lie over them
  vec2 lc = floor(wp/56.); float lh = h21(lc + 17.);
  if (lh < .3 && depth > .28 && sd > 20.) {
    vec2 ctr = floor((lc + .25 + .5*vec2(h21(lc + 3.1), h21(lc + 8.7)))*56. + vec2(sin(uTime*.7 + lh*30.), cos(uTime*.6 + lh*20.))*1.3);
    vec2 d = wp + .5 - ctr, dd = d*vec2(1., 1.25); float R = 5.5 + 4.*h21(lc + 5.5), r = length(dd), ang = atan(dd.y, dd.x), na = h21(lc + 1.)*6.28318 - 3.14159;
    float notch = step(abs(mod(ang - na + 3.14159, 6.28318) - 3.14159), .3), pad = step(r, R)*(1. - notch), rim = step(R - 1.6, r)*pad;
    float sh = step(length((d - vec2(1., 2.))*vec2(1., 1.25)), R)*(1. - pad);
    col = mix(col, col*.55, sh*.7); col = mix(col, mix(vec3(.15, .40, .20), vec3(.34, .64, .30), rim + .35*step(.55, vn(d*.35))), pad);
    if (h21(lc + 9.) < .4 && pad > 0.) { float fr = length(d - vec2(1., -1.)); col = mix(col, vec3(.98, .6, .7), step(fr, 3.2)); col = mix(col, vec3(.99, .86, .55), step(fr, 1.2)); }
  }
  // caustic net (two noises crossing) + drifting streaks + sparkles
  vec2 cq = floor(wp/2.); float cau = step(abs(vn(cq*.085 + vec2(tq*.4, -tq*.3)) - vn(cq*.15 + vec2(-tq*.35, tq*.5) + 9.)), .026);
  col += cau*.2*(1. - depth*.8)*max(uSun, .35);
  float row = floor(wp.y/3.), rs = h11(row*1.37);
  float st = step(.955, vn(vec2(wp.x*.055 - uTime*(.35 + rs*.5)*(.25 + spd) + rs*40., row*2.3 + rs)));
  col = mix(col, vec3(.78, .94, .95), st*.42*(.4 + .6*smoothstep(.1, .5, depth)));
  col += step(.9965, h21(floor(wp/2.) + floor(uTime*7.)*vec2(13.1, 7.7)))*.55*uSun*step(.2, depth);
  // ---- the mirror: wave normal -> whole-pixel offset (owner's code) + schlick fresnel
  vec2 qw = floor(wp/2.)*2. - uFlow*spd*tq*10.;
  vec2 g = vec2(cos(qw.x*.11 + tq*1.9), cos(qw.y*.17 + tq*1.4))*.45 + vec2(cos((qw.x + qw.y)*.06 - tq*1.2), cos((qw.y - qw.x)*.05 + tq*.9))*.35 + (vec2(vn(qw*.08 + tq), vn(qw*.08 + 31. - tq)) - .5)*.9;
  g *= uFx*(.35 + .65*spd); g += rg*.9*step(.5, rb);
  vec3 N = normalize(vec3(g*.7, 1.));
  float F = .02 + .98*pow(1. - clamp(dot(N, vec3(0., 0., 1.)), 0., 1.), 5.);
  F = clamp(F*4. + mix(.5, .26, clamp(px.y/uSize.y, 0., 1.))*uRefK, 0., 1.);
  vec2 roff = floor(N.xy*vec2(5., 2.)*uFx + .5);
  vec4 rf = texture(uRefl, (wp + roff - uReflXf.xy + .5)*uReflXf.zw);
  vec3 rcol = mix(rf.rgb, col, .2)*(1. - .22*depth);
  col = mix(col, rcol, rf.a*F*smoothstep(0., 10., sd));
  col = mix(col, vec3(.86, .97, .98), clamp(rb, 0., 1.)*.55);
  // ---- shore: lapping foam + wet lip in the water, damp darkening on the bank (no hard line)
  float alpha = 1.;
  if (sd < 0.) { float k = smoothstep(-11., 0., sd); alpha = k*k*.24; col = vec3(.15, .12, .07); }
  else {
    float lap = .5 + .5*sin(wp.x*.13 + uTime*1.6 + vn(wp*.05)*6.);
    col = mix(col, vec3(.93, .97, .92), step(sd, 1.2 + 2.0*lap)*step(.5, vn(floor(wp/2.)*.35 + ts*.2))*.8);
    col = mix(col, uPal[0]*1.05, smoothstep(4., 0., sd)*.22);
  }
  fragColor = vec4(col*alpha, alpha);
}`;

// ------------------------------------------------------------------------------------------------ area data
const dist = (src, w, h) => {   // 3-4 chamfer distance (texels * 3) to the nearest "src" texel
  const INF = 1e6, d = new Int32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = src[i] ? 0 : INF;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let v = d[i]; if (!v) continue; if (x) v = Math.min(v, d[i - 1] + 3); if (y) { v = Math.min(v, d[i - w] + 3); if (x) v = Math.min(v, d[i - w - 1] + 4); if (x < w - 1) v = Math.min(v, d[i - w + 1] + 4); } d[i] = v; }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let v = d[i]; if (!v) continue; if (x < w - 1) v = Math.min(v, d[i + 1] + 3); if (y < h - 1) { v = Math.min(v, d[i + w] + 3); if (x < w - 1) v = Math.min(v, d[i + w + 1] + 4); if (x) v = Math.min(v, d[i + w - 1] + 4); } d[i] = v; }
  return d;
};
const blur = (a, w, h, r, passes = 2) => {   // separable box blur (rounds the corners of the tile shape)
  const t = new Float32Array(a.length);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x <= r; x++) s += a[o + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[o + x] = s / (2 * r + 1); s += a[o + clamp(x + r + 1, 0, w - 1)] - a[o + clamp(x - r, 0, w - 1)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / (2 * r + 1); s += t[clamp(y + r + 1, 0, h - 1) * w + x] - t[clamp(y - r, 0, h - 1) * w + x]; } }
  }
  return a;
};
const DEPTH_OF = { [TT.WATER]: 1, [TT.POND]: 0.95, [TT.SHALLOW]: 0.34 }, FLOW_OF = { [TT.WATER]: 1, [TT.POND]: 0.1, [TT.SHALLOW]: 0.75 };

/** RGBA data texture of one area: R = signed distance to the shore (px + 128), G = depth class, B = current speed. Outside the map the edge tile is repeated (no bank at the map border). */
export function buildData(world) {
  const { cols, rows, tile } = world, W = world.waterTypes, N = tile / CS, w = cols * N, h = rows * N, tiles = world.tiles;
  const at = (c, r) => tiles[clamp(r, 0, rows - 1) * cols + clamp(c, 0, cols - 1)];
  const wet = new Uint8Array(w * h), land = new Uint8Array(w * h), cls = new Float32Array(w * h), spd = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = at((x / N) | 0, (y / N) | 0), i = y * w + x, isW = W.includes(t); wet[i] = isW ? 1 : 0; land[i] = isW ? 0 : 1; cls[i] = isW ? DEPTH_OF[t] ?? 1 : 0.34; spd[i] = isW ? FLOW_OF[t] ?? 0.5 : 0; }
  const dIn = dist(land, w, h), dOut = dist(wet, w, h), sd = new Float32Array(w * h);
  for (let i = 0; i < sd.length; i++) sd[i] = wet[i] ? (dIn[i] / 3 - 0.5) * CS : -(dOut[i] / 3 - 0.5) * CS;
  blur(sd, w, h, 2); blur(cls, w, h, 3); blur(spd, w, h, 3);
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < sd.length; i++) { data[i * 4] = clamp(Math.round(sd[i] + 128), 0, 255); data[i * 4 + 1] = clamp(Math.round(cls[i] * 255), 0, 255); data[i * 4 + 2] = clamp(Math.round(spd[i] * 255), 0, 255); data[i * 4 + 3] = 255; }
  return { data, w, h };
}

// ------------------------------------------------------------------------------------------------ the layer
export function createWater() {
  const canvas = document.createElement("canvas");
  let renderer; try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power", premultipliedAlpha: true }); } catch { return null; }
  renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0);
  const refl = document.createElement("canvas"), rctx = refl.getContext("2d"), scratch = document.createElement("canvas"), sctx = scratch.getContext("2d");
  scratch.width = SCR; scratch.height = SCR;
  const reflTex = new THREE.CanvasTexture(refl); reflTex.minFilter = reflTex.magFilter = THREE.NearestFilter; reflTex.generateMipmaps = false; reflTex.flipY = false;
  const fishU = Array.from({ length: MAXFISH }, () => new THREE.Vector4(0, 0, 0, 0)), rip = Array.from({ length: MAXRIP }, () => new THREE.Vector4(0, 0, 0, 0)), pal = Array.from({ length: 6 }, () => new THREE.Vector3());
  const uniforms = {
    uData: { value: null }, uRefl: { value: reflTex }, uOrigin: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2(1, 1) }, uWorld: { value: new THREE.Vector2(1, 1) }, uReflXf: { value: new THREE.Vector4() },
    uTime: { value: 0 }, uRain: { value: 0 }, uSun: { value: 1 }, uFx: { value: 1 }, uRefK: { value: 1.7 }, uFlow: { value: new THREE.Vector2(1, 0) }, uRip: { value: rip }, uFish: { value: fishU }, uPal: { value: pal },
  };
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms, depthTest: false, depthWrite: false });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  const W = { lost: false, canvas, ox: 0, oy: 0, w: 0, h: 0, world: null, tex: null, trees: [], leaves: [], fish: [], swim: [], ripN: 0, stepAcc: 0, nextLeaf: 0.6, nextFish: 2.5, wasWet: false, texCache: new WeakMap() };
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); W.lost = true; });
  const rnd = Math.random;

  const wetAt = (c, r) => { const w = W.world; if (!w || c < 0 || r < 0 || c >= w.cols || r >= w.rows) return false; return w.waterTypes.includes(w.tiles[r * w.cols + c]); };
  const deepAt = (c, r) => { const w = W.world; if (!w || c < 0 || r < 0 || c >= w.cols || r >= w.rows) return false; const t = w.tiles[r * w.cols + c]; return t === TT.WATER || t === TT.POND; };
  const addRipple = (x, y, life, t0 = W.time) => { const v = rip[W.ripN++ % MAXRIP]; v.set(Math.round(x), Math.round(y), t0, life); };

  Object.defineProperty(W, "ready", { get: () => !W.lost && !!W.world });
  Object.assign(W, {
    /** switch to another area: builds (and caches) its data texture, palette, current direction and the list of trees that can drop leaves into the water */
    setWorld(world) {
      if (W.world === world) return; W.world = world; if (!world?.waterTypes) return;
      let e = W.texCache.get(world);
      if (!e) { const { data, w, h } = buildData(world), tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.generateMipmaps = false; tex.needsUpdate = true; e = { tex }; W.texCache.set(world, e); }
      W.tex = e.tex; uniforms.uData.value = e.tex; uniforms.uWorld.value.set(world.cols * world.tile, world.rows * world.tile);
      const P = world.pal || [], bt = P[4] ? rgb(P[4]) : null, vid = ["#a8c78a", "#63a57c", "#2f9a8c", "#106b78", "#0d496a", "#082f48"].map(rgb);   // measured from the owner's water video (14 Dec); the biome water colour tints it 18 %
      vid.forEach((c, i) => { const m = bt ? mix3(c, bt, i > 1 ? 0.18 : 0.06) : c; pal[i].set(m[0], m[1], m[2]); });
      const f = { E: [1, 0], W: [-1, 0], S: [0, 1], N: [0, -1] }[world.flowDir || "E"]; uniforms.uFlow.value.set(f[0], f[1]);
      W.trees = []; const T = world.tile;
      for (const pr of world.props || []) { if (!/^tree_/.test(pr.name)) continue; const c = Math.floor(pr.x / T), r = Math.floor(pr.y / T); for (let k = 0; k <= 3; k++) if (wetAt(c, r + k)) { W.trees.push({ pr, c, r: r + k }); break; } }
      for (let i = 0; i < MAXRIP; i++) rip[i].set(0, 0, 0, 0); W.leaves.length = 0; W.fish.length = 0; W.swim.length = 0; for (const v of fishU) v.set(0, 0, 0, 0);
    },
    /** is any water inside the view?  (cheap tile scan) */
    hasWater(view) {
      const w = W.world; if (!w?.waterTypes) return false; const T = w.tile, c0 = Math.max(0, Math.floor(view.x0 / T) - 1), c1 = Math.min(w.cols - 1, Math.floor(view.x1 / T) + 1), r0 = Math.max(0, Math.floor(view.y0 / T) - 1), r1 = Math.min(w.rows - 1, Math.floor(view.y1 / T) + 1);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (w.waterTypes.includes(w.tiles[r * w.cols + c])) return true; return false;
    },
    /** 0..1: how much of an object's mirror image reaches the water.  No water under the feet (within ~2.6 tiles below) = 0; farther water = weaker. */
    strengthAt(x, y) {
      const w = W.world; if (!w) return 0; const T = w.tile, c = Math.floor(x / T), r = Math.floor(y / T);
      for (let k = 0; k <= 4; k++) if (wetAt(c, r + k)) { const d = k === 0 ? 0 : (r + k) * T - y; return clamp(1 - d / (3.4 * T), 0, 1) ** 1.1; }
      return 0;
    },
    /** size the canvases for this view (origin = floor of the camera, so the water never swims against the world) and start a fresh reflection picture */
    begin(view, time, sunA, rain) {
      const ox = Math.floor(view.x0), oy = Math.floor(view.y0), w = Math.ceil(view.x1) - ox + 1, h = Math.ceil(view.y1) - oy + 1;
      if (w !== W.w || h !== W.h) { W.w = w; W.h = h; renderer.setSize(w, h, false); refl.width = w + 2 * PAD; refl.height = h + 2 * PAD; reflTex.dispose(); uniforms.uSize.value.set(w, h); uniforms.uReflXf.value.z = 1 / refl.width; uniforms.uReflXf.value.w = 1 / refl.height; }
      W.ox = ox; W.oy = oy; W.time = time; uniforms.uOrigin.value.set(ox, oy); uniforms.uReflXf.value.x = ox - PAD; uniforms.uReflXf.value.y = oy - PAD;
      uniforms.uTime.value = time; uniforms.uSun.value = Math.max(0.25, sunA); uniforms.uRain.value = rain || 0;
      rctx.setTransform(1, 0, 0, 1, 0, 0); rctx.clearRect(0, 0, refl.width, refl.height); rctx.setTransform(1, 0, 0, 1, -(ox - PAD), -(oy - PAD));
    },
    /** draw one object's mirror: drawFn(ctx) paints the object in WORLD coordinates (feet at x, y); it is flipped at y, faded along its own height, weighted by `s` (strengthAt) */
    reflect(drawFn, x, y, w, h, s) {
      if (s <= 0.03) return; const R = Math.min(SCR / 2, Math.ceil(w * 0.75) + 8), H = Math.min(SCR, Math.ceil(h * 1.05) + 8);
      sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, 2 * R, H); sctx.setTransform(1, 0, 0, -1, R - x, y); drawFn(sctx);
      sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.globalCompositeOperation = "destination-in";
      const g = sctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(0.35, "rgba(0,0,0,.72)"); g.addColorStop(1, "rgba(0,0,0,.08)"); sctx.fillStyle = g; sctx.fillRect(0, 0, 2 * R, H); sctx.globalCompositeOperation = "source-over";
      rctx.globalAlpha = Math.min(0.95, s); rctx.drawImage(scratch, 0, 0, 2 * R, H, Math.round(x - R), Math.round(y), 2 * R, H); rctx.globalAlpha = 1;
    },
    /** run the shader into the internal canvas */
    render() { reflTex.needsUpdate = true; renderer.render(scene, cam); },
    /** blit into the world canvas (world transform active): 1 canvas px = 1 world unit, nearest-neighbour */
    blit(c) { const sm = c.imageSmoothingEnabled; c.imageSmoothingEnabled = false; c.drawImage(canvas, 0, 0, W.w, W.h, W.ox, W.oy, W.w, W.h); c.imageSmoothingEnabled = sm; },
    /** ring + leaf + fish sources (called once per frame while water is on screen) */
    update(eng, dt) {
      W.time = eng.time;
      const w = W.world, T = w.tile, p = eng.player, t = eng.time, wet = wetAt(Math.floor(p.x / T), Math.floor(p.y / T));
      if (wet) { if (!W.wasWet) { addRipple(p.x, p.y - 2, 1.9); addRipple(p.x, p.y - 2, 1.4, t + 0.14); } if (p.moving) { W.stepAcc += dt; if (W.stepAcc > 0.3) { W.stepAcc = 0; addRipple(p.x, p.y - 2, 1.1); } } } W.wasWet = wet;
      const inView = (x, y) => x > eng.cam.x - 40 && x < eng.cam.x + eng.vw / eng.zoom + 40 && y > eng.cam.y - 40 && y < eng.cam.y + eng.vh / eng.zoom + 40;
      if ((W.nextLeaf -= dt) < 0) {   // a leaf drops from a tree that stands by the water, lands, makes a ring, floats a while
        W.nextLeaf = 1.2 + rnd() * 2.2; const vis = W.trees.filter((q) => inView(q.pr.x, q.pr.y + 120)); const q = vis[Math.floor(rnd() * vis.length)];
        if (q && W.leaves.length < 8) { const tx = q.pr.x + (rnd() - 0.5) * 70, ty = (q.r + 0.2 + rnd() * 0.6) * T; if (wetAt(Math.floor(tx / T), Math.floor(ty / T))) W.leaves.push({ x0: q.pr.x + (rnd() - 0.5) * q.pr.w * 0.4, y0: q.pr.y - q.pr.h * (0.45 + rnd() * 0.3), tx, ty, t0: t, dur: 1.3 + rnd() * 0.9, ph: rnd() * 6, col: leafColourOf(q.pr.name), landed: false }); }
      }
      if ((W.nextFish -= dt) < 0) {   // a fish breaks the surface in deep water
        W.nextFish = 3 + rnd() * 4.5;
        for (let k = 0; k < 14; k++) { const x = eng.cam.x + (0.1 + rnd() * 0.8) * eng.vw / eng.zoom, y = eng.cam.y + (0.1 + rnd() * 0.8) * eng.vh / eng.zoom; if (deepAt(Math.floor(x / T), Math.floor(y / T)) && deepAt(Math.floor((x + 40) / T), Math.floor(y / T)) && deepAt(Math.floor((x - 40) / T), Math.floor(y / T))) { addRipple(x, y, 2.2, t); addRipple(x + (rnd() - 0.5) * 8, y + 1, 1.5, t + 0.3); W.fish.push({ x, y, t0: t }); break; } }
      }
      // fish shadows swim slowly through the deep water near the camera (they turn away from the shore)
      { const cx0 = eng.cam.x, cy0 = eng.cam.y, vw = eng.vw / eng.zoom, vh = eng.vh / eng.zoom;
        while (W.swim.length < MAXFISH) { let ok = false; for (let k = 0; k < 24 && !ok; k++) { const x = cx0 + rnd() * vw, y = cy0 + rnd() * vh; if (deepAt(Math.floor(x / T), Math.floor(y / T)) && deepAt(Math.floor((x + 30) / T), Math.floor(y / T))) { W.swim.push({ x, y, a: rnd() * 6.28, sp: 9 + rnd() * 9, sc: 0.8 + rnd() * 0.7, tw: rnd() * 6 }); ok = true; } } if (!ok) break; }
        W.swim.forEach((f, i) => { f.tw += dt; f.a += Math.sin(f.tw * 0.9 + i) * dt * 0.6; const nx = f.x + Math.cos(f.a) * f.sp * dt, ny = f.y + Math.sin(f.a) * f.sp * dt * 0.8;
          if (deepAt(Math.floor((nx + Math.cos(f.a) * 24) / T), Math.floor((ny + Math.sin(f.a) * 24) / T))) { f.x = nx; f.y = ny; } else f.a += dt * 2.4;
          if (f.x < cx0 - 260 || f.x > cx0 + vw + 260 || f.y < cy0 - 260 || f.y > cy0 + vh + 260) { W.swim[i] = null; }
          fishU[i].set(Math.round(f.x), Math.round(f.y), f.a, f.sc); });
        W.swim = W.swim.filter(Boolean); for (let i = W.swim.length; i < MAXFISH; i++) fishU[i].set(0, 0, 0, 0); }
      for (const L of W.leaves) if (!L.landed && t - L.t0 >= L.dur) { L.landed = true; L.tl = t; addRipple(L.tx, L.ty, 1.7, t); }
      W.leaves = W.leaves.filter((L) => !L.landed || t - L.tl < 3); W.fish = W.fish.filter((f) => t - f.t0 < 0.5);
    },
    /** leaves in the air / floating, fish jump: small pixel sprites over the water (drawn after the objects) */
    drawOverlay(c, t) {
      c.save(); c.imageSmoothingEnabled = false;
      for (const L of W.leaves) {
        let x, y, a = 1; if (!L.landed) { const u = (t - L.t0) / L.dur; x = L.x0 + (L.tx - L.x0) * u + Math.sin(u * 9 + L.ph) * 8 * (1 - u); y = L.y0 + (L.ty - L.y0) * u * u; } else { const u = (t - L.tl) / 3; x = L.tx + u * 6; y = L.ty; a = 1 - u * u; }
        c.globalAlpha = a; c.fillStyle = L.col; c.fillRect(Math.round(x) - 2, Math.round(y), 4, 2); c.fillStyle = "rgba(0,0,0,.28)"; c.fillRect(Math.round(x) - 1, Math.round(y) + 1, 2, 1);
      }
      for (const f of W.fish) { const u = (t - f.t0 - 0.02) / 0.4; if (u < 0 || u > 1) continue; const y = f.y - Math.sin(u * Math.PI) * 11, x = f.x + (u - 0.5) * 12; c.globalAlpha = 1; c.fillStyle = "#c9dde2"; c.fillRect(Math.round(x) - 3, Math.round(y), 6, 2); c.fillStyle = "#7fa0aa"; c.fillRect(Math.round(x) - 3, Math.round(y) + 2, 5, 1); c.fillStyle = "#e8f4f4"; c.fillRect(Math.round(x) + 3, Math.round(y) - 1, 1, 2); }
      c.restore();
    },
    dispose() { try { for (const e of [reflTex, W.tex]) e?.dispose(); mat.dispose(); renderer.dispose(); canvas.width = canvas.height = 0; } catch { /* already gone */ } },
  });
  return W;
}
