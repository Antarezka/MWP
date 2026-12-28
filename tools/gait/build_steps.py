#!/usr/bin/env python3
"""Real walking / running steps for the hero's gait sheets (owner TASK 4: the old frames only lifted a foot).

Keeps the owner's art: upper body and skirt come from the sheets, the two feet come from the standing frame.
Only the legs are re-animated, on an 8-frame two-step cycle: contact -> stance (foot slides back under the body)
-> push off -> swing forward in an arc -> contact. The other foot is half a cycle behind.

Input : game-art/gait/hero_walk.webp + hero_run.webp + hero_gait.json as they are (source sheets are kept in tools/gait/src)
Output: the same three files, 1 standing column + 8 step columns.
Usage : python3 build_steps.py <game-art/gait> <source dir> [preview.png]
"""
import sys, json, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

N = 8
ROWS = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"]
VEC = {"S": (0, 1), "SE": (.71, .71), "E": (1, 0), "NE": (.71, -.71), "N": (0, -1), "NW": (-.71, -.71), "W": (-1, 0), "SW": (-.71, .71)}
FORE = 0.62   # how much shorter a step looks when it goes towards / away from the camera
# stride / lift in cell px (cell = 224, body = 201), duty = share of the cycle a foot is on the ground
GAIT = {"walk": dict(stride=46, lift=9, duty=0.56, bob=3.0, lean=0, hip=176),
        "run": dict(stride=64, lift=17, duty=0.40, bob=6.0, lean=3, hip=176)}


def skin_mask(a):
    R, G, B, A = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    return (A > 60) & (R > 150) & (G > 105) & (R - B > 24)


def feet_of(a, ymin):
    """x centres of the (one or two) feet found as skin below ymin"""
    m = skin_mask(a); m[:ymin] = False
    ys, xs = np.nonzero(m)
    if len(xs) < 8: return []
    c = np.array([xs.min(), xs.max()], float)
    for _ in range(8):
        lab = (np.abs(xs - c[0]) > np.abs(xs - c[1]))
        for k in (0, 1):
            if (lab == k).any(): c[k] = xs[lab == k].mean()
    groups = [(xs[lab == k], ys[lab == k]) for k in (0, 1) if (lab == k).sum() > 6]
    if len(groups) == 2 and abs(c[0] - c[1]) < 16: groups = [(xs, ys)]
    return [(float(x.mean()), int(x.min()), int(x.max()), int(y.min())) for x, y in groups]


