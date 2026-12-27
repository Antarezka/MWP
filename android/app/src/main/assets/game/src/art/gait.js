// Alternative gaits (owner 16 Dec 2026): the default hero look walks and runs with hand-made 8-direction sheets (game-art/gait, cleaned by tools/gait/fix_gaits.py).
// The mode is automatic: safe areas (home, village, palace) = walk; hunting zones and dungeons = run.  Customised looks (other colours / body / model) keep the generated walk.
// Sheet layout: 8 rows (S SE E NE N NW W SW) x 9 columns: column 0 = still stance, columns 1-8 = a full two-step cycle (tools/gait/build_steps.py); cell = meta.cell px.
import { isHunting } from "../data/areas.js";

let cached = null;
export function loadHeroGait() {
  if (cached) return cached;
  const base = new URL("../../game-art/gait/", import.meta.url).href;
  const img = (n) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = base + n; });
  cached = Promise.all([fetch(base + "hero_gait.json").then((r) => r.json()).catch(() => null), img("hero_walk.webp"), img("hero_run.webp")]).then(([m, w, r]) => {
    if (!m || !w || !r) return null;
    const mk = (im) => ({ canvas: im, cell: [m.cell, m.cell], rows: m.rows, idleFrames: m.idleFrames, walkFrames: m.walkFrames, feet: m.feet, hip: m.hip, charFrac: m.charFrac, stride: false, gait: true });
    return { look: m.look, walk: mk(w), run: mk(r) };
  });
  return cached;
}
/** the sheets were drawn for the unmodified default look only.  `a` is the ModelKit spec ({model, colors, face, shape}) that appearanceToSpec() builds - checking appearance fields here meant the sheets never loaded in the game (fixed 22 Dec). */
export const isDefaultLook = (a) => !!a && a.model === "burgundy8" && Math.abs((a.shape?.sx ?? 1) - 1) < 0.01 && Math.abs((a.shape?.sy ?? 1) - 1) < 0.01 && !Object.keys(a.colors || {}).length
  && (a.face?.eyeShape || "original") === "original" && (a.face?.expression || "original") === "original" && !a.face?.eyeColor && !a.face?.browColor;
/** walk in safe areas, run where mobs are (hunting zones z1..z11, dungeons) */
export const gaitModeOf = (areaId) => (isHunting(areaId) || /^(dg|dungeon)/.test(areaId || "") ? "run" : "walk");
