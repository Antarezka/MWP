"""The owner's seven trees (29 Dec): key out the flat purple ground, split off a leaves layer for the gentle breeze, save the game art.
usage: python3 -I build.py <dir with redbonsai.jpg goldpine.jpg spruce.jpg maple.jpg dead.jpg ginkgo.jpg conifer.jpg> <out_dir>"""
import json, sys, colorsys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

SIDE = {"spruce": 1280}   # longest side in pixels (the giant spruce is drawn biggest); others 1024
NAMES = ["redbonsai", "goldpine", "spruce", "maple", "dead", "ginkgo", "conifer"]

def key(rgb):
    bg = np.median(np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]]), axis=0)
    d = np.sqrt(((rgb - bg) ** 2).sum(-1)); a = np.clip((d - 34) / 56, 0, 1)
    # only the tree and what touches it: stray JPEG specks in the ground go
    lab, n = ndimage.label(a > 0.5, structure=np.ones((3, 3))); size = ndimage.sum(np.ones_like(a), lab, range(1, n + 1))
    keep = np.isin(lab, 1 + np.nonzero(size > 60)[0]); a = a * ndimage.binary_dilation(keep, iterations=2)
    out = np.where(a[..., None] > 0, (rgb - (1 - a[..., None]) * bg) / np.maximum(a[..., None], 0.06), 0).clip(0, 255)
    r, g, b = out[..., 0], out[..., 1], out[..., 2]
    edge = ndimage.binary_dilation(a < 0.02, iterations=4) & (a > 0)
    spill = edge & (b > g) & (b > 40); out[..., 2] = np.where(spill, g * 0.9, b); out[..., 0] = np.where(spill & (r > g * 1.6), r * 0.92, r)
    return np.dstack([out, a * 255]).astype(np.uint8)

def leaves(im):
    """foliage = the saturated, lit warm pixels; bark is darker and duller"""
    f = im[..., :3].astype(np.float32) / 255; mx, mn = f.max(-1), f.min(-1); s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    hsv = np.asarray(Image.fromarray(im[..., :3]).convert("HSV"), np.float32); hue = hsv[..., 0] * 360 / 255
    m = (im[..., 3] > 200) & (((hue < 62) | (hue > 345))) & (s > 0.62) & (mx > 0.52)
    m = ndimage.binary_opening(m, iterations=2); lab, n = ndimage.label(m); size = ndimage.sum(np.ones_like(mx), lab, range(1, n + 1))
    m = np.isin(lab, 1 + np.nonzero(size > 500)[0]); m = ndimage.binary_dilation(m, iterations=5) & (im[..., 3] > 0) & ~((mx < 0.3) & (s < 0.6))
    return m

def main():
    src, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True); meta = {}
    for name in NAMES:
        im = key(np.asarray(Image.open(src / f"{name}.jpg").convert("RGB"), np.float32))
        ys, xs = np.nonzero(im[..., 3] > 40); im = im[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        lm = np.zeros(im.shape[:2], bool) if name == "dead" else leaves(im)
        k = min(1, SIDE.get(name, 1024) / max(im.shape[:2])); size = (round(im.shape[1] * k), round(im.shape[0] * k))
        shrink = lambda a: Image.fromarray(a).convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")
        full = shrink(im); full.save(out / f"{name}.webp", quality=88, method=6)
        layer = im.copy(); layer[..., 3] = np.where(lm, layer[..., 3], 0); box = None
        if lm.any():
            la = shrink(layer); box = la.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox(); la.crop(box).save(out / f"{name}_leaf.webp", quality=86, method=6)
        a = np.asarray(full)[..., 3] > 128; foot = a[int(a.shape[0] * 0.94):].any(0); fx = np.nonzero(foot)[0]; cx = (fx.min() + fx.max()) / 2
        meta[name] = {"w": size[0], "h": size[1], "foot": round(float(cx / size[0]), 3), "base": round(float((fx.max() - fx.min()) / size[0]), 3), "leaf": list(box) if box else None}
        print(name, size, "leaf share %.2f" % (lm.sum() / max(1, (im[..., 3] > 128).sum())), meta[name])
    (out / "trees.json").write_text(json.dumps(meta))

main()
