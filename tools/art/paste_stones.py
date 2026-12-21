#!/usr/bin/env python3
"""Stage 2 of the path-mouth sprite (run AFTER tools/art/cut_pathmouth.py): the right outcrop's stones are taken from the OWNER'S IMAGE 5.

WHY: the reference picture (tools/art/ref/pathmouth_reference.png) ends in the middle of the right outcrop's stone columns, so every version cut straight from it shows stones that stop at a faded/buried line ("cut out").
On 20 Dec 2026 19:18 the owner supplied the stones whole - his image 5, a crop of the game view with the outcrop's stone bodies completed and settled into the soil (tools/art/ref/stones_owner_img5.png; his images 3+4 mark the area
to use: the red box = the stones + the earth wall + the soil around them) - and said to cut that area fully and install it.  This script does exactly that, nothing is redrawn:
  1. image 5 is registered to the sprite (similarity+shear fit by ECC against the reference-derived sprite: M5 below, cc 0.92),
  2. the game's ambient lighting that is baked into the screenshot is removed (one 3x4 colour transform fitted on the stone/wall/soil pixels the two pictures share), so the engine lights the piece once, like every other pixel,
  3. the piece (polygon PIECE, image-5 px) is laid over the sprite with a feathered edge; the sprite canvas grows downward so the completed stone bodies fit; the soil that image 5 shows around the stones is part of the piece,
     so the stones are 'connected to the ground' exactly as in his picture,
  4. the screenshot is soft (it is the game view at ~1.5 px per world px): the reference's own fine detail is added back where the reference covers the stones (high-pass transfer), nothing else is added.
usage: python3 tools/art/paste_stones.py [--sprite PATH]   (default: the game's pathmouth.png, edited in place)"""
import cv2, numpy as np, os, sys, json
HERE = os.path.dirname(__file__)
SPR = "android/app/src/main/assets/game/game-art/world/sprites/pathmouth.png"
if "--sprite" in sys.argv: SPR = sys.argv[sys.argv.index("--sprite") + 1]
IMG5 = os.path.join(HERE, "ref", "stones_owner_img5.png")
M5 = np.array([[0.659455, -0.007763, 611.098], [-0.003834, 0.670224, 203.108]], np.float32)   # image-5 px -> sprite px (ECC fit)
PIECE = [(66, 250), (66, 196), (104, 172), (126, 156), (150, 154), (188, 154), (203, 134), (218, 108), (240, 84), (270, 76), (300, 74), (360, 80), (382, 92), (402, 108), (430, 130), (462, 146), (484, 158), (486, 230), (486, 330), (476, 392), (432, 410), (390, 410), (250, 414), (140, 410), (96, 390), (84, 350), (76, 300)]
# image-5 px.  21 Dec 08:20 the owner marked the soil BEHIND the stones (between them and the shore lip, and the mound's slope down to the path) in red and sent image 5 again: "replace the filling with this".  So the piece now
# reaches up to ~9 px under the lip (the lip itself - the dark water-side outline - is drawn by the engine from the sprite's alpha, so it is never part of the piece), over the flat stone on the mound, and right to the picture's edge.
FEATHER = 11.0      # sprite px (sigma) of the piece's edge: it dissolves into the sprite / the map's ground
HF_W = 0.8          # strength of the reference's fine detail put back on the soft screenshot
NEW_H, NEW_W = 520, 944   # the canvas grows downward and to the right: the completed stone bodies end below the reference picture's border and the piece's soft edge needs room (a clipped edge shows as a straight line)

sp = cv2.imread(SPR, cv2.IMREAD_UNCHANGED)
assert sp is not None and sp.shape[2] == 4, "run cut_pathmouth.py first"
h, w = sp.shape[:2]
if h < NEW_H or w < NEW_W:
    H2, W2 = max(h, NEW_H), max(w, NEW_W); big = np.zeros((H2, W2, 4), np.uint8); big[:h, :w] = sp; big[h:, :, :3] = big[h - 1:h, :, :3]; big[:, w:, :3] = big[:, w - 1:w, :3]; sp = big; h, w = H2, W2
old = sp[..., :3].astype(np.float32); A0 = sp[..., 3].astype(np.float32) / 255.0
i5 = cv2.imread(IMG5).astype(np.float32)
i5 = cv2.GaussianBlur(i5, (0, 0), 0.5)
raw = cv2.warpAffine(i5, M5, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
# the game's ambient light + haze are baked into the screenshot: undo them with ONE 3x4 colour transform fitted on the pixels the screenshot and the reference-derived sprite share (stones, earth wall, soil),
# so the engine lights the piece once like every other pixel (a per-channel gain turned the dark earth wall violet; the full matrix keeps its brown)
Pm = np.zeros((h, w), np.uint8); cv2.fillPoly(Pm, [np.round(np.array([M5 @ np.array([x, y, 1.0]) for x, y in PIECE], np.float32)).astype(np.int32)], 255)
fit = (cv2.erode((A0 > 0.99).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0) & (Pm > 0)
bo, br = cv2.GaussianBlur(old, (0, 0), 1.5)[fit], cv2.GaussianBlur(raw, (0, 0), 1.5)[fit]
X = np.hstack([br, np.ones((len(br), 1), np.float32)]); T, *_ = np.linalg.lstsq(X, bo, rcond=None)           # 4x3
new = np.clip(np.hstack([raw.reshape(-1, 3), np.ones((h * w, 1), np.float32)]) @ T, 0, 255).reshape(h, w, 3)
print("colour fit px", int(fit.sum()), "rms", float(np.sqrt(((X @ T - bo) ** 2).mean())))
# the piece's coverage
P = np.array([M5 @ np.array([x, y, 1.0]) for x, y in PIECE], np.float32)
m = np.zeros((h, w), np.uint8); cv2.fillPoly(m, [np.round(P * 16).astype(np.int32)], 255, lineType=cv2.LINE_AA, shift=4)
core = cv2.erode(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(FEATHER * 2.5) | 1,) * 2))
cov = np.clip(cv2.GaussianBlur(core.astype(np.float32), (0, 0), FEATHER) / 255.0 * 1.25, 0, 1) * (m > 0)
yy = np.arange(h, dtype=np.float32)[:, None] * np.ones((1, w), np.float32)
solid_soft = cv2.GaussianBlur(cv2.erode((A0 > 0.97).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32), (0, 0), 1.2)
wl = np.clip((yy - 360.0) / 40.0, 0, 1)                      # above sprite y 360 (the reference's own soil) the piece may not grow the land; below it the completed stone bodies need the room
cov = cov * (solid_soft * (1 - wl) + wl)
# reference detail back on the soft screenshot: only where the (reference-derived) sprite is solid
solid = cv2.erode((A0 > 0.97).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32)
hf = old - cv2.GaussianBlur(old, (0, 0), 1.6)
hfw = (cv2.GaussianBlur(solid, (0, 0), 1.5) * HF_W)[..., None]
new = np.clip(new + hf * hfw, 0, 255)
# "over": the piece (opaque ground + stones) with coverage cov over the old sprite
a_out = cov + A0 * (1 - cov)
col = (new * cov[..., None] + old * (A0 * (1 - cov))[..., None]) / np.maximum(a_out, 1e-4)[..., None]
col = np.where(a_out[..., None] > 0.02, col, old)
out = np.dstack([np.clip(col, 0, 255), np.clip(a_out * 255, 0, 255)]).astype(np.uint8)
cv2.imwrite(SPR, out)
print(json.dumps({"w": w, "h": h, "piece_sprite_px": [[round(float(x), 1), round(float(y), 1)] for x, y in P][:4]}))
