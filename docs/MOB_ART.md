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

- 26 Dec, second and third batch (owner GIFs, idle / walk / attack, 4 directions): `stone_golem` = Shiling (replaces
  Ishigami), `cave_demon` = Gurion (Iwaya Oni), `spirit_serpent` = Xuejiao (Kuchinawa), `lotus_leech` = Jindulian
  (Hasu-Gama), `demonic_flower` = Yoren (rooted: never walks, no flee, no wander), `marsh_wisp_beast` = Jilei
  (Toro-Shika), `shrine_tanuki` = Youmao (Bake-Danuki), `soul_fox` = Xueli (Kitsunebi). Bosses and tinted variants
  that wear the same art were renamed with it. `stone_golem_dark` species keep their old art and names.
  Gurion's source figure is only about 89 px tall, so it looks softer than the others (larger source wanted).
- Parts cut off by a GIF canvas edge are borrowed from an uncut frame of the same direction (position and angle
  matched). `venomous_spider` has a second idle (idle-2 GIF, rows 12-15), picked at random per idle loop.

### Packed atlases (all frame-atlas species)
Every frame is trimmed to its own pixels and shelf-packed; `src/data/mobframes.js` (generated) holds one
`[sx, sy, w, h, dx, dy]` per frame (`row * n + col`; 0 = empty). Resolution is capped only where the source has more
pixels than the largest tier can show (dpr 2.5 x zoom 0.854). No white flash copy of the atlas is kept (one small
scratch canvas), and entering an area drops the art of species that do not live there.

### 26 Dec, later: Xiaogui, Moxing, giants, shadows
- `spirit_boar` = Xiaogui (replaces Yama-Nushi). Owner rule: attack directions come only from the file that names them.
  Front = `attacking (ambil atas kiri)`, back + left = `attacking (bawah kiri dan atas kanan)`, right =
  `attacking (ambil bawah kanan aja)`. Idle and walk from their own GIFs. No edge patching.
- `stone_golem_dark` = Moxing (replaces Kuro-Ishigami; tinted variants renamed with it). The `when it gets triggered
  before attacking` GIF plays while an attack is being charged (anim `tr`). Front attack only: the rock spike was moved
  to rise in front of the body (owner). Rows: idle 0-3, walk 4-7, attack 8-11, charge 12-15.
- Shiling and Gurion stand 2x the hero (mob tier h 236; sub x1.15, boss x1.35, reach 112 / 96). Their frames and
  Moxing's were enlarged with Real-ESRGAN (BSD-3-Clause; anime_6B, blended with x4plus for Gurion). Sub bosses and
  bosses wearing these large atlases take their zone mob's tint so each is held in memory once.
- Ground shadows are shaped per species and per facing from where the creature touches the ground (`sh` in
  `mobframes.js`; frames are re-centred on that point). Heaviest area for decoded mob pictures: z3, about 188 MB.
  Not measured on the A51.

## Generated with PixelLab `create_image_pixen` (prompt only, no manual drawing)
31 pictures (29 still in use): low top-down view, facing right, single black outline, transparent. The generated design is now the
reference for later revisions; it does not have to match the old original. All are in the owner's PixelLab gallery.
Post-processing (local, removal only): stray specks and particles (abyssal_slime, soul_fox, spirit_serpent, qilin,
venomous_spider), a floating hood ornament (bandit_thug), a stone slab under the feet (croc_dragon), a ground
shadow and wind swirls (gale_crane). Each file was then cropped and doubled with nearest-neighbour.

Descriptions and prompts of the 29 remaining PixelLab mobs: `docs/MOB_PROMPTS.md`.
