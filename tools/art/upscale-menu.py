#!/usr/bin/env python3
"""Game main menu art: 1x originals (tools/art/menu-src) -> 2x runtime assets (game/game-art/menu).

Why: on a ~1080 px wide phone (A51, DPR 2.6) the 1x art is shown at 1.3x (frame/logo) to 1.7x (wallpaper) and the GPU's
bilinear upscale makes the baked text and edges soft. Shipping 2x art that was upscaled offline removes that second blur.

Method (chosen from a measured comparison, see docs/GAME_MENU_ART.md): Lanczos-3 2x, then a luminance unsharp mask
(radius 1.3 px, amount 0.8) whose result is clamped to the 3x3 local min/max of the input, so it cannot overshoot / halo.
Run: python3 tools/art/upscale-menu.py   (Python 3 + Pillow + numpy + scipy; deterministic).
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "menu-src")
DST = os.path.join(HERE, "..", "..", "android", "app", "src", "main", "assets", "game", "game-art", "menu")
RADIUS, AMOUNT, SCALE = 1.3, 0.8, 2
LUMA = np.array([0.299, 0.587, 0.114], dtype=np.float32)

def sharpen(im: Image.Image) -> Image.Image:
    a = np.asarray(im.convert("RGBA"), dtype=np.float32) / 255.0
    rgb, al = a[..., :3], a[..., 3:]
    y = (rgb * LUMA).sum(-1)
    d = y - ndi.gaussian_filter(y, RADIUS)
    y2 = np.clip(y + AMOUNT * d, ndi.minimum_filter(y, 3), ndi.maximum_filter(y, 3))
    out = np.clip(rgb * ((y2 + 1e-4) / (y + 1e-4))[..., None], 0, 1)
    return Image.fromarray((np.concatenate([out, al], -1) * 255 + 0.5).astype(np.uint8), "RGBA")

def main() -> int:
    for name, q in (("bg", 90), ("frame", 92), ("logo", 92)):
        src = Image.open(os.path.join(SRC, name + ".webp")).convert("RGBA")
        up = sharpen(src.resize((src.width * SCALE, src.height * SCALE), Image.LANCZOS))   # PIL premultiplies alpha when resizing RGBA
        opaque = np.asarray(up)[..., 3].min() == 255
        out = os.path.join(DST, name + ".webp")
        (up.convert("RGB") if opaque else up).save(out, "WEBP", quality=q, method=6, alpha_quality=100)
        print(f"{name}: {src.size} -> {up.size}  {os.path.getsize(out) // 1024} KB  ({'opaque RGB' if opaque else 'RGBA'})")
    return 0

if __name__ == "__main__":
    sys.exit(main())
