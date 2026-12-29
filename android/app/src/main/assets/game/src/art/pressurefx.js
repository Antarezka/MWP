// The owner's Pressure aura GIF (29 Dec 2026), built by tools/pressure/build.py into game-art/pressure/.
// It is drawn over the world canvas only (the HUD is DOM), frame for frame at the GIF's 10 fps, and the camera replays
// the shake measured on the GIF's training dummy, so the character and everything around it tremble exactly as there.
let fx = null, loading = null;
export function loadPressureFx() {
  if (loading) return loading;
  const base = new URL("../../game-art/pressure/", import.meta.url).href;
  loading = fetch(base + "pressure.json").then((r) => r.json()).then((m) => new Promise((res) => {
    const img = new Image(); img.onload = () => res((fx = { m, img })); img.onerror = () => res(null); img.src = base + "pressure.webp";
  })).catch(() => null);
  return loading;
}
/** seconds one pass of the GIF takes (used as the Pressure duration) */
export const PRESSURE_SECS = 2.8;

const frameOf = (t) => Math.max(0, Math.min(fx.m.n - 1, Math.floor(t * fx.m.fps)));
/** scale that maps the GIF (a phone screen with the dummy mid-picture) onto a view whose hero stands at (sx, feet) */
function fit(vw, vh, sx, feet, body) {
  const m = fx.m, d = m.dummy, need = [body / d.height, sx / d.x, (vw - sx) / (m.w - d.x), feet / d.feet, (vh - feet) / (m.h - d.feet)];
  return Math.min(2.4, Math.max(...need));
}
/** camera offset in screen px for this moment of the effect */
export function pressureShake(s, vw, vh, sx, feet, body) {
  if (!fx || !s || s.t > s.dur) return null;
  const [dx, dy] = fx.m.shake[frameOf(s.t)], k = fit(vw, vh, sx, feet, body);
  return [dx * k, dy * k];
}
/** screen pass: c carries the dpr transform, (vw, vh) in CSS px, (sx, feet) = the emitter's feet on screen, body = its height on screen */
export function drawPressureFx(c, vw, vh, s, sx, feet, body, alpha) {
  if (!fx) { loadPressureFx(); return false; }
  if (alpha <= 0.01) return true;
  const m = fx.m, i = frameOf(s.t), k = fit(vw, vh, sx, feet, body);
  c.save(); c.globalAlpha = alpha; c.drawImage(fx.img, (i % m.cols) * m.w, Math.floor(i / m.cols) * m.h, m.w, m.h, sx - m.dummy.x * k, feet - m.dummy.feet * k, m.w * k, m.h * k); c.restore();
  return true;
}