def clean_skirt(a, lift):
    """the sheet frame without its legs: only cloth, robe and hair stay below the hips, and the skirt ends on one smooth hem line
    (raised by `lift` px so the stepping legs show).  Where a foot or raised leg covered the skirt, the pleats are continued."""
    out = a.copy(); A = a[..., 3]; R_, G_, B_ = a[..., 0], a[..., 1], a[..., 2]
    mx = a[..., :3].max(2); mn = a[..., :3].min(2); yy, xx = np.mgrid[0:224, 0:224]
    grey = (A > 100) & (mx - mn < 30) & (mx >= 45) & (mx < 165) & (R_ - B_ < 10)      # the hakama (a brown sandal sole is not)
    robe = robe_mask(a)
    hair = (A > 100) & (mn > 140) & (R_ - B_ < 20)
    lab, k = ndi.label(ndi.binary_opening(grey & (yy >= 150), structure=np.ones((3, 3))), structure=np.ones((3, 3)))
    if not k: return out
    sz = ndi.sum(np.ones_like(lab), lab, range(1, k + 1))
    skirt = np.isin(lab, 1 + np.nonzero(sz >= min(120, sz.max()))[0])
    lab_s, k_s = ndi.label(skin_mask(a) & (yy >= 150), structure=np.ones((3, 3))); near = ndi.binary_dilation(robe, iterations=4)
    hands = np.zeros_like(robe)
    for i in range(1, k_s + 1):                                                   # a hand hanging by the coat stays (a raised foot sits lower)
        c = lab_s == i
        if yy[c].max() < 195 and (c & near).any(): hands |= c
    hands = ndi.binary_dilation(hands, iterations=2) & (A > 100)
    solid = skirt | ndi.binary_opening(robe, structure=np.ones((3, 3))) | hair | hands
    out[(yy >= 170) & ~ndi.binary_dilation(solid, iterations=2)] = 0
    cols = np.nonzero(skirt[180:214].any(0))[0]
    if len(cols) < 8: return out
    L, R = int(cols.min()), int(cols.max()); xs = np.arange(L, R + 1)
    hem = np.array([np.nonzero(skirt[176:214, x])[0].max() + 176 if skirt[176:214, x].any() else np.nan for x in xs], float)
    ok = ~np.isnan(hem) & (hem > 188)
    hem = np.interp(xs, xs[ok], hem[ok]) if ok.sum() > 5 else np.full(len(xs), 201.0)
    hem = ndi.median_filter(hem, 11, mode="nearest")
    hem = np.clip(hem, np.percentile(hem, 50) - 9, np.percentile(hem, 75) + 2)
    line = np.zeros(224); line[L:R + 1] = hem - lift
    cloth = np.median(a[skirt][:, :3], 0)
    coat = ndi.binary_closing(ndi.binary_opening(robe, structure=np.ones((3, 3))), structure=np.ones((3, 3)), iterations=2)
    low = np.array([np.nonzero(coat[150:205, x])[0].max() + 150 if coat[150:205, x].any() else 0 for x in range(224)])
    for x in xs:
        have = np.nonzero((skirt | robe)[160:int(line[x]) + 1, x])[0]
        top = 160 + have.min() if len(have) else 184
        for y in range(top, int(line[x]) + 1):
            if (skirt[y, x] or robe[y, x] or hands[y, x] or y <= low[x] + 1) and out[y, x, 3] > 100: continue      # nothing is painted over the coat
            if out[y, x, 3] > 100 and (hair[y, x] or (mx[y, x] < 45 and y < line[x] - 4)): continue     # hair over the cloth, pleat lines
            src = out[y - 6, x]
            out[y, x] = src if src[3] > 100 and src[:3].max() - src[:3].min() < 30 and src[:3].max() < 165 else (cloth[0], cloth[1], cloth[2], 255)
    inside = (xx >= L) & (xx <= R)
    out[inside & (yy > line[None, :])] = 0
    out[~inside & (yy >= 176) & ~ndi.binary_dilation(ndi.binary_opening(robe, structure=np.ones((3, 3))) | hair, iterations=2)] = 0
    lab, k = ndi.label(out[..., 3] > 60, structure=np.ones((3, 3)))
    if k > 1:
        sz = ndi.sum(out[..., 3] > 60, lab, range(1, k + 1)); out[(lab != 1 + int(np.argmax(sz))) & (yy >= 150)] = 0
    for y in range(172, 214):                                    # no slit of background between the two halves of the hakama
        on = np.nonzero(out[y, L:R + 1, 3] > 100)[0] + L
        for a0, a1 in zip(on[:-1], on[1:]):
            if 1 < a1 - a0 <= 8 and y < line[a0 + 1]:
                out[y, a0 + 1:a1] = (cloth[0] * 0.7, cloth[1] * 0.7, cloth[2] * 0.7, 255)
    for x in xs:
        h = int(round(line[x]))
        if out[h - 1, x, 3] > 100: out[h:h + 2, x] = (24, 18, 28, 255)
    return out


def robe_mask(a):
    """the burgundy coat (blue above green, unlike the brown sandal sole)"""
    R, G, B, A = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    return (A > 100) & (R > 1.6 * G) & (R > 1.15 * B) & (B - G > 3) & (R > 45) & (R < 160)


def swap_skirt(pose, idle, yb=170):
    """front and back views: the running pose's raised foot covers the hakama, so take the skirt from the standing frame
    and keep only the robe and hair of the running pose on top"""
    R, G, B, A = pose[..., 0], pose[..., 1], pose[..., 2], pose[..., 3]; yy = np.mgrid[0:224, 0:224][0]
    hair = (A > 100) & (pose[..., :3].min(2) > 140) & (R - B < 20)
    lab = ndi.label(hair, structure=np.ones((3, 3)))[0]
    locks = np.isin(lab, [i for i in np.unique(lab[:yb]) if i])                  # hair that hangs down from above, no loose specks
    keep = ndi.binary_dilation(locks, iterations=1) & (A > 0)
    rm = ndi.binary_opening(robe_mask(pose), structure=np.ones((3, 3)))
    lab2 = ndi.label(rm)[0]; rm = np.isin(lab2, [i for i in np.unique(lab2[:165]) if i])      # the coat hangs from above; a brown sole does not
    low = np.full(224, yb)                                                       # never touch the coat above its own hem
    for x in range(224):
        ys = np.nonzero(rm[130:200, x])[0]
        if len(ys): low[x] = max(yb, 130 + ys.max() - 4)                          # a little up, to cover the pose's own hem line
    low = ndi.median_filter(low, 5)
    white = (idle[..., 3] > 100) & (idle[..., :3].min(2) > 140) & (idle[..., 0] - idle[..., 2] < 20)
    tips = ndi.binary_dilation(white, iterations=2)                              # the standing hair hangs lower: no stray tips
    out = pose.copy(); use = (yy >= low[None, :]) & ~keep; out[use] = idle[use]
    coat = robe_mask(pose) & (yy >= 160) & (yy < 176)
    if coat.any():
        fill = use & tips & (yy < 188) & (A > 100)
        out[fill] = (*np.median(pose[coat][:, :3], 0), 255)
    return out


