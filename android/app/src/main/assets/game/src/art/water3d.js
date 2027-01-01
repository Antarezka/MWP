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
import * as THREE from "../vendor/three/three.water.js";
import { T as TT } from "./world.js";
import { leafColourOf } from "./animate.js";
import { createCanvas } from "./paint.js";
import { WATER_PRESET as PR } from "./water_preset.js";

export const WATER3D = { status: "three-r187-webgl2", reflect: "flip-at-feet" };
const CS = 8, PAD = 8, MAXRIP = 16, MAXFISH = 8, MAXOBS = 7, SCR = 1024;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fr = (v) => v - Math.floor(v);
const jh21 = (x, y) => { let a = fr(x * 0.1031), b = fr(y * 0.1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };   // twin of h21 in the shader
const jvn = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); const a = jh21(ix, iy), b = jh21(ix + 1, iy), c = jh21(ix, iy + 1), d = jh21(ix + 1, iy + 1), m1 = a + (b - a) * fx; return m1 + (c + (d - c) * fx - m1) * fy; };   // twin of vn
/** how deep the water is on the hero's body, in px above the feet: ankle in the shallows, half the body near the deep edge (about 50 px), never more (deeper tiles are blocked: "Too deep") */
const wadeOf = (d) => 3 * sstep(0, 0.1, d) + 47 * sstep(0.22, 0.7, d);

// ------------------------------------------------------------------------------------------------ shader
const VERT = `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `
layout(location = 0) out highp vec4 fragColor;
uniform vec4 uRBox[24]; uniform int uRN;
uniform sampler2D uCliff; uniform float uCliffOn; uniform sampler2D uGrit; uniform float uGritOn; uniform vec3 uLight; uniform float uSunK; uniform sampler2D uData; uniform sampler2D uWall; uniform sampler2D uRefl; uniform sampler2D uFlowMap; uniform float uHeroWL; uniform sampler2D uReflH; uniform vec4 uHeroPic; uniform sampler2D uMir; uniform vec2 uMirK; uniform float uMirOn;
uniform vec2 uOrigin; uniform vec2 uSize; uniform vec2 uWorld; uniform vec4 uReflXf; uniform vec2 uGL; uniform float uK;   // uGL = the GL canvas in cells, uK = world px per cell (1 = full resolution; 1.5 / 2 = the water pass at 2/3 / 1/2 resolution, nearest-upscaled)
uniform float uTime; uniform float uFT; uniform float uFK; uniform float uRise; uniform float uRain; uniform float uSun; uniform float uFx; uniform float uRefK;
uniform vec2 uFlow; uniform vec4 uRip[${MAXRIP}]; uniform vec4 uFish[${MAXFISH*2}]; uniform vec4 uObs[${MAXOBS}]; uniform vec4 uHero; uniform vec4 uHeroD; uniform vec3 uDirt; uniform vec3 uPal[8]; uniform vec4 uTrail[20]; uniform vec4 uTrailBox; uniform vec2 uTrailP; uniform vec4 uPush; uniform vec3 uFoam; uniform float uBands, uDither, uReflS, uReflD, uClar, uFishVis, uStreak, uFoamI, uCaus, uGlint, uStreakF, uTurb, uEddy, uEddyF, uPart;
float h11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1.,0.)), f.x), mix(h21(i+vec2(0.,1.)), h21(i+vec2(1.,1.)), f.x), f.y); }
// the studio's asymmetric shoreline swash (Studio 3, note 3): rushes up fast, hangs a moment at the crest, drains back slowly
float swashP(float ph){ float p = fract(ph); return smoothstep(0., .28, p)*(1. - smoothstep(.36, .96, p)); }
float swashAdv(float ph){ float p = fract(ph); return smoothstep(0., .08, p)*(1. - smoothstep(.26, .40, p)); }
float fbm(vec2 p){ return vn(p)*.55 + vn(p*2.03+11.7)*.3 + vn(p*4.1+3.3)*.15; }
float bayer(vec2 p){ ivec2 q = ivec2(mod(p, 4.)); int i = q.x + q.y*4; float m[16] = float[16](0.,8.,2.,10., 12.,4.,14.,6., 3.,11.,1.,9., 15.,7.,13.,5.); return (m[i]+.5)/16.; }
// the cliff wall's colour at height u (px above its foot) of a wall Hl px tall; used for the wall itself and for its mirror in the water
vec3 cliffCol(vec2 wp, float u, float Hl) {
  float v = clamp(u/Hl, 0., 1.), toLip = Hl - u; vec2 cp = floor(wp/2.); vec3 dirt = uDirt;
  if (uCliffOn > .5) {   // PixelLab rock strip (game-art/water/cliff.png, prompt only): one fixed along-shore axis, the wall's height maps to the strip's height
    vec3 t = texture(uCliff, vec2((wp.x*.85 + wp.y*.5)/128., clamp(1. - (u + max(0., 32. - Hl)*.5)/max(Hl, 32.), .015, .985))).rgb;
    float l = dot(t, vec3(.3, .59, .11)); t = mix(vec3(l), t, .46); t *= mix(vec3(1.), dirt/max(dot(dirt, vec3(.3, .59, .11)), .05), .28)*.9;   // muted like the game's own boulders, tinted towards the area's soil
    t *= .86 + .2*vn(wp*.021);
    t = mix(t, t*1.2 + .05, step(toLip, 1.5));                                                                               // sunlit lip
    t = mix(t, vec3(.27, .41, .17), step(toLip, 4.)*step(1.5, toLip)*step(.46, h21(vec2(floor(wp.x/2.), 5.))));             // grass over the edge
    return t*(1. - .38*smoothstep(.3, 0., v));
  }
      vec3 cc = mix(dirt*.40, dirt*.95, smoothstep(0., .9, v));
      cc *= .84 + .16*step(.5, fract(floor(u/3.)*.37 + h11(floor(wp.x/11.))*.6));                                           // strata
      cc = mix(cc, dirt*.28, step(.88, h21(vec2(floor(wp.x/3.), floor(u/6.))))*step(.15, v)*.85);                           // cracks
      cc = mix(cc, vec3(.60, .56, .48), step(.95, h21(cp + 7.3))*step(.25, v)*step(v, .85)*.8);                              // stones set in the wall
      cc = mix(cc, dirt*.26, step(.84, h21(vec2(floor(wp.x/2.), 11.)))*step(.6, v));                                         // roots hanging from the lip
      cc = mix(cc, dirt*1.22 + .05, step(toLip, 2.));                                                                          // sunlit lip
      cc = mix(cc, vec3(.27, .41, .17), step(toLip, 4.)*step(1.5, toLip)*step(.42, h21(vec2(floor(wp.x/2.), 5.))));          // grass fringe over the edge
      cc = mix(cc, dirt*.22, smoothstep(.2, 0., v)*.75);                                                                       // wet, dark foot
  return cc;
}
// ---- rock surface (owner 30 Dec): procedural noise, normal map, roughness map and ambient occlusion, live, following the sun.  Height = the rock strip's own light and dark + the PixelLab grit (cracks, pebbles) + soft lumps.
float gritAt(vec2 p){ return uGritOn > .5 ? texture(uGrit, p/96.).r : .5; }
float rockH(float ax, float u, float Hl) {
  vec3 t = texture(uCliff, vec2(ax/128., clamp(1. - (u + max(0., 32. - Hl)*.5)/max(Hl, 32.), .015, .985))).rgb;
  return dot(t, vec3(.3, .59, .11))*uCliffOn + gritAt(vec2(ax, u*1.5))*.55 + vn(vec2(ax, u)*.22)*.35;
}
vec3 sandy(vec3 c, vec2 wp) { c *= 1. + (h21(floor(wp)) - .5)*.11; return mix(c, c*1.22 + vec3(.05, .035, .0), step(.955, h21(floor(wp) + 31.))); }   // flat -> sand grain
// wall face: returns the lit colour; gl = the specular glint (added after the wet darkening).  bx = the face's own lean left/right, wet = height of the wet foot
vec3 cliffLit(vec3 col, vec2 wp, float u, float Hl, float bx, float wet, out float gl) {
  float ax = wp.x*.85 + wp.y*.5, toLip = Hl - u;
  float hc = rockH(ax, u, Hl), hl = rockH(ax - 1., u, Hl), hr = rockH(ax + 1., u, Hl), hd = rockH(ax, u - 1., Hl), hu = rockH(ax, u + 1., Hl);
  vec3 N = normalize(vec3((hl - hr)*1.1 + bx*.6, (hd - hu)*1.1, 1.));
  col = sandy(col, wp);
  col *= mix(1.06, clamp(max(dot(N, uLight), 0.)/uLight.z, .62, 1.5)*1.06, .35 + .55*uSunK);
  // ambient occlusion: cavities, cracks, the shade under the grass lip, the contact with the water, the ends and joints of a wall
  float ao = 1. - clamp(((hl + hr + hd + hu)*.25 - hc)*1.4, 0., .4);
  if (gritAt(vec2(ax, u*1.5)) < .27) ao *= .8;
  ao *= 1. - .24*step(4., toLip)*(1. - smoothstep(4., 11., toLip));
  ao *= mix(.76, 1., smoothstep(0., max(8., Hl*.42), u));
  ao *= 1. - .2*max(step(texture(uWall, (wp + vec2(-5.5, 0.) + .5)/uWorld).a, .5), step(texture(uWall, (wp + vec2(5.5, 0.) + .5)/uWorld).a, .5));
  col *= ao;
  // roughness map: the damp foot is smooth and glossy, dry rock is matte, the grass on the lip does not shine at all
  float damp = 1. - smoothstep(wet, wet + max(7., Hl*.32), u), rough = mix(.9, .14, damp); if (col.g > col.r*1.12) rough = 1.;
  gl = pow(max(dot(N, normalize(uLight + vec3(0., 0., 1.))), 0.), mix(38., 5., rough))*(1. - rough)*(1. - rough)*.8*max(uSunK, .25)*ao;
  return col;
}
// water creatures as black silhouettes (owner 16 Dec).  l = position in the creature's own frame (x forward), g = grow margin in px (soft shadow edge)
float crit(vec2 l, float kd, float beat, float g){
  if (kd < 1.5) { float s = kd < .5 ? 1. : .72; l /= s; g /= s; l.y += beat*clamp(-l.x/12., 0., 1.)*1.7;
    float bl = length(vec2(l.x/(7.8 + g), l.y/(3.5 + g)));
    float tail = step(-13. - g, l.x)*step(l.x, -5.5)*step(abs(l.y), mix(.7, 3.2, clamp((-l.x - 5.5)/7., 0., 1.)) + g);
    float fin = step(abs(l.x + 1.), 2.2 + g)*step(2.4 - g, abs(l.y))*step(abs(l.y), 4.4 + g);
    return max(max(step(bl, 1.), tail), fin); }
  if (kd < 2.5) { l.y -= sin(l.x*.22 - uTime*4.)*mix(.4, 3.2, clamp(-l.x/26., 0., 1.));   // eel: a long ribbon that undulates
    return step(-26. - g, l.x)*step(l.x, 7. + g)*step(abs(l.y), mix(.8, 1.9, smoothstep(-26., 2., l.x))*(1. - .55*smoothstep(3., 8., l.x)) + g); }
  float shell = step(length(vec2(l.x/(7. + g), l.y/(5.5 + g))), 1.), head = step(length(l - vec2(8.6, 0.)), 2.1 + g), tl = step(length(l + vec2(8.2, 0.)), 1.1 + g);   // turtle: shell, head, four flippers
  float fl = step(length(vec2((l.x - sign(l.x)*3.4)/(2.7 + g), (abs(l.y) - 6.4 - beat*.6)/(1.7 + g))), 1.);
  return max(max(shell, head), max(tl, fl)); }
