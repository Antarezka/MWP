#!/usr/bin/env python3
"""Builds the MWP launcher icon from tools/art/app-icon-source.webp (artwork supplied by the project
owner, transparent background, with its own wave border).  Run:  python3 tools/art/make-icon.py
Needs Pillow and numpy."""
from pathlib import Path
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
RES = HERE.parents[1] / "android/app/src/main/res"

art = np.array(Image.open(HERE / "app-icon-source.webp").convert("RGBA"))
alpha = art[..., 3]
alpha[alpha >= 244] = 255          # lossy export left solid areas very slightly see-through
alpha[alpha <= 8] = 0              # and faint dust in the empty areas
art = Image.fromarray(art)
art = art.crop(art.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox())

# smallest circle around the solid pixels, so the adaptive-icon mask never cuts the border
ys, xs = np.nonzero(np.array(art.getchannel("A")) > 110)
pts = np.stack([xs, ys], 1).astype(float)
centre = np.array([art.width / 2, art.height / 2])
for step in range(1, 600):
    far = pts[np.argmax(((pts - centre) ** 2).sum(1))]
    centre += (far - centre) / (step + 2)
radius = np.sqrt(((pts - centre) ** 2).sum(1))
radius = np.quantile(radius, 0.9995)

def square(side_px, fill):
    """art centred in a side_px square, its longer edge covering `fill` of it"""
    k = side_px * fill / max(art.size)
    small = art.resize((round(art.width * k), round(art.height * k)), Image.LANCZOS)
    out = Image.new("RGBA", (side_px, side_px), (0, 0, 0, 0))
    out.alpha_composite(small, ((side_px - small.width) // 2, (side_px - small.height) // 2))
    return out

for folder, size in (("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)):
    (RES / f"mipmap-{folder}").mkdir(exist_ok=True)
    square(size, 0.99).save(RES / f"mipmap-{folder}/mwp_app_icon.webp", lossless=True, method=6)

# adaptive foreground: 108dp canvas (432px), artwork circle held to a 71dp diameter inside the 72dp mask
SIDE = 432
k = (SIDE * 71 / 108 / 2) / radius
small = art.resize((round(art.width * k), round(art.height * k)), Image.LANCZOS)
fg = Image.new("RGBA", (SIDE, SIDE), (0, 0, 0, 0))
fg.alpha_composite(small, (round(SIDE / 2 - centre[0] * k), round(SIDE / 2 - centre[1] * k)))
fg.save(RES / "drawable-nodpi/mwp_app_icon_foreground.webp", lossless=True, method=6)
print("art", art.size, "circle radius", round(float(radius)), "foreground art", small.size)