# ---- the ribbon at the back of the head (owner 27 Dec: walking must wear the same ribbon as running) ----
SIDE_BITS = {"S": lambda x: x < 85 or x > 140, "SE": lambda x: x < 90, "SW": lambda x: x > 135,   # owner 28 Dec: the ribbon is at the back, the front never shows it
             "E": lambda x: x < 90, "NE": lambda x: x < 90, "N": lambda x: x < 80 or x > 145, "NW": lambda x: x > 135, "W": lambda x: x > 135}


def navy(a):
    return (a[..., 3] > 100) & (a[..., :3].max(2) < 105) & (a[..., 2] >= a[..., 0] - 6)


def drop_side_bits(a, row):
    """remove the little ribbon ends beside the hair (the back ribbon replaces them), then close the hair outline"""
    m = navy(a); m[120:] = False
    lab, k = ndi.label(ndi.binary_opening(m, structure=np.ones((5, 5))))
    gone = np.zeros_like(m)
    for i in range(1, k + 1):
        ys, xs = np.nonzero(lab == i)
        if SIDE_BITS[row](xs.mean()): gone |= lab == i
    if not gone.any(): return a
    near = ndi.binary_dilation(gone, iterations=4)
    gone = near & navy(a) & (np.mgrid[0:224, 0:224][0] < 125)
    white = (a[..., 3] > 100) & (a[..., :3].min(2) > 140)
    out = a.copy(); out[gone] = 0
    rest = (out[..., 3] > 60) & near & ~ndi.binary_dilation(white, iterations=3)      # crumbs of the ribbon's own outline
    out[rest] = 0
    edge = near & (out[..., 3] <= 60) & ndi.binary_dilation(white, iterations=2)
    out[edge] = (24, 18, 28, 255)
    wide = ndi.binary_dilation(gone, iterations=7)
    out[wide & (np.mgrid[0:224, 0:224][0] < 125) & (out[..., 3] > 0) & (out[..., :3].max(2) < 110) & (ndi.distance_transform_edt(~white) > 3.2)] = 0
    out[wide & (out[..., 3] < 110) & ~edge] = 0                                   # faint pixels left around the removed end
    lab, k = ndi.label(out[..., 3] > 0, structure=np.ones((3, 3)))
    for i in range(1, k + 1):
        c = lab == i
        if c.sum() < 40: out[c] = 0
    return out


def cut_ribbon(a, box):
    x0, x1, y0, y1 = box
    m = np.zeros((224, 224), bool); m[y0:y1, x0:x1] = True; m &= navy(a) | ((a[..., 3] > 100) & (a[..., :3].max(2) < 60))
    lab, k = ndi.label(ndi.binary_opening(m, structure=np.ones((3, 3))), structure=np.ones((3, 3)))
    core = lab == 1 + int(np.argmax(ndi.sum(m, lab, range(1, k + 1))))
    keep = ndi.binary_fill_holes(ndi.binary_dilation(core, iterations=1) & m)
    out = a.copy(); out[~keep] = 0
    ys, xs = np.nonzero(keep)
    return out[ys.min():ys.max() + 1, xs.min():xs.max() + 1], int(xs.min()), int(ys.min())


def head_anchor(a):
    A = a[..., 3] > 60; top = int(np.nonzero(A.any(1))[0].min()); xs = np.nonzero(A[top:top + 40].any(0))[0]
    return float(xs.min() + xs.max()) / 2, top


def add_ribbon(a, row, ribbons):
    """put the running art's ribbon on a frame that has none"""
    cx, top = head_anchor(a); out = a.copy()
    if row in ("NE", "NW", "N"):
        spr, x, y, rcx, rtop = ribbons["NE" if row == "N" else row]
        if row == "N": x = int(round(cx - spr.shape[1] / 2))
        else: x = int(round(x + cx - rcx))
        y = y + top - rtop
        if navy(a)[y:y + spr.shape[0], x:x + spr.shape[1]].sum() > 0.45 * (spr[..., 3] > 100).sum(): return a   # already tied
        over(out, spr, x, y)
    elif row in ("E", "W"):                                      # side view: the ribbon sticks out from behind the hair
        spr, _, y, _, rtop = ribbons[row]; y = y + top - rtop
        white = (a[..., 3] > 100) & (a[..., :3].min(2) > 140)
        xs = np.nonzero(white[y:y + spr.shape[0]].any(0))[0]
        x = int(xs.min()) - int(spr.shape[1] * 0.62) if row == "E" else int(xs.max()) + 1 - int(spr.shape[1] * 0.38)
        under = np.zeros_like(a); over(under, spr, x, y); over(under, a, 0, 0); out = under
    return out


