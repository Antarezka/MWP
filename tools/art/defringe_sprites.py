#!/usr/bin/env python3
"""Remove the light cream/white fringe from prop sprites (background-removal leftovers: a 1-2 px pale ring around rocks, bushes ...).
The ring is re-coloured from the nearest interior pixel (slightly darker, like a shaded edge) - alpha and silhouette are untouched, so nothing is redrawn.
usage: python3 tools/art/defringe_sprites.py [--dry] FILE...     (prints which files changed and how many ring px were fixed)"""
import sys, numpy as np, cv2
from scipy import ndimage as ndi
dry = "--dry" in sys.argv
LOOSE = "--loose" in sys.argv   # second pass: paler/fainter leftovers (lum +10, sat < 95)
LUM = np.array([0.299, 0.587, 0.114])
def defringe(path):
    im = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if im is None or im.ndim < 3 or im.shape[2] != 4: return 0
    bgr = im[..., :3].astype(np.float32); a = im[..., 3]
    rgb = bgr[..., ::-1]; solid = a >= 128
    if solid.sum() < 200: return 0
    d_in = ndi.distance_transform_edt(solid)
    ring = (a > 0) & ((d_in <= 2.2) | (a < 255))
    core = solid & (d_in >= 3.5)
    if core.sum() < 50: return 0
    idx = ndi.distance_transform_edt(~core, return_distances=False, return_indices=True)
    nearest = rgb[idx[0], idx[1]]
    lum = rgb @ LUM; llum = nearest @ LUM; sat = rgb.max(2) - rgb.min(2)
    fringe = ring & (lum > llum + (10 if LOOSE else 22)) & (sat < (95 if LOOSE else 70))          # pale and unsaturated and lighter than what lies inside = background-removal fringe
    n = int(fringe.sum())
    if n < 12: return 0
    new = np.where(fringe[..., None], nearest * 0.80, rgb)
    out = np.dstack([new[..., ::-1], a]).clip(0, 255).astype(np.uint8)
    if not dry: cv2.imwrite(path, out)
    return n
total = 0
for f in [x for x in sys.argv[1:] if not x.startswith("--")]:
    n = defringe(f)
    if n: print(f"{f}: {n} fringe px fixed"); total += 1
print(f"{total} sprite(s) changed" + (" (dry run)" if dry else ""))