// the studio's mirror probe on one above-water picture: look UP from this water pixel (bs = its position in the picture) for the first opaque pixel = the bottom edge of the object, then show the object as far above that
// edge as this pixel is below it.  xyz = colour, w = fade with distance (0 = nothing here).  Each picture holds objects of one kind, so a mirror can never run on into whatever stands behind the first object.
// is anything of the props / critters picture inside the 252 px column above this water pixel?  The boxes come from the CPU (what was really drawn); the probe below finds nothing else, so skipping it changes no pixel
// b = (x0, top of the object, x1, lowest water row its mirror can reach).  Returns how many 6 px steps the probe needs from p (0 = no object can mirror here): the mirror at d below the foot shows the object .92 d above it, so it never
// reaches farther than about the object's own height, and nothing opaque of it can sit above its top (perf 22 Dec: the probe was about half of the water pass).
int reflSteps(vec2 p) { float up = 0.; for (int i = 0; i < 24; i++) { if (i >= uRN) break; vec4 b = uRBox[i]; if (p.x > b.x && p.x < b.z && p.y < b.w && p.y - 4. > b.y) up = max(up, p.y - b.y); } return int(min(ceil(up/6.), 42.)); }
uniform sampler2D uCol;   // per column of uRefl: first and last row that holds anything (16 bit each)
vec4 mirrorOf(sampler2D tx, vec2 bs, vec2 inv, vec2 roff, int first, int steps) {
  float hit = -1.;
  for (int i = first; i <= 42; i++) { if (i > steps) break; float dy = float(i)*6.; if (textureLod(tx, (bs + vec2(0., -dy) + .5)*inv, 0.).a > .5) { hit = dy; break; } }
  if (hit < 0.) return vec4(0.);
  for (int j = 0; j < 6; j++) { if (hit > 1. && texture(tx, (bs + vec2(0., -(hit - 1.)) + .5)*inv).a > .5) hit -= 1.; else break; }
  vec4 ms = texture(tx, (bs + vec2(roff.x, -hit*1.92 + roff.y) + .5)*inv);
  return ms.a > .5 ? vec4(ms.rgb, 1. - pow(hit/252., 1.3)) : vec4(0.);
}
void main(){
  vec2 px = floor((vec2(floor(gl_FragCoord.x), uGL.y - 1. - floor(gl_FragCoord.y)) + .5)*uK);   // world pixel offset of this cell (uK = 1: the cell IS the pixel)
  vec2 wp = uOrigin + px;                                              // world pixel (integer)
  vec4 dt = texture(uData, (wp + .5) / uWorld);
  float sd = dt.r*255. - 128.;                                         // px, + = inside the water
  if (sd + 14. + uRise*2.2 + .62*(8. + 14.*(1. + .35*(uFK - 1.))) < -52.) { fragColor = vec4(0.); return; }   // dry land far from any water (most of the view): nothing below can ever reach it (perf: no noise, no normal, no swash for these pixels)
  sd += (vn(wp*.045) - .5)*20. + (vn(wp*.13 + 7.) - .5)*7.;           // organic shoreline (tiles are only the coarse shape)
  sd += uRise*2.2*(1. - dt.a);                                        // rain: the river is higher - it creeps far over the gently sloping sand of a path mouth.  Raised ground itself never moves (owner 23 Dec): see the wall rise below
  // ---- SHORELINE SWASH (owner 20 Dec "note 3": the studio's behaviour of water at the edge, rivers only).  Two waves in different phase travel along the shore; their sum moves the WATERLINE itself up the sand and back,
  //      a second, lagging envelope is the wet sand they leave behind.  Speed and reach follow the local current and the flow clock (uFT / uFK climb with the rain).  Only sand / path mouths move (mob); cliffs and raised banks keep their wall swash.
  float sd0 = sd, mob = 1. - dt.a, comb = 0., swAdv = 0., swW = -99., swAx = 0.;
  vec2 ex = vec2(6., 0.);   // bank normal from the distance field (points toward deeper water)
  vec2 bn = normalize(vec2(texture(uData, (wp + .5 + ex)/uWorld).r - texture(uData, (wp + .5 - ex)/uWorld).r, texture(uData, (wp + .5 + ex.yx)/uWorld).r - texture(uData, (wp + .5 - ex.yx)/uWorld).r) + vec2(1e-4));
  float sp0 = 0.;
  if (sd > -50. && sd < 50.) {
    swAx = dot(wp, vec2(.92, .39)); sp0 = texture(uData, (wp + .5 + bn*(16. + max(0., -sd)))/uWorld).b;   // along-shore coordinate: a FIXED axis (a normal-derived one jitters by 100 px of phase at world coordinates in the thousands = needles); the flow clock is global too (a per-pixel speed would pull neighbouring pixels out of step more and more)
    float lapS = .3;
    float phA = uFT*lapS - swAx*.011 + vn(vec2(swAx*.03, uFT*.07))*.78;
    float phB = uFT*lapS*.74 + swAx*.016 + .43 + vn(vec2(swAx*.05 + 4.1, -uFT*.06))*.62;
    comb = clamp(swashP(phA)*.70 + swashP(phB)*.44, 0., 1.);
    swAdv = clamp(swashAdv(phA)*.75 + swashAdv(phB)*.35, 0., 1.);
    float wetEnv = max(comb, max(swashP(phA - .18)*.82, swashP(phB - .20)*.52));
    float spx = clamp(.3 + .9*sp0, 0., 1.4)*(1. + .35*(uFK - 1.)), mb = mob*mob*(3. - 2.*mob), amp = (8. + 10.*spx)*mb;   // run-up range in px: a few px in a calm pool, much more in a swollen river
    sd += (comb - .38)*amp; swW = (wetEnv - .30)*amp;
  }
  if (sd < -52.) { fragColor = vec4(0.); return; }
  float cls = dt.g, spd = dt.b;
  // ---- level ground (owner, 16 Dec): the camera only sees the LEFT and the BOTTOM faces of raised ground.  Where the bank faces the camera (water below / left of the land) the higher ground shows a small cliff
  //      and the current's waves lap against its foot; where the face is hidden (water above / right of the land) there is no visible boundary, so no cliff and no waves: the water just thins out over the sand.
  float face = clamp(bn.y + max(0., -bn.x)*.5, 0., 1.), wv = smoothstep(.1, .5, face), cvis = wv*dt.a, hid = dt.a*(1. - wv);   // hid: raised ground whose wall faces away from the camera (ramps / roads have dt.a = 0)
  vec4 wl = texture(uWall, (wp + .5)/uWorld);   // owner 29 Dec: R = px straight up / down to the other side, G = wall height of this column, B = px to the pit x4, A = wall (see buildWall)
  float vd = wl.r*255., WH = wl.g*255., rd = wl.b*255./4., wallA = step(.5, wl.a)*step(.5, dt.a), wa = smoothstep(2., 12., WH);
  float Hl = wallA*max(WH, 8.);
  // rain on raised ground (owner 23 Dec): only a VISIBLE wall takes the higher water - it climbs the face, over the wall's own shape, and the lip stays put.  A shore whose wall is hidden keeps its line exactly.
  float wr = min(uRise*.62, (sd >= 0. ? WH : Hl)*.6);
  if (sd >= 0.) sd += wr*(1. - smoothstep(10., 34., sd))*wa; else if (wallA > .5 && vd < wr) sd = wr - vd;   // the flooded foot of the wall is ordinary water, with the same depth right in front of it
  if (sd < 0.) {
    float u = wallA > .5 ? min(vd, Hl - .5) : -sd;
    // swash (owner 17 Dec, after the "Day 5 water" clip): the water climbs the bank / the cliff wall and falls back; reach and rhythm follow the current's speed in front of this bank.  It rushes up quickly and drains slowly.
    // owner 21 Dec: a CLIFF WALL DOES NOT MOVE.  The wave no longer climbs it up and down (that read as the cliff breathing like a wave): the water stands at a steady foot line that only rises slowly with the
    // rain level (uRise); the wave shows as foam flicker at the foot and spray specks above it - alpha only, never a moving edge.
    float rise = comb, sph = floor(uTime*1.3);
    if (wallA > .5) {
      float hw = wr + min(Hl*.08, 2.4) + clamp(uRise*.1, 0., 1.6);                                                                   // steady wet foot of the wall, just above the water
      float gl; vec3 cc = cliffLit(cliffCol(wp, u, Hl), wp, u, Hl, clamp(bn.x, -1., 1.), hw, gl);
      cc = mix(cc, cc*.52 + vec3(0., .02, .04), step(u, hw));                                                                    // wet, darker wall under the water
      cc += vec3(1., .93, .78)*gl;
      cc = mix(cc, uFoam, step(abs(u - hw), 1.2)*step(.42, vn(vec2(floor(wp.x/2.), sph)))*(.45 + .4*rise)*step(.05, rise + .3));   // foam at the waterline: it flickers in place, it does not travel
      cc = mix(cc, uFoam, step(hw, u)*step(u, hw + 4.)*step(.94, h21(floor(wp/2.) + floor(uTime*8.)))*.7*rise);                   // spray specks just above it
      fragColor = vec4(cc, 1.); return;
    }
    // raised ground with no face toward us: the camera sees the top of the ground - nothing wet, no sand.  A rim of the same rocks' tops closes the pit all round (owner 29 Dec), with a dark drop line at its inner edge
    if (dt.a > .5) {
      float RW = bn.y > 0. ? mix(11., 4.5, smoothstep(.1, .6, bn.y)) : mix(11., 7., smoothstep(.1, .5, -bn.y)), lump = 3.*(vn(wp*.11 + 2.) - .5), w0 = RW + lump;
      if (rd > w0 || sd < -30.) { fragColor = vec4(0.); return; }
      float k = clamp(rd/max(w0, 1.), 0., 1.);
      vec3 rk = uCliffOn > .5 ? texture(uCliff, vec2((wp.x*.85 + wp.y*.5)/128., .12 + .34*k)).rgb : uDirt*.9; float rl = dot(rk, vec3(.3, .59, .11));
      rk = mix(vec3(rl), rk, .46)*mix(vec3(1.), uDirt/max(dot(uDirt, vec3(.3, .59, .11)), .05), .28)*.9;
      rk = sandy(rk, wp);
      float g0 = gritAt(wp); vec3 Nt = normalize(vec3((g0 - gritAt(wp + vec2(1., 0.)))*2.2, (gritAt(wp + vec2(0., 1.)) - g0)*2.2, 1.));
      rk *= mix(1., clamp(max(dot(Nt, uLight), 0.)/uLight.z, .65, 1.35), .3 + .5*uSunK); rk *= mix(.7, 1., smoothstep(0., 6., rd));   // occlusion at the inner edge of the rim
      rk *= rd < 2. ? .5 : 1.; rk *= k > .78 ? .72 : 1.;
      fragColor = vec4(rk, 1.); return;
    }
    // ramp / road (no cliff): the studio's wet-sand behaviour.  The waterline (sd = 0) already runs up the sand and drains back; the sand it has just left is dark, shiny and wet (the lagging envelope swW),
    // a foam line marks the highest point the water reached, and a lace of foam is left behind while it drains (no lace while it rushes up).
    float fz = (1. - smoothstep(0., 9., Hl))*(1. - smoothstep(0., .35, hid))*smoothstep(.15, .5, mob), wetD = sd0 + swW;   // wetD > 0: the water has wetted this pixel (px beyond the wet mark = -wetD)
    if (fz < .03 || wetD < -1.5) { fragColor = vec4(0.); return; }
    float wetStr = smoothstep(0., 3.5, wetD)*smoothstep(.04, .35, mob)*fz;
    vec2 lc = vec2(floor(swAx/2.)*.17, floor(u/2.)*.42) + vec2(.2, -.35)*uFT*.5;   // lace cells are longer along the shore than across it, so the foam breaks into dashes, not blocks
    float lace = vn(lc), hiW = 1.6 + .5*swAdv;
    float highMark = (1. - smoothstep(0., hiW, abs(wetD - 1.1)))*smoothstep(.22, .6, lace);
    float trail = smoothstep(.5, .8, vn(lc*1.7 + 3.7))*(1. - smoothstep(0., 6., wetD))*(1. - .55*swAdv)*.7;
    float backFoam = clamp((highMark*.95 + trail)*uFoamI*(.5 + .5*clamp(.7 + .3*(uFK - 1.), .7, 1.5)), 0., 1.), bF = smoothstep(.32, .68, backFoam);
    vec3 oc = vec3(.30, .22, .14) + .16*step(.94, h21(floor(wp/2.) + floor(uTime*3.)));   // wet sand (about 0.6 of the dry colour) with the odd glint
    float oa = clamp(wetStr*(.62 + clamp(uRain*.22, 0., .25)), 0., .8);
    oc = sandy(oc, wp);
    oc = mix(oc, uFoam, bF*.9); oa = max(oa, bF*.9*fz);
    fragColor = vec4(oc*oa, oa); return;
  }
  vec4 fm = texture(uFlowMap, (wp + .5)/uWorld);   // river flow field (studio: flow map): xy = direction of the current here (bends with the banks), zw = flow-aligned coordinates in px (A along the streamline, C = the streamline's label)
  vec2 fl = normalize(fm.xy + vec2(1e-5)), fp = vec2(-fl.y, fl.x);
  float tq = floor(uTime*8.)/8., ts = floor(uTime*2.)/2.;               // pixel cadence
  // ---- rings (leaf / fish / step / splash) + rain rings
  float rb = 0.; vec2 rg = vec2(0.);
  for (int i = 0; i < ${MAXRIP}; i++) {
    vec4 r = uRip[i]; if (r.w <= 0.) continue; float age = uTime - r.z; if (age < 0. || age > r.w) continue;
    vec2 dd = (wp + .5 - r.xy)*vec2(1., 1.7); float rr = length(dd), rad = age*(13. + r.w*7.) + 1.5, fade = 1. - age/r.w; fade *= fade;
    float th = mix(.7, 1.25, clamp((r.w - 1.)/1.2, 0., 1.)); float a = max(step(abs(rr - rad), th), step(abs(rr - (rad - 5.5)), th*.8)*.6*step(6., rad)) * fade;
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
  // ---- the current (studio shader, "flowPattern"): two flow-aligned value-noise streak layers blended .45, bent by a turbulence wave, swapped for a Karman-eddy pattern in the lee of stones / the hero.
  //      Everything is read in the flow-aligned (A, C) coordinates, in studio pixels (1 studio px = 3.7 world px: the studio hero is ~30 px tall, ours ~110), sampled per 3 px cell so it stays chunky.
  float eddyM = 0.;
  for (int i = 0; i < ${MAXOBS}; i++) { vec4 o = uObs[i]; if (o.z <= 0.) continue; vec2 od = wp + .5 - o.xy; float ald = dot(od, fl), acr = dot(od, fp);
    eddyM = max(eddyM, step(o.z*.6, ald)*(1. - clamp((ald - o.z*.6)/90., 0., 1.))*(1. - clamp(abs(acr)/(o.z*1.1 + ald*.18), 0., 1.))); }
  vec4 fc = texture(uFlowMap, (floor(wp/3.)*3. + 1.5)/uWorld);
  float pa = fc.z/740., pc = fc.w/740., ftm = uFT*(.6 + .4*spd)*.32;   // even the slow water of the ford / path area streams visibly (owner 21 Dec: too slow there, fine in the dark water)
  float tw = (vn(vec2(pa*18. - ftm*2.8, pc*24. + ftm*1.1)) - .5)*uTurb;
  float s1 = vn(vec2(pa*14.*uStreakF - ftm*2.4, pc*44.*uStreakF + sin(pa*10. - ftm)*1.4 + tw*3.));
  float s2 = vn(vec2(pa*26.*uStreakF - ftm*3.6, pc*72.*uStreakF - cos(pa*16. - ftm*1.5)*1.2 - tw*2.5));
  float flowPat = mix(s1, s2, .45);
  float eddyPh = sin(pa*42.*uEddyF - ftm*4.5 + pc*28.*uEddyF)*cos(pc*36.*uEddyF - ftm*3.2);
  flowPat = mix(flowPat, .5 + .5*eddyPh, clamp(eddyM*uEddy*.55, 0., .85));
  // ---- body: depth bands (noise-warped, 3 px cells, ordered dither), flowing with the current
  vec2 drift = fl*spd*uFT*9.;
  float depth = min(clamp(sd/64., 0., 1.)*1.25, cls);
  float dcol = min(clamp(sd/30., 0., 1.), .38 + .62*smoothstep(.2, .9, cls));   // depth as the COLOUR ramp sees it (studio: deep within ~25 px of the bank; a ford stays mid-tone); the wade logic keeps using the data texture
  dcol = max(dcol, .55*smoothstep(5., 26., sd));   // owner 21 Dec (yellow marks): the pale colour hid the flow in the light water of the path area - away from the bank the body never gets lighter than the palette's mid slate, so the pale streaks read there too
  dcol = max(dcol, .62*hid*smoothstep(16., 0., sd));   // water at the foot of raised ground is deep and dark (the wall drops straight into it); the path stays pale and shallow
  float calm = smoothstep(.3, .7, dt.a)*(1. - smoothstep(14., 40., sd));   // owner 28 Dec: raised banks have NO gentle rolling water - that band marks the path mouths only (visible north walls keep their own look)
  dcol = mix(dcol, max(dcol, .68), calm);
  vec2 qc = floor((wp - drift)/3.);
  float n1 = fbm(qc*.045 + ts*.07), n2 = vn(qc*.12 + vec2(ts*.11, 3.));
  float n3 = fbm(qc*.03 + 40. - ts*.03), nb = uBands, q = dcol*(nb - 1.05) + ((n1 - .5)*.7 + (n2 - .5)*.25 + (flowPat - .5)*.09*uStreak*nb)*(1. - .85*calm), fq = fract(q);
  vec3 PS = uPal[0], PD = uPal[int(nb) - 1], PM = uPal[int(nb*.5)];
  float b = clamp(floor(q) + step(mix(.5, bayer(floor(wp/2.)), uDither*.55), smoothstep(.9, 1., fq)), 0., nb - 1.);
  vec3 col = uPal[int(b)];   // ordered dither (above) only in a thin seam at each band edge: it used to stipple whole patches of flat deep water
  col = mix(col, PM*1.1, smoothstep(.6, .8, n3)*.16*(1. - depth*.6));
  // riverbed in the shallows (sand + gravel + pebbles), seen through the water
  float bdep = mix(depth, dcol, smoothstep(.5, .9, cls)), bedA = pow(clamp(1. - bdep/.62, 0., 1.), 1.3)*clamp(uClar*1.4, 0., 1.);   // the bed shows through the same ramp the colour uses (deep tiles go dark within ~30 px; a ford keeps its sand)   // the bed still shows (darker, bluer) in the mid depths, so the water has a floor
  bedA *= (1. - .9*hid*smoothstep(15., 0., sd))*(1. - .6*smoothstep(8., 30., sd))*(1. - calm);   // the sandy floor shows near the bank, not as a pale wash over the whole ford
  if (bedA > 0.) {
    vec2 bwp = wp + floor((vec2(vn(wp*.06 + tq*.8), vn(wp*.06 + 31. - tq*.8)) - .5)*depth*8. + .5), bc = floor(bwp/3.); float pb = h21(bc), gv = step(.7, vn(bc*.17)*.65 + pb*.35), peb = step(.93, h21(floor(bwp/5.) + 4.1));
    vec3 bed = mix(vec3(.80, .74, .54), vec3(.55, .52, .43), gv); bed *= .84 + pb*.26; bed = mix(bed, vec3(.40, .38, .34), peb*.7); bed *= mix(1., .5, smoothstep(.3, .62, depth)); bed = mix(bed, PD*1.3, smoothstep(.3, .62, depth)*.5); bed = mix(bed, PM*1.35, .5);
    col = mix(col, bed*mix(vec3(1.), col*1.7, .3), bedA*.82);
  }
  // (the 'underwater plants' pass is gone: it painted hard-edged, 3 px-blocky dark clusters in the mid depths that read as isolated rock-like formations - owner 19 Dec, item 7)
  // water creatures = black silhouettes under the surface (owner 16 Dec): kind 0 small fish, 1 big fish, 2 eel, 3 turtle.  uFish[2i] = x y angle scale, uFish[2i+1] = visibility kind tail-beat 0.
  //   visibility comes from the CPU (own dive depth against the water depth here): in the shallows a crisp shadow, deeper a fainter one, diving = gone.
  for (int i = 0; i < ${MAXFISH}; i++) {
    vec4 fs = uFish[2*i], fb = uFish[2*i + 1]; if (fs.w <= 0. || fb.x <= .02) continue; vec2 d = wp + .5 - fs.xy; if (dot(d, d) > 2600.*fs.w*fs.w) continue;
    float ca = cos(fs.z), sa = sin(fs.z); vec2 l = vec2(ca*d.x + sa*d.y, -sa*d.x + ca*d.y)/fs.w; float beat = sin(uTime*(7. + 5.*fb.z) + l.x*.32);
    float core = crit(l, fb.y, beat, 0.), halo = crit(l, fb.y, beat, 1.5), vis = fb.x*(.25 + .65*uFishVis)*(1. - .4*smoothstep(.35, 1., depth))*smoothstep(4., 13., sd);
    col = mix(col, PD*.16, max(halo*.32, core*.95)*vis);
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
  // depth cue: the bank shades the water on its lee side (light from the upper left), the sunlit lip glows
  float lamb = dot(bn, normalize(vec2(-.6, -.8)));
  col = mix(col, PD*.8, clamp(-lamb, 0., 1.)*smoothstep(28., 0., sd)*.55*(.35 + .65*wv)); col *= 1. - .3*smoothstep(12., 0., vd)*wa;   // the cliff shades the water at its foot col += .05*clamp(lamb, 0., 1.)*smoothstep(12., 0., sd);
  // caustic net (two noises crossing) + drifting streaks + sparkles
  vec2 cq = floor(wp/2.); float cau = step(abs(vn(cq*.085 + vec2(tq*.4, -tq*.3)) - vn(cq*.15 + vec2(-tq*.35, tq*.5) + 9.)), .026);
  col += cau*.2*(uCaus/.26)*exp(-depth*3.)*max(uSun, .35);   // studio: caustics fade with exp(-depth), they live in the shallows
  // flow-aligned current highlights (studio: smoothstep(.62,.88,flowPattern)*streak*.26, weighted .4 deep .. 1 shallow = at most ~8 % white in the deep, ~19 % in the shallows)
  float shalW = 1. - clamp(depth, 0., 1.);
  col = mix(col, uFoam, clamp(smoothstep(.62, .88, flowPat)*uStreak*.26*(1. + .5*(uFK - 1.))*(.4 + .6*shalW)*(1. + .55*smoothstep(8., 30., sd)*shalW), 0., .75)*(1. - calm));
  // crisp 1-cell glints, only on the crests of the pattern; suspended particles drifting with the current (the fine white specks of the studio's deep water)
  col = mix(col, uFoam, step(.95, h21(floor(wp/2.) + floor(uTime*7.)*vec2(13.1, 7.7)))*smoothstep(.58, .86, flowPat)*uSun*uGlint*1.2*(1. + .35*(uFK - 1.))*step(.2, depth)*.9);
  { vec2 pg = floor((wp - fl*uFT*6.)/4.); float pr = h21(pg + 71.3); col = mix(col, mix(uPal[0], uFoam, .55), step(1. - uPart*.06, pr)*exp(-depth*1.2)*.68*.45); }
  // ---- the mirror: wave normal -> whole-pixel offset (owner's code) + schlick fresnel
  for (int i = 0; i < ${MAXOBS}; i++) {   // stones standing in the water (and the wading hero): darker water at their foot, foam ring, a lee wake downstream
    vec4 o = uObs[i]; if (o.z <= 0.) continue; vec2 od = wp + .5 - o.xy; float orr = length(vec2(od.x, od.y*1.45)), R = o.z;
    col *= 1. - .24*smoothstep(R*1.6, R*.8, orr);
    float lapO = .5 + .5*sin(orr*.9 - uTime*3. + o.x*.1);
    if (abs(orr - R*1.06) <= .55 + .7*lapO) col = mix(col, uFoam, step(.3, vn(floor(wp/2.)*.4 + ts*.3))*.6);   // thin lapping ring at the waterline (noise only on the ring itself)
    float ald = dot(od, fl), acr = dot(od, fp), inW = step(R*.6, ald)*step(ald, R*.6 + 80.)*step(abs(acr), R*.85 + ald*.14)*(1. - (ald - R*.6)/80.);
    if (inW > 0.) col = mix(col, mix(col*.8, uFoam, .55), inW*smoothstep(.55, .8, vn(vec2(ald*.07 - uFT*1.6, acr*.28)))*.5);
  }
  vec2 qw = floor(wp/2.)*2. - fl*spd*floor(uFT*8.)/8.*10.;
  vec2 g = vec2(cos(qw.x*.11 + tq*1.9), cos(qw.y*.17 + tq*1.4))*.45 + vec2(cos((qw.x + qw.y)*.06 - tq*1.2), cos((qw.y - qw.x)*.05 + tq*.9))*.35 + (vec2(vn(qw*.08 + tq), vn(qw*.08 + 31. - tq)) - .5)*.9;
  g *= uFx*(.35 + .65*spd); g += rg*.9*step(.5, rb);
  vec2 hd = (wp + .5 - uHero.xy)*vec2(1., 1.5); float hr = length(hd), ha = uHero.z*exp(-hr/17.);   // water around the legs is churned
  if (ha > 1e-5) g += (vec2(vn(wp*.35 + uTime*3.), vn(wp*.35 + 17. - uTime*3.)) - .5)*2.6*ha;
  vec3 N = normalize(vec3(g*.7, 1.));
  float F = .02 + .98*pow(1. - clamp(dot(N, vec3(0., 0., 1.)), 0., 1.), 5.);
  F = clamp(F*4. + mix(.5, .26, clamp(px.y/uSize.y, 0., 1.))*uRefK, 0., 1.);
  vec2 roff = floor(N.xy*vec2(5., 2.)*uFx*(uReflD/.34) + .5);   // whole pixels
  { vec2 bs = wp - uReflXf.xy, hb = wp - uHeroPic.xy; int ns = uRN < 0 ? 42 : reflSteps(wp), i0 = 1;
    if (ns > 0) { vec4 ce = floor(texelFetch(uCol, ivec2(clamp(int(bs.x), 0, textureSize(uCol, 0).x - 1), 0), 0)*255. + .5); float top = ce.r*256. + ce.g, bot = ce.b*256. + ce.a;   // probe rows are bs.y - 6i: skip the ones that cannot hold anything (same picture, far fewer lookups)
      if (bs.y - 6. < top) ns = 0; else { if (top > 0.) ns = min(ns, int((bs.y - top)/6.)); i0 = max(1, int(ceil((bs.y - bot)/6.))); } }
    vec4 m = ns >= i0 ? mirrorOf(uRefl, bs, uReflXf.zw, roff, i0, ns) : vec4(0.);   // owner's probe (studio shader, 16 Dec) on the props / critters picture ...
    if (uHeroPic.z > 0. && hb.x > 22. && hb.x < 170. && hb.y > uHeroWL - 3. && hb.y < 356.) { vec4 mh = mirrorOf(uReflH, hb, uHeroPic.zw, roff, 1, int(min(ceil(hb.y/6.), 42.))); if (mh.w > m.w) m = mh; }   // ... and on the hero's own picture, so a stone in front can never carry the hero's mirror on down the column
    if (m.w > 0.) { vec3 rcol = mix(m.rgb*.84, col*.65, .25); col = mix(col, rcol, clamp(m.w*uReflS*1.25*F, 0., .92)*smoothstep(0., 6., sd)); } }
  if (uMirOn > .5) {   // everything standing on land, already flipped about its own foot (owner 30 Dec: whatever is near water is mirrored by itself); rows shimmer with the ripples
    vec2 mp = wp - uReflXf.xy + roff + vec2(floor(sin(wp.y*.23 + uTime*2.1)*1.8 + sin(wp.y*.071 - uTime*1.3)*2.), 0.);
    vec4 mm = textureLod(uMir, (mp + .5)*uMirK, 0.);
    if (mm.a > .03) { vec3 rc = mix(mm.rgb*.82, col*.68, .28); col = mix(col, rc, clamp(mm.a*uReflS*1.2*max(F, .48), 0., .72)*smoothstep(0., 6., sd)); }
  }
  if (wa > .02 && vd < 60.) {   // the cliff wall mirrors too (owner 17 Dec): the water d px below its foot shows the wall at height d - strongest at the foot, fading with d
    float Hr = WH, ur = vd*.92 + roff.y + 1.;
    if (ur > 0. && ur < Hr) { vec3 cr = cliffCol(wp + vec2(roff.x, 0.), ur, Hr); col = mix(col, mix(cr*.72, col*.6, .42), clamp((1. - vd/(Hr + 8.))*uReflS*1.05*F, 0., .62)*smoothstep(0., 3., sd)*wa); }
  }
  if (hid > .35 && sd < 9.) {   // the water's edge mirrors the dry raised bank it touches (owner 19 Dec): a rippled strip of its own earth / grass, darkest at the lip, gone by ~14 px
    float er = smoothstep(7., 1., sd)*smoothstep(0., 2., sd)*smoothstep(.35, .8, hid), wob = .6 + .4*sin(wp.x*.23 + uTime*1.4 + vn(wp*.08)*5.);
    vec3 bc = mix(uDirt*.36, vec3(.30, .36, .17), step(.55, vn(floor(wp/3.)*.31 + 2.)));
    col = mix(col, bc, er*.28*wob*clamp(uReflS*1.3, 0., 1.));
  }
  col = mix(col, uFoam, clamp(rb, 0., 1.)*.55);
  col = mix(col, uFoam, step(.8, h21(floor(wp/2.) + floor(uTime*9.)))*step(6., hr)*step(hr, 21.)*uHero.z*(1. - (hr - 6.)/15.)*.85);
  // ---- the trail (owner 22 Dec): adapted from jesscode's Line2D + RippleShader.  The hero's REAL path is a queue of points; the whole queue is ONE curved ribbon (nearest point wins, shaded once, so joints never double).
  // Across it: two raised V arms with a calm trench between them; along it: fades from the tail toward the contact point and never moves, turns or widens once laid down; quantised ripple bands pulse through it.
  // Its width is the part of the body in the water (ankle = two small foot tracks, knee = they merge, waist = one ribbon as wide as the waist).  Modes: 0 walk, 1 run (stronger, sprayed), 2 dash (long split streak).
  if (uTrailP.x > .01 && wp.x > uTrailBox.x && wp.x < uTrailBox.z && wp.y > uTrailBox.y && wp.y < uTrailBox.w) {
    vec2 sq = vec2(1., 1.25), P = (floor(wp/2.)*2. + 1.)*sq;
    float bn = 9., bu = 1., bm = 0., bhw = 1., bd = 0., bfoot = 0.;
    for (int i = 0; i < 19; i++) {
      vec4 a = uTrail[i]; if (a.w <= 0.) break; vec4 b = uTrail[i + 1];
      float code = floor(a.w/100.), am = mod(code, 10.), ak = mod(a.w, 100.);
      if (b.w <= 0. || code > 9.5) b = a;                       // code 10+ = first point of a new strand: never joined to the older one
      float life = am > 1.5 ? 1.15 : am > .5 ? 1.6 : 1.45;
      vec2 A = a.xy*sq, ab = b.xy*sq - A; float ab2 = dot(ab, ab), tt = clamp(dot(P - A, ab)/(ab2 + 1e-4), 0., 1.);
      float u = clamp((uTime - mix(a.z, b.z, tt))/life, 0., 1.); if (u >= .999) continue;
      float kk = mix(ak, mod(b.w, 100.), tt);
      vec2 tn = ab2 > 1e-3 ? ab*inversesqrt(ab2) : vec2(0., 1.), nrm = vec2(-tn.y, tn.x), rv = P - (A + ab*tt);
      float s = dot(rv, nrm), al = dot(rv, tn);
      float off = 6.5*(1. - smoothstep(8., 17., kk)), mg = smoothstep(9., 17., kk);   // px in the water, measured on the hero: ~6 ankle, ~12 knee, 18+ thigh / waist (the ford here is ~19 deep)
      float hw = mix(mix(3.2, 8., smoothstep(4., 13., kk)), mix(16., 27., smoothstep(14., 40., kk)), mg);   // waist deep = as wide as the body at the waterline (~36-50 px)
      hw *= am > 1.5 ? .8 : am > .5 ? 1.12 : 1.;   // one width for the whole life: an old stretch only fades, it never widens (owner 23 Dec)
      float d = mix(min(length(vec2(s - off, al)), length(vec2(s + off, al))), length(vec2(s, al)), mg);
      if (d/hw < bn) { bn = d/hw; bu = u; bm = am; bhw = hw; bd = d; bfoot = 1. - smoothstep(7., 14., kk); }
    }
    if (bn < 2.2 && bu < .999) {
      float wobb = (vn(floor(wp/3.)*.23 + vec2(uTime*1.7, -uTime*1.1)) - .5)*3.6*(1. - .7*bfoot); bd += wobb;   // the lips ride the water: ragged, never ruled lines
      float n = bn + wobb/bhw, fa = pow(1. - bu, .75)*uTrailP.x, run = step(.5, bm)*(1. - step(1.5, bm)), dsh = step(1.5, bm);
      float calm = 1. - smoothstep(.42, .6, n), arm = smoothstep(.34, .68, n)*(1. - smoothstep(.82, 1.04, n));
      float r = mix(max(arm, calm*.37), (1. - smoothstep(.45, 1.05, n))*.85, bfoot);   // ankle deep: each foot leaves ONE thin line, not its own V
      float a = r*.6 - .1*sin(r*15. + uTime*11.1 + bu*9.);                // jesscode RippleShader: bands move through the profile
      a = floor(clamp(a, 0., .75)*4.)/4.*step(.05, r);
      col = mix(col, col*vec3(.66, .72, .82), calm*fa*(.6 + .3*dsh)*(1. - bfoot));     // the water pressed down between the arms
      col = mix(col, uFoam, clamp(a*(1.65 + .25*run + .35*dsh), 0., .9)*fa);
      float brk = mix(1., step(.4, vn(floor(wp/2.)*.34 + vec2(-uTime*1.9, uTime*1.3))), smoothstep(.5, .92, bu)); fa *= .35 + .65*brk;   // the old end of a wake breaks up as it dies
      float crest = step(abs(bd - bhw*.84), .9 + .5*(1. - bu))*step(.22, vn(floor(wp/2.)*.24 + vec2(bu*5., uTime*2.)));
      col = mix(col, uFoam, crest*fa*(.9 + .1*(run + dsh))*(1. - .35*bfoot));              // the crisp lip on the outer side of each arm
      col = mix(col, uPal[0]*.7, step(abs(bd - bhw*1.02), 1.)*fa*.35*(1. - bfoot));      // a thin shadow just outside the lip so the ridge reads as height
      float spk = step(.945 - .02*dsh, h21(floor(wp/2.) + floor(uTime*9.)))*step(n, 1.15)*step(.3, n);
      col = mix(col, uFoam, spk*fa*(.45*run + .9*dsh));
      if (dsh > .5) { float q = 1.5, ln = step(abs(n - q), 1.3/bhw)*step(.34, vn(floor(wp/3.)*.4 + bu*6.));   // a dash splits the water: a second ripple line peels away on both sides
        col = mix(col, uFoam, ln*(1. - bu)*uTrailP.x*.75); }
    }
  }
  // ---- Pressure (owner 22 Dec): the water is pushed away from the emitter in an UNSTABLE circle - pressed flat inside, a heaped ragged crest at the rim, rings running outward
  if (uPush.w > .01) {
    vec2 Q = (floor(wp/2.)*2. + 1. - uPush.xy)*vec2(1., 1.5); float dq = length(Q);
    if (dq < uPush.z*2.1) {
      float th = atan(Q.y, Q.x);
      float wob = 1. + .26*(vn(vec2(th*2.6 + 9., uTime*3.1)) - .5) + .06*sin(th*5. - uTime*9.) + .04*sin(th*11. + uTime*13.);
      float R = uPush.z*wob, n = dq/R;
      float ins = 1. - smoothstep(.76, .9, n);
      col = mix(col, mix(uPal[0]*.6, uDirt*.62, .55 + .12*vn(floor(wp/3.)*.2)), ins*.86*uPush.w);                          // the hollow: waves flattened, bed showing through
      col = mix(col, uFoam, step(abs(n - .66), 1.2/R)*step(.55, vn(vec2(th*5., uTime*6.)))*.5*uPush.w);
      col = mix(col, uPal[0]*.55, step(abs(n - .9), 2.2/R)*.7*uPush.w);                            // the shadow under the heaped rim
      float rim = 1. - smoothstep(.045, .13, abs(n - 1.));
      col = mix(col, uFoam, rim*(.55 + .45*step(.45, vn(vec2(th*9., uTime*8.))))*uPush.w);
      for (int j = 0; j < 2; j++) { float q = fract(uTime*1.15 + float(j)*.5), ln = step(abs(n - (1.08 + q*.8)), 1.4/R)*step(.3, vn(vec2(th*7. + float(j)*13., floor(uTime*4.))));
        col = mix(col, uFoam, ln*(1. - q)*.85*uPush.w); }
      col = mix(col, uFoam, step(.95, h21(floor(wp/2.) + floor(uTime*12.)))*step(.9, n)*step(n, 1.3)*uPush.w);
    }
  }
  col = mix(col, col*vec3(.90, .86, .76) + vec3(.02, .014, 0.), clamp((uFK - 1.)/2.4, 0., 1.)*.6);   // a fast, swollen river runs a little turbid
  // ---- shore: lapping foam + wet lip in the water, damp darkening on the bank (no hard line)
  float alpha = 1., alphaLip = 0.;
  if (sd < 0.) { float k = smoothstep(-5., 0., sd); alpha = k*k*.16; col = vec3(.15, .12, .07); }
  else {
    if (sd < 3.81 && wa > 0. && vd <= 6. && mob < 1.) { float lap = .5 + .5*sin(wp.x*.13 + uTime*1.6 + vn(wp*.05)*6.);
    col = mix(col, uFoam, step(sd, 1.2 + 2.6*lap)*step(.5, vn(floor(wp/2.)*.35 + ts*.2))*.8*wa*step(vd, 6.)*uFoamI*(1. - mob)); }   // the current's waves lap at the foot of the visible bank only
    if (mob > .04 && sd < 9.1) {   // the studio's leading lip of the swash: a contiguous foam rim on the moving waterline (wider and brighter while it advances), lace behind it
      vec2 lcw = vec2(floor(swAx/2.)*.2, floor(sd/2.)*.4) + vec2(.3, -.2)*uFT*.5;
      float lace = vn(lcw), lipW = 1.6 + 2.4*swAdv, lip = (1. - smoothstep(0., lipW, sd))*(.65 + .35*smoothstep(.2, .65, lace))*(.55 + .65*swAdv);
      float band = (1. - smoothstep(0., 9., sd))*smoothstep(.4, .76, vn(lcw*1.8 + 8.)*.65 + lace*.55)*.7;
      float fv = max(lip, band)*uFoamI*smoothstep(.04, .5, mob), fm = smoothstep(.28, .72, fv*.92 + .1*0.);
      col = mix(col, uFoam, fm*.92); alphaLip = fm;
    }
    col = mix(col, uPal[0]*1.05, smoothstep(4., 0., sd)*.22*(1. - hid));
    col *= 1. - .26*smoothstep(5., 0., sd)*hid; col = mix(col, PD*.6, smoothstep(2.5, 0., sd)*hid*.22);   // the hidden wall's foot: shade on the water, no wet rim
  }
  if (sd >= 2.5 && sd < 38. && wa > 0. && mob < 1.) {   // ripples that travel to the shore (contour lines of the distance field, broken up by noise)
    float lp = fract(floor(sd)/7. + uTime*.42 + vn(wp*.035)*2.), lq = fract(floor(sd)/11. + uTime*.27 + 3.1 + vn(wp*.03 + 9.)*2.);
    float lapL = max(step(lp, .11)*step(.42, vn(floor(wp/2.)*.27 + 5.)), step(lq, .08)*.7*step(.5, vn(floor(wp/2.)*.22 + 12.)))*step(2.5, sd)*smoothstep(38., 10., sd)*wa*(1. - mob);
    col = mix(col, uFoam, lapL*.55);
  }
  float soft = (1. - wv)*(1. - dt.a);   // ramp / road: hidden bank: no hard waterline, the water thins out (smooth alpha) over the wet sand
  if (soft > .02) { alpha *= 1. - soft*(1. - smoothstep(0., 7., sd)); alpha = max(alpha, alphaLip*.92); if (alpha < .01) { fragColor = vec4(0.); return; } col = mix(col, uPal[0]*1.08, soft*smoothstep(12., 0., sd)*.3); }   // smooth fade (the old ordered-dither dots are gone: owner 17-20 Dec, no dither fields)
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
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = at((x / N) | 0, (y / N) | 0), i = y * w + x, isW = W.includes(t); wet[i] = isW ? 1 : 0; land[i] = isW ? 0 : 1; cls[i] = isW ? (t === TT.SHALLOW ? 0.24 + 0.26 * sstep(0.3, 0.7, jvn(x / N * 0.5 + 3.7, y / N * 0.5 + 9.1) * 0.7 + jvn(x / N * 1.3 + 41.2, y / N * 1.3 + 7.9) * 0.3) : DEPTH_OF[t] ?? 1) : 0.34; spd[i] = isW ? FLOW_OF[t] ?? 0.5 : 0; }
  // wet patches (owner 20 Dec 19:18: the cove's shoreline is the yellow line he drew): polygons in world px that are shallow water whatever the tiles say; stamped BEFORE the artwork so the artwork's own land wins.
  for (const poly of world.wetPatches || []) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [px, py] of poly) { x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py); }
    for (let y = Math.max(0, Math.floor(y0 / CS)); y <= Math.min(h - 1, Math.ceil(y1 / CS)); y++) for (let x = Math.max(0, Math.floor(x0 / CS)); x <= Math.min(w - 1, Math.ceil(x1 / CS)); x++) {
      const qx = (x + 0.5) * CS, qy = (y + 0.5) * CS; let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > qy) !== (yj > qy) && qx < (xj - xi) * (qy - yi) / (yj - yi) + xi) inside = !inside; }
      if (inside) { const k = y * w + x; wet[k] = 1; land[k] = 0; cls[k] = 0.3; spd[k] = 0.45; }
    }
  }
  // cliff artwork stamps (owner 20 Dec: the cliff art is his image, used directly): the opaque pixels of a `land` decal are LAND for the water, so the shore follows the artwork's own contour (rim, earth wall) instead of the tile edge.
  // Each texel takes the decal's average alpha over its CS x CS world px (the canvas downsample); >= .5 = land.  Water texels only: never turns land into water.
  for (const d of world.decals || []) if (d.land && d.img) {
    const ix0 = Math.max(0, Math.floor(d.x / CS)), iy0 = Math.max(0, Math.floor(d.y / CS)), ix1 = Math.min(w, Math.ceil((d.x + d.w) / CS)), iy1 = Math.min(h, Math.ceil((d.y + d.h) / CS)), tw = ix1 - ix0, th = iy1 - iy0;
    if (tw < 1 || th < 1) continue;
    const cv = createCanvas(tw, th), c = cv.getContext("2d", { willReadFrequently: true }); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
    c.setTransform(1 / CS, 0, 0, 1 / CS, -ix0, -iy0);
    if (d.flip) { c.translate(d.x + d.w, d.y); c.scale(-1, 1); c.drawImage(d.img, 0, 0, d.w, d.h); } else c.drawImage(d.img, d.x, d.y, d.w, d.h);
    const px = c.getImageData(0, 0, tw, th).data;
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) if (px[(y * tw + x) * 4 + 3] >= 128) { const i = (iy0 + y) * w + ix0 + x; if (wet[i]) { wet[i] = 0; land[i] = 1; cls[i] = 0; spd[i] = 0; } }
  }
  const dIn = dist(land, w, h), dOut = dist(wet, w, h), sd = new Float32Array(w * h);
  for (let i = 0; i < sd.length; i++) sd[i] = wet[i] ? (dIn[i] / 3 - 0.5) * CS : -(dOut[i] / 3 - 0.5) * CS;
  blur(sd, w, h, 2); blur(cls, w, h, 3); blur(spd, w, h, 3);
  const ramp = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = at((x / N) | 0, (y / N) | 0); ramp[y * w + x] = t === TT.ROAD || t === TT.YARD ? 1 : 0; }   // roads / yards reach the water as ramps: no cliff there
  blur(ramp, w, h, 4, 2);
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < sd.length; i++) { data[i * 4] = clamp(Math.round(sd[i] + 128), 0, 255); data[i * 4 + 1] = clamp(Math.round(cls[i] * 255), 0, 255); data[i * 4 + 2] = clamp(Math.round(spd[i] * 255), 0, 255); data[i * 4 + 3] = Math.round(255 * (1 - sstep(0.04, 0.4, ramp[i]))); }
  return { data, w, h, sd };
}