def wear_ribbons(sheets, old):
    cell = lambda n, r, c: sheets[n][r * 224:(r + 1) * 224, c * 224:(c + 1) * 224]
    ribbons = {}
    for row, box in (("NE", (50, 120, 52, 108)), ("NW", (104, 170, 52, 108)), ("E", (40, 88, 46, 86)), ("W", (136, 184, 46, 86))):
        a = cell("run", ROWS.index(row), 1); spr, x, y = cut_ribbon(a, box); cx, top = head_anchor(a)
        ribbons[row] = (spr, x, y, cx, top)
    for row in SIDE_BITS:
        r = ROWS.index(row); c = cell("walk", r, 0)
        c[:] = add_ribbon(drop_side_bits(c.copy(), row), row, ribbons)          # standing + every walking frame
        for k in range(1, old + 1):
            if row not in ("E", "W"):                                            # the side views of the run art already wear it
                c = cell("run", r, k)
                c[:] = add_ribbon(c.copy() if row in ("NE", "NW") else drop_side_bits(c.copy(), row), row, ribbons)


def foot_sprites(idle):
    """the two feet of the standing frame: [(rgba crop, anchor x, anchor y)] anchored at bottom centre"""
    res = []
    yy, xx = np.mgrid[0:224, 0:224]
    for cx, x0, x1, y0 in feet_of(idle, 196):
        m = (idle[..., 3] > 60) & (xx >= x0 - 7) & (xx <= x1 + 7) & (yy >= y0 - 1)
        m &= ~((yy < y0 + 3) & ((xx < x0 - 1) | (xx > x1 + 1)))   # no leftover pieces of the old hem line beside the ankle
        lab, k = ndi.label(m, structure=np.ones((3, 3)))
        if k > 1:
            sz = ndi.sum(m, lab, range(1, k + 1)); m = lab == 1 + int(np.argmax(sz))
        ys, xs = np.nonzero(m)
        c = idle[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy(); c[~m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]] = 0
        res.append((c, (xs.max() - xs.min()) / 2, float(ys.max() - ys.min()), (xs.min() + xs.max()) / 2, float(ys.max())))
    if len(res) == 1: res = res * 2
    return res


def leg_phase(p, g):
    """-> (position along the step -0.5 back .. +0.5 front, lift 0..1)"""
    D = g["duty"]
    if p < D: return 0.5 - p / D, 0.0
    u = (p - D) / (1 - D)
    return -0.5 + u * u * (3 - 2 * u), float(np.sin(np.pi * u) ** 0.8)


def over(dst, src, x, y):
    """alpha-composite src (float rgba) onto dst at (x, y)"""
    h, w = src.shape[:2]; X0, Y0 = max(0, x), max(0, y); X1, Y1 = min(224, x + w), min(224, y + h)
    if X1 <= X0 or Y1 <= Y0: return
    s = src[Y0 - y:Y1 - y, X0 - x:X1 - x]; d = dst[Y0:Y1, X0:X1]
    sa = s[..., 3:] / 255; da = d[..., 3:] / 255; oa = sa + da * (1 - sa)
    d[..., :3] = (s[..., :3] * sa + d[..., :3] * da * (1 - sa)) / np.maximum(oa, 1e-6); d[..., 3:] = oa * 255


