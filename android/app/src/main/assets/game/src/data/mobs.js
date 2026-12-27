import { MOBF } from "./mobframes.js";
// Mob roster + hero progression + combat maths for Auto-Grind.
// Zones (areas) follow the design brief: 01-08 Village Outskirts, 09-16 Forest & Foothills, 17-24 Streams & Caves, 25-32 Marshes & Abandoned Shrines,
// 33-40 Mountain Passes & Old Ruins, 41-50 Deeper Wildlands, then one 10-level band per zone up to Lv 100 (zones 7-11: PLACEHOLDER names/themes).
// A sub boss appears every 5 levels, a boss every 10 levels. Monster names are taken from Japanese yokai folklore (kodama, tsuchigumo, kitsunebi, ...).
// Art: every species uses one still picture (game-art/monsters/<art>.png, sources in docs/MOB_ART.md), animated as a puppet (see art/monsters.js);
// an ART entry with `anim` is instead a 4-direction frame atlas (game-art/monsters/anim/<art>.webp, rows: idle front/east/back/west, then move;
// fw x fh cells, feet at ax/ay, refH = body height in the cell, mr / ar = first move / attack row) - the <art>.png is then only its still picture for the HUD and the bestiary.
// level 51+ species and all bosses recolour a portrait with hue/sat/bri. The procedural rig (art/mobs.js) is only the fallback while a portrait loads.
// Drops use existing catalogue items by name (names that don't exist in the catalogue are skipped), prices are never touched.