/** Wall field (owner 29 Dec: a sunken pool has ONE depth): every raised bank that looks at the camera shows a face of the same height, measured straight up the SCREEN from its water line, so a slanting
 *  bank keeps its full height and only a side bank (seen edge-on) shows none; the ends are rounded and a rim of rock tops closes the rest of the pit.  RGBA per 4 px: R = px to the other side (land: down to
 *  water, water: up to land), G = the wall height of this column, B = px from dry ground to the pit (water + walls) x 4, A = wall. */
export const WC = 4;
export function buildWall(world, data, w, h) {
  const ww = world.cols * world.tile / WC, hh = world.rows * world.tile / WC, n = ww * hh, sd = new Float32Array(n), up = new Uint8Array(n);
  for (let y = 0; y < hh; y++) for (let x = 0; x < ww; x++) {
    const qx = x * WC + 1, qy = y * WC + 1, fx = clamp(qx / CS - 0.5, 0, w - 1.001), fy = clamp(qy / CS - 0.5, 0, h - 1.001), x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
    const q = (k) => { const a = data[(y0 * w + x0) * 4 + k], b = data[(y0 * w + x0 + 1) * 4 + k], c = data[((y0 + 1) * w + x0) * 4 + k], d = data[((y0 + 1) * w + x0 + 1) * 4 + k], m = a + (b - a) * tx; return m + (c + (d - c) * tx - m) * ty; };
    sd[y * ww + x] = q(0) - 128 + (jvn(qx * 0.045, qy * 0.045) - 0.5) * 20 + (jvn(qx * 0.13 + 7, qy * 0.13 + 7) - 0.5) * 7; up[y * ww + x] = q(3) >= 128 ? 1 : 0;
  }
  const vd = new Float32Array(n).fill(255), H = new Float32Array(n), m = new Float32Array(n);
  // owner 29 Dec (2nd markup): the face of a POOL must be as low as its other edges read - only a water body that holds river tiles gets a taller bank
  const river = new Uint8Array(n), seen = new Uint8Array(n), q = new Int32Array(n), T = world.tiles, tc = world.cols, ts = world.tile;
  for (let s0 = 0; s0 < n; s0++) { if (seen[s0] || sd[s0] <= 0) continue; let h0 = 0, t = 1, isR = 0; q[0] = s0; seen[s0] = 1;
    while (h0 < t) { const i = q[h0++], x = i % ww, y = (i / ww) | 0; if (T[((y * WC + 2) / ts | 0) * tc + ((x * WC + 2) / ts | 0)] === TT.WATER) isR = 1;
      for (const j of [x ? i - 1 : -1, x < ww - 1 ? i + 1 : -1, i - ww, i + ww]) if (j >= 0 && j < n && !seen[j] && sd[j] > 0) { seen[j] = 1; q[t++] = j; } }
    if (isR) for (let k = 0; k < t; k++) river[q[k]] = 1; }
  for (let x = 0; x < ww; x++) {
    let d = 255, hgt = 0, wide = 0;
    for (let y = hh - 1; y >= 0; y--) { const i = y * ww + x; if (sd[i] > 0) { d = 0; wide = river[i]; continue; }
      if (d === 0) hgt = (wide ? 18 : 10) + (wide ? 8 : 4) * jvn(x * WC * 0.017 + 5, y * WC * 0.017 + 5);
      d = d >= 255 ? 255 : d + WC; if (d >= 255) continue; vd[i] = d; H[i] = hgt; if (d <= hgt && up[i]) m[i] = 1; }
  }
  const soft = blur(Float32Array.from(m), ww, hh, 1, 2), wall = new Uint8Array(n);
  for (let i = 0; i < n; i++) wall[i] = sd[i] <= 0 && up[i] && vd[i] < 255 && vd[i] <= H[i] + 6 && soft[i] >= 0.42 ? 1 : 0;
  for (let x = 0; x < ww; x++) {   // water side: distance up to the wall above, and its height; one texel of wall reaches into the water so the foot never shows a seam
    let u = 255, hgt = 0, isWall = 0;
    for (let y = 0; y < hh; y++) { const i = y * ww + x; if (sd[i] <= 0) { u = 0; hgt = H[i]; isWall = wall[i]; continue; }
      u = u >= 255 ? 255 : u + WC; vd[i] = u; H[i] = isWall ? hgt : 0; }
  }
  const pit = new Uint8Array(n); for (let i = 0; i < n; i++) pit[i] = sd[i] > 0 || wall[i] ? 1 : 0;
  const rd = dist(pit, ww, hh), out = new Uint8Array(n * 4);
  for (let y = 0; y < hh; y++) for (let x = 0; x < ww; x++) { const i = y * ww + x, k = i * 4, foot = sd[i] > 0 && y > 0 && wall[i - ww];
    out[k] = Math.min(255, Math.round(vd[i])); out[k + 1] = Math.min(255, Math.round(H[i])); out[k + 2] = pit[i] ? 0 : Math.min(255, Math.round((rd[i] / 3) * WC * 4)); out[k + 3] = wall[i] || foot ? 255 : 0; }
  return { data: out, w: ww, h: hh };
}