def leg_stub(dst, x0, y0, x1, y1, cloth):
    """the leg inside the hakama, narrowing to the ankle: visible only between the hem and a foot that stepped out"""
    k = 4; im = Image.new("RGBA", (224 * k, 224 * k), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    dx, dy = x1 - x0, y1 - y0; L = max(1.0, (dx * dx + dy * dy) ** .5); nx, ny = -dy / L, dx / L
    for grow, col in ((1.8, (24, 18, 28, 255)), (0, cloth)):
        a, b = 11 + grow, 6 + grow
        d.polygon([((x0 + nx * a) * k, (y0 + ny * a) * k), ((x1 + nx * b) * k, (y1 + ny * b) * k), ((x1 - nx * b) * k, (y1 - ny * b) * k), ((x0 - nx * a) * k, (y0 - ny * a) * k)], fill=col)
    d.line([(x0 * k, y0 * k), (x1 * k, (y1 - 2) * k)], fill=tuple(int(v * 0.72) for v in cloth[:3]) + (255,), width=2 * k)   # one pleat
    over(dst, np.array(im.resize((224, 224), Image.LANCZOS), np.float32), 0, 0)


def warp(base, hip, bob, hem_dx, hem_dy, lean, upper_only_x=0.0):
    """body layer: above the hip it bobs (and leans when running); the skirt between hip and hem follows the feet"""
    yy, xx = np.mgrid[0:224, 0:224].astype(np.float32)
    cols = np.where((base[hip:, :, 3] > 100).any(0))[0]
    L, R = (float(cols.min()), float(cols.max())) if len(cols) else (60.0, 164.0)
    hem = 204.0
    out = np.zeros_like(base)
    sy = yy - bob
    for _ in range(3):   # invert y -> y + bob * (1 - t) + dy(x) * t
        t = np.clip((sy - hip) / (hem - hip), 0, 1)
        side = 1 / (1 + np.exp(-(xx - (L + R) / 2) / 7))
        dy = hem_dy[0] * (1 - side) + hem_dy[1] * side
        sy = yy - bob * (1 - t) - dy * t
    t = np.clip((sy - hip) / (hem - hip), 0, 1)
    dL, dR = hem_dx; W = max(1.0, R - L)
    sx = (xx - t * (dL - (dR - dL) * L / W)) / (1 + t * (dR - dL) / W)
    sx = sx - lean * np.clip((hip - sy) / (hip - 30), 0, 1)
    xi = np.clip(np.rint(sx), 0, 223).astype(int); yi = np.clip(np.rint(sy), 0, 223).astype(int)
    ok = (sx >= -0.5) & (sx <= 223.5) & (sy >= -0.5) & (sy <= 223.5)
    out[ok] = base[yi[ok], xi[ok]]
    return out


def step_frame(body, feet, row, f, g):
    ux, uy = VEC[row]; vx, vy = ux, uy * FORE
    nx, ny = -uy, ux * FORE; L = (nx * nx + ny * ny) ** .5; nx, ny = nx / L, ny / L
    mid = np.array([(feet[0][3] + feet[1][3]) / 2, (feet[0][4] + feet[1][4]) / 2])
    pos = []
    for i in (0, 1):
        lat = (feet[i][3] - mid[0]) * nx + (feet[i][4] - mid[1]) * ny
        if abs(lat) < 5: lat = 4 if i else -4      # side views: far foot a little higher than the near one
        lat = np.sign(lat) * min(abs(lat), 19)
        s, l = leg_phase((f / N + 0.5 * i) % 1, g)
        rx, ry = mid[0] + nx * lat, mid[1] + ny * lat - 8 * abs(uy)   # keep the foremost foot inside the cell
        x = rx + vx * s * g["stride"]; y = ry + vy * s * g["stride"] - l * g["lift"]
        pos.append((x, y, s, l, rx, ry))
    spread = abs(pos[0][2] - pos[1][2])
    bob = -g["bob"] * ((1 - spread) if g["duty"] >= 0.5 else (spread - 0.45))   # walking is highest as the legs pass, running is highest in flight
    mx = body[..., :3].max(2); mn = body[..., :3].min(2); sel = (body[..., 3] > 200) & (mx - mn < 30) & (mx >= 55) & (mx < 165) & (body[..., 0] - body[..., 2] < 10); sel[:185] = False
    med = np.median(body[sel][:, :3], 0) if sel.any() else np.array([70, 68, 76])
    cloth = tuple(int(v) for v in med * 0.92) + (255,)
    out = np.zeros((224, 224, 4), np.float32)
    for i in sorted((0, 1), key=lambda i: pos[i][5] + vy * pos[i][2] * g["stride"]):   # far leg first
        x, y, s, l, rx, ry = pos[i]; crop, ax, ay = feet[i][0], feet[i][1], feet[i][2]
        sc = 1 + 0.09 * s * uy
        if abs(sc - 1) > 0.02:
            im = Image.fromarray(crop.astype(np.uint8), "RGBA"); im = im.resize((max(1, round(im.width * sc)), max(1, round(im.height * sc))), Image.LANCZOS)
            crop = np.array(im, np.float32); ax, ay = ax * sc, ay * sc
        leg_stub(out, rx + (x - rx) * 0.3, g["hip"] + 10 + bob, x, y - ay * 0.8, cloth)
        last = int(np.nonzero(crop[..., 3].max(1) > 20)[0].max())                # nothing may touch the cell edge: the renderer
        over(out, crop, int(round(x - ax)), min(int(round(y - ay)), 219 - last))   # would pull it into the next row, above the head
    # the skirt's two edges go with the foremost / rearmost foot, its two halves rise with the lifted one
    offx = [p[0] - p[4] for p in pos]
    hem_dx = (min(offx) * 0.55, max(offx) * 0.55)
    order = sorted((0, 1), key=lambda i: pos[i][4])
    hem_dy = [np.clip((pos[i][1] - pos[i][5]) * 0.55, -9, 5) for i in order]
    over(out, warp(body, g["hip"], bob, hem_dx, hem_dy, g["lean"] * ux), 0, 0)
    out[220:] = 0; out[:4] = 0
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)


