#!/usr/bin/env python3
"""Cut the two path-mouth cliff pieces out of the owner's definitive reference (tools/art/ref/pathmouth_reference.png, 1695x928, supplied 20 Dec 2026)
and write ONE sprite, game-art/world/sprites/pathmouth.png (left rock bank + earth wall + beach sand + right plateau/outcrop; the painted WATER is dropped, the game's water shader draws the water), + print the spec for src/art/pathcliff.js.

THE OWNER'S RULE: the cliff art is the reference's own pixels - never redrawn, never re-outlined.  This script only (1) selects the cliff with a polygon refined by GrabCut along the
water side, so the reference's own dark outline stays and the painted water/foam beside it is dropped, (2) fades the artificial cut edges (image border, grass cut) into the ground, (3) adapts the palette to the map (owner 20 Dec: "textures from my references must be adjusted to match the surrounding map"):
a mild desaturation + warm-cast removal measured against the engine's lit ground (reference soil lit (163,112,64) -> map soil (150,115,76)); shapes, outlines and texture detail are untouched, (4) downsamples once.
usage: python3 tools/art/cut_pathmouth.py [--out DIR]"""
import cv2, numpy as np, json, sys, os
REF = os.path.join(os.path.dirname(__file__), "ref", "pathmouth_reference.png")
OUT = "android/app/src/main/assets/game/game-art/world/sprites"
if "--out" in sys.argv: OUT = sys.argv[sys.argv.index("--out") + 1]
OUT_SCALE = 3.0      # output px per world px
REF_SCALE = 5.7      # reference px per world px: the opening between the two banks is the mouth (2 tiles = 128 world px) -> 734 reference px
ANCHOR = (1293, 692)  # the plateau's path-facing tip (where its rim meets the earth wall's top) - the same anchor the engine uses (edgeX, water line)

img = cv2.imread(REF)
H, W = img.shape[:2]
# polygon = [(x, y, hard)] ; hard=1 -> the edge runs along the painted water/sand coast (refined by GrabCut, keeps the reference's outline), 0 -> artificial cut (image border / through grass): feathered
POLY = {
 "R": [(1695,510,1),(1614,534,1),(1550,546,1),(1512,567,1),(1494,592,1),(1450,596,1),(1414,607,1),(1391,632,1),(1350,653,1),(1306,671,1),(1293,692,1),(1269,714,1),(1262,750,1),(1252,794,1),(1236,830,1),(1252,852,1),(1262,888,1),(1288,900,1),(1305,928,0),(1695,928,0)],
 "L": [(0,92,0),(22,94,1),(62,138,1),(76,158,1),(74,185,1),(100,232,1),(118,262,1),(119,350,1),(126,382,1),(141,410,1),(166,421,1),(206,446,1),(216,470,1),(241,506,1),(276,526,1),(306,551,1),(331,586,1),(366,596,1),(401,606,1),(431,631,1),(451,656,1),(476,691,1),(501,721,1),(528,751,1),(527,768,1),(490,796,1),(455,806,0),(445,830,0),(440,880,0),(400,928,0),(0,928,0)],
}
BEACH = [(380,880),(380,806),(455,796),(490,796),(528,790),(560,776),(700,780),(850,770),(1000,765),(1100,755),(1200,735),(1262,728),(1262,888),(1288,900),(1305,928),(400,928)]   # the sand between the banks: its top edge sits ~30 px below the painted waterline and fades (the game's own swash/sand is the coast)
SAT = 0.90; GAIN_BGR = (1.15, 1.02, 0.96)   # blue +15 %, green +2 %, red -4 % (BGR order) after a 10 % desaturation
FADE = {"left": 36, "bottom": 64, "right": 64}   # final dissolve at the picture border (px of reference), AFTER the burial below
BURY_R = 0            # the right outcrop is NOT buried any more (owner's image 5: whole stones + soft dissolve); the left stack keeps its grass burial
BURY = 64            # px of reference: the stones/earth are "sunk" into the ground over this band at every cut border (owner 20 Dec: rocks must blend using their OWN texture, not look cut out)   # px of reference: fade where the piece is cut by the image border (the artwork continues beyond the picture)
FEATHER = 7          # px sigma for the artificial cuts through grass