export const MAX_LEVEL = 666;   // player level cap (content - zones, monsters - currently ends at Lv 100)
/** nominal body height in world px (hero = 118), native facing of the portrait (1 = looks right) and the fallback rig kind/tint */
export const ART = {
  green_slime: { h: 58, face: 1, kind: "slime", tint: "#b4bcc8", gait: "squelch", anim: { fw: 162, fh: 182, n: 15, ax: 81, ay: 175, refH: 124, bw: [110, 109, 110, 109], idleFps: 6, moveFps: 8, mr: 4 } },
  wild_boar: { h: 72, face: 1, kind: "beast", tint: "#8a6a50", gait: "bound", anim: { fw: 300, fh: 203, n: 8, ax: 150, ay: 198, refH: 160, bw: [95, 179, 95, 178], cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 6, moveFps: 10 } },
  wooden_spirit: { h: 215, face: 1, kind: "spirit", tint: "#5a5048", gait: "sway", anim: { fw: 448, fh: 338, n: 6, ax: 224, ay: 334, refH: 294, bw: [220, 240, 220, 240], cnt: { idle: 6, move: 6, atk: 6 }, mr: 4, ar: 8, idleFps: 4, moveFps: 7 } },
  datsu_onmyoji: { h: 116, face: 1, kind: "spirit", tint: "#3a3a6a", gait: "stride", anim: { fw: 228, fh: 280, n: 8, ax: 114, ay: 270, refH: 259, bw: [139, 144, 139, 148], cnt: { idle: 8, move: 4, atk: 8 }, mr: 4, ar: 8, idleFps: 6, moveFps: 6, atkFps: 7, hostile: true } },
  kenrei: { h: 122, face: 1, kind: "spirit", tint: "#c8d0e0", gait: "glide", anim: { fw: 198, fh: 238, n: 8, ax: 99, ay: 230, refH: 226, bw: [150, 152, 151, 159], cnt: { idle: 3, atk: 8 }, ar: 4, idleFps: 4, atkFps: 8, hostile: true, hover: 7 } },
  forest_wolf: { h: 78, face: 1, kind: "beast", tint: "#9aa2ad", gait: "bound", anim: { fw: 296, fh: 197, n: 8, ax: 148, ay: 189, refH: 166, bw: [106, 213, 96, 213], cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 5, moveFps: 9 } }, giant_spider: { h: 60, face: 1, kind: "critter", tint: "#5a4a60", gait: "scuttle", anim: { fw: 278, fh: 230, baked: 1, n: 8, ax: 139.2, ay: 171.2, refH: 133, bw: [145, 150, 143, 150], cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 6, moveFps: 9 } }, bandit_thug: { h: 104, face: 1, kind: "spirit", tint: "#5a4a44", gait: "stride", anim: { fw: 172, fh: 244, n: 8, ax: 85, ay: 235, refH: 226, bw: [154, 126, 130, 146], cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 5, moveFps: 6 } },
  blood_boar: { h: 82, face: 1, kind: "beast", tint: "#6a4a4a", gait: "bound", anim: { fw: 313, fh: 197, n: 8, ax: 158, ay: 175, refH: 150, bw: [101, 210, 90, 210], cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 5, moveFps: 6.5 } }, iron_fang_wolf: { h: 90, face: 1, kind: "beast", tint: "#6a7088", gait: "bound", anim: { fw: 339, fh: 199, n: 8, ax: 172, ay: 173, refH: 150, bw: [88, 214, 84, 215], cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 5, moveFps: 6 } }, venomous_spider: { h: 72, face: 1, kind: "critter", tint: "#6a4a88", gait: "scuttle", anim: { fw: 306, fh: 218, baked: 1, n: 8, ax: 156, ay: 178, refH: 147, bw: [181, 187, 178, 188], cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 5, moveFps: 6.5, idle2: 12 } },
  toxic_centipede: { h: 64, face: 1, kind: "critter", tint: "#5a4a7a", gait: "slither", anim: { fw: 317, fh: 246, baked: 1, n: 8, ax: 159, ay: 209, refH: 140, bw: [112, 302, 108, 301], cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 4, moveFps: 7 } }, dire_wolf: { h: 98, face: 1, kind: "beast", tint: "#4a4a58", gait: "bound" }, jade_serpent: { h: 104, face: 1, kind: "spirit", tint: "#7fd0c8", gait: "slither", anim: { fw: 363, fh: 206, n: 8, ax: 180, ay: 178, refH: 160, bw: [173, 218, 158, 218], cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 5, moveFps: 5 } },
  croc_dragon: { h: 84, face: 1, kind: "beast", tint: "#4a6a4a", gait: "waddle" }, stone_golem: { h: 236, face: 1, kind: "golem", tint: "#8a90a8", gait: "stomp", grow: { sub: 1.15, boss: 1.35 }, reach: 112, hit: 160, anim: { n: 8, cnt: { idle: 4, move: 8, atk: 6 }, mr: 4, ar: 8, idleFps: 3, moveFps: 6 } }, gale_crane: { aqua: 1, h: 118, face: 1, kind: "critter", tint: "#e8e8f0", gait: "flutter", anim: { fw: 297, fh: 187, n: 8, ax: 151, ay: 180, refH: 161, bw: [90, 134, 82, 130], cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 5, moveFps: 7 } },
  cave_demon: { h: 236, face: 1, kind: "spirit", tint: "#6a6aa0", gait: "stomp", grow: { sub: 1.15, boss: 1.35 }, reach: 96, hit: 160, anim: { n: 8, cnt: { idle: 4, move: 8, atk: 6 }, mr: 4, ar: 8, idleFps: 4, moveFps: 7 } }, spirit_serpent: { h: 108, face: 1, kind: "spirit", tint: "#aad8e8", gait: "slither", anim: { n: 8, cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 5, moveFps: 6 } }, lotus_leech: { aqua: 1, camo: "#46602e", h: 80, face: 1, kind: "beast", tint: "#4a6a4a", gait: "squelch", anim: { n: 8, cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 4, moveFps: 6 } },
  demonic_flower: { h: 92, face: 1, kind: "spirit", tint: "#7a4a8a", gait: "sway", rooted: 1, anim: { n: 8, cnt: { idle: 8, atk: 8 }, ar: 4, idleFps: 4 } }, paper_revenant: { h: 120, face: 1, kind: "spirit", tint: "#3a4a7a", gait: "stiffhop" }, marsh_wisp_beast: { h: 116, face: 1, kind: "spirit", tint: "#6a7a9a", gait: "glide", anim: { n: 8, cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 5, moveFps: 7 } },
  shrine_tanuki: { h: 92, face: 1, kind: "beast", tint: "#8a6a4a", gait: "waddle", anim: { n: 8, cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 5, moveFps: 7 } }, soul_fox: { h: 84, face: 1, kind: "spirit", tint: "#d8d8f0", gait: "glide", anim: { n: 8, cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 5, moveFps: 8 } }, spirit_boar: { h: 104, face: 1, kind: "beast", tint: "#c8c4c0", gait: "bound", anim: { n: 8, cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 5, moveFps: 7 } },
  stone_golem_dark: { h: 130, face: 1, kind: "golem", tint: "#4a5a7a", gait: "stomp", oneTint: 1, anim: { n: 8, cnt: { idle: 4, move: 8, atk: 8, trig: 6 }, mr: 4, ar: 8, tr: 12, idleFps: 3, moveFps: 6 } }, cultist_disciple: { h: 112, face: 1, kind: "spirit", tint: "#3a3a6a", gait: "stride" },
  shadow_bandit: { h: 112, face: 1, kind: "spirit", tint: "#3a3a44", gait: "stride" }, fox_spirit: { h: 86, face: 1, kind: "spirit", tint: "#d9603c", gait: "bound", anim: { fw: 203, fh: 184, n: 15, ax: 101.6, ay: 180.8, refH: 172, bw: [49, 82, 49, 83], idleFps: 6, moveFps: 9, loops: { 4: [3, 11], 5: [3, 12], 7: [3, 12] }, mr: 4 } },
  vampire_bat: { h: 60, face: 1, kind: "critter", tint: "#4a4468", gait: "flutter" }, venomous_spider_b: { h: 80, face: 1, kind: "critter", tint: "#5a4a78", gait: "scuttle" }, qilin: { h: 118, face: 1, kind: "beast", tint: "#bcd0f0", gait: "stride", grow: { boss: 1.45 }, anim: { n: 8, cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 5, moveFps: 9 } },
  abyssal_slime: { h: 66, face: 1, kind: "slime", tint: "#2a5a66", gait: "squelch", anim: { n: 8, cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 6, moveFps: 10 } }, celestial_fox: { h: 100, face: 1, kind: "spirit", tint: "#f4f4ff", gait: "glide" }, melchia: { h: 104, face: 1, kind: "spirit", tint: "#8fdcff", gait: "stride", anim: { n: 8, cnt: { idle: 8, move: 8, atk: 8 }, mr: 4, ar: 8, idleFps: 5, moveFps: 9 } },
};
for (const k in MOBF) if (ART[k]?.anim) Object.assign(ART[k].anim, MOBF[k]);
export const ART_IDS = Object.keys(ART);