# ---- alternating arm swing (owner 28 Dec) -------------------------------------------------------------------------------------
# The art is full-body (no separate upper layer), so the swing is baked into the same 8 frames: each arm moves opposite to the leg on
# its side.  Profiles (E/W): the sleeve + hand is cut out and rotated about the shoulder (far arm = darker copy behind).  Front / back
# views: the owner's raised-fist pose is used for the forward arm (run, front) and the sleeves are lifted / dropped for the others.
def hair_mask(a):
    return (a[..., 3] > 100) & (a[..., :3].max(2) > 150) & (a[..., :3].min(2) > 110) & (a[..., 0] - a[..., 2] < 14)


def poly_mask(pts):
    im = Image.new("L", (224, 224), 0); ImageDraw.Draw(im).polygon(pts, fill=255)
    return np.array(im) > 0


def coat_colour(a, m):
    sel = m & robe_mask(a)
    return np.median(a[sel][:, :3], 0) if sel.sum() > 20 else np.array([86, 34, 56], np.float32)


def arm_cut(a, pts, front=None):
    """-> (arm layer, body without the arm: the torso behind is filled with coat colour up to the front edge)"""
    hl, hn = ndi.label(hair_mask(a), structure=np.ones((3, 3)))           # tiny white specks are highlights on the sleeve, not hair
    big = np.isin(hl, [i for i in range(1, hn + 1) if (hl == i).sum() > 12])
    m = poly_mask(pts) & (a[..., 3] > 30) & ~big
    arm = np.zeros_like(a); arm[m] = a[m]
    body = a.copy(); col = coat_colour(a, m) * 0.86; body[m] = 0
    yy, xx = np.mgrid[0:224, 0:224]
    if front is not None:
        fx = np.interp(yy[:, 0], [p[1] for p in front], [p[0] for p in front])
        inside = (xx - 112) * front[0][2] <= (fx[:, None] - 112) * front[0][2]
        fill = m & inside
        body[fill] = (*col, 255)
        edge = fill & ~ndi.binary_erosion((body[..., 3] > 60), iterations=2)
        body[edge] = (24, 18, 28, 255)
    return arm, body


def arm_rot(arm, pivot, deg):
    """rotate the arm layer about the shoulder (deg > 0 = counter-clockwise on screen), done at 4x so the pixel edges stay clean"""
    im = Image.fromarray(arm.astype(np.uint8), "RGBA").resize((896, 896), Image.NEAREST)
    im = im.rotate(deg, resample=Image.NEAREST, center=(pivot[0] * 4 + 2, pivot[1] * 4 + 2)).resize((224, 224), Image.NEAREST)
    return np.array(im, np.float32)


def arm_put(body, arm, pivot, behind=False, shade=1.0):
    arm = arm.copy(); arm[..., :3] *= shade
    solid = arm[..., 3] > 100
    yy, xx = np.mgrid[0:224, 0:224]
    rim = ndi.binary_dilation(solid) & ~solid & (np.hypot(xx - pivot[0], yy - pivot[1]) > 13)
    if behind:
        out = np.zeros_like(body); out[rim] = (24, 18, 28, 255); over(out, arm, 0, 0); over(out, body, 0, 0); return out
    out = body.copy(); out[rim & (out[..., 3] > 100) & ~hair_mask(body)] = (24, 18, 28, 255); hm = hair_mask(body) & (yy < 118)
    over(out, arm, 0, 0); out[hm] = body[hm]                      # hair falls over the shoulder
    return out


def hand_move(a, box, dx, dy, shade=1.0):
    """move one hand with its cuff: a smooth local stretch of the sleeve around it (nothing is cut out, so no holes or left-over rings)"""
    x0, x1, y0, y1 = box
    sel = np.zeros((224, 224), bool); sel[y0:y1, x0:x1] = True
    lab, k = ndi.label(skin_mask(a) & sel, structure=np.ones((3, 3)))
    core = np.isin(lab, [i for i in range(1, k + 1) if (lab == i).sum() > 10])
    dx, dy = int(round(dx)), int(round(dy))
    if not core.any() or (not dx and not dy and shade == 1.0): return a
    hm = hair_mask(a)
    moved_core = np.roll(np.roll(core, dy, 0), dx, 1)
    r0 = 4.0; r1 = r0 + 1.7 * np.hypot(dx, dy) + 4          # wide enough falloff that the stretch never folds over itself
    t = np.clip((r1 - ndi.distance_transform_edt(~moved_core)) / (r1 - r0), 0, 1); w = t * t * (3 - 2 * t)
    yy, xx = np.mgrid[0:224, 0:224]
    out = a[np.clip(np.rint(yy - dy * w), 0, 223).astype(int), np.clip(np.rint(xx - dx * w), 0, 223).astype(int)].copy()
    out[skin_mask(out) & (w > 0.6), :3] *= shade
    keep = ndi.binary_dilation(hm, iterations=2) & (a[..., 3] > 0) & ~skin_mask(a) & ~robe_mask(a)
    out[keep] = a[keep]                                        # hair and its outline never move with the hand
    return out