def build(name):
    pts = POLY[name]; P = np.zeros((H, W), np.uint8)
    cv2.fillPoly(P, [np.array([(x, y) for x, y, _ in pts], np.int32)], 255)
    hard = np.zeros((H, W), np.uint8)
    for i, (x, y, h) in enumerate(pts):
        x2, y2, _ = pts[(i + 1) % len(pts)]
        if h and pts[(i + 1) % len(pts)][2] or (h and i + 1 < len(pts)): cv2.line(hard, (x, y), (x2, y2), 255, 1)
    band = cv2.dilate(hard, np.ones((25, 25), np.uint8))
    # GrabCut: inside (eroded) = foreground, outside (dilated) = background, the band around the water-side edges decides
    m = np.full((H, W), cv2.GC_BGD, np.uint8)
    m[cv2.dilate(P, np.ones((21, 21), np.uint8)) > 0] = cv2.GC_PR_BGD
    m[P > 0] = cv2.GC_PR_FGD
    m[cv2.erode(P, np.ones((17, 17), np.uint8)) > 0] = cv2.GC_FGD
    m[(band == 0) & (P > 0)] = cv2.GC_FGD; m[(band == 0) & (P == 0)] = cv2.GC_BGD
    bg = np.zeros((1, 65), np.float64); fg = np.zeros((1, 65), np.float64)
    cv2.grabCut(img, m, None, bg, fg, 6, cv2.GC_INIT_WITH_MASK)
    G = np.where((m == cv2.GC_FGD) | (m == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    G = cv2.morphologyEx(G, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); G = cv2.morphologyEx(G, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    # keep only the biggest component (no islands of foam)
    n, lab, st, _ = cv2.connectedComponentsWithStats(G); 
    if n > 2: G = (lab == (1 + np.argmax(st[1:, cv2.CC_STAT_AREA]))).astype(np.uint8) * 255
    G = cv2.GaussianBlur(G, (0, 0), 0.9)                       # crisp, antialiased coast: the reference's outline stays
    S = cv2.GaussianBlur(P, (0, 0), FEATHER)                   # soft cut edges
    A = np.where(band > 0, G, np.minimum(G, S)).astype(np.float32) / 255.0
    A = np.minimum(A, S.astype(np.float32) / 255.0 * 0 + 1)
    return A

def beach():
    P = np.zeros((H, W), np.uint8); cv2.fillPoly(P, [np.array(BEACH, np.int32)], 255)
    return cv2.GaussianBlur(P, (0, 0), 14).astype(np.float32) / 255.0

A = np.maximum.reduce([build("R"), build("L"), beach()])
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

# --- burial: where the artwork is cut by the picture's border (left / right / bottom) the stones are NOT faded out as a ghost - their base is covered by the picture's OWN soil/grass texture (ragged,
# noise-edged, like stones sunk into the ground), then the covered strip dissolves into the map's ground.  Colours come only from the reference.
def tex_patch(x0, y0, x1, y1): return img[y0:y1, x0:x1].astype(np.float32)
SOIL = tex_patch(1420, 690, 1640, 745)       # plateau soil
GRASS = tex_patch(330, 760, 440, 850)        # grass beside the rock stack
SAND = tex_patch(760, 800, 1100, 900)        # beach sand
def tile(patch, shape, ox=0, oy=0):
    ph, pw = patch.shape[:2]; big = np.concatenate([patch, patch[:, ::-1]], 1); big = np.concatenate([big, big[::-1]], 0)
    ys = (np.arange(shape[0]) + oy) % (2 * ph); xs = (np.arange(shape[1]) + ox) % (2 * pw); return big[np.ix_(ys, xs)]
rng = np.random.default_rng(7)
def vnoise(cell, amp=1.0):
    g = rng.random((H // cell + 2, W // cell + 2)).astype(np.float32); return cv2.resize(g, (W + cell * 2, H + cell * 2), interpolation=cv2.INTER_CUBIC)[:H, :W]
N = 0.6 * vnoise(14) + 0.4 * vnoise(5)
dR = (W - 1 - xx); dB = (H - 1 - yy); dL = xx
rgbf = img.astype(np.float32).copy()
for who, d, soil in ((("R", np.minimum(dR, dB), "soil"),) if BURY_R else ()) + (("L", np.minimum(dL, dB), "grass"),):
    inside = {"R": xx > 1200, "L": xx < 460}[who]
    c = np.clip(1.0 - d / BURY, 0, 1) ** 1.2 + (N - 0.5) * 0.7 * np.clip(1.0 - d / (BURY * 1.3), 0, 1)
    cover = (c > 0.42) & inside & (A > 0.3)
    base = {"soil": tile(SOIL, (H, W), 3, 5), "grass": tile(GRASS, (H, W), 7, 2)}[soil]
    # the ground that covers the base is a little darker right at the stones (contact shadow) and lighter toward the border
    shade = (0.78 + 0.28 * np.clip(d / (BURY * 0.7), 0, 1))[..., None]
    rgbf = np.where(cover[..., None], np.clip(base * shade, 0, 255), rgbf)
    A = np.where(cover, np.maximum(A, 1.0), A)
img_b = np.clip(rgbf, 0, 255).astype(np.uint8)
# soft contact shadow on the stones just above the buried strip
for who, d in ((("R", np.minimum(dR, dB)),) if BURY_R else ()) + (("L", np.minimum(dL, dB)),):
    ring = (d > BURY * 0.55) & (d < BURY * 1.5); k = (1 - np.abs(d - BURY * 0.9) / (BURY * 0.6)).clip(0, 1) * 0.16
    sel = ({"R": xx > 1200, "L": xx < 460}[who]) & (A > 0.5) & ring
    img_b = np.where(sel[..., None], (img_b.astype(np.float32) * (1 - k[..., None])).astype(np.uint8), img_b)
img = img_b

# --- stones SUNK into the ground (owner 20 Dec, twice: "use its own texture to add stone buried to the ground, it looks cut out"): along a ragged line the ground texture (soil on the plateau, grass at the rock bank)
# climbs OVER the stones' lower part; the line has a dark contact edge, scree blobs spill onto the stones, and the stones' own chips lie on the soil.  All pixels come from the reference.
def sunk(who, x_lo, x_hi, y0, amp, tex, seed):
    global img, A
    r2 = np.random.default_rng(seed); Hh, Ww = img.shape[:2]
    cs = 22; g = r2.random((Ww // cs + 3,)).astype(np.float32); line = y0 + (np.interp(np.arange(Ww), np.arange(0, (Ww // cs + 3) * cs, cs)[:len(g)], g) * 2 - 1) * amp
    fine = (r2.random(Ww).astype(np.float32) - 0.5); line = line + cv2.GaussianBlur(fine.reshape(1, -1), (0, 0), 3).ravel() * 14
    base = tile(tex, (Hh, Ww), 11, 4).astype(np.float32); out = img.astype(np.float32).copy()
    X = np.arange(Ww)[None, :].repeat(Hh, 0); Y = np.arange(Hh)[:, None].repeat(Ww, 1)
    cover = (Y > line[None, :]) & (X >= x_lo) & (X <= x_hi) & (A > 0.3)
    # scree blobs spilling up over the stones
    for _ in range(6):
        cx = r2.integers(x_lo + 10, x_hi - 10); cy = int(line[min(cx, Ww - 1)]) - r2.integers(0, 10); rad = r2.integers(6, 11)
        blob = ((X - cx) ** 2 / 1.0 + ((Y - cy) ** 2) * 1.5) < rad * rad; cover |= blob & (A > 0.3) & (X >= x_lo) & (X <= x_hi)
    # dark contact edge just above the cover (ambient occlusion)
    cov_f = cv2.GaussianBlur(cover.astype(np.float32), (0, 0), 1.2); edge = np.clip(cv2.dilate(cover.astype(np.uint8), np.ones((15, 15), np.uint8)) - cover.astype(np.uint8), 0, 1).astype(np.float32)
    edge = cv2.GaussianBlur(edge, (0, 0), 3.0) * (A > 0.3) * ((X >= x_lo) & (X <= x_hi))
    out = out * (1 - 0.34 * edge[..., None])
    sh = (0.86 + 0.14 * np.clip((Y - line[None, :]) / 40.0, 0, 1))[..., None]     # the buried ground is a touch darker where it meets the stones
    out = np.where(cover[..., None], np.clip(base * sh, 0, 255), out)
    img = np.clip(out, 0, 255).astype(np.uint8); A = np.where(cover, np.maximum(A, 1.0), A)
if BURY_R: sunk("R", 1255, 1695, 886, 18, SOIL, 11)
sunk("L", 0, 470, 890, 18, GRASS, 12)
ragged = (N - 0.5) * 18.0     # px of reference: the dissolve line is ragged, never a straight cut
A *= np.clip((xx + ragged) / FADE["left"], 0, 1) * np.clip((W - 1 - xx + ragged) / FADE["right"], 0, 1) * np.clip((H - 1 - yy + ragged) / FADE["bottom"], 0, 1)
ys, xs = np.where(A > 0.02); x0, x1, y0, y1 = max(0, xs.min() - 2), min(W, xs.max() + 3), max(0, ys.min() - 2), min(H, ys.max() + 3)
rgb = img[y0:y1, x0:x1].astype(np.float32); a = A[y0:y1, x0:x1]
lum = rgb.mean(2, keepdims=True); rgb = lum + SAT * (rgb - lum); rgb = rgb * np.array(GAIN_BGR, np.float32); rgb = np.clip(rgb, 0, 255).astype(np.uint8)   # palette adaptation
# colour bleed under alpha 0 (no dark/magenta fringe when scaled): nearest solid pixel's colour
solid = (a > 0.5).astype(np.uint8); dist, lab = cv2.distanceTransformWithLabels((1 - solid).astype(np.uint8), cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL)
ys_s, xs_s = np.where(solid > 0); idx = np.zeros(lab.max() + 1, np.int64); sl = lab[solid > 0]; idx[sl] = np.arange(len(sl)); fill = rgb[ys_s[idx[lab]], xs_s[idx[lab]]]
rgb = np.where((a > 0.5)[..., None], rgb, fill)
k = OUT_SCALE / REF_SCALE; w, h = int(round((x1 - x0) * k)), int(round((y1 - y0) * k))
pre = np.dstack([rgb, a * 255]).astype(np.float32); pre[..., :3] *= pre[..., 3:4] / 255.0
pre = cv2.resize(pre, (w, h), interpolation=cv2.INTER_AREA)
al = pre[..., 3:4]; col = np.where(al > 0.5, pre[..., :3] * 255.0 / np.maximum(al, 1e-3), 0)
out = np.dstack([np.clip(col, 0, 255), al]).astype(np.uint8)
# --- the earth wedge at the bank's lower-right tip is WATER (owner 20 Dec 19:18, red hatch on his render: "delete the red mark area, it's water; the yellow line is the new shoreline"): the brown earth/outline of the
# diagonal wall right of the fern is erased (sprite px, fern pixels kept), the coast then follows the fern's own edge and the yellow line (water side = PATH_CLIFF.ref.cove in src/art/pathcliff.js).
WEDGE = np.array([(226, 272), (300, 272), (300, 372), (262, 398), (222, 398), (212, 354), (212, 332), (219, 304)], np.int32)
wm = np.zeros(out.shape[:2], np.uint8); cv2.fillPoly(wm, [WEDGE], 255)
b_, g_, r_ = [out[..., i].astype(int) for i in range(3)]
fern = (g_ > r_ + 6) & (g_ > b_ + 12)                                    # the bright foliage stays
dark = (b_ + g_ + r_) < 3 * 108                                           # the earth wall and its outline are very dark (~(80,60,48)); the beach sand / moss (>=(142,115,88)) and the green fern stay
kill = (wm > 0) & ~fern & dark; kill = cv2.morphologyEx(kill.astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8)) > 0
soft = cv2.GaussianBlur(kill.astype(np.float32), (0, 0), 0.8)
out[..., 3] = np.clip(out[..., 3].astype(np.float32) * (1 - soft), 0, 255).astype(np.uint8)
nb, lb, stt, cen = cv2.connectedComponentsWithStats((out[..., 3] > 10).astype(np.uint8))     # specks of the old outline that the erase isolated
for i in range(1, nb):
    cx_, cy_ = cen[i]
    if stt[i, cv2.CC_STAT_AREA] < 400 and 205 < cx_ < 310 and 268 < cy_ < 402: out[..., 3][lb == i] = 0
os.makedirs(OUT, exist_ok=True); cv2.imwrite(os.path.join(OUT, "pathmouth.png"), out)
print(json.dumps({"s": OUT_SCALE, "ref_scale": REF_SCALE, "anchor_ref": ANCHOR, "w": w, "h": h, "ax": round((ANCHOR[0] - x0) * k, 1), "ay": round((ANCHOR[1] - y0) * k, 1), "box_ref": [int(x0), int(y0), int(x1), int(y1)],
  "stone_boxes_ref": {"R": [1300, 750, 1660, 928], "L": [0, 100, 340, 928]}}))