/** The river's flow field, RGBA half-float per texel: xy = direction of the current (tangent of the heavily blurred shore-distance field, pulled 35 % toward the area's own direction - the studio's mix(mapFlow, uFlowDirection, .35)),
 *  zw = flow-aligned coordinates: A = arc length along the streamline, C = the streamline's label (both px).  One upwind sweep in the area's flow direction, so streaks follow the bends with no seams. */
export function buildFlow(world, sd, w, h) {
  const G = { E: [1, 0], W: [-1, 0], S: [0, 1], N: [0, -1] }[world.flowDir || "E"] || [1, 0], axis = Math.abs(G[0]) >= Math.abs(G[1]) ? 0 : 1, sgn = G[axis] >= 0 ? 1 : -1;
  const sl = blur(Float32Array.from(sd), w, h, Math.max(2, Math.round(32 / CS)), 3), Fx = new Float32Array(w * h), Fy = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, gx = (sl[y * w + Math.min(w - 1, x + 1)] - sl[y * w + Math.max(0, x - 1)]) / (2 * CS), gy = (sl[Math.min(h - 1, y + 1) * w + x] - sl[Math.max(0, y - 1) * w + x]) / (2 * CS), gm = Math.hypot(gx, gy);
    let tx = G[0], ty = G[1];
    if (gm > 1e-4 && sd[i] > -20) { let ux = -gy / gm, uy = gx / gm; if (ux * G[0] + uy * G[1] < 0) { ux = -ux; uy = -uy; } const k = clamp(gm / 0.12, 0, 1); tx = G[0] + (ux - G[0]) * k; ty = G[1] + (uy - G[1]) * k; }
    tx = tx + (G[0] - tx) * 0.35; ty = ty + (G[1] - ty) * 0.35; const m = Math.hypot(tx, ty) || 1; Fx[i] = tx / m; Fy[i] = ty / m;
  }
  const A = new Float32Array(w * h), C = new Float32Array(w * h), n1 = axis === 0 ? w : h, n2 = axis === 0 ? h : w, id = (a, j) => (axis === 0 ? j * w + a : a * w + j);
  for (let i = 0; i < n1; i++) {
    const a = sgn > 0 ? i : n1 - 1 - i, pa = a - sgn;
    for (let j = 0; j < n2; j++) {
      const k = id(a, j); if (i === 0) { A[k] = 0; C[k] = j * CS; continue; }
      const fa = (axis === 0 ? Fx[k] : Fy[k]) * sgn, ft = axis === 0 ? Fy[k] : Fx[k], q = Math.max(0.3, fa), jp = clamp(j - ft / q, 0, n2 - 1), j0 = Math.floor(jp), j1 = Math.min(n2 - 1, j0 + 1), fr = jp - j0;
      A[k] = A[id(pa, j0)] * (1 - fr) + A[id(pa, j1)] * fr + CS / q; C[k] = C[id(pa, j0)] * (1 - fr) + C[id(pa, j1)] * fr;
    }
  }
  const out = new Uint16Array(w * h * 4), hf = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < w * h; i++) { out[i * 4] = hf(Fx[i]); out[i * 4 + 1] = hf(Fy[i]); out[i * 4 + 2] = hf(A[i]); out[i * 4 + 3] = hf(C[i]); }
  return out;
}

