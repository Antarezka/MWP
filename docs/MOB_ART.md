# Mob art: sources and status (25 Dec 2026)

Files: `android/app/src/main/assets/game/game-art/monsters/<art>.png` (still picture) and `anim/<art>.webp` (frame atlas).
All 35 earlier portraits were cut off or dirty (NG) and have been removed or replaced.

## From the owner's own art (frame atlases, 4 directions)
- `green_slime`: talisman slime GIFs (idle, move); defective lower copy and snow particles removed.
- `fox_spirit`: Inkflame Spirit Fox GIFs (idle, move).
- `datsu_onmyoji`: idle GIF, hostile / attack GIF, 4 x 4 walk sheet. Attack rows also loop while it is hostile.
- `kenrei` (new mob, sword spirit, zone 4, Lv 30-32): idle and attack GIFs. No walk art: it floats.
- `wild_boar`: idle, walk and attack GIFs.
- `wooden_spirit` (dark spider-legged tree; Kodama and Furu-Kodama): idle, walk, attack. Sized from the owner's
  screenshot. Texture: the owner's three sharpened stills (1280 x 720, 25 Dec); motion carried over from the earlier
  GIFs by optical flow; 6 frames per action; the attack sweep is keyed separately from the body. Atlas 2688 x 4056,
  about 0.9 MB (was 1.0 MB and blurry). Decoded it is about 44 MB (was 15 MB): not measured on the A51.
- The humanoid moss tree GIF is NOT used (owner, 25 Dec).

Keying: white backgrounds are flood-filled from the border (colour-to-alpha for pale effects); black backgrounds with a
dotted sticker rim have the rim removed by opening. Forest wolf replacement: images not received yet.
- `forest_wolf` = Yueling, `giant_spider` = Mo Luo (v2.0 GIFs, 26 Dec). Front attack: the smoke the GIF drew behind the
  spider is replaced by the same frame's side stream, turned downward and drawn over the face; other attacks unchanged.
  Crown tops the GIF canvas cut off are restored from the resting frame.
- `blood_boar` = Molu, `iron_fang_wolf` = Jinming, `venomous_spider` = Wangye (idle-1 GIF), `toxic_centipede` = Baiwu
  (one GIF for idle and walk), `jade_serpent` = Raja Hisui, `bandit_thug` = Thug, `gale_crane` = Yunhe (idle, walk, attack).
  Tinted bosses / variants use the same atlases. A few attack frames keep a 1-2 px flat tip where the GIF canvas ends.
- `game-art/npcs/zhenhuo` = Zhenhuo (white-flame boar, idle only): quest giver reserved for the starting village, not placed yet.

## Generated with PixelLab `create_image_pixen` (prompt only, no manual drawing)
31 pictures (29 still in use): low top-down view, facing right, single black outline, transparent. The generated design is now the
reference for later revisions; it does not have to match the old original. All are in the owner's PixelLab gallery.
Post-processing (local, removal only): stray specks and particles (abyssal_slime, soul_fox, spirit_serpent, qilin,
venomous_spider), a floating hood ornament (bandit_thug), a stone slab under the feet (croc_dragon), a ground
shadow and wind swirls (gale_crane). Each file was then cropped and doubled with nearest-neighbour.

Descriptions and prompts of the 29 remaining PixelLab mobs: `docs/MOB_PROMPTS.md`.
