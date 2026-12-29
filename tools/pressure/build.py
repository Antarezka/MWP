#!/usr/bin/env python3
"""Pressure aura from the owner's GIF (29 Dec 2026): every frame's effect layer plus the camera shake measured on the training dummy.
usage: python3 -I build.py <pressure.gif> <out_dir>
The flat purple is removed by colour-to-alpha (on the same purple the layer gives back the GIF's pixels), the dummy is painted out,
and the per-frame offset of the dummy against frame 0 is the shake the engine replays."""
import json, sys
from pathlib import Path
import numpy as np
import cv2
from PIL import Image

src, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
im = Image.open(src); F = []
for i in range(im.n_frames):
    im.seek(i); F.append(np.asarray(im.convert("RGB")).copy())
H, W = F[0].shape[:2]; bg = np.median(F[0].reshape(-1, 3), 0).astype(np.float32)
# the dummy = what differs from the flat purple in frame 0
m0 = (np.abs(F[0].astype(np.float32) - bg).max(-1) > 24).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(m0); k = 1 + int(np.argmax(st[1:, 4])); m0 = (lab == k).astype(np.uint8)
x, y, w, h = st[k, :4]; pad = 2; x0, y0, x1, y1 = x - pad, y - pad, x + w + pad, y + h + pad
tpl, tm = F[0][y0:y1, x0:x1], cv2.dilate(m0, None)[y0:y1, x0:x1]
def brown(img): return img[..., 0].astype(int) - img[..., 2].astype(int)   # dummy is brown (R > B), every effect colour has B > R
R = 24; shake = []
for i, f in enumerate(F):
    area = brown(f)[y0 - R:y1 + R, x0 - R:x1 + R].astype(np.float32); t = brown(tpl).astype(np.float32)
    res = cv2.matchTemplate(area, t, cv2.TM_SQDIFF, mask=tm.astype(np.float32))
    _, _, (mx, my), _ = cv2.minMaxLoc(res)
    def sub(v, p):
        if p <= 0 or p >= len(v) - 1: return 0.0
        d = v[p - 1] - 2 * v[p] + v[p + 1]; return 0.0 if d == 0 else float(0.5 * (v[p - 1] - v[p + 1]) / d)
    dx, dy = mx - R + sub(res[my], mx), my - R + sub(res[:, mx], my)
    shake.append([round(dx, 1), round(dy, 1)])
# effect layers
start = next(i for i, f in enumerate(F) if np.abs(f.astype(np.float32) - bg).max(-1)[:y0 - 10].max() > 30)
frames = []
for i in range(start, len(F)):
    dx, dy = (int(round(v)) for v in shake[i]); hole = np.zeros((H, W), np.uint8)
    hole[max(0, y0 + dy):y1 + dy, max(0, x0 + dx):x1 + dx] = tm
    hole &= (brown(F[i]) > -40).astype(np.uint8) | (F[i].max(-1) < 45).astype(np.uint8)
    hole = cv2.dilate(hole, np.ones((3, 3), np.uint8))
    f = cv2.inpaint(F[i], hole * 255, 4, cv2.INPAINT_TELEA).astype(np.float32)
    # the effect is white light and near-black ink over the keying purple: key on brightness, so no purple (or GIF dither colour) is carried into the game
    Y = lambda v: v @ np.array([.3, .6, .1], np.float32)
    light, dark = np.array([244, 240, 252], np.float32), np.array([8, 3, 16], np.float32)
    d = Y(f) - Y(bg); a = np.where(d > 0, d / (Y(light) - Y(bg)), -d / (Y(bg) - Y(dark)))
    col = np.where((d > 0)[..., None], light, dark) * np.ones_like(f)
    a = np.clip((a - 0.05) / 0.95, 0, 1)
    frames.append(np.dstack([col, a * 255]).clip(0, 255).astype(np.uint8))
cols = 7; rows = -(-len(frames) // cols); sheet = np.zeros((rows * H, cols * W, 4), np.uint8)
for i, f in enumerate(frames): sheet[(i // cols) * H:(i // cols + 1) * H, (i % cols) * W:(i % cols + 1) * W] = f
Image.fromarray(sheet).save(out / "pressure.webp", quality=86, alpha_quality=92, method=6)
meta = {"w": W, "h": H, "cols": cols, "n": len(frames), "fps": 10, "shake": shake[start:], "dummy": {"x": round(float(x + w / 2), 1), "feet": int(y + h), "height": int(h)}}
(out / "pressure.json").write_text(json.dumps(meta))
print("start frame", start, "frames", len(frames), "bg", bg.astype(int).tolist(), "dummy", meta["dummy"]); print("shake", shake)
