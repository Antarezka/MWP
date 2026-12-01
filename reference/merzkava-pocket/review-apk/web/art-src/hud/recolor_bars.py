#!/usr/bin/env python3
"""Recolour the three baked bars (HP, Qi, Sat) of the owner's name plate art.

usage (from review-apk/web):  python3 art-src/hud/recolor_bars.py
Reads  art-src/hud/name_owner_original.webp   (the owner's art, never edited)
Writes public/game-art/hud/name.webp          (what the game loads)

Owner colours (30 Nov 2026): HP #16B8A5, Qi #456FC5, SAT #DDEB24.
Method: inside each bar rectangle only the pixels that belong to the bar (colour family + saturation; the white "100 %" text,
the dark navy plate and the anti-aliased edge are left alone / blended) get the target hue. Their lightness keeps the shape of the
original shading (dark left end, bright right end, light rim) at 60 % strength, scaled so that the MEAN colour of the bar is the
owner's hex. Bar rectangles are the same numbers hud.css uses (--bl --bw --bt --bh, 1 u = 2 art px).
"""
import numpy as np
from PIL import Image
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'art-src', 'hud', 'name_owner_original.webp')
DST = os.path.join(ROOT, 'public', 'game-art', 'hud', 'name.webp')
K = 0.6   # how much of the original light-to-dark shading is kept (1 = all of it, 0 = flat colour)

BARS = {  # name: (left u, width u, top u, height u, family test, target hex)
    'hp':  (193.5, 100, 59.0, 10, lambda r, g, b: (r > g + 25) & (r > b + 20), '#16B8A5'),
    'qi':  (191.5, 102, 81.5, 10, lambda r, g, b: (b > r + 25) & (b > g + 10), '#456FC5'),
    'sat': (194.0, 99, 104.5, 10, lambda r, g, b: (g > r + 15) & (g > b + 15), '#DDEB24'),
}

def hexrgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)

im = Image.open(SRC).convert('RGBA')
a = np.asarray(im).astype(float)
out = a.copy()
for name, (bl, bw, bt, bh, fam, hx) in BARS.items():
    x0, x1 = int(round(bl * 2)) - 4, int(round((bl + bw) * 2))           # stop where the baked "100 %" patch starts
    y0, y1 = int(round(bt * 2)) - 3, int(round((bt + bh) * 2)) + 3
    reg = a[y0:y1, x0:x1, :3]
    r, g, b = reg[..., 0], reg[..., 1], reg[..., 2]
    mx, mn = reg.max(2), reg.min(2)
    sat = (mx - mn) / np.maximum(mx, 1)
    w = fam(r, g, b) * np.clip((mx - 45) / 45, 0, 1) * np.clip((sat - 0.12) / 0.15, 0, 1)   # soft membership of the bar
    Y = 0.299 * r + 0.587 * g + 0.114 * b
    core = w > 0.9
    ref = Y[core].mean()
    ratio = Y / ref
    tgt = hexrgb(hx)
    new = np.clip(tgt[None, None, :] * (1 + K * (ratio[..., None] - 1)), 0, 255)
    out[y0:y1, x0:x1, :3] = reg * (1 - w[..., None]) + new * w[..., None]
    print(f'{name}: rect {(x0, y0, x1, y1)}, {int(core.sum())} core px, mean before {reg[core].mean(0).round()}, after {out[y0:y1, x0:x1, :3][core].mean(0).round()} (target {tgt.astype(int)})')
Image.fromarray(out.round().astype(np.uint8), 'RGBA').save(DST, lossless=True, quality=100, method=6)
print('wrote', DST, os.path.getsize(DST), 'bytes (original', os.path.getsize(SRC), ')')
