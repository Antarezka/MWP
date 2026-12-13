// Icons: HUD pictographs (uiIcon) + skill icons (skillIcon).
// skillIcon(skill|class, size, {bare}) -> circular icon cut from the owner's icon sheets, packed in game-art/skills/atlas.webp
// (index in art/skill_atlas.js). The atlas URL lives in the CSS variable --i-skills, which index.js sets on the game root.
// No skill (null / unknown id) -> "" so an empty slot stays empty. Class icons ("class.<id>") are placeholders until the owner supplies theirs.
import { SKILL_ATLAS as A } from "./skill_atlas.js";
const keyOf = (sk) => { const id = typeof sk === "string" ? sk : sk?.id; return id && A.index[id] !== undefined ? id : id && A.index["class." + id] !== undefined ? "class." + id : ""; };
export function skillIcon(sk, size = 44, o = {}) {
  const k = keyOf(sk), n = A.index[k]; if (n === undefined) return "";
  const c = n % A.cols, r = Math.floor(n / A.cols), px = (v, m) => (m > 1 ? (v / (m - 1)) * 100 : 0).toFixed(3) + "%";
  const ring = sk && sk.ult ? " ult" : "", t = sk && sk.type ? " t-" + sk.type : "";
  return `<i class="sk-ic${o.bare ? " bare" : ""}${ring}${t}" style="${o.bare ? "width:100%;height:100%" : `width:${size}px;height:${size}px`};background-size:${A.cols * 100}% ${A.rows * 100}%;background-position:${px(c, A.cols)} ${px(r, A.rows)}" aria-hidden="true"></i>`;
}
// ---------------------------------------------------------------- HUD icons (24x24, one strong colour each)
const U = {
  bag: '<path d="M8 8c-1-3 1-5 4-5s5 2 4 5" fill="none" stroke="#ffb347" stroke-width="1.8" stroke-linecap="round"/><path d="M7 8h10c3 3 4 7 3 10-1 3-4 3-8 3s-7 0-8-3c-1-3 0-7 3-10Z" fill="#ffb347"/><path d="M9 8h6" stroke="#16121f" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="14.500" r="2" fill="#16121f" opacity=".7"/>',
  build: '<path d="M2 11q5 0 7-5l3-3 3 3q2 5 7 5-4 1-5 3H7q-1-2-5-3Z" fill="#35d0c0"/><path d="M6 15h12v6H6Z" fill="#35d0c0" opacity=".55"/><path d="M10 21v-4h4v4" fill="#16121f" opacity=".8"/>',
  home: '<path d="M2 6q10 1 20 0v2.500Q12 9.500 2 8.500Z" fill="#ff5a4a"/><path d="M4.500 11h15" stroke="#ff5a4a" stroke-width="2"/><path d="M6.500 8v13M17.500 8v13" stroke="#ff5a4a" stroke-width="2.600"/><path d="M12 11v3" stroke="#ff5a4a" stroke-width="2"/>',
  quest: '<path d="M6 4h11a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H8a3 3 0 0 1-3-3V6a2 2 0 0 1 1-2Z" fill="#ffd166"/><path d="M8 9h8M8 13h6" stroke="#16121f" stroke-width="1.700" stroke-linecap="round"/><circle cx="16" cy="17" r="2.600" fill="#e0443a"/>',
  menu: '<path d="M4 15a4 4 0 0 1 3-6 6 6 0 0 1 11-1 4.500 4.500 0 0 1 2 8Z" fill="#b08cff"/><path d="M7 19q5-2 10 0" stroke="#b08cff" stroke-width="1.800" stroke-linecap="round" fill="none"/>',
  hunt: '<path d="M4 4 20 20M20 4 4 20" stroke="#ff5a4a" stroke-width="2.600" stroke-linecap="round"/><path d="m16 16 4 4M8 16l-4 4" stroke="#ffd2a8" stroke-width="2.600" stroke-linecap="round"/>',
  map: '<circle cx="12" cy="12" r="9" fill="none" stroke="#3fe0a0" stroke-width="1.800"/><path d="m16.500 7.500-3 6-6 3 3-6Z" fill="#3fe0a0"/><circle cx="12" cy="12" r="1.500" fill="#16121f"/>',
  skills: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3Z" fill="#6f8cff"/><path d="M5 17a3 3 0 0 1 3-3h11" stroke="#16121f" stroke-width="1.400" fill="none"/><circle cx="12.500" cy="9" r="2.800" fill="#fff4dc"/><path d="M12.500 6.200a2.800 2.800 0 0 1 0 5.600 1.400 1.400 0 0 1 0-2.800 1.400 1.400 0 0 0 0-2.800Z" fill="#16121f"/>',
  meridian: '<circle cx="12" cy="4.500" r="2.200" fill="#38d9f5"/><circle cx="5" cy="14" r="2.200" fill="#38d9f5"/><circle cx="19" cy="14" r="2.200" fill="#38d9f5"/><circle cx="12" cy="20" r="2.200" fill="#38d9f5"/><circle cx="12" cy="12" r="2.200" fill="#fff4dc"/><path d="M12 6.500v3.300M6.500 12.500l3.500-.5M17.500 12.500l-3.500-.5M12 14.200v3.600" stroke="#38d9f5" stroke-width="1.600" stroke-linecap="round"/>',
  class: '<path d="M12 3 4 6v5c0 5 3 8 8 10 5-2 8-5 8-10V6Z" fill="#ff8a3d"/><path d="m12 8 1.600 3.300 3.600.5-2.600 2.500.6 3.600L12 16l-3.200 1.900.6-3.600L6.800 11.800l3.600-.5Z" fill="#16121f" opacity=".75"/>',
  taiji: '<circle cx="12" cy="12" r="9" fill="#fff4dc"/><path d="M12 3a9 9 0 0 1 0 18 4.500 4.500 0 0 1 0-9 4.500 4.500 0 0 0 0-9Z" fill="#16121f"/><circle cx="12" cy="7.500" r="1.400" fill="#fff4dc"/><circle cx="12" cy="16.500" r="1.400" fill="#16121f"/>',
  aura: '<ellipse cx="12" cy="15" rx="9.500" ry="4.600" fill="none" stroke="#c47bff" stroke-width="1.700"/><ellipse cx="12" cy="15" rx="5.800" ry="2.800" fill="none" stroke="#ffd166" stroke-width="1.700"/><path d="M12 3c1.500 2.500 3.400 4 3.400 6.500a3.400 3.400 0 0 1-6.800 0C8.600 7 10.500 5.500 12 3Z" fill="#ff6a4a"/><path d="M12 7c.8 1.300 1.700 2 1.700 3.200a1.700 1.700 0 0 1-3.400 0C10.300 9 11.200 8.300 12 7Z" fill="#ffe9b0"/>',
  hp: '<path d="M12 2.500c3.200 4.200 6 7 6 11a6 6 0 0 1-12 0c0-4 2.800-6.800 6-11Z" fill="#ff5a5a"/><path d="M12 10.500v6M9 13.500h6" stroke="#fff4f0" stroke-width="2" stroke-linecap="round"/>',
  qi: '<path d="M12 2c2 3.500 4.500 5.500 4.500 9a4.500 4.500 0 0 1-9 0C7.500 7.500 10 5.500 12 2Z" fill="#4aa3ff"/><path d="M4.500 14.500c2.800.2 5 1.800 7.500 5.700 2.500-3.900 4.700-5.500 7.500-5.700-1 4.400-4.100 6.500-7.500 6.500s-6.500-2.100-7.500-6.500Z" fill="#8fd8ff"/>',
  meal: '<path d="M3 11h18a9 9 0 0 1-18 0Z" fill="#ffb02e"/><path d="M8 7.500c-1.200-1.600 1.200-2.800 0-4.500M12 7.500c-1.200-1.600 1.200-2.800 0-4.500M16 7.500c-1.200-1.600 1.200-2.800 0-4.500" stroke="#ffe3a0" stroke-width="1.500" fill="none" stroke-linecap="round"/><path d="M8 21h8" stroke="#ffb02e" stroke-width="2" stroke-linecap="round"/>',
  draw: '<path d="M6 10h10l1.500 10h-13Z" fill="#ffd23f"/><path d="M8.500 10V8.500a2.500 2.500 0 0 1 5 0V10" stroke="#ffd23f" stroke-width="1.700" fill="none"/><path d="M15.500 3.800a6.200 6.200 0 0 1 4.700 5" stroke="#9dff6a" stroke-width="1.900" fill="none" stroke-linecap="round"/><path d="m21.200 4.600-1 4.600-4.100-1.700Z" fill="#9dff6a"/>',
  autocfg: '<circle cx="12" cy="12" r="7.500" fill="none" stroke="#9dff6a" stroke-width="3.200" stroke-dasharray="3.300 2.250"/><circle cx="12" cy="12" r="5.200" fill="#9dff6a"/><path d="M12 8.200 15.800 12 12 15.800 8.200 12Z" fill="#16121f"/>',
  plus: '<path d="M12 6v12M6 12h12" stroke="#ffffff" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"/>',
};
export const uiIcon = (name) => `<svg viewBox="0 0 24 24" class="ui-ic">${U[name] || ""}</svg>`;