const D = {  // drop tables per zone (existing catalogue names)
  z1: ["Crushed Seashell", "Salt Crystal", "Rabbit Pelt", "Morel Mushroom", "Hawthorn Berry", "Boar Hide", "Leather Offcut"],
  z2: ["Boar Hide", "Wolf Pelt", "Bone Bundle", "Horn Pair", "Feather Bundle", "Leather Offcut", "Fox Pelt"],
  z3: ["Iron Ore", "Tin Ore", "Copper Ore", "Blue Crystal Geode", "Down Feather", "Wild Angelica"],
  z4: ["Silver Ore", "Blue Crystal Geode", "Wild Angelica", "Morel Mushroom", "Bone Bundle", "Zinc Ore"],
  z5: ["Zinc Ore", "Nickel Ore", "Tungsten Ore", "Steel Ingot", "Iron Ingot", "Horn Pair"],
  z6: ["Gold Ore", "Antimony Ore", "Cobalt Ore", "Blue Crystal Geode", "Steel Ingot", "Wildcat Pelt"],
};
for (const z of ["z7", "z8", "z9", "z10", "z11"]) D[z] = ["Gold Ore", "Antimony Ore", "Tungsten Ore", "Steel Ingot", "Cobalt Ore", "Blue Crystal Geode"];
const dr = (z, i, n = 2) => Array.from({ length: n }, (_, k) => D[z][(i + k) % D[z].length]);

let _i = 0;
const M = (z, id, name, jp, art, a, b, o = {}) => ({ id, name, jp, art, z, tier: "mob", lv: [a, b], drops: dr(z, _i++), ...o });
const B = (tier, z, lv, id, name, jp, art, o = {}) => ({ id, name, jp, art, z, tier, lv: [lv, lv], drops: dr(z, _i++, tier === "boss" ? 3 : 2), ...o });