// ------------------------------------------------------------------------------------------------ the layer
export function createWater() {
  const canvas = document.createElement("canvas");
  let renderer; try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power", premultipliedAlpha: true }); } catch { return null; }
  renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0);
  const refl = document.createElement("canvas"), rctx = refl.getContext("2d"), scratch = document.createElement("canvas"), sctx = scratch.getContext("2d");
  const spans = new WeakMap(), spanCv = document.createElement("canvas"), spanX = spanCv.getContext("2d", { willReadFrequently: true });
  let colTop = null, colBot = null, colTex = null;
  /** rows that hold anything, per column, of a thing that never moves: drawn once into a small canvas and read back (one time per thing) */
  const spanOf = (key, drawFn, x, y, w, h) => {
    let s = spans.get(key); if (s && s.sprite === key.sprite && s.x === x && s.y === y) return s;
    const pw = w * 0.75 + 50, x0 = Math.floor(x - pw), y0 = Math.floor(y - h * 1.3 - 90), cw = Math.ceil(x + pw) - x0 + 1, ch = Math.ceil(y + 82) - y0 + 1;
    if (!(cw > 0 && ch > 0 && cw <= 1024 && ch <= 1024)) return null;
    spanCv.width = cw; spanCv.height = ch; spanX.setTransform(1, 0, 0, 1, -x0, -y0); drawFn(spanX);
    const a = spanX.getImageData(0, 0, cw, ch).data, rt = new Int16Array(cw).fill(ch), rb = new Int16Array(cw).fill(-1); let any = false;
    for (let r = 0, i = 3; r < ch; r++) for (let c = 0; c < cw; c++, i += 4) if (a[i]) { any = true; if (r < rt[c]) rt[c] = r; rb[c] = r; }
    if (!any) return null;   // the artwork is not there yet: try again next frame
    const top = new Int16Array(cw).fill(ch), bot = new Int16Array(cw).fill(-1);   // one texel of slack all round
    for (let c = 0; c < cw; c++) for (let d = -1; d <= 1; d++) { const k = c + d; if (k < 0 || k >= cw || rb[k] < 0) continue; if (rt[k] - 1 < top[c]) top[c] = Math.max(0, rt[k] - 1); if (rb[k] + 1 > bot[c]) bot[c] = Math.min(ch - 1, rb[k] + 1); }
    spans.set(key, s = { x0, y0, top, bot, x, y, sprite: key.sprite }); return s;
  };
  const subCache = new WeakMap();   // finished pictures of the still things standing in the water (see drawSubmerged)
  scratch.width = SCR; scratch.height = SCR;
  const reflH = document.createElement("canvas"), hctx = reflH.getContext("2d"); reflH.width = 192; reflH.height = 216;   // the hero's own above-water picture (feet 200 px down, 96 px each side of him)
  const reflHTex = new THREE.CanvasTexture(reflH); reflHTex.minFilter = reflHTex.magFilter = THREE.NearestFilter; reflHTex.generateMipmaps = false; reflHTex.flipY = false;
  const mir = document.createElement("canvas"), mctx = mir.getContext("2d"), faded = new WeakMap();   // the flipped-at-the-foot picture, half resolution
  const mirTex = new THREE.CanvasTexture(mir); mirTex.minFilter = mirTex.magFilter = THREE.LinearFilter; mirTex.generateMipmaps = false; mirTex.flipY = false;
  const reflTex = new THREE.CanvasTexture(refl); reflTex.minFilter = reflTex.magFilter = THREE.NearestFilter; reflTex.generateMipmaps = false; reflTex.flipY = false;
  const trailU = Array.from({ length: 20 }, () => new THREE.Vector4(0, 0, 0, 0)), fishU = Array.from({ length: MAXFISH * 2 }, () => new THREE.Vector4(0, 0, 0, 0)), obsU = Array.from({ length: MAXOBS }, () => new THREE.Vector4(0, 0, 0, 0)), rip = Array.from({ length: MAXRIP }, () => new THREE.Vector4(0, 0, 0, 0)), pal = Array.from({ length: 8 }, () => new THREE.Vector3());
  const cliffTex = new THREE.TextureLoader().load(new URL("../../game-art/water/cliff.png", import.meta.url).href, () => { uniforms.uCliffOn.value = 1; });
  cliffTex.minFilter = cliffTex.magFilter = THREE.NearestFilter; cliffTex.generateMipmaps = false; cliffTex.flipY = false; cliffTex.wrapS = THREE.RepeatWrapping; cliffTex.wrapT = THREE.ClampToEdgeWrapping;
  const gritTex = new THREE.TextureLoader().load(new URL("../../game-art/world/grit.png", import.meta.url).href, () => { uniforms.uGritOn.value = 1; });
  gritTex.minFilter = gritTex.magFilter = THREE.NearestFilter; gritTex.generateMipmaps = false; gritTex.flipY = false; gritTex.wrapS = gritTex.wrapT = THREE.RepeatWrapping;
  const uniforms = {
    uGrit: { value: gritTex }, uGritOn: { value: 0 }, uLight: { value: new THREE.Vector3(-0.5, 0.65, 0.57) }, uSunK: { value: 1 },
    uCliff: { value: cliffTex }, uCliffOn: { value: 0 }, uData: { value: null }, uWall: { value: null }, uRefl: { value: reflTex }, uMir: { value: mirTex }, uCol: { value: null }, uMirK: { value: new THREE.Vector2() }, uMirOn: { value: 0 }, uRBox: { value: Array.from({ length: 24 }, () => new THREE.Vector4()) }, uRN: { value: 0 }, uOrigin: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2(1, 1) }, uGL: { value: new THREE.Vector2(1, 1) }, uK: { value: 1 }, uWorld: { value: new THREE.Vector2(1, 1) }, uReflXf: { value: new THREE.Vector4() },
    uTime: { value: 0 }, uFT: { value: 0 }, uFK: { value: 1 }, uRise: { value: 0 }, uRain: { value: 0 }, uSun: { value: 1 }, uFx: { value: 1 }, uRefK: { value: 2.1 }, uFlow: { value: new THREE.Vector2(1, 0) }, uRip: { value: rip }, uFish: { value: fishU }, uObs: { value: obsU }, uHero: { value: new THREE.Vector4() }, uHeroD: { value: new THREE.Vector4(0, 1, 0, 0) }, uDirt: { value: new THREE.Vector3(0.5, 0.36, 0.22) }, uPal: { value: pal }, uTrail: { value: trailU }, uHeroWL: { value: 200 }, uTrailBox: { value: new THREE.Vector4() }, uTrailP: { value: new THREE.Vector2() }, uPush: { value: new THREE.Vector4() }, uFoam: { value: new THREE.Vector3(1, 1, 1) }, uBands: { value: 7 }, uDither: { value: 1 }, uReflS: { value: 0.66 }, uReflD: { value: 0.34 }, uClar: { value: 0.61 }, uFishVis: { value: 0.68 }, uStreak: { value: 0.76 }, uFoamI: { value: 1 }, uCaus: { value: 0.26 }, uGlint: { value: 0.4 }, uFlowMap: { value: null }, uReflH: { value: reflHTex }, uHeroPic: { value: new THREE.Vector4(0, 0, 0, 0) }, uStreakF: { value: 1.15 }, uTurb: { value: 0.52 }, uEddy: { value: 0.36 }, uEddyF: { value: 1.05 }, uPart: { value: 0.46 },
  };
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms, depthTest: false, depthWrite: false });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  const W = { lvl: 0, K: 1, gx: 0, gy: 0, gw: 0, gh: 0, lock: false, _g: { ema: 0, over: 0, up: 0, hold: 0, wait: 20000, fails: 0, trial: 0, since: 0 }, rbox: [], drawn: false, hadRefl: false, reflNew: true, lost: false, canvas, ox: 0, oy: 0, w: 0, h: 0, world: null, tex: null, trees: [], leaves: [], fish: [], swim: [], sub: new Map(), rocks: [], edata: null, hero: { k: 0, amp: 0, sp: 0, dx: 0, dy: 1, dry: 0 }, sparks: [], trail: [], trailOn: false, prsRef: null, sprayT: 0, S: 1, rise: 0, fk: 1, ft: 0, _bt: null, ripN: 0, stepAcc: 0, nextLeaf: 0.6, nextFish: 2.5, wasWet: false, texCache: new WeakMap() };
  W.dbg = { mat, renderer, scene };   // test hook (harness): lets a test swap the fragment shader and re-render the same frame
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); W.lost = true; });
  const rnd = Math.random;

  const wetAt = (c, r) => { const w = W.world; if (!w || c < 0 || r < 0 || c >= w.cols || r >= w.rows) return false; return w.waterTypes.includes(w.tiles[r * w.cols + c]); };
  const deepAt = (c, r) => { const w = W.world; if (!w || c < 0 || r < 0 || c >= w.cols || r >= w.rows) return false; const t = w.tiles[r * w.cols + c]; return t === TT.WATER || t === TT.POND; };
  const addRipple = (x, y, life, t0 = W.time) => { const v = rip[W.ripN++ % MAXRIP]; v.set(Math.round(x), Math.round(y), t0, life); };

  Object.defineProperty(W, "ready", { get: () => !W.lost && !!W.world });
  // ---- the trail: a queue of contact points (newest last), at most 20, up to ~24 px apart on a straight run, with a fixed point at every turn (world space: laid points never move).  w = depth + 100*mode (+1000 = first point of a new strand).  Head is glued to the contact point; a point dies with age, oldest first.
  const TLIFE = [1.45, 1.6, 1.15];   // same values as in the shader
  function updateTrail(eng, dt, p, t, wet, K) {
    const T2 = W.trail, dashing = !!eng.grind?.dashTw, mode = dashing ? 2 : eng.gaitMode?.() === "run" ? 1 : 0, on = wet && K >= 1.2 && (p.moving || dashing);
    if (on) {
      const x = p.x, y = p.y - K + 2, last = T2[T2.length - 1], join = last && (W.trailOn || (t - last.seen < 0.3 && Math.hypot(x - last.x, y - last.y) < 30));
      if (!join) T2.push({ x, y, px: p.x, py: p.y, t, k: K, m: mode, br: 1 });
      else {
        const prev = last.br ? null : T2[T2.length - 2];
        if (!prev) { if (Math.hypot(x - last.x, y - last.y) >= 4) T2.push({ x, y, px: p.x, py: p.y, t, k: K, m: mode, br: 0 }); }
        else {
          const gap = Math.hypot(x - last.x, y - last.y), steps = Math.min(8, Math.floor(gap / 22));
          for (let i = 1; i <= steps; i++) { const f = i / (steps + 1); T2.push({ x: last.x + (x - last.x) * f, y: last.y + (y - last.y) * f, px: last.px + (p.x - last.px) * f, py: last.py + (p.y - last.py) * f, t: last.t + (t - last.t) * f, k: K, m: mode, br: 0 }); }   // a dash covers 30 px a frame: fill the gap
          const before = T2[T2.length - 2];
          // the head point only slides FORWARD along the line it is already on; any turn (or turn back) keeps it as a fixed corner.  Judged on the hero's ground path, so a changing water depth is not mistaken for a turn
          const ax = last.px - before.px, ay = last.py - before.py, sx = p.x - last.px, sy = p.y - last.py, a = Math.hypot(ax, ay) || 1, m = Math.hypot(sx, sy);
          const straight = m < 0.3 || (Math.abs(ax * sy - ay * sx) < 0.1 * a * m && ax * sx + ay * sy >= 0);
          if (!steps && straight && Math.hypot(x - before.x, y - before.y) < 24) { last.x = x; last.y = y; last.px = p.x; last.py = p.y; last.k = K; last.t = t; last.m = mode; }
          else T2.push({ x, y, px: p.x, py: p.y, t, k: K, m: mode, br: 0 });
        }
      }
      T2[T2.length - 1].seen = t;
      if (dashing) for (let i = 0; i < 4; i++) { const d = eng.grind.dashTw, l = Math.hypot(d.x1 - d.x0, d.y1 - d.y0) || 1, sx = -(d.y1 - d.y0) / l, sy = (d.x1 - d.x0) / l, side = i & 1 ? 1 : -1, v = 40 + rnd() * 70; W.sparks.push({ x: p.x + sx * side * 5, y: p.y - K + 2 + sy * side * 4, vx: sx * side * v, vy: sy * side * v * 0.6 - (50 + rnd() * 50), t: 0, life: 0.3 + rnd() * 0.3 }); }   // a dash throws water off both sides
    }
    W.trailOn = on;
    // standing still: the wake ages faster, so it still clears from its tail to the feet (never all at once); a dash wake a little slower
    if (!p.moving && !dashing) for (const q of T2) q.t -= dt * (q.m === 2 ? 0.4 : 0.9);
    while (T2.length && t - T2[0].t > TLIFE[T2[0].m]) T2.shift();
    while (T2.length > 20) T2.shift();
    if (T2.length) T2[0].br = 1;
    let len = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < 20; i++) {
      const q = T2[T2.length - 1 - i];
      if (!q) { trailU[i].set(0, 0, 0, 0); continue; }
      trailU[i].set(q.x, q.y, q.t, q.k + 100 * q.m + (q.br ? 1000 : 0));
      const o = T2[T2.length - 2 - i]; if (o && !q.br) len += Math.hypot(q.x - o.x, q.y - o.y);
      x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y);
    }
    uniforms.uTrailBox.value.set(x0 - 64, y0 - 48, x1 + 64, y1 + 48);
    uniforms.uTrailP.value.set(T2.length ? 1 : 0, len);
  }
  // ---- Pressure pushes the water away from whoever emits it (player: follows the hero; foe: stays at the foe)
  function updatePush(eng, dt, p, t) {
    const prs = eng.grind?.prs, u = uniforms.uPush.value;
    if (!prs) { u.w = 0; W.prsRef = null; W.hero.dry = Math.max(0, (W.hero.dry || 0) - dt / 0.4); return; }   // the water is back first, then he sinks into it again
    const a = Math.min(1, prs.t / 0.22), b = Math.min(1, Math.max(0, (prs.dur + 0.5 - prs.t) / 0.5)), env = Math.max(0, Math.min(a, b)), own = prs.by === "player";
    const x = own ? p.x : prs.gx, y = (own ? p.y : prs.gy) - (own && W.hero.k > 0 ? Math.max(0, W.hero.k - 2) * 0.6 : 0);
    const R = (own ? 82 : 66) * (0.55 + 0.45 * a) * (1 + 0.1 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 12.9));
    u.set(x, y, R, env);
    // owner 29 Dec: while the water is pushed away the hero's sunk part shows again; he only goes under once the water has closed back over that place
    W.hero.dry = own ? Math.max(W.hero.dry || 0, clamp(a * 1.6, 0, 1)) : 0;
    if (W.prsRef !== prs) {
      W.prsRef = prs;
      if (wetAt(Math.floor(x / W.world.tile), Math.floor(y / W.world.tile))) for (let i = 0; i < 26; i++) { const q = (i / 26) * 6.2832 + rnd() * 0.2, v = 90 + rnd() * 80; W.sparks.push({ x: x + Math.cos(q) * 16, y: y + Math.sin(q) * 11, vx: Math.cos(q) * v, vy: Math.sin(q) * v * 0.66 - 60, t: 0, life: 0.4 + rnd() * 0.3 }); }
    }
  }
  Object.assign(W, {
    /** switch to another area: builds (and caches) its data texture, palette, current direction and the list of trees that can drop leaves into the water */
    setWorld(world) {
      if (W.world === world) return; W.world = world; if (!world?.waterTypes) return;
      let e = W.texCache.get(world);
      if (!e) { const { data, w, h, sd } = buildData(world), tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.generateMipmaps = false; tex.needsUpdate = true;
        const ftex = new THREE.DataTexture(buildFlow(world, sd, w, h), w, h, THREE.RGBAFormat, THREE.HalfFloatType); ftex.minFilter = ftex.magFilter = THREE.LinearFilter; ftex.wrapS = ftex.wrapT = THREE.ClampToEdgeWrapping; ftex.generateMipmaps = false; ftex.needsUpdate = true; const wall = buildWall(world, data, w, h), wtex = new THREE.DataTexture(wall.data, wall.w, wall.h, THREE.RGBAFormat, THREE.UnsignedByteType); wtex.minFilter = wtex.magFilter = THREE.LinearFilter; wtex.wrapS = wtex.wrapT = THREE.ClampToEdgeWrapping; wtex.generateMipmaps = false; wtex.needsUpdate = true;
        e = { tex, ftex, wtex, d: { data, w, h, wall } }; W.texCache.set(world, e); }
      W.tex = e.tex; W.edata = e.d; uniforms.uData.value = e.tex; uniforms.uWall.value = e.wtex; uniforms.uFlowMap.value = e.ftex; uniforms.uWorld.value.set(world.cols * world.tile, world.rows * world.tile);
      const P = world.pal || [], bt = P[4] ? rgb(P[4]) : null, nB = clamp(Math.round(PR.toonBands), 3, 8), ps = rgb(PR.palette.shallow), pm = rgb(PR.palette.mid), pd = rgb(PR.palette.deep);   // owner's studio preset: shallow -> mid -> deep in nB toon bands; the biome water colour tints it 8 %
      for (let i = 0; i < nB; i++) { const u = i / (nB - 1), c = u < 0.5 ? mix3(ps, pm, u * 2) : mix3(pm, pd, (u - 0.5) * 2), m = bt ? mix3(c, bt, 0.08) : c; pal[i].set(m[0], m[1], m[2]); }
      { const U = uniforms, f = rgb(PR.palette.foam); U.uBands.value = nB; U.uFoam.value.set(f[0], f[1], f[2]); U.uDither.value = PR.ditherStrength; U.uReflS.value = PR.reflectionStrength; U.uReflD.value = PR.reflectionDistortion; U.uClar.value = PR.clarity; U.uFishVis.value = PR.fishVisibility; U.uStreak.value = PR.streakIntensity; U.uFoamI.value = PR.foamIntensity; U.uCaus.value = PR.causticsIntensity; U.uGlint.value = PR.glintDensity; U.uStreakF.value = PR.streakFrequency ?? 1; U.uTurb.value = PR.turbulenceIntensity ?? 0.5; U.uEddy.value = (PR.eddyIntensity ?? 0.5) * (0.4 + 0.6 * (PR.wakeLength ?? 0.5)); U.uEddyF.value = PR.eddyFrequency ?? 1; U.uPart.value = PR.particleDensity ?? 0.4; }
      { const dc = P[2] ? rgb(P[2]) : [0.5, 0.36, 0.22]; uniforms.uDirt.value.set(dc[0] * 0.95, dc[1] * 0.85, dc[2] * 0.8); }
      const f = { E: [1, 0], W: [-1, 0], S: [0, 1], N: [0, -1] }[world.flowDir || "E"]; uniforms.uFlow.value.set(f[0], f[1]);
      W.trees = []; const T = world.tile;
      for (const pr of world.props || []) { if (!/^tree_/.test(pr.name)) continue; const c = Math.floor(pr.x / T), r = Math.floor(pr.y / T); for (let k = 0; k <= 3; k++) if (wetAt(c, r + k)) { W.trees.push({ pr, c, r: r + k }); break; } }
      W.sub = new Map(); W.rocks = [];   // props that stand IN the water: how deep they sit (their mirror starts at the waterline, so the sunk part is cut), and the stones that disturb the current
      for (const pr of world.props || []) {
        const c = Math.floor(pr.x / T), r = Math.floor(pr.y / T); if (!wetAt(c, r) || (pr.h || 0) < 10) continue;
        const rock = /^(rock|pebble)_/.test(pr.name); if (!rock && pr.sink == null) continue;
        const sub = pr.sink != null ? clamp(pr.sink, 0, 0.9) * pr.h : pr.h * (0.40 + 0.18 * sstep(0.2, 0.7, W.depthAt(pr.x, pr.y)) + 0.05 * (jh21(pr.x, pr.y) - 0.5));   // a stone in the water is about half sunk (the more so the deeper it is)
        if (sub >= 2) W.sub.set(pr, sub); if (rock) W.rocks.push({ pr, x: pr.x, y: pr.y - Math.max(0, sub), R: Math.max(6, (pr.w || 24) * 0.4) });
      }
      for (let i = 0; i < MAXRIP; i++) rip[i].set(0, 0, 0, 0); W.leaves.length = 0; W.fish.length = 0; W.swim.length = 0; W.sparks.length = 0; W.trail.length = 0; W.trailOn = false; W.prsRef = null; uniforms.uTrailP.value.set(0, 0); uniforms.uPush.value.set(0, 0, 0, 0); for (const v of trailU) v.set(0, 0, 0, 0); for (const v of fishU) v.set(0, 0, 0, 0); for (const v of obsU) v.set(0, 0, 0, 0);
    },
    /** is any water inside the view?  (cheap tile scan) */
    hasWater(view) {
      const w = W.world; if (!w?.waterTypes) return false; const T = w.tile, c0 = Math.max(0, Math.floor(view.x0 / T) - 1), c1 = Math.min(w.cols - 1, Math.floor(view.x1 / T) + 1), r0 = Math.max(0, Math.floor(view.y0 / T) - 1), r1 = Math.min(w.rows - 1, Math.floor(view.y1 / T) + 1);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (w.waterTypes.includes(w.tiles[r * w.cols + c])) return true; return false;
    },
    /** the area's water data at a world point: [signed shore distance px, depth class 0..1, current 0..1] (bilinear, same texels the shader reads) */
    sample(x, y) {
      const e = W.edata; if (!e) return [-128, 0, 0]; const { data, w, h } = e, fx = clamp(x / CS - 0.5, 0, w - 1.001), fy = clamp(y / CS - 0.5, 0, h - 1.001), x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
      const q = (k) => { const a = data[(y0 * w + x0) * 4 + k], b = data[(y0 * w + x0 + 1) * 4 + k], c = data[((y0 + 1) * w + x0) * 4 + k], d = data[((y0 + 1) * w + x0 + 1) * 4 + k], m = a + (b - a) * tx; return m + (c + (d - c) * tx - m) * ty; };
      return [q(0) - 128, q(1) / 255, q(2) / 255];
    },
    /** owner 28 Dec: every raised river/pond edge is a walking barrier - the drawn wall where we see it, the crisp lip where the face points away.  Only path mouths / roads (gentle swash) let you through. */
    cliffAt(x, y) {
      const e = W.edata; if (!e || !W.world?.waterTypes) return false; if (e.data[(clamp(Math.floor(y / CS), 0, e.h - 1) * e.w + clamp(Math.floor(x / CS), 0, e.w - 1)) * 4 + 3] < 128) return false;   // only a path mouth / road is the way in
      const q = e.wall, k = (clamp(Math.floor(y / WC), 0, q.h - 1) * q.w + clamp(Math.floor(x / WC), 0, q.w - 1)) * 4; if (q.data[k + 3] >= 128) return true;
      const fx = Math.floor(x), fy = Math.floor(y), sd = W.sample(x, y)[0] + (jvn(fx * 0.045, fy * 0.045) - 0.5) * 20 + (jvn(fx * 0.13 + 7, fy * 0.13 + 7) - 0.5) * 7;
      return sd > -8 && sd < 3;
    },
    /** water depth 0..1 at a world point, exactly as the shader computes it (including its organic shoreline) - 0 on dry land */
    depthAt(x, y, slope = 64) {
      const [r, cls] = W.sample(x, y), fx = Math.floor(x), fy = Math.floor(y); const sd = r + (jvn(fx * 0.045, fy * 0.045) - 0.5) * 20 + (jvn(fx * 0.13 + 7, fy * 0.13 + 7) - 0.5) * 7;
      return sd <= 0 ? 0 : Math.min(clamp(sd / slope, 0, 1) * 1.25, cls);
    },
    /** px of the body under the surface when standing at (x, y): 0 on land */
    debugTrail(pts) { W.freezeTrail = !!pts; for (let i = 0; i < 20; i++) { const q = pts?.[i]; if (q) trailU[i].set(q.x, q.y, (q.t0 ?? uniforms.uTime.value) - q.age, q.k + 100 * (q.m || 0)); else trailU[i].set(0, 0, 0, 0); } uniforms.uTrailBox.value.set(-1e5, -1e5, 1e5, 1e5); uniforms.uTrailP.value.set(pts ? 1 : 0, 200); return trailU.slice(0, 3).map((v) => v.toArray()); },   // test hook (harness): a fixed trail at a fixed body depth
    wadeDepth(x, y) { return wadeOf(W.depthAt(x, y, 150)); },   // the bed slopes gently away from the bank: ankle -> knee -> waist over about a tile, so the hero goes IN slowly
    /** 0..1: how much of an object's mirror image reaches the water.  No water under the feet (within ~2.6 tiles below) = 0; farther water = weaker. */
    strengthAt(x, y) {
      const w = W.world; if (!w) return 0; const T = w.tile, c = Math.floor(x / T), r = Math.floor(y / T);
      for (let k = 0; k <= 4; k++) if (wetAt(c, r + k)) { const d = k === 0 ? 0 : (r + k) * T - y; return clamp(1 - d / (3.4 * T), 0, 1) ** 1.1; }
      return 0;
    },
    /** size the canvases for this view (origin = floor of the camera, so the water never swims against the world) and start a fresh reflection picture */
    begin(view, time, sunA, rain, shx = -0.3) {
      uniforms.uLight.value.set(shx * 1.5, 0.75, 0.62).normalize(); uniforms.uSunK.value = clamp(sunA, 0, 1);   // the cliff's key light comes from the sun's side
      const ox = Math.floor(view.x0), oy = Math.floor(view.y0), w = Math.ceil(view.x1) - ox + 1, h = Math.ceil(view.y1) - oy + 1;
      // the GL cell lattice is locked to the WORLD (origin snapped to a multiple of U px), so a lower-resolution water pass never shimmers while the camera walks
      const K = W.K, U = K === 1.5 ? 3 : Math.max(1, Math.round(K)), gx = Math.floor(ox / U) * U, gy = Math.floor(oy / U) * U, gw = Math.ceil((ox - gx + w) / K) + 1, gh = Math.ceil((oy - gy + h) / K) + 1;
      if (gw !== W.gw || gh !== W.gh) { W.gw = gw; W.gh = gh; renderer.setSize(gw, gh, false); uniforms.uGL.value.set(gw, gh); }
      if (w !== W.w || h !== W.h) { W.w = w; W.h = h; refl.width = w + 2 * PAD; refl.height = h + 2 * PAD; reflTex.dispose(); colTop = new Int32Array(refl.width); colBot = new Int32Array(refl.width); colTex?.dispose(); colTex = new THREE.DataTexture(new Uint8Array(refl.width * 4), refl.width, 1, THREE.RGBAFormat, THREE.UnsignedByteType); colTex.minFilter = colTex.magFilter = THREE.NearestFilter; colTex.generateMipmaps = false; uniforms.uCol.value = colTex; W.reflNew = true; mir.width = Math.ceil(refl.width / 2); mir.height = Math.ceil(refl.height / 2); mirTex.dispose(); uniforms.uMirK.value.set(0.5 / mir.width, 0.5 / mir.height); uniforms.uSize.value.set(w, h); uniforms.uReflXf.value.z = 1 / refl.width; uniforms.uReflXf.value.w = 1 / refl.height; }
      uniforms.uK.value = K; W.gx = gx; W.gy = gy;
      W.ox = ox; W.oy = oy; W.time = time; uniforms.uOrigin.value.set(gx, gy); uniforms.uReflXf.value.x = ox - PAD; uniforms.uReflXf.value.y = oy - PAD;
      uniforms.uHeroPic.value.z = 0; uniforms.uTime.value = time;
      {   // weather -> the river: the current speeds up (flow clock) and the level rises with the rain (weather.rain eases 0 -> .8 rain -> 1 storm, so both ease too)
        const r = clamp(rain || 0, 0, 1), dtw = W._bt == null ? 0 : clamp(time - W._bt, 0, 0.1); W._bt = time;
        W.fk = 1 + 2.8 * r + 2.6 * sstep(0.8, 1, r); W.rise = 15 * r + 9 * sstep(0.8, 1, r); W.ft += dtw * W.fk;   // owner 21 Dec: the change normal -> rain was not felt at all.  Rain (r~.8): the current runs ~3x faster, the water stands ~12 px (path ~26 px) higher; a storm ~6x / ~24 px
        uniforms.uFT.value = W.ft; uniforms.uFK.value = W.fk; uniforms.uRise.value = W.rise;
      } uniforms.uSun.value = Math.max(0.25, sunA); uniforms.uRain.value = rain || 0;
      rctx.setTransform(1, 0, 0, 1, 0, 0); rctx.clearRect(0, 0, refl.width, refl.height); rctx.setTransform(1, 0, 0, 1, -(ox - PAD), -(oy - PAD));
      W.rbox.length = 0; W.drawn = false; colTop.fill(65535); colBot.fill(0);
      mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.clearRect(0, 0, mir.width, mir.height); mctx.setTransform(0.5, 0, 0, 0.5, -(ox - PAD) / 2, -(oy - PAD) / 2); W.mDrawn = false;
    },
    /** can the water see the mirror of something w x h standing with its foot at (x, foot)?  Any wet tile inside the flipped rectangle, within the view */
    mirrorSees(x, foot, w, h, view) {
      if (!W.world) return false; const T = W.world.tile, x0 = Math.max(x - w / 2, view.x0), x1 = Math.min(x + w / 2, view.x1), y0 = Math.max(foot, view.y0), y1 = Math.min(foot + h, view.y1);
      if (x1 <= x0 || y1 <= y0) return false;
      for (let r = Math.floor(y0 / T); r <= Math.floor(y1 / T); r++) for (let c = Math.floor(x0 / T); c <= Math.floor(x1 / T); c++) if (wetAt(c, r)) return true;
      return false;
    },
    /** draw something that stands on land into the flipped picture: `drawFn` draws it upright in world coordinates, it comes out mirrored about the line y = foot */
    mirror(drawFn, foot) { mctx.save(); mctx.translate(0, 2 * foot); mctx.scale(1, -1); drawFn(mctx); mctx.restore(); W.mDrawn = true; },
    /** a copy of a still image whose mirror fades toward its top (cached) */
    faded(img) {
      let f = faded.get(img); if (f) return f;
      const k = Math.min(1, 512 / Math.max(img.width, img.height)); f = document.createElement("canvas"); f.width = Math.max(1, Math.round(img.width * k)); f.height = Math.max(1, Math.round(img.height * k));
      const x = f.getContext("2d"); x.drawImage(img, 0, 0, f.width, f.height); const g = x.createLinearGradient(0, f.height, 0, 0); g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0.45)");
      x.globalCompositeOperation = "destination-in"; x.fillStyle = g; x.fillRect(0, 0, f.width, f.height); faded.set(img, f); return f;
    },
    /** draw one object UPRIGHT into the above-water picture (world coordinates, feet at x, y).  The shader looks up from every water pixel for the object's bottom edge and mirrors there (owner's studio shader).
     *  clipY = the waterline of something that stands IN the water: the sunk part is cut away, so only the part above the surface can ever reflect.  null = the whole artwork (it stands on the bank). */
    above(drawFn, x, y, w, h, clipY = null, still = null) {
      { const pw = w * 0.75 + 18, foot = clipY ?? y; W.rbox.push([x - pw, y - h * 1.3 - 26, x + pw, Math.max(y + 18, foot + 1.1 * (h * 1.15 + 10) + 8)]); W.drawn = true; }   // where this object can put pixels (generous): the shader only probes the mirror under these boxes
      rctx.save(); if (clipY != null) { const top = y - h * 1.15 - 30; rctx.beginPath(); rctx.rect(x - w - 20, top, 2 * w + 40, clipY - top); rctx.clip(); }
      drawFn(rctx); rctx.restore();
      // which columns of the picture now hold something, and between which rows (the shader looks nowhere else)
      const bx0 = W.ox - PAD, by0 = W.oy - PAD, rw = colTop.length, rh = refl.height, cut = clipY == null ? 1e9 : Math.ceil(clipY);
      const put = (wx, t, b) => { const cx = wx - bx0; if (cx < 0 || cx >= rw) return; const lo = Math.max(0, Math.min(t, cut) - by0), hi = Math.min(b, cut) - by0; if (hi < 0) return; if (lo < colTop[cx]) colTop[cx] = Math.min(lo, 65535); const h2 = hi >= rh - 1 ? 65535 : hi; if (h2 > colBot[cx]) colBot[cx] = h2; };
      const s = still && spanOf(still, drawFn, x, y, w, h);
      if (s) for (let i = 0; i < s.top.length; i++) { if (s.bot[i] >= 0) put(s.x0 + i, s.y0 + s.top[i], s.y0 + s.bot[i]); }
      else { const pw = w * 0.75 + 50; for (let wx = Math.floor(x - pw), end = Math.ceil(x + pw); wx <= end; wx++) put(wx, Math.floor(y - h * 1.3 - 90), Math.ceil(y + 82 + h * 1.3)); }   // something that moves: the whole box, generously
    },
    /** the hero's own picture (same idea as above(), but kept apart so his mirror and the mirror of whatever stands in front of / behind him never run into each other) */
    aboveHero(drawFn, x, y, w, h, clipY = null) {
      const ox = Math.round(x) - 96, oy = Math.round(y) - 200;
      hctx.setTransform(1, 0, 0, 1, 0, 0); hctx.clearRect(0, 0, 192, 216); hctx.setTransform(1, 0, 0, 1, -ox, -oy);
      hctx.save(); if (clipY != null) { hctx.beginPath(); hctx.rect(ox, oy, 192, Math.max(0, clipY - oy)); hctx.clip(); }
      drawFn(hctx); hctx.restore(); uniforms.uHeroPic.value.set(ox, oy, 1 / 192, 1 / 216); uniforms.uHeroWL.value = (clipY ?? y) - oy; reflHTex.needsUpdate = true;   // the mirror starts at the waterline: nothing behind him
    },
    /** draw an object that stands IN the water, `sub` px of it under the surface: the part under the waterline is tinted by the water, wobbles sideways in whole-pixel strips (refraction), a light line + foam
     *  follow the silhouette at the waterline, and (opt.ring) pixel rings lap around it - front arcs over the body, back arcs behind it.  Rendered at device resolution (W.S = canvas px per world unit), so it is as sharp as a normal sprite. */
    drawSubmerged(c, drawFn, x, y, sub, w, h, t, opt = {}) {
      sub += W.rise * 0.8;   // the rain-swollen river stands a few px higher on whatever stands in it
      const S = clamp(W.S || 1, 1, 3), R = Math.min(Math.floor(SCR / 2 / S) - 2, Math.ceil(w * 0.75) + 8), top = Math.min(Math.floor(SCR / S) - 16, Math.ceil(h) + 8), bot = 8, Hh = top + bot, wl = Math.round(top - sub), cy = y - sub + 1;
      const ghost = opt.ghost ?? 0.2, dx = Math.round((x - R) * S) / S, dy = Math.round((y - top) * S) / S, sw = Math.ceil(2 * R * S), sh = Math.ceil(Hh * S), css = (i) => `${(pal[i].x * 255) | 0},${(pal[i].y * 255) | 0},${(pal[i].z * 255) | 0}`;
      const ring = opt.ring, rings = (front) => { if (!ring) return; c.save(); c.lineWidth = 1.3; c.setLineDash([5, 3]); c.lineDashOffset = -t * 6; for (let i = 0; i < ring.n; i++) { const ph = (t * (ring.rate || 0.8) + i / ring.n) % 1, rx = ring.rx0 + ph * ring.spread, ry = rx * 0.36; c.strokeStyle = `rgba(228,250,246,${((1 - ph) * (ring.a ?? 0.7)).toFixed(3)})`; c.beginPath(); c.ellipse(x, cy, rx, ry, 0, front ? 0 : Math.PI, front ? Math.PI : 2 * Math.PI); c.stroke(); } c.restore(); };
      const paint = (x2, ft) => {
        x2.setTransform(1, 0, 0, 1, 0, 0); x2.clearRect(0, 0, sw + 2, sh + 2); x2.setTransform(S, 0, 0, S, (R - x) * S, (top - y + (opt.bob || 0)) * S); drawFn(x2);
        x2.setTransform(S, 0, 0, S, 0, 0); x2.globalCompositeOperation = "source-atop";
        const g = x2.createLinearGradient(0, wl, 0, top + bot); g.addColorStop(0, `rgba(${css(2)},.26)`); g.addColorStop(0.5, `rgba(${css(3)},.38)`); g.addColorStop(1, `rgba(${css(5)},.52)`); x2.fillStyle = g; x2.fillRect(0, wl, 2 * R, Hh - wl);
        x2.fillStyle = "rgba(216,244,240,.62)"; x2.fillRect(0, wl - 1, 2 * R, 1); x2.fillStyle = "rgba(255,255,255,.78)"; const fx = Math.floor(x); for (let i = 0; i < 2 * R; i += 2) if (jh21(i + fx, ft) > 0.72) x2.fillRect(i, wl - 2, 2, 1);
        // the sunk part is only a thin ghost under the surface (the mirror of the part above the water covers it)
        x2.globalCompositeOperation = "destination-in"; const gd = x2.createLinearGradient(0, 0, 0, Hh); gd.addColorStop(0, "rgba(0,0,0,1)"); gd.addColorStop(clamp(wl / Hh, 0, 1), "rgba(0,0,0,1)"); gd.addColorStop(clamp((wl + 2.5) / Hh, 0, 1), `rgba(0,0,0,${opt.band ?? 0.5})`); gd.addColorStop(clamp((wl + 4.5) / Hh, 0, 1), `rgba(0,0,0,${ghost})`); gd.addColorStop(clamp((wl + sub) / Hh, 0, 1), `rgba(0,0,0,${(ghost * 0.5).toFixed(3)})`); gd.addColorStop(1, `rgba(0,0,0,${(ghost * 0.5).toFixed(3)})`); x2.fillStyle = gd; x2.fillRect(0, 0, 2 * R, Hh);
        x2.globalCompositeOperation = "source-over";
      };
      // a thing that never moves (a stone in the water) keeps its own finished picture and repaints it only when the sparkle frame changes (6 a second, not every frame):
      // no switch to another canvas on the frames in between, which is the costly part on a phone
      let src = scratch;
      if (opt.cache) {
        const ft = Math.floor(t * 6 + fr(x * 0.137)), sig = `${S}|${sw}|${sh}|${wl}|${Math.round(x * S)}|${Math.round(y * S)}|${ghost}|${opt.band}|${opt.sig}|${css(2)}|${css(3)}|${css(5)}|${ft}`;
        let e = subCache.get(opt.cache); if (!e) { const cv = document.createElement("canvas"); subCache.set(opt.cache, e = { cv, x: cv.getContext("2d"), sig: "" }); }
        if (e.sig !== sig) { if (e.cv.width !== sw + 2 || e.cv.height !== sh + 2) { e.cv.width = sw + 2; e.cv.height = sh + 2; } e.x.imageSmoothingQuality = sctx.imageSmoothingQuality; paint(e.x, ft); e.sig = sig; }
        src = e.cv;
      } else paint(sctx, Math.floor(t * 6));
      rings(false);
      const wlS = Math.round(wl * S); c.drawImage(src, 0, 0, sw, wlS, dx, dy, sw / S, wlS / S);
      const amp = opt.wob ?? 0.9, step = Math.max(1, Math.round(3 * S));
      for (let sy = wlS; sy < sh; sy += step) { const hh = Math.min(step, sh - sy), wob = Math.round(Math.sin(t * 3.1 + (sy / S) * 0.62 + x * 0.11) * amp); c.drawImage(src, 0, sy, sw, hh, dx + wob, dy + sy / S, sw / S, hh / S); }
      rings(true);
    },
    /** a ring on the water (creatures use it: frog leaps in, dragonfly dips) and a little burst of drops */
    addRipple(x, y, life = 1.3, t0) { addRipple(x, y, life, t0 ?? W.time); },
    splash(x, y, n = 6) { for (let i = 0; i < n; i++) W.sparks.push({ x: x + (rnd() - 0.5) * 8, y: y - 2 + rnd() * 2, vx: (rnd() - 0.5) * 50, vy: -(40 + rnd() * 40), t: 0, life: 0.35 + rnd() * 0.25 }); },
    /** water pass resolution level: 0 = full (1 cell = 1 world px), 1 = 2/3, 2 = 1/2 (nearest-upscaled, lattice locked to the world).  lock = true freezes the governor (benchmarks / harness). */
    setLevel(l, lock) { l = clamp(l | 0, 0, 2); W.lvl = l; W.K = [1, 1.5, 2][l]; if (lock != null) W.lock = !!lock; try { localStorage.setItem("mwp.waterLv", String(l)); } catch {} },
    /** DYNAMIC RESOLUTION for the water pass (the way the JP / KR / CN mobile docs and Netmarble's ADPF case do it: resolution is the lever with the biggest GPU effect; the scale follows MEASURED frame time).
     *  ms = real frame interval, goal = frame budget (16.7 ms at 60), on = water was drawn this frame.  Steps DOWN when frames keep missing the budget (1.2 s of evidence), probes UP after a long calm spell
     *  (vsync hides headroom, so up is a trial: if the budget is missed again within 4 s it goes back and the next trial waits twice as long; after 3 failed trials the level is final). */
    govern(ms, goal, on) {
      const g = W._g; if (W.lock || !on || !(ms > 0) || ms > 250) { g.over = 0; return; }
      g.ema = g.ema ? g.ema * 0.85 + ms * 0.15 : ms; g.since += ms; g.hold = Math.max(0, g.hold - ms);
      const bad = g.ema > goal * 1.06; g.over = bad ? g.over + ms : Math.max(0, g.over - ms);
      if (g.over > (g.trial ? 500 : 1200) && g.hold <= 0 && W.lvl < 2) {
        if (g.trial > 0 && g.since < 4000) { g.fails++; g.wait = Math.min(300000, g.wait * 2); }   // the trial level did not hold: back, and wait longer
        g.trial = 0; W.setLevel(W.lvl + 1); g.over = 0; g.ema = goal; g.hold = 1500; g.up = 0; g.since = 0; return;
      }
      if (W.lvl > 0 && g.fails < 3 && !bad) { g.up += ms; if (g.up > g.wait) { g.up = 0; g.trial = 1; g.since = 0; g.ema = goal; W.setLevel(W.lvl - 1); } } else if (bad) g.up = 0;
      if (g.trial && g.since > 4000) g.trial = 0, g.wait = Math.max(20000, g.wait / 2);   // the trial held: the next one may come sooner again
    },
    /** run the shader into the internal canvas */
    render() {
      // the props picture is uploaded only when it holds something (or just stopped holding something): an empty ~2 MB canvas was re-uploaded every frame
      if (W.mDrawn || W.mHad || W.reflNew) mirTex.needsUpdate = true; W.mHad = W.mDrawn; uniforms.uMirOn.value = W.mDrawn ? 1 : 0;
      if (W.drawn || W.hadRefl || W.reflNew) reflTex.needsUpdate = true; W.hadRefl = W.drawn; W.reflNew = false;
      if (colTex) { const d = colTex.image.data; for (let i = 0; i < colTop.length; i++) { const t = colTop[i], b = colBot[i], o = i * 4; d[o] = t >> 8; d[o + 1] = t & 255; d[o + 2] = b >> 8; d[o + 3] = b & 255; } colTex.needsUpdate = true; }
      let bx = W.rbox; if (bx.length > 24) { bx = bx.slice().sort((a, b) => a[0] - b[0]); while (bx.length > 24) { let bi = 0, bg = 1e9; for (let i = 0; i + 1 < bx.length; i++) { const g = bx[i + 1][0] - bx[i][2]; if (g < bg) { bg = g; bi = i; } } const a = bx[bi], b = bx[bi + 1]; bx.splice(bi, 2, [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]); } }
      const U = uniforms.uRBox.value; for (let i = 0; i < bx.length; i++) U[i].set(bx[i][0], bx[i][1], bx[i][2], bx[i][3]); uniforms.uRN.value = bx.length;
      renderer.render(scene, cam);
    },
    /** blit into the world canvas (world transform active): 1 canvas px = 1 world unit, nearest-neighbour */
    blit(c) { const sm = c.imageSmoothingEnabled; c.imageSmoothingEnabled = false; c.drawImage(canvas, 0, 0, W.gw, W.gh, W.gx, W.gy, W.gw * W.K, W.gh * W.K); c.imageSmoothingEnabled = sm; },
    /** ring + leaf + fish sources (called once per frame while water is on screen).  actors = [{x, y, r}] everything that scares the fish: the hero and every NPC (r = how close is too close) */
    update(eng, dt, actors = []) {
      W.time = eng.time;
      const w = W.world, T = w.tile, p = eng.player, t = eng.time, H = W.hero, wet = wetAt(Math.floor(p.x / T), Math.floor(p.y / T));
      { const k = wet ? W.wadeDepth(p.x, p.y) : 0; H.k = k >= 1.2 ? k : 0; H.amp += ((H.k >= 1.2 ? clamp(H.k / 10, 0, 1) * (p.moving ? 1 : 0.3) : 0) - H.amp) * Math.min(1, dt * (p.moving ? 12 : 3));
        const px = p.path?.[0] ? p.path[0].x - p.x : 0, py = p.path?.[0] ? p.path[0].y - p.y : 0, pl = Math.hypot(px, py); if (p.moving && pl > 1e-3) { H.dx = (H.dx ?? 0) + (px / pl - (H.dx ?? 0)) * Math.min(1, dt * 4); H.dy = (H.dy ?? 1) + (py / pl - (H.dy ?? 1)) * Math.min(1, dt * 4); const m = Math.hypot(H.dx, H.dy) || 1; H.dx /= m; H.dy /= m; } H.sp += ((p.moving ? 1 : 0) - H.sp) * Math.min(1, dt * 3);
        uniforms.uHero.value.set(Math.round(p.x), Math.round(p.y - H.k + 2), H.amp, 0); uniforms.uHeroD.value.set(H.dx ?? 0, H.dy ?? 1, H.sp, H.k); }
      if (wet) { const wy = p.y - Math.max(2, H.k - 2); if (!W.wasWet) { const e = clamp(H.k / 16, 0.25, 1); addRipple(p.x, wy, 0.8 + 1.1 * e); if (e > 0.5) addRipple(p.x, wy, 1.4, t + 0.14); for (let i = 0, n = Math.round(2 + 5 * e); i < n; i++) W.sparks.push({ x: p.x + (rnd() - 0.5) * (6 + 12 * e), y: p.y - H.k + rnd() * 3, vx: (rnd() - 0.5) * 60, vy: -(40 + rnd() * 50), t: 0, life: 0.4 + rnd() * 0.3 }); } if (p.moving) { W.stepAcc += dt; if (W.stepAcc > (H.k > 6 ? 0.2 : 0.3)) { W.stepAcc = 0; addRipple(p.x, wy, 1.1); } } } W.wasWet = wet;
      if (!W.freezeTrail) updateTrail(eng, dt, p, t, wet, H.k >= 1.2 ? H.k + W.rise * 0.8 : H.k);   // the drawn waterline includes the rain rise, so the wake does too
      updatePush(eng, dt, p, t);
      // spray at the waterline while the hero wades
      if (H.k >= 1.2 && p.moving) { W.sprayT -= dt; if (W.sprayT < 0) { const eK = clamp(H.k / 16, 0.2, 1); W.sprayT = 0.07 + rnd() * 0.06; for (let i = 0, n = Math.round(eK * 1.6 + rnd() * 0.5); i < n; i++) W.sparks.push({ x: p.x + (rnd() - 0.5) * (6 + 16 * eK), y: p.y - H.k + (rnd() - 0.3) * 5, vx: (rnd() - 0.5) * 44, vy: -(34 + rnd() * 40), t: 0, life: 0.35 + rnd() * 0.25 }); } }
      for (const q of W.sparks) { q.t += dt; q.vy += 170 * dt; q.x += q.vx * dt; q.y += q.vy * dt; } W.sparks = W.sparks.filter((q) => q.t < q.life);
      const cx0 = eng.cam.x, cy0 = eng.cam.y, vw = eng.vw / eng.zoom, vh = eng.vh / eng.zoom, inView = (x, y) => x > cx0 - 40 && x < cx0 + vw + 40 && y > cy0 - 40 && y < cy0 + vh + 40;
      // obstacles for the shader: the wading hero + stones that stand in the water (darker foot, foam ring, a wake downstream)
      { let n = 0; if (H.k > 8) obsU[n++].set(Math.round(p.x), Math.round(p.y - H.k + 2), 10 + H.k * 0.1, 1); for (const o of W.rocks) { if (n >= MAXOBS) break; if (inView(o.x, o.y)) obsU[n++].set(Math.round(o.x), Math.round(o.y), o.R, 1); } for (; n < MAXOBS; n++) obsU[n].set(0, 0, 0, 0); }
      if ((W.nextLeaf -= dt) < 0) {   // a leaf drops from a tree that stands by the water, lands, makes a ring, floats a while
        W.nextLeaf = 1.2 + rnd() * 2.2; const vis = W.trees.filter((q) => inView(q.pr.x, q.pr.y + 120)); const q = vis[Math.floor(rnd() * vis.length)];
        if (q && W.leaves.length < 8) { const tx = q.pr.x + (rnd() - 0.5) * 70, ty = (q.r + 0.2 + rnd() * 0.6) * T; if (wetAt(Math.floor(tx / T), Math.floor(ty / T))) W.leaves.push({ x0: q.pr.x + (rnd() - 0.5) * q.pr.w * 0.4, y0: q.pr.y - q.pr.h * (0.45 + rnd() * 0.3), tx, ty, t0: t, dur: 1.3 + rnd() * 0.9, ph: rnd() * 6, col: leafColourOf(q.pr.name), landed: false, drift: 0 }); }
      }
      if ((W.nextFish -= dt) < 0) {   // a fish breaks the surface in deep water
        W.nextFish = 3 + rnd() * 4.5;
        for (let k = 0; k < 14; k++) { const x = cx0 + (0.1 + rnd() * 0.8) * vw, y = cy0 + (0.1 + rnd() * 0.8) * vh; if (deepAt(Math.floor(x / T), Math.floor(y / T)) && deepAt(Math.floor((x + 40) / T), Math.floor(y / T)) && deepAt(Math.floor((x - 40) / T), Math.floor(y / T))) { addRipple(x, y, 2.2, t); addRipple(x + (rnd() - 0.5) * 8, y + 1, 1.5, t + 0.3); W.fish.push({ x, y, t0: t }); break; } }
      }
      // ---- fish.  In the shallows they are real little fish, easy to see and busy darting about; in deep water they pick other patterns (wander / circle / zig-zag / dive) and when they dive they fade out
      //      (visibility = own dive depth against the water depth there) and come back when they rise or swim over the shallows.  Anything that comes too close (hero, NPC) makes them bolt: a ring, a burst of speed, away from it.
      { const F = W.swim, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), room = (x, y, a, f) => { const L = [13, 16, 28, 10][f.kind] * f.sc, Wd = [4.5, 4.5, 3, 7][f.kind] * f.sc, ca = Math.cos(a), sa = Math.sin(a); for (const [u, v] of [[L * 0.6, 0], [-L, 0], [-L * 0.5, 0], [0, Wd], [0, -Wd]]) if (W.depthAt(x + ca * u - sa * v, y + sa * u + ca * v) < 0.13) return false; return true; };   // the whole body must lie in water
        W.fishT = (W.fishT ?? 0) - dt; if (W.fishT <= 0) { W.fishT = 1; let wetN = 0; for (let k = 0; k < 24; k++) if (wetAt(Math.floor((cx0 + rnd() * vw) / T), Math.floor((cy0 + rnd() * vh) / T))) wetN++; W.fishWant = clamp(Math.round(wetN / 24 * 13), 1, MAXFISH - 1); }
        for (let tries = 0; F.length < (W.fishWant || 0) && tries < 6; tries++) { const x = cx0 - 30 + rnd() * (vw + 60), y = cy0 - 30 + rnd() * (vh + 60), d = W.depthAt(x, y); if (d < 0.14) continue; const kd = ((r) => (r < 0.56 ? 0 : r < 0.74 ? 1 : r < 0.88 ? 2 : 3))(rnd()), scl = kd === 3 ? 1.0 + rnd() * 0.3 : 1.0 + rnd() * 0.7, ang = rnd() * 6.283; if (!room(x, y, ang, { kind: kd, sc: scl })) continue; F.push({ x, y, a: ang, sp: 8, sc: scl, kind: kd, dz: rnd() * 0.4, dzT: rnd() * 0.4, pat: 0, patT: 1 + rnd() * 3, tw: rnd() * 9, dart: 0, dartT: 0.5 + rnd() * 2, flee: 0, fa: 0, v: 0, dir: rnd() < 0.5 ? 1 : -1 }); }
        for (let i = F.length - 1; i >= 0; i--) {
          const f = F[i]; f.tw += dt; const d = W.depthAt(f.x, f.y), deep = d > 0.62;
          if (f.flee <= 0) for (const a of actors) { const dx = f.x - a.x, dy = f.y - a.y, rr = a.r || 70; if (dx * dx + dy * dy * 1.4 < rr * rr) { f.flee = 0.9 + rnd() * 0.8; f.fa = Math.atan2(dy, dx) + (rnd() - 0.5) * 0.7; addRipple(f.x, f.y, 1.0, t); if (deep) f.dzT = 0.95; break; } }
          if (f.flee > 0) { f.flee -= dt; f.a += clamp(wrap(f.fa - f.a), -dt * 9, dt * 9); f.sp = 52 + 40 * clamp(f.flee, 0, 1); }
          else {
            f.patT -= dt; if (f.patT <= 0) { f.patT = 3 + rnd() * 5; f.pat = deep ? (rnd() * 4) | 0 : 0; f.dir = rnd() < 0.5 ? 1 : -1; f.dzT = deep ? (f.pat === 3 ? 0.95 : 0.08 + rnd() * 0.45) : rnd() * 0.3; }
            if (f.pat === 1) f.a += dt * 0.55 * f.dir; else if (f.pat === 2) f.a += Math.cos(f.tw * 1.8) * dt * 1.5; else f.a += Math.sin(f.tw * 0.8 + i) * dt * (deep ? 0.55 : 1.0);
            f.dartT -= dt; if (f.dartT < 0) { f.dart = 0.35; f.dartT = deep ? 3 + rnd() * 4 : 1.1 + rnd() * 2; } f.dart = Math.max(0, f.dart - dt);
            f.sp = ((deep ? 9 + 4 * Math.sin(f.tw) : 6.5) + (f.dart > 0 ? 40 : 0)) * (f.kind === 3 ? 0.45 : 1);
          }
          const ca = Math.cos(f.a), sa = Math.sin(f.a), nx = f.x + ca * f.sp * dt, ny = f.y + sa * f.sp * dt * 0.8;
          if (room(nx, ny, f.a, f) && room(f.x + ca * 18, f.y + sa * 14, f.a, f)) { f.x = nx; f.y = ny; } else { f.a += dt * 5; if (f.flee > 0) f.fa = f.a + 2.4; }
          f.dz += (f.dzT - f.dz) * Math.min(1, dt * 0.9); f.v += (clamp(1.15 - f.dz * d * 1.6, 0, 1) - f.v) * Math.min(1, dt * 3);
          f.out = room(f.x, f.y, f.a, f) ? 0 : (f.out || 0) + dt; if (d < 0.04 || f.out > 0.8 || f.x < cx0 - 280 || f.x > cx0 + vw + 280 || f.y < cy0 - 280 || f.y > cy0 + vh + 280) F.splice(i, 1);
        }
        for (let i = 0; i < MAXFISH; i++) { const f = F[i]; if (f) { fishU[2 * i].set(Math.round(f.x), Math.round(f.y), f.a, f.sc); fishU[2 * i + 1].set(f.v, f.kind, f.sp / 30, 0); } else { fishU[2 * i].set(0, 0, 0, 0); fishU[2 * i + 1].set(0, 0, 0, 0); } } }
      for (const L of W.leaves) { if (!L.landed && t - L.t0 >= L.dur) { L.landed = true; L.tl = t; addRipple(L.tx, L.ty, 1.7, t); } if (L.landed) { const [, , sp] = W.sample(L.tx, L.ty); const f = uniforms.uFlow.value; L.tx += f.x * sp * 7 * dt; L.ty += f.y * sp * 7 * dt; } }   // a landed leaf floats downstream
      W.leaves = W.leaves.filter((L) => !L.landed || t - L.tl < 3); W.fish = W.fish.filter((f) => t - f.t0 < 0.5);
    },
    /** leaves in the air / floating, fish jump: small pixel sprites over the water (drawn after the objects) */
    drawOverlay(c, t) {
      c.save(); c.imageSmoothingEnabled = false;
      for (const L of W.leaves) {
        let x, y, a = 1; if (!L.landed) { const u = (t - L.t0) / L.dur; x = L.x0 + (L.tx - L.x0) * u + Math.sin(u * 9 + L.ph) * 8 * (1 - u); y = L.y0 + (L.ty - L.y0) * u * u; } else { const u = (t - L.tl) / 3; x = L.tx; y = L.ty; a = 1 - u * u; }
        c.globalAlpha = a; c.fillStyle = L.col; c.fillRect(Math.round(x) - 2, Math.round(y), 4, 2); c.fillStyle = "rgba(0,0,0,.28)"; c.fillRect(Math.round(x) - 1, Math.round(y) + 1, 2, 1);
      }
      for (const q of W.sparks) { c.globalAlpha = Math.min(1, (q.life - q.t) / 0.15); c.fillStyle = q.t < q.life * 0.5 ? "#f2fbfa" : "#b9e6e4"; c.fillRect(Math.round(q.x), Math.round(q.y), 1.5, 1.5); }
      for (const f of W.fish) { const u = (t - f.t0 - 0.02) / 0.4; if (u < 0 || u > 1) continue; const y = f.y - Math.sin(u * Math.PI) * 11, x = f.x + (u - 0.5) * 12; c.globalAlpha = 1; c.fillStyle = "#c9dde2"; c.fillRect(Math.round(x) - 3, Math.round(y), 6, 2); c.fillStyle = "#7fa0aa"; c.fillRect(Math.round(x) - 3, Math.round(y) + 2, 5, 1); c.fillStyle = "#e8f4f4"; c.fillRect(Math.round(x) + 3, Math.round(y) - 1, 1, 2); }
      c.restore();
    },
    dispose() { try { for (const e of [reflTex, reflHTex, mirTex, colTex, W.tex]) e?.dispose(); mat.dispose(); renderer.dispose(); canvas.width = canvas.height = 0; } catch { /* already gone */ } },
  });
  return W;
}
