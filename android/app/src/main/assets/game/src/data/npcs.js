// Placed NPCs per area (the 96-NPC roster will be added here). kind: "class" = Class Change NPC (the only way to begin / switch a class).
// c / r = preferred tile (the engine moves it to the nearest walkable tile). model = character model used for the field sprite and the dialogue bust.
export const NPCS = {
  village: [{ id: "classmaster", name: "Master Seon", title: "Class Change", model: "samurai", c: 12, r: 14, kind: "class" },
    { id: "awakener", name: "Official Hanryu", title: "Awakening Official", model: "seer", c: 17, r: 14, kind: "awaken", public: true },
    { id: "academy", name: "Scholar Imun", title: "Academy", model: "maiden", c: 22, r: 14, kind: "academy" }],
};
// Reserved for the starting village (not built yet, so nobody is placed): Zhenhuo, the first quest giver, from the owner's art.
// Frame atlas: 8 idle frames per row, rows = south, east, north, west. The field renderer needs sprite NPC support when the village is made.
export const NPC_SPRITES = { zhenhuo: { src: "game-art/npcs/zhenhuo.webp", portrait: "game-art/npcs/zhenhuo.png", h: 80, fw: 271, fh: 165, n: 8, ax: 136, ay: 161, refH: 150, bw: [96, 229, 77, 230], idleFps: 5 } };
export const RESERVED_NPCS = { starting_village: [{ id: "zhenhuo", name: "Zhenhuo", title: "Quest Giver", sprite: "zhenhuo", kind: "quest" }] };
export const npcsOf = (areaId) => (NPCS[areaId] || []).map((n) => ({ ...n }));