export const MOBS = [
  // 01-08 Village Outskirts: wild creatures, small spirits, weak beasts
  M("z1", "green_slime", "Green Slime", "スライム", "green_slime", 1, 3), M("z1", "inoshishi", "Inoshishi", "猪", "wild_boar", 2, 5), M("z1", "kodama", "Kodama", "木霊", "wooden_spirit", 3, 6),
  M("z1", "yamainu", "Yueling", "", "forest_wolf", 4, 7), M("z1", "tsuchigumo", "Mo Luo", "", "giant_spider", 5, 8), M("z1", "yamazoku", "Thug", "", "bandit_thug", 6, 8),
  // 09-16 Forest & Foothills: predators, poisonous insects, aggressive beasts
  M("z2", "chi_inoshishi", "Molu", "", "blood_boar", 9, 11), M("z2", "haganeba", "Jinming", "", "iron_fang_wolf", 10, 13), M("z2", "dokugumo", "Wangye", "", "venomous_spider", 11, 14),
  M("z2", "omukade", "Baiwu", "", "toxic_centipede", 13, 16), M("z2", "makami", "Makami", "真神", "dire_wolf", 14, 16),
  // 17-24 Streams & Caves: water predators, golems, cave creatures
  M("z3", "hisui_ryuja", "Raja Hisui", "", "jade_serpent", 17, 19), M("z3", "kaze_zuru", "Yunhe", "", "gale_crane", 17, 20), M("z3", "ishigami", "Shiling", "", "stone_golem", 18, 21),
  M("z3", "mizuchi", "Mizuchi", "蛟", "croc_dragon", 20, 22), M("z3", "iwaya_oni", "Gurion", "", "cave_demon", 21, 24), M("z3", "kuchinawa", "Xuejiao", "", "spirit_serpent", 22, 24),
  // 25-32 Marshes & Abandoned Shrines: poison, undead, wandering spirits
  M("z4", "hasu_gama", "Jindulian", "", "lotus_leech", 25, 27), M("z4", "yoren", "Yoren", "", "demonic_flower", 26, 28), M("z4", "kyonshi", "Fuda Kyonshi", "札僵尸", "paper_revenant", 27, 30),
  M("z4", "toro_shika", "Jilei", "", "marsh_wisp_beast", 28, 31), M("z4", "bake_danuki", "Youmao", "", "shrine_tanuki", 29, 32), { id: "kenrei", name: "Kenrei", jp: "剣霊", art: "kenrei", z: "z4", tier: "mob", lv: [30, 32], drops: dr("z4", 3) },   // sword spirit (written out: M() would shift every later drop table)
  M("z4", "kitsunebi", "Xueli", "", "soul_fox", 30, 32),
  // 33-40 Mountain Passes & Old Ruins: armored beasts, spirit warriors, guardians
  M("z5", "yama_nushi", "Xiaogui", "", "spirit_boar", 33, 36), M("z5", "kuro_ishigami", "Moxing", "", "stone_golem_dark", 34, 38), M("z5", "kage_deshi", "Kage-Deshi", "影弟子", "cultist_disciple", 35, 38),
  M("z5", "datsu_onmyoji", "Datsu-Onmyōji", "堕陰陽師", "datsu_onmyoji", 36, 39), M("z5", "furu_kodama", "Furu-Kodama", "古木霊", "wooden_spirit", 37, 40, { bri: 0.82, sat: 0.8, h: 236 }), M("z5", "kage_shinobi", "Kage Shinobi", "影忍", "shadow_bandit", 38, 40),
  // 41-50 Deeper Wildlands: shape-shifters, Origin Beasts, evolved monsters
  M("z6", "kitsune", "Inkflame Spirit Fox", "墨炎狐", "fox_spirit", 41, 44), M("z6", "nobusuma", "Nobusuma", "野衾", "vampire_bat", 42, 45), M("z6", "jorogumo", "Jorō-gumo", "絡新婦", "venomous_spider_b", 43, 46),
  M("z6", "kirin", "Qilin", "", "qilin", 44, 47), M("z6", "shinkai_slime", "Yami", "", "abyssal_slime", 45, 48), M("z6", "tenko", "Tenko", "天狐", "celestial_fox", 47, 50),
  // 51-100 (PLACEHOLDER zones 7-11): evolved variants - a portrait recoloured per zone
  M("z7", "akaoni", "Red Gurion", "", "cave_demon", 51, 53, { hue: 150, sat: 1.3 }), M("z7", "ikusa_makami", "Ikusa-Makami", "戦真神", "dire_wolf", 53, 55, { hue: 330, sat: 1.4 }), M("z7", "ochimusha", "Ochimusha", "落武者", "shadow_bandit", 55, 57, { hue: 340, sat: 1.8 }),
  M("z7", "ikusa_kyonshi", "Ikusa Kyonshi", "戦僵尸", "paper_revenant", 57, 59, { hue: 300, sat: 1.4 }), M("z7", "ikusa_ishigami", "War Moxing", "", "stone_golem_dark", 58, 60, { hue: 340, sat: 1.5 }),
  M("z8", "yuki_okami", "Snow Yueling", "", "forest_wolf", 61, 63, { hue: 175, sat: 0.9, bri: 1.1 }), M("z8", "koori_ishigami", "Frost Shiling", "", "stone_golem", 63, 65, { hue: 170, sat: 1.3, bri: 1.1 }), M("z8", "yuki_kitsune", "Yuki-Kitsune", "雪狐", "celestial_fox", 65, 67, { hue: 160, sat: 0.8, bri: 1.1 }),
  M("z8", "tsurara_gumo", "Tsurara-Gumo", "氷蜘蛛", "venomous_spider_b", 66, 68, { hue: 150, sat: 0.9, bri: 1.25 }), M("z8", "fuyu_kirin", "Frost Qilin", "", "qilin", 68, 70, { hue: 40, sat: 0.7, bri: 1.1 }),
  M("z9", "ryugu_ryuja", "Ryūgū Raja Hisui", "", "jade_serpent", 71, 73, { hue: 40, sat: 1.1 }), M("z9", "shinen_mizuchi", "Shin'en Mizuchi", "深淵蛟", "croc_dragon", 73, 75, { hue: 150, sat: 1.4 }), M("z9", "kaiyoren", "Sea Yoren", "", "demonic_flower", 75, 77, { hue: 120, sat: 1.5, bri: 1.15 }),
  M("z9", "mizu_kyonshi", "Mizu-Kyonshi", "水僵尸", "paper_revenant", 77, 79, { hue: 120, sat: 1.1 }), M("z9", "umi_slime", "Sea Yami", "", "abyssal_slime", 78, 80, { hue: 330, sat: 1.1 }),
  M("z10", "hai_makami", "Hai-Makami", "灰真神", "dire_wolf", 81, 83, { hue: 20, sat: 0.4, bri: 1.1 }), M("z10", "moe_nobusuma", "Moe-Nobusuma", "燃野衾", "vampire_bat", 83, 85, { hue: 330, sat: 1.9, bri: 1.2 }), M("z10", "kazan_ishigami", "Volcanic Moxing", "", "stone_golem_dark", 85, 87, { hue: 150, sat: 1.9, bri: 1.1 }),
  M("z10", "hai_kitsune", "Hai-Kitsune", "灰狐", "fox_spirit", 87, 89, { hue: 20, sat: 0.4, bri: 0.75 }), M("z10", "enma_oni", "Enma Gurion", "", "cave_demon", 88, 90, { hue: 120, sat: 1.7, bri: 1.1 }),
  M("z11", "tenkyu_kirin", "Tenkyū Qilin", "", "qilin", 91, 93, { hue: 20, sat: 1.9, bri: 1.1 }), M("z11", "kinko_tenko", "Kinkō Tenko", "金光天狐", "celestial_fox", 93, 95, { hue: 35, sat: 2, bri: 1.05 }), M("z11", "tenmon_ishigami", "Tenmon Shiling", "", "stone_golem", 95, 97, { hue: 40, sat: 1.7, bri: 1.2 }),
  M("z11", "hoo_zuru", "Phoenix Yunhe", "", "gale_crane", 96, 98, { hue: 330, sat: 1.9, bri: 1.1 }), M("z11", "raiju_ryuja", "Thunder Xuejiao", "", "spirit_serpent", 98, 100, { hue: 40, sat: 1.9, bri: 1.2 }),
];
export const SUB_BOSSES = [
  B("sub", "z1", 5, "sub_ushi_inoshishi", "Moss-Tusk Elder", "苔牙の長", "wild_boar", { hue: 70, sat: 1.1 }), B("sub", "z2", 10, "sub_yamazoku_gashira", "Thug Chief", "", "bandit_thug", { hue: 200, sat: 1.2 }),
  B("sub", "z2", 15, "sub_dokugumo_haha", "Brood-Mother Wangye", "", "venomous_spider", { hue: 90, sat: 1.4 }), B("sub", "z3", 20, "sub_ishigami_bancho", "Cavern Warden Shiling", "", "stone_golem", { hue: 30, sat: 1.4 }),
  B("sub", "z4", 25, "sub_toro_shika_okami", "Matriarch Jilei", "", "marsh_wisp_beast", { hue: 160, sat: 1.4 }), B("sub", "z4", 30, "sub_tanuki_osho", "Abbot Youmao", "", "shrine_tanuki", { hue: 330, sat: 1.4 }),
  B("sub", "z5", 35, "sub_ruin_sentinel", "Ruin Sentinel", "遺跡の番人", "stone_golem_dark", { hue: 40, sat: 1.4 }), B("sub", "z5", 40, "sub_ashi_makami", "Ashen Makami Alpha", "灰真神", "dire_wolf", { hue: 20, sat: 0.4, bri: 1.2 }),
  B("sub", "z6", 45, "sub_nanabi_kitsune", "Nine-Veil Kitsune", "九尾の狐", "fox_spirit", { hue: 280, sat: 1.7 }), B("sub", "z6", 50, "sub_shinkai_ou", "Yami King", "", "abyssal_slime", { hue: 280, sat: 1.4 }),
  B("sub", "z7", 55, "sub_ikusa_oni", "War Gurion Captain", "", "cave_demon", { hue: 190, sat: 1.6 }), B("sub", "z7", 60, "sub_ikusa_noyuri", "Banner-Bearer Ochimusha", "旗持ち落武者", "shadow_bandit", { hue: 10, sat: 2 }),
  B("sub", "z8", 65, "sub_yuki_onna_okami", "Blizzard Yueling", "", "forest_wolf", { hue: 180, sat: 1, bri: 1.2 }), B("sub", "z8", 70, "sub_koori_gumo", "Frost Queen Mo Luo", "", "giant_spider", { hue: 170, sat: 1.3, bri: 1.5 }),
  B("sub", "z9", 75, "sub_umibozu", "Sea Yunhe Lord", "", "gale_crane", { hue: 190, sat: 1.4 }), B("sub", "z9", 80, "sub_ryugu_ou", "Ryūgū Slime Sovereign", "龍宮の王", "green_slime", { hue: 170, sat: 1.5, bri: 0.8 }),
  B("sub", "z10", 85, "sub_hai_oni", "Cinder Gurion Warden", "", "cave_demon", { hue: 40, sat: 1.9 }), B("sub", "z10", 90, "sub_hi_tanuki", "Ember Youmao", "", "shrine_tanuki", { hue: 30, sat: 1.9 }),
  B("sub", "z11", 95, "sub_tenmon_shugo", "Gate Guardian Shugo", "天門守護", "stone_golem", { hue: 45, sat: 1.9, bri: 1.2 }), B("sub", "z11", 100, "sub_tenko_gozen", "Tenko Gozen", "天狐御前", "celestial_fox", { hue: 40, sat: 2 }),
];
export const BOSSES = [
  B("boss", "z2", 10, "boss_chi_inoshishi", "Great Molu", "", "blood_boar", { hue: 0, sat: 1.4 }), B("boss", "z3", 20, "boss_ishigami_ou", "Moxing King", "", "stone_golem_dark", { hue: 330, sat: 1.4 }),
  B("boss", "z4", 30, "boss_mizuchi_ou", "Mizuchi, Marsh Dragon", "沼の蛟", "croc_dragon", { hue: 60, sat: 1.5 }), B("boss", "z5", 40, "boss_oni_taisho", "Kage-Taishō", "影大将", "cultist_disciple", { hue: 330, sat: 1.7 }),
  B("boss", "z6", 50, "boss_kirin_ou", "Qilin Sovereign", "", "qilin", { hue: 40, sat: 1.9, bri: 1.1 }), B("boss", "z7", 60, "boss_akaoni_ou", "Red Gurion King", "", "cave_demon", { hue: 160, sat: 1.9 }),
  B("boss", "z8", 70, "boss_fuyu_tenko", "Fuyu Tenko", "冬天狐", "celestial_fox", { hue: 150, sat: 1.1, bri: 1.1 }), B("boss", "z9", 80, "boss_ryugu_mizuchi", "Ryūgū Mizuchi", "龍宮蛟", "croc_dragon", { hue: 160, sat: 1.9, bri: 1.1 }),
  B("boss", "z10", 90, "boss_enma_ou", "Enma Gurion King", "", "cave_demon", { hue: 90, sat: 2, bri: 0.9 }), B("boss", "z11", 100, "boss_tenjo_kirin", "Tenjō Qilin", "", "qilin", { hue: 20, sat: 2, bri: 1.3 }),
];
export const ROSTER = [...MOBS, ...SUB_BOSSES, ...BOSSES];
// STORED monsters (owner, 27 Dec: "taruh di level yg belum ada"): art is ready, their zone does not exist yet. Not in ROSTER, so they never spawn and are not listed; move to MOBS with M() at the END of the drop order when z12 is built.
export const RESERVE = [{ id: "melchia", name: "Melchia", jp: "", art: "melchia", z: "z12", tier: "mob", lv: [101, 105], drops: [] }];
export const speciesById = (id) => ROSTER.find((m) => m.id === id) || RESERVE.find((m) => m.id === id) || MOBS[0];
export const TIER_LABEL = { mob: "Mob", sub: "Sub boss", boss: "Boss" };
// sub bosses and bosses that wear a giant's (or another large atlas's) art take the tint of their zone's ordinary monster: one atlas per giant in memory, not one per tier
for (const sp of ROSTER) if (sp.tier !== "mob" && (ART[sp.art]?.grow || ART[sp.art]?.oneTint)) { const m = ROSTER.find((o) => o.z === sp.z && o.art === sp.art && o.tier === "mob"); if (m) for (const k of ["hue", "sat", "bri"]) { if (m[k] === undefined) delete sp[k]; else sp[k] = m[k]; } }
export const TIER_SCALE = { mob: 1, sub: 1.45, boss: 1.95 };
/** world height of a species (puppet portrait) */
export const sizeOf = (sp) => (sp.h || ART[sp.art]?.h || 90) * (ART[sp.art]?.grow?.[sp.tier] ?? TIER_SCALE[sp.tier]);
/** body height the red attack zone is built from: giants keep a zone that can still be walked out of */
export const hitBody = (sp) => (ART[sp.art]?.hit ? ART[sp.art].hit * (ART[sp.art].grow?.[sp.tier] ?? 1) : sizeOf(sp));