def mir(pts):
    return [(224 - p[0], p[1]) + tuple(-v for v in p[2:]) for p in pts]


E_RUN = [(119, 111), (126, 106), (141, 116), (158, 118), (163, 115), (173, 115), (181, 121), (181, 136), (170, 139), (166, 146), (156, 153), (146, 156), (134, 151), (126, 145), (121, 134), (117, 122)]
E_RUN_FRONT = [(124, 106, 1), (141, 122, 1), (143, 156, 1)]
E_IDLE = [(110, 114), (122, 111), (132, 118), (137, 140), (139, 158), (135, 166), (131, 167), (132, 173), (124, 177), (114, 176), (112, 169), (102, 171), (101, 158), (103, 140), (107, 122)]
E_IDLE_FRONT = [(142, 100, 1), (142, 180, 1)]
HANDS = {"L": (46, 100, 146, 182), "R": (124, 180, 146, 182)}


def despeckle(a):
    """drop the loose threads and specks below the chest (bits of the source pose's trailing foot, edges of the cut arm)"""
    solid = a[..., 3] > 100
    core = ndi.binary_opening(solid, structure=np.ones((5, 5)))
    lab, k = ndi.label(core, structure=np.ones((3, 3)))
    if not k: return a
    main_part = lab == 1 + np.argmax(ndi.sum(core, lab, range(1, k + 1)))
    reach = ndi.binary_dilation(main_part, structure=np.ones((3, 3)), iterations=4)
    low = np.zeros((224, 224), bool); low[112:, :] = True
    tight = ndi.binary_dilation(main_part, structure=np.ones((3, 3)), iterations=1)
    out = a.copy(); out[low & ~reach & ~hair_mask(a)] = 0
    out[160:][~tight[160:]] = 0                               # hem level: nothing may stick out as a loose thread
    faint = low & (out[..., 3] <= 100) & ~ndi.binary_dilation(out[..., 3] > 100)
    out[faint] = 0
    return out


def swing(body, row, f, run, a):
    """a = the image-left / far foot's place along its step (-0.5 back .. +0.5 front): the arm on the other side goes with it"""
    fr, fl = max(0.0, a) * 2, max(0.0, -a) * 2                # how far the image-right / image-left arm is forward
    if row in ("E", "W"):
        e = row == "E"; sgn = 1 if e else -1
        pts, front, pv = (E_RUN, E_RUN_FRONT, (127, 117)) if run else (E_IDLE, E_IDLE_FRONT, (118, 113))
        if not e: pts, front, pv = mir(pts), mir(front), (224 - pv[0], pv[1])
        arm, torso = arm_cut(body, pts, front)
        if run: near, far = -(0.5 - a) * 118 * sgn, -(0.5 + a) * 118 * sgn
        else: near, far = a * 62 * sgn, -a * 62 * sgn
        fp = (pv[0] + 4 * sgn, pv[1] - 1)
        farm = arm_rot(np.roll(np.roll(arm, 4 * sgn, 1), -1, 0), fp, far)
        out = arm_put(torso, farm, fp, behind=True, shade=0.7)
        return arm_put(out, arm_rot(arm, pv, near), pv)
    if row == "S":
        if run:                                               # the raised fist is already in the frame; the other hand is pulled back
            out = hand_move(body, HANDS["R"], 0, 0, 0.62 if a < -0.15 else 1.0)
            return hand_move(out, HANDS["L"], 0, 0, 0.62 if a > 0.15 else 1.0)
        out = hand_move(body, HANDS["R"], -5 * fr, -13 * fr + 3 * fl, 1.0 - 0.28 * fl)
        return hand_move(out, HANDS["L"], 5 * fl, -13 * fl + 3 * fr, 1.0 - 0.28 * fr)
    if row == "N":                                            # seen from behind: forward = away (up, shaded), back = towards us
        k = 12 if run else 8
        out = hand_move(body, HANDS["R"], -2 * fr, -k * fr + 0.45 * k * fl, 1.0 - 0.3 * fr)
        return hand_move(out, HANDS["L"], 2 * fl, -k * fl + 0.45 * k * fr, 1.0 - 0.3 * fl)
    if row in ("NE", "NW"):
        e = row == "NE"; sgn = 1 if e else -1
        fwd, bwd = (fr, fl) if e else (fl, fr)
        k = 1.4 if run else 1.0
        box = HANDS["R" if e else "L"]
        return hand_move(body, box, sgn * k * (4 * fwd - 5 * bwd), k * (-10 * fwd + 4 * bwd), 1.0 - 0.2 * fwd)
    e = row == "SE"; sgn = 1 if e else -1                     # three-quarter front: forward = down and to the side we face
    if run:                                                   # the raised fist (facing side) drops to the hip, the other hand comes forward
        bwd = fl if e else fr
        fist, other = ((150, 188, 118, 150), (40, 92, 130, 165)) if e else ((36, 74, 118, 150), (132, 184, 130, 165))
        out = hand_move(body, fist, -sgn * 11 * bwd, 17 * bwd, 1.0 - 0.15 * bwd)
        return hand_move(out, other, sgn * 11 * bwd, -8 * bwd)
    near_fwd = fl if e else fr                                # walking: the one hand we see swings across the sleeve
    near_bwd = fr if e else fl
    return hand_move(body, (80, 120, 155, 182) if e else (104, 144, 155, 182), sgn * (11 * near_fwd - 10 * near_bwd), -8 * near_fwd - 3 * near_bwd, 1.0 - 0.2 * near_bwd)


