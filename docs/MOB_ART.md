# Mob art: sources and status (23 Dec 2026)

Files: `android/app/src/main/assets/game/game-art/monsters/<art>.png` (still picture) and `anim/<art>.webp` (frame atlas).
All 35 earlier portraits were cut off or dirty (NG) and have been removed or replaced.

## From the owner's own art (animated, 4 directions, idle + move)
- `green_slime`: talisman slime GIFs; the defective lower copy and the snow particles removed.
- `fox_spirit`: Inkflame Spirit Fox GIFs (mob "Inkflame Spirit Fox", Lv 41-44).

## Generated with PixelLab `create_image_pixen` (prompt only, no manual drawing)
31 pictures: low top-down view, facing right, single black outline, transparent. The generated design is now the
reference for later revisions; it does not have to match the old original. All are in the owner's PixelLab gallery.
Post-processing (local, removal only): stray specks and particles (abyssal_slime, soul_fox, spirit_serpent, qilin,
venomous_spider), a floating hood ornament (bandit_thug), a stone slab under the feet (croc_dragon), a ground
shadow and wind swirls (gale_crane). Each file was then cropped and doubled with nearest-neighbour.

## Still missing: PixelLab quota used up (the owner can make these by hand)

### 1. Datsu-Onmyōji (堕陰陽師), Lv 36-39, file `rogue_cultist.png`
Fallen onmyoji sorcerer. Wide black pointed hat with paper talismans hanging on both sides; pale mask-like face with
red eyes and red marks; layered dark navy and purple robes with red and gold trim; red bead necklace; talisman strips
in the hands. About hero height.

Prompt: `full body chibi fallen onmyoji sorcerer facing right, wide black pointed hat with paper talismans hanging on
both sides, pale mask face with red eyes and red markings, layered dark navy and purple robes with red gold trim, red
bead necklace, holding paper talisman strips, wuxia fantasy RPG enemy sprite, isolated, no ground`

### 2. Furu-Kodama (古木霊), Lv 37-40, file `wooden_spirit_b.png`
Ancient tree spirit. Weathered grey-brown wooden body like an old stump; broken trunk on the head with side branches
like horns; big round glowing teal eyes and a small smile; moss and leaf patches on the shoulders; thick wooden fists.
Slightly shorter than the hero.

Prompt: `full body chibi ancient tree spirit golem facing right, weathered grey brown old stump body, broken trunk
crown with side branches like horns, big round glowing teal eyes, small smile, moss and leaf patches on shoulders,
thick wooden fists, wuxia fantasy RPG creature sprite, isolated, no ground`

PixelLab settings: 176x176, no background, view "low top-down", direction "south-east", outline "single color black
outline", detail "highly detailed".

Until those two exist the game uses a recoloured clean picture: Datsu-Onmyōji = `cultist_disciple`, Furu-Kodama =
`wooden_spirit`. To switch over: add the PNG, restore the `ART` entry in `src/data/mobs.js` and point the species at it.
