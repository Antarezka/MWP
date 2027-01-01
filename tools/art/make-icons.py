#!/usr/bin/env python3
"""Installs the MWP launcher + notification icons from tools/art/icons-source/ (artwork supplied by the
project owner, already resized with ImageMagick) into android/app/src/main/res.

The artwork itself is never redrawn.  The only processing is a mild unsharp mask on the small raster sizes
that were softened by resizing:
  * launcher mipmaps (opaque RGB)            radius 0.7, 55 %
  * notification glyph (alpha channel only)  radius 0.6, 70 %  -- colour stays pure white
The 432 px adaptive layers are copied byte for byte.
Run:  python3 tools/art/make-icons.py [--no-sharpen]      (needs Pillow)"""
import shutil, sys
from pathlib import Path
from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
SRC = HERE / "icons-source"
RES = HERE.parents[1] / "android/app/src/main/res"
DENSITIES = ("mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi")
sharpen = "--no-sharpen" not in sys.argv

def usm(img, radius, percent, threshold):
    return img.filter(ImageFilter.UnsharpMask(radius=radius, percent=percent, threshold=threshold)) if sharpen else img

for d in DENSITIES:
    # launcher fallback (API < 26)
    out = RES / f"mipmap-{d}"; out.mkdir(parents=True, exist_ok=True)
    img = Image.open(SRC / f"launcher/mipmap-{d}.png").convert("RGBA")
    rgb = usm(img.convert("RGB"), 0.7, 55, 1)
    rgb.putalpha(img.getchannel("A"))
    rgb.save(out / "mwp_app_icon.png", optimize=True)
    # notification small icon: white, detail carried by alpha
    out = RES / f"drawable-{d}"; out.mkdir(parents=True, exist_ok=True)
    img = Image.open(SRC / f"notification/{d}.png").convert("RGBA")
    alpha = usm(img.getchannel("A"), 0.6, 70, 0)
    glyph = Image.new("RGBA", img.size, (255, 255, 255, 0)); glyph.putalpha(alpha)
    glyph.save(out / "ic_stat_mwp.png", optimize=True)

# adaptive icon layers (108 dp canvas = 432 px at xxxhdpi)
layers = RES / "drawable-xxxhdpi"; layers.mkdir(parents=True, exist_ok=True)
shutil.copyfile(SRC / "launcher/foreground-432.png", layers / "mwp_app_icon_foreground.png")
shutil.copyfile(SRC / "launcher/background-432.png", layers / "mwp_app_icon_background.png")
(RES / "mipmap-anydpi-v26").mkdir(parents=True, exist_ok=True)
(RES / "mipmap-anydpi-v26/mwp_app_icon.xml").write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n'
    '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
    '    <background android:drawable="@drawable/mwp_app_icon_background" />\n'
    '    <foreground android:drawable="@drawable/mwp_app_icon_foreground" />\n'
    '</adaptive-icon>\n', encoding="utf-8")
print("icons installed into", RES, "(sharpened)" if sharpen else "(untouched)")