import { statsOf, LEVEL_CAP, heroRec } from "./progression.js";
import * as C from "./combat14.js";
import { gateOf, setExpBar } from "./realms.js";

// ---------------------------------------------------------------- hero progression
export const expToNext = (lv) => Math.round(28 * Math.pow(lv, 1.6)); setExpBar(expToNext);   // hard grind: ~30 kills per level around Lv 10
export function getHero(eco) {
  const h = heroRec(eco), st = statsOf(eco); if (h.hp == null || h.hp > st.maxHp) h.hp = st.maxHp; if (h.qi == null || h.qi > st.qiCap) h.qi = st.qiCap; if (!h.species) h.species = defaultSpecies(h.lv); return h;
}
export function defaultSpecies(lv) { let best = MOBS[0]; for (const m of MOBS) if (m.lv[0] <= lv) best = m; return best.id; }
/** returns number of levels gained.  Levelling gives stat points (3 per level) - it never raises an attribute by itself. */
export function addExp(eco, amount) {
  const h = getHero(eco); let up = 0; if (h.lv >= MAX_LEVEL) return 0; h.exp += amount;
  while (h.lv < MAX_LEVEL && !gateOf(eco) && h.exp >= expToNext(h.lv)) { h.exp -= expToNext(h.lv); h.lv++; up++; }   // a gate (awakening / realm cap) banks the EXP instead of levelling
  if (h.lv >= MAX_LEVEL) h.exp = 0; if (up) h.hp = statsOf(eco).maxHp; return up;
}

