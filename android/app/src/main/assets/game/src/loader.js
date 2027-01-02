// Asset loading for Game Mode: catalogue JSON, world sprites, building images and the character model(s).
import { loadCatalog } from "./data/catalog.js";
import { worldSpriteNames, setBuildingImages, BUILDING_NAMES, buildHomeWorld } from "./art/world.js";
import { ModelKit } from "./art/models.js";
import { buildZoneWorld } from "./art/zones.js";
import { loadTrees } from "./art/trees.js";
import { buildForestTestWorld, FOREST_ID } from "./art/forest_test.js";
import { buildSliceWorld, loadH25, SLICE_ID } from "./art/slice25d.js";
import { loadMonsterArt, releaseMonsterArt } from "./art/monsters.js";
import { loadLiquid } from "./art/liquid.js";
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
  sprites.grit = await img(art + "world/grit.png");
  Object.assign(sprites, await loadTrees(art + "world/trees/", img));   // the owner's seven trees (29 Dec)
  const bimgs = {}; await Promise.all(BUILDING_NAMES.map(async (n) => { const i = await img(`${art}buildings/${n}.png`); if (i) bimgs[n] = i; tick("Raising the house"); })); setBuildingImages(bimgs);
  await loadLiquid(art);   // PixelLab water sheets (ADR-009); a missing sheet only drops that layer
  const kit = new ModelKit(art);
  for (const l of looks) { await kit.load(l); tick("Waking the villagers"); }
  const catalog = await catalogP, world = buildHomeWorld(sprites), cache = new Map([["home", world]]);
  // area provider: worlds are built on first visit (behind the fade) and kept for the session; monster portraits load with their zone
  // bounded area cache (V20-PERF-02 / V20-RT area lifecycle): the home world is permanent, plus the area being entered and the one visited just before it (so ping-pong stays instant); older
  // areas are released (each holds ~15-18 MB of baked canvases) and rebuilt behind the fade when visited again
  const recent = [], KEEP = 2;
  const areas = {
    async get(id) {
      if (id === FOREST_ID && !sprites.cliff_stairs_a) await Promise.all(["stairs_a", "stairs_b", "stairs_c"].map(async (n) => { const i = await img(`${art}world/cliff/${n}.png`); if (i) sprites["cliff_" + n] = i; }));
      if (id === FOREST_ID && !sprites.cliff_rock) { const i = await img(`${art}water/cliff.png`); if (i) sprites.cliff_rock = i; }   // the owner's cliff tileset pieces (V20-TEST-01b)
      if (id === SLICE_ID && !cache.has(id)) cache.set(id, buildSliceWorld(await loadH25(art, img)));
      if (!cache.has(id)) cache.set(id, id === FOREST_ID ? buildForestTestWorld(sprites) : id === "village" || id === "palace" ? buildZoneWorld(id, sprites, { biome: "outskirts", seed: id === "palace" ? 5 : 3 }) : buildZoneWorld(id, sprites));
      const mobsHere = isHunting(id) ? ROSTER.filter((sp) => sp.z === id) : id === FOREST_ID ? ROSTER.filter((sp) => sp.z === "z1" && sp.tier === "mob") : [];
      releaseMonsterArt(mobsHere);   // only the current area's monsters stay in memory
      if (mobsHere.length) await loadMonsterArt(base, mobsHere);   // V20-TEST-01: the benchmark crowd uses the zone-1 ordinary monsters
      const w = cache.get(id); if (!w.npcs) { w.npcs = id === FOREST_ID || id === SLICE_ID ? [] : npcsOf(id); await Promise.all(w.npcs.map((n) => kit.load(n.model))); }
      if (id !== "home") { const i = recent.indexOf(id); if (i >= 0) recent.splice(i, 1); recent.push(id); while (recent.length > KEEP) cache.delete(recent.shift()); }
      return cache.get(id);
    },
  };
  onProgress(1, "Ready");
  return { catalog, world, kit, art, sprites, areas };
}
