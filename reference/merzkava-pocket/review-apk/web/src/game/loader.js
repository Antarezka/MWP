// Asset loading for Game Mode: catalogue JSON, world sprites, building images and the character model(s).
import { loadCatalog } from "./data/catalog.js";
import { worldSpriteNames, setBuildingImages, BUILDING_NAMES, buildHomeWorld } from "./art/world.js";
import { ModelKit } from "./art/models.js";
import { buildZoneWorld } from "./art/zones.js";
import { loadMonsterArt } from "./art/monsters.js";
import { ROSTER } from "./data/mobs.js";
import { isHunting } from "./data/areas.js";
import { npcsOf } from "./data/npcs.js";

const img = (url) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });

/** onProgress(0..1, label). Resolves { catalog, world, kit } */
export async function loadGameAssets({ base = "./", looks = ["burgundy8"], onProgress = () => {} }) {
  const art = base + "game-art/", names = worldSpriteNames(), steps = 3 + names.length + BUILDING_NAMES.length + looks.length; let done = 0;
  const tick = (label) => onProgress(Math.min(0.99, ++done / steps), label);
  const catalogP = loadCatalog().then((c) => { done += 3; onProgress(done / steps, "Item register"); return c; });
  const sprites = {};
  await Promise.all(names.map(async (n) => { const i = await img(`${art}world/sprites/${n}.png`); if (i) sprites[n] = i; tick("Painting the land"); }));
  const bimgs = {}; await Promise.all(BUILDING_NAMES.map(async (n) => { const i = await img(`${art}buildings/${n}.png`); if (i) bimgs[n] = i; tick("Raising the house"); })); setBuildingImages(bimgs);
  const kit = new ModelKit(art);
  for (const l of looks) { await kit.load(l); tick("Waking the villagers"); }
  const catalog = await catalogP, world = buildHomeWorld(sprites), cache = new Map([["home", world]]);
  // area provider: worlds are built on first visit (behind the fade) and kept for the session; monster portraits load with their zone
  // bounded area cache (V20-PERF-02 / V20-RT area lifecycle): the home world is permanent, plus the area being entered and the one visited just before it (so ping-pong stays instant); older
  // areas are released (each holds ~15-18 MB of baked canvases) and rebuilt behind the fade when visited again
  const recent = [], KEEP = 2;
  const areas = {
    async get(id, options = {}) {
      const onAreaProgress = typeof options?.onProgress === "function" ? options.onProgress : () => {};
      onAreaProgress(0, "Checking area resources");
      if (!cache.has(id)) {
        onAreaProgress(0.04, "Preparing the area map");
        // Give the loading view one paint before the synchronous terrain bake begins.
        if (typeof requestAnimationFrame === "function") await new Promise((resolve) => requestAnimationFrame(() => resolve()));
        cache.set(id, id === "village" || id === "palace"
          ? buildZoneWorld(id, sprites, { biome: "outskirts", seed: id === "palace" ? 5 : 3 })
          : buildZoneWorld(id, sprites));
      }
      const w = cache.get(id);
      onAreaProgress(0.36, "Area map ready");
      if (isHunting(id)) {
        await loadMonsterArt(base, ROSTER.filter((sp) => sp.z === id), (p, label) => {
          onAreaProgress(0.36 + Math.max(0, Math.min(1, p)) * 0.42, label || "Preparing creature portraits");
        });
      } else onAreaProgress(0.78, "Area details ready");
      if (!w.npcs) {
        w.npcs = npcsOf(id);
        const models = [...new Set(w.npcs.map((n) => n.model).filter(Boolean))];
        const modelProgress = models.map(() => 0);
        await Promise.all(models.map((model, index) => kit.load(model, {
          onProgress: (p) => {
            modelProgress[index] = Math.max(0, Math.min(1, p));
            const average = modelProgress.length
              ? modelProgress.reduce((sum, value) => sum + value, 0) / modelProgress.length
              : 1;
            onAreaProgress(0.78 + average * 0.2, "Preparing local characters");
          }
        })));
      }
      if (id !== "home") { const i = recent.indexOf(id); if (i >= 0) recent.splice(i, 1); recent.push(id); while (recent.length > KEEP) cache.delete(recent.shift()); }
      onAreaProgress(1, "Destination area ready");
      return cache.get(id);
    },
  };
  onProgress(1, "Ready");
  return { catalog, world, kit, art, sprites, areas };
}