// ---------------------------------------------------------------- mob maths
const TIER_HP = { mob: 1, sub: 4.5, boss: 11 }, TIER_ATK = { mob: 1, sub: 1.5, boss: 2.1 }, TIER_EXP = { mob: 1, sub: 5, boss: 14 }, TIER_COIN = { mob: 1, sub: 6, boss: 16 };
export const TIER_SIZE = { mob: 58, sub: 88, boss: 124 }, TIER_RESPAWN = { mob: 4, sub: 40, boss: 110 }, TIER_COUNT = { mob: 6, sub: 1, boss: 1 };
/** PROVISIONAL (Q-44): the v1.4 formulas give the Lv-1 hero (all stats 9) about 2.4x the old ATK and 6.4x the old Max HP, so mob HP / damage are scaled by the same factors to keep the opening fights where they were.
 *  The spec states no mob stat curves - these curves (and mobProfile below) are mine and are meant to be re-tuned in a balance pass. */
export const MOB_BAL = { hp: 2.4, atk: 6.4 };
export const mobHp = (lv, tier) => Math.round((14 + 7.5 * lv + 0.19 * lv * lv) * TIER_HP[tier] * MOB_BAL.hp);
export const mobDmg = (lv, tier) => (2 + 1.1 * lv) * TIER_ATK[tier] * MOB_BAL.atk;
export function rollLevel(sp, rnd = Math.random) { return sp.lv[0] + Math.floor(rnd() * (sp.lv[1] - sp.lv[0] + 1)); }
export function rewards(sp, mobLv, heroLv, catalog, rnd = Math.random, luck = 1) {
  const diff = Math.max(0.2, Math.min(1.8, 1 + 0.12 * (mobLv - heroLv)));
  const exp = Math.max(1, Math.round((6 + 3 * mobLv) * TIER_EXP[sp.tier] * diff));
  const xc = Math.round((0.15 + 0.05 * mobLv) * TIER_COIN[sp.tier] * 100) / 100, items = [];
  sp.drops.forEach((name, i) => {
    const it = catalog.byName?.(name); if (!it) return; let q = 0;
    if (sp.tier === "mob") { if (rnd() < (i === 0 ? 0.3 : 0.16) * luck) q = mobLv >= 25 ? 2 : 1; }
    else if (sp.tier === "sub") { if (i === 0 || rnd() < 0.5) q = 1 + Math.floor(rnd() * 2) + (i === 0 ? 1 : 0); }
    else q = 2 + Math.floor(rnd() * 3);
    if (q) items.push({ item_id: it.item_id, quantity: q });
  });
  return { exp, xc, items };
}
/** combat profile of one monster (v1.4 needs Accuracy / Evasion / DEF / channel / rank / Defense Path per entity; the spec leaves the numbers to the data): spirits strike with Mantra and are
 *  hard to hurt with it; golems are Physical-armoured; tier -> Target Rank Factor: mob = Standard (1.0), sub = Elite (0.5), boss = Boss (0.2).  sp.path (a Path id) is the monster's Defense Path / attack Path when set. */