def front_run_body(sheets, a):
    """front run: the owner's raised-fist frame gives the forward arm, the hands-at-hip frame the other one"""
    cell = lambda c: sheets["run"][0:224, c * 224:(c + 1) * 224]
    out = cell(1).copy()
    if a > 0.15: out[96:172, 132:200] = cell(3)[96:172, 132:200]
    elif a < -0.15: out[96:172, 24:94] = cell(3)[96:172, 24:94]
    return out


def main(game, src, preview=None):
    meta = json.load(open(os.path.join(src, "hero_gait.json")))
    sheets = {n: np.array(Image.open(os.path.join(src, f"hero_{n}.webp")).convert("RGBA"), np.float32) for n in ("walk", "run")}
    old = meta["walkFrames"]
    wear_ribbons(sheets, old)
    built = {}
    for name, g in GAIT.items():
        sheet = Image.new("RGBA", (224 * (N + 1), 224 * 8))
        for r, row in enumerate(ROWS):
            cell = lambda n, c: sheets[n][r * 224:(r + 1) * 224, c * 224:(c + 1) * 224]
            idle = cell("walk", 0); feet = foot_sprites(idle)
            sheet.paste(Image.fromarray(idle.astype(np.uint8), "RGBA"), (0, r * 224))
            for f in range(N):
                a = leg_phase((f / N) % 1, g)[0]
                if name == "walk": base = idle                                  # calm body; the arms swing with the steps
                else:
                    base = cell("run", 1 + (f * old) // N)                       # the owner's running pose (hair, arms)
                    if row == "S": base = front_run_body(sheets, a)
                    if row in ("S", "N", "NE", "NW"): base = swap_skirt(base, idle)
                body = clean_skirt(base, 3 if name == "walk" else 4)
                if name == "run" and row in ("E", "W"):                       # what is left of the source pose's trailing foot
                    bit = skin_mask(body) & (np.mgrid[0:224, 0:224][0] >= 165)
                    body[ndi.binary_dilation(bit, iterations=2) & ~robe_mask(body) & (skin_mask(body) | (body[..., :3].max(2) < 70)) & ~ndi.binary_erosion(body[..., 3] > 100, iterations=4)] = 0
                body = despeckle(swing(body, row, f, name == "run", a))
                sheet.paste(Image.fromarray(step_frame(body, feet, row, f, g), "RGBA"), ((f + 1) * 224, r * 224))
        sheet.save(os.path.join(game, f"hero_{name}.webp"), "WEBP", quality=92, method=6)
        built[name] = sheet
    meta.update(walkFrames=N, steps="tools/gait/build_steps.py")
    meta.pop("silhouetteJumpBefore", None); meta.pop("silhouetteJumpAfter", None)
    json.dump(meta, open(os.path.join(game, "hero_gait.json"), "w"), indent=1)
    if preview:
        S = Image.new("RGBA", (built["walk"].width, built["walk"].height), (150, 185, 120, 255)); S.alpha_composite(built["walk"])
        T = Image.new("RGBA", S.size, (150, 185, 120, 255)); T.alpha_composite(built["run"])
        P = Image.new("RGB", (S.width * 2 + 20, S.height), (20, 20, 20)); P.paste(S.convert("RGB"), (0, 0)); P.paste(T.convert("RGB"), (S.width + 20, 0)); P.save(preview)


if __name__ == "__main__":
    main(*sys.argv[1:4])
