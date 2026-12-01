# Skill icon source catalogue
Source: six icon sheets supplied by the project owner (AI-generated art, owner-provided; 23 Nov 2026).
Each icon was circle-cropped (art radius inside the sheet's own ring) and resized to 96x96 RGBA; files here are lossless WebP, one per icon, named `<sheet>_<index>.webp` (row-major).
`catalogue.json` lists every extracted icon and which ones are used in the game (`used_in_game`, skill id -> sheet,index).
Only the used icons ship, packed in `public/game-art/skills/atlas.webp` with `src/game/art/skill_atlas.js` (index by skill id).
Class icons (`class.*`) are PLACEHOLDERS: the owner will replace them with their own class art.
Regenerate the atlas by editing the mapping and re-running the build script kept with the session notes.

## Added 29 Nov 2026 — eight more owner sheets (328 icons)
Source: the owner's zips of 29 Nov 2026 17:59 (AI-generated art, owner-provided). Every sheet is a grid of square bronze-framed icons; each was cut to a 96 px circle inscribed in the art inside the frame (`tools/slice_sheet.py`, inset 0.095 of the cell, no bronze left at the rim) and saved lossless as `<key>_<NN>.webp` (row-major, 00-based). `catalogue.json` → `sources` holds the zip name, file name and sha256 of each sheet (the sheets themselves are not in the repository).

| Key | Zip | Content | Grid |
|---|---|---|---|
| `scr1` | `icon_skill_set_Saviour_Scriptor` | grimoires / open books | 8×5 |
| `scr2` | same | blades, silhouettes, lotus, heal cross, shield, talismans, yin-yang | 8×5 |
| `scr3` | same | blades, hooded figures, eyes, mask, puppet, mirror, lotus, talismans | 8×5 |
| `mnk` | `monk_skill_set` | fists, palms, prayer beads, lotus, meditation, kicks | 8×5 |
| `rpr1`, `rpr2` | `reaper_skill_set` | scythes, cloaked reapers, skulls, chains, coffin, hourglass | 8×5 each |
| `gn` | `ghost_needle_skill_set` | shuriken, needles, kunai, ninja silhouettes, fox mask | 8×5 |
| `pas` | `universal_passive_skill` | books / scrolls with element and cultivation motifs (JPEG source 864×1152, so these 48 are upscaled ~1.9× and softer) | 6×8 |

Wired into the game (see `used_in_game`): Monk (class + 7 skills), Ghostneedle (class + 7 skills), Reaper (class + 7 skills) and the Saviour Scriptor class icon. Reaper: the owner confirmed (29 Nov 18:12) that the Reaper fights with a jian (straight double-edged sword) but its attack animation resembles a scythe, which is why its icon set is scythe / grim-reaper themed. `scr*` and `pas` have no skills to attach to yet (the Saviour Scriptor has a class icon only; the passive system is not specified as a skill list).
The atlas is now rebuilt with `python3 art-src/skill-icons/tools/build_atlas.py` (run from `review-apk/web`): edit `used_in_game`, run it, and `public/game-art/skills/atlas.webp` + `src/game/art/skill_atlas.js` are regenerated.