export function mobProfile(sp, lv) {
  const kind = ART[sp.art]?.kind, spirit = kind === "spirit", golem = kind === "golem", d = 4 + 3 * lv;
  return { lv, channel: spirit ? "mantra" : "physical", rank: sp.tier === "boss" ? "boss" : sp.tier === "sub" ? "elite" : "mob", atk: mobDmg(lv, sp.tier), physDef: d * (spirit ? 0.6 : golem ? 1.4 : 1), mantraDef: d * (spirit ? 1.4 : golem ? 0.6 : 0.7),
    accuracy: 12 + 1.6 * lv, evasion: 6 + lv, path: sp.path || null, deadlyImmune: !!sp.deadlyImmune };
}
/** one hero hit on monster m (combat14.resolveHit).  hit = { channel, coef, flat, path, takenMod, canCrit, canDeadly, guaranteed, src } - defaults: Physical, coefficient 1, can crit, can Deadly.
 *  Returns { hit, crit, normal, deadly, total } - hit:false is a miss. */
export function heroStrike(st, m, hit = {}, rnd = Math.random) {
  const pf = (m.pf ||= mobProfile(m.sp, m.lv)), tgt = { maxHp: m.max ?? mobHp(m.lv, m.sp.tier), evasion: pf.evasion, def: { physical: pf.physDef, mantra: pf.mantraDef }, defPotMult: 1, defMod: 0, shred: 0, takenMod: hit.takenMod || 0, path: pf.path, res: {}, rank: pf.rank, deadlyImmune: pf.deadlyImmune };
  return C.resolveHit(st.atkProfile, { channel: "physical", coef: 1, canDeadly: true, ...hit }, tgt, rnd);
}
/** one monster hit on the hero (the telegraph / dodge geometry is decided by the caller; this is the accuracy roll + damage).  o = { outgoing (pp, e.g. +35 provoked), defMod (pp, e.g. -Pressure defence down) } */
export function mobStrike(m, st, o = {}, rnd = Math.random) {
  const pf = (m.pf ||= mobProfile(m.sp, m.lv)), atk = { accuracy: pf.accuracy, channelAtk: { physical: pf.channel === "physical" ? pf.atk : 0, mantra: pf.channel === "mantra" ? pf.atk : 0 }, outgoing: { global: o.outgoing || 0 }, damagePotMult: 1, critEff: 0, critDamage: 100, piercing: 0, power: {} };
  return C.resolveHit(atk, { channel: pf.channel, coef: 1, canCrit: false, canDeadly: false, path: pf.path }, { ...st.defProfile, defMod: st.defProfile.defMod + (o.defMod || 0) }, rnd);
}
