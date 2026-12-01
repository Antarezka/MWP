#!/usr/bin/env python3
"""Rebuild public/game-art/skills/atlas.webp and src/game/art/skill_atlas.js from art-src/skill-icons.

Run from review-apk/web:   python3 art-src/skill-icons/tools/build_atlas.py
Input : art-src/skill-icons/catalogue.json  ("used_in_game": skill id -> [sheet key, index]) and the
        lossless 96x96 files <sheet>_<NN>.webp next to it.
Output: the atlas (10 columns, 96 px cells, row-major in the order of the existing index in skill_atlas.js; ids that
        are new are appended) and skill_atlas.js. Changing which icon a skill uses = edit "used_in_game", run this.
"""
import json, re, os, sys
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))   # review-apk/web
SRC = os.path.join(ROOT, 'art-src', 'skill-icons')
JS = os.path.join(ROOT, 'src', 'game', 'art', 'skill_atlas.js')
OUT = os.path.join(ROOT, 'public', 'game-art', 'skills', 'atlas.webp')
CELL, COLS = 96, 10

cat = json.load(open(os.path.join(SRC, 'catalogue.json')))
used = cat['used_in_game']
old = json.loads(re.search(r'"index":(\{.*?\})', open(JS).read()).group(1))
order = sorted(old, key=old.get)
order += [k for k in used if k not in old]
missing = [k for k in order if k not in used]
if missing: sys.exit(f'no source icon in catalogue.json used_in_game for: {missing}')
rows = (len(order) + COLS - 1) // COLS
atlas = Image.new('RGBA', (COLS * CELL, rows * CELL), (0, 0, 0, 0))
for n, k in enumerate(order):
    sheet, i = used[k]
    tile = Image.open(os.path.join(SRC, f'{sheet}_{i:02d}.webp')).convert('RGBA')
    assert tile.size == (CELL, CELL), (k, tile.size)
    atlas.paste(tile, ((n % COLS) * CELL, (n // COLS) * CELL))
atlas.save(OUT, quality=92, alpha_quality=100, method=6)
index = {k: n for n, k in enumerate(order)}
js = ("// Generated from the owner's skill-icon sheets (circle-cropped, 96px cells). Do not hand-edit: see art-src/skill-icons/README.md\n"
      "export const SKILL_ATLAS = " + json.dumps({"cell": CELL, "cols": COLS, "rows": rows, "file": "game-art/skills/atlas.webp", "index": index}, separators=(',', ':')) + ";\n")
open(JS, 'w').write(js)
print(f'{len(order)} icons -> {OUT} ({os.path.getsize(OUT)} bytes), {COLS}x{rows}')
