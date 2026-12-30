#!/usr/bin/env python3
"""DEV | Serventhia sheets from the owner's GIFs (29 Dec 2026).
usage: python3 -I build.py <gif_dir> <out_dir>
Each GIF frame is a 4x2 grid of directions.  The only art changes are the two ribbon edits made with PixelLab edit_image_pixen
prompts (ref/S_ed2.png: front side bows removed; ref/N_ed.png: back side bows removed, centre bow larger).  Those generated
pixels are carried to every frame by template matching; nothing is drawn by hand."""
import json, sys
from pathlib import Path
import numpy as np
import cv2
from PIL import Image
from scipy import ndimage

HERE = Path(__file__).resolve().parent
SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
CW, CH, FEET = 160, 180, 174
ROWS = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"]
SAME = [(i, False) for i in range(8)]
MAP = {   # game row -> (source cell, mirrored).  The idle and aura GIFs are laid out differently from the others
    "idle": [(0, False), (1, False), (6, True), (5, False), (4, False), (5, True), (6, False), (7, False)],
    "aura": [(0, False), (1, False), (2, False), (4, False), (4, False), (4, False), (5, False), (6, False)],
}

def frames(name):
    im = Image.open(SRC / name); out = []
    for k in range(im.n_frames):
        im.seek(k); out.append(np.asarray(im.convert("RGB"), dtype=np.float32))
    return out

def key(f):
    bg = np.median(np.concatenate([f[0], f[-1], f[:, 0], f[:, -1]]), axis=0)
    a = np.clip((np.sqrt(((f - bg) ** 2).sum(-1)) - 30) / 50, 0, 1)
    solid = ndimage.binary_erosion(a > .5, iterations=2); a = np.where(solid, 1., a)
    near = ndimage.binary_dilation(a < .05, iterations=2); a = np.where(~near, 1., a); a[a < .06] = 0
    col = np.where(((a < 1) & (a > 0))[..., None], (f - (1 - np.clip(a, .35, 1))[..., None] * bg) / np.clip(a, .35, 1)[..., None], f)
    return np.dstack([np.clip(col, 0, 255), a * 255]).astype(np.uint8)

def columns(rgba):
    """the four figures of each row are not on an exact 1/4 grid: split at the emptiest column between neighbours (from the first, effect-free frame)"""
    h = rgba.shape[0] // 2; out = []
    for r in range(2):
        prof = (rgba[r * h:(r + 1) * h, :, 3] > 128).sum(0).astype(float); w = len(prof); cut = [0]
        for k in (1, 2, 3):
            lo, hi = int(w * (k - .28) / 4), int(w * (k + .28) / 4); seg = prof[lo:hi]; idx = np.nonzero(seg == seg.min())[0]
            runs = np.split(idx, np.nonzero(np.diff(idx) > 1)[0] + 1); best = max(runs, key=len); cut.append(lo + int(best[len(best) // 2]))
        cut.append(w)
        for k in range(4):
            a = rgba[r * h:(r + 1) * h, cut[k]:cut[k + 1], 3] > 128; xs = np.nonzero(a)[1]
            out.append((r * h, h, cut[k], cut[k + 1], cut[k] + (int(xs.min()) + int(xs.max())) // 2))
    return out

def cells(rgba, cols, width):
    out = []
    for y, h, x0, x1, cx in cols:
        c = np.zeros((h, width, 4), np.uint8); left = cx - width // 2
        a, b = max(x0, left), min(x1, left + width)
        c[:, a - left:b - left] = rgba[y:y + h, a:b]; out.append(c)
    return out

def head_x(c):
    a = c[..., 3] > 128; ys, xs = np.nonzero(a); sel = ys < ys.min() + (ys.max() - ys.min()) * .3
    return (np.percentile(xs[sel], 3) + np.percentile(xs[sel], 97)) / 2

def defringe(c):
    """the purple key colour that bled into the outline: clamp the excess blue on the two outermost pixel rings"""
    a = c[..., 3] > 0; edge = a & ~ndimage.binary_erosion(a, iterations=2)
    rgb = c[..., :3].astype(np.int16); cap = (np.maximum(rgb[..., 0], rgb[..., 1]) * 115 // 100) + 6
    over = edge & (rgb[..., 2] > cap); c = c.copy(); c[..., 2] = np.where(over, np.clip(cap, 0, 255), c[..., 2]); return c

def despeck(c, small=90):
    """leftover tips of the removed ribbons: tiny loose pieces beside the head (not used on frames with effects)"""
    lab, n = ndimage.label(c[..., 3] > 0, structure=np.ones((3, 3)))
    if n < 2: return c
    size = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1)); c = c.copy()
    for i, sl in enumerate(ndimage.find_objects(lab)):
        if size[i] < small and sl[0].start < 120: c[lab == i + 1] = 0
    return c

def load(n): return np.asarray(Image.open(HERE / "ref" / n).convert("RGBA"))
def lum(a): return a[..., :3] @ np.array([.3, .6, .1])
def flat(a):   # composited on mid grey, so transparency takes part in the match
    al = a[..., 3:].astype(np.float32) / 255
    return (a[..., :3] * al + 128 * (1 - al)).astype(np.float32)

def dark_parts(ref):
    lab, n = ndimage.label(ndimage.binary_opening((lum(ref) < 70) & (ref[..., 3] > 100), iterations=1))
    out = []
    for i in range(1, n + 1):
        m = lab == i; ys, xs = np.nonzero(m)
        if len(ys) > 150 and ys.mean() < 90: out.append((xs.mean(), m))
    return sorted(out, key=lambda t: t[0])

def patches():
    """per direction: list of (ribbon mask in the reference, area to replace, replace only dark pixels?)"""
    S, Se, N, Ne = load("S.png"), load("S_ed2.png"), load("N.png"), load("N_ed.png")
    s = [(m, ndimage.binary_dilation(m, iterations=6), True) for _, m in dark_parts(S)]
    parts = dark_parts(N); assert len(parts) == 3, len(parts)
    n = [(parts[i][1], ndimage.binary_dilation(parts[i][1], iterations=6), True) for i in (0, 2)]
    centre = parts[1][1]
    lab, _ = ndimage.label((lum(Ne) < 80) & (Ne[..., 3] > 100))
    ids = np.unique(lab[centre]); ids = ids[ids > 0]
    bow = np.isin(lab, ids) & (np.arange(CH)[:, None] < 100)
    n.append((centre, ndimage.binary_dilation(bow, iterations=1) | ndimage.binary_dilation(centre, iterations=2), False))
    return {0: (S, Se, s), 4: (N, Ne, n)}

def apply(cell, ref, ed, parts, stats, R=18, guess=(0, 0)):
    out = cell.copy(); base = flat(cell); rf = flat(ref)
    for mask, area, only_dark in parts:
        ys, xs = np.nonzero(area); y0, y1, x0, x1 = max(0, ys.min() - 2), min(CH, ys.max() + 3), max(0, xs.min() - 2), min(CW, xs.max() + 3)
        tpl = rf[y0:y1, x0:x1]; tm = np.repeat(ndimage.binary_dilation(mask, iterations=2)[y0:y1, x0:x1, None], 3, 2).astype(np.float32)
        P = R + 70; gx, gy = guess; pad = cv2.copyMakeBorder(base, P, P, P, P, cv2.BORDER_CONSTANT, value=(128, 128, 128))
        win = pad[y0 + P + gy - R:y1 + P + gy + R, x0 + P + gx - R:x1 + P + gx + R]
        res = cv2.matchTemplate(win, tpl, cv2.TM_SQDIFF, mask=tm)
        _, _, loc, _ = cv2.minMaxLoc(res); dx, dy = loc[0] - R + gx, loc[1] - R + gy
        err = (np.abs(win[loc[1]:loc[1] + tpl.shape[0], loc[0]:loc[0] + tpl.shape[1]] - tpl) * tm).sum() / tm.sum()
        stats.append(err)
        if err > 45: continue   # hidden behind an effect (swirl, hit burst): leave the frame as it is
        ay, ax = np.nonzero(area); ty, tx = ay + dy, ax + dx
        ok = (ty >= 0) & (ty < CH) & (tx >= 0) & (tx < CW); ay, ax, ty, tx = ay[ok], ax[ok], ty[ok], tx[ok]
        cur = out[ty, tx]
        take = ((lum(cur) < 140) | (cur[:, 3] < 220)) if only_dark else np.ones(len(ty), bool)
        out[ty[take], tx[take]] = ed[ay[take], ax[take]]
    return out

def strip(cell, ref, ed, parts, head):
    """falling frames: the side ribbons flutter away from the head, so each is found on its own (the dark pixels around its best match) and the
    hair behind it comes from the edited reference, placed where the head is"""
    out = cell.copy(); base = flat(cell); rf = flat(ref); hx, hy = head
    for mask, area, _ in parts:
        ys, xs = np.nonzero(area); y0, y1, x0, x1 = max(0, ys.min() - 2), min(CH, ys.max() + 3), max(0, xs.min() - 2), min(CW, xs.max() + 3)
        tpl = rf[y0:y1, x0:x1]; tm = np.repeat(ndimage.binary_dilation(mask, iterations=2)[y0:y1, x0:x1, None], 3, 2).astype(np.float32)
        R = 24; P = R + 70; pad = cv2.copyMakeBorder(base, P, P, P, P, cv2.BORDER_CONSTANT, value=(128, 128, 128))
        res = cv2.matchTemplate(pad[y0 + P + hy - R:y1 + P + hy + R, x0 + P + hx - R:x1 + P + hx + R], tpl, cv2.TM_SQDIFF, mask=tm)
        _, _, loc, _ = cv2.minMaxLoc(res); dx, dy = loc[0] - R + hx, loc[1] - R + hy
        near = np.zeros((CH, CW), bool); my, mx = np.nonzero(mask); ty, tx = my + dy, mx + dx
        ok = (ty >= 0) & (ty < CH) & (tx >= 0) & (tx < CW); near[ty[ok], tx[ok]] = True
        near = ndimage.binary_dilation(near, iterations=5)
        rib = ndimage.binary_dilation(near & (lum(cell) < 120) & (cell[..., 3] > 0), iterations=2) & near
        ry, rx = np.nonzero(rib); ey, ex = ry - hy, rx - hx; ok = (ey >= 0) & (ey < CH) & (ex >= 0) & (ex < CW)
        out[ry[~ok], rx[~ok], 3] = 0; out[ry[ok], rx[ok]] = ed[ey[ok], ex[ok]]
    return out

# collapse / recovery (owner 29 Dec): the GIF is an exact 4x2 grid in the game's own direction order.  Lying figures reach past the grid
# lines, so each frame is cut by connected piece (nearest cell centre) onto a wider cell, never on the lines.
DW = 224
DOWN_CLIPS = {"collapse": list(range(4, 13)), "down": [14], "recover": list(range(16, 28))}

def down_sheet(P, lean, stats):
    raw = frames("collapse.gif"); need = sum(DOWN_CLIPS.values(), [])
    bg = np.median(np.concatenate([raw[0][0], raw[0][-1], raw[0][:, 0], raw[0][:, -1]]), axis=0); d0 = np.sqrt(((raw[0] - bg) ** 2).sum(-1))
    gx, gy = np.nonzero((d0 > 30).sum(0) > 200)[0], np.nonzero((d0 > 30).sum(1) > 200)[0]   # the faint grid lines of this GIF
    for f in raw:
        d = np.sqrt(((f - bg) ** 2).sum(-1)); line = np.zeros(d.shape, bool); line[:, gx] = True; line[gy] = True; f[line & (d < 80)] = bg
    F = [key(f) for f in raw]
    cut = {}
    for k in [0] + need:
        f = F[k]; per = []
        for r in range(2):
            band = f[r * CH:(r + 1) * CH]; mask = band[..., 3] > 0; prof = mask.sum(0)
            for edge in (CW, 2 * CW, 3 * CW):   # two figures that touch are parted where they overlap least
                seg = prof[edge - 30:edge + 30]; low = np.nonzero(seg == seg.min())[0]; run = max(np.split(low, np.nonzero(np.diff(low) > 1)[0] + 1), key=len)
                mask[:, edge - 30 + int(run[len(run) // 2])] = False
            lab, n = ndimage.label(mask, structure=np.ones((3, 3))); col = {}
            for i, sl in enumerate(ndimage.find_objects(lab), 1):
                if (lab[sl] == i).sum() >= 30: col.setdefault(int((sl[1].start + sl[1].stop) // 2 // CW), []).append(i)
            for q in range(4):
                own = band * np.isin(lab, col.get(q, []))[..., None]
                wide = np.zeros((CH, DW + 80, 4), np.uint8); left = q * CW + CW // 2 - wide.shape[1] // 2
                a, b = max(0, left), min(f.shape[1], left + wide.shape[1]); wide[:, a - left:b - left] = own[:, a:b]
                ci = r * 4 + q
                if ci in P:
                    x0 = (wide.shape[1] - CW) // 2; mid = wide[:, x0:x0 + CW]; ref = P[ci][0]   # the head drops and leans: look for the ribbons where the head now is
                    top = lambda c: int(np.nonzero((c[..., 3] > 128).any(1))[0].min())
                    g = (int(round(head_x(mid) - head_x(ref))), top(mid) - top(ref)); _, ed, parts = P[ci]
                    wide[:, x0:x0 + CW] = apply(strip(mid, ref, ed, [t for t in parts if t[2]], g), ref, ed, [t for t in parts if not t[2]], stats, R=12, guess=g)
                per.append(despeck(defringe(wide), 200))
        cut[k] = per
    rows, clipped, lo, hi = [], 0, DW, 0
    for r in range(8):
        a = cut[0][r][..., 3] > 128; bottom = int(np.nonzero(a.any(1))[0].max()) + 1
        x0 = (cut[0][r].shape[1] - DW) // 2   # window of the final cell inside the wide cut
        dx = int(round(lean[r] + (DW - CW) // 2 - (head_x(cut[0][r]) - x0)))
        seq = []
        for k in need:
            m = ndimage.shift(cut[k][r], (FEET - bottom, dx, 0), order=0)
            clipped += int((m[:, :x0, 3] > 128).sum() + (m[:, x0 + DW:, 3] > 128).sum())
            seq.append(m[:, x0:x0 + DW])
            xs = np.nonzero((m[..., 3] > 128).any(0))[0]
            if not len(xs): print("EMPTY frame", k, "cell", r); continue
            lo, hi = min(lo, int(xs.min()) - x0), max(hi, int(xs.max()) - x0)
        rows.append(seq)
    # recovery sits in a second block of rows under collapse + down, so no side of the sheet passes 4096 px
    n1 = len(DOWN_CLIPS["collapse"]) + len(DOWN_CLIPS["down"]); n2 = len(DOWN_CLIPS["recover"]); blank = np.zeros((CH, DW, 4), np.uint8)
    clips = {"collapse": [0, len(DOWN_CLIPS["collapse"]), 0], "down": [len(DOWN_CLIPS["collapse"]), len(DOWN_CLIPS["down"]), 0], "recover": [0, n2, 8]}
    wide_n = max(n1, n2)
    rows = [r[:n1] + [blank] * (wide_n - n1) for r in rows] + [r[n1:] + [blank] * (wide_n - n2) for r in rows]
    print("down sheet: opaque pixels outside the cells:", clipped, "figure span", lo, hi, "of", DW)
    return rows, clips

def main():
    P = patches(); G = {}; stats = []; lean = [0] * 8
    for key_name, gif in [("idle", "idle.gif"), ("walk", "walking.gif"), ("run", "running.gif"), ("dash", "dashing.gif"), ("hit", "being_hit.gif")]:
        F = [key(f) for f in frames(gif)]
        if key_name == "dash":   # this GIF has dark grid lines between its cells
            for f in F:
                f[f.shape[0] // 2 - 4:f.shape[0] // 2 + 4] = 0
                for x in range(0, f.shape[1] + 1, f.shape[1] // 4): f[:, max(0, x - 4):x + 4] = 0
        cols = columns(F[0]); C = [cells(f, cols, CW) for f in F]
        table = MAP.get(key_name, SAME); rows = []
        for r, (ci, mir) in enumerate(table):
            seq = []
            for fr in C:
                c = fr[ci]
                if ci in P: c = apply(c, *P[ci], stats=stats)
                c = defringe(c)
                if key_name in ("idle", "walk", "run"): c = despeck(c)
                seq.append(c[:, ::-1] if mir else c)
            # one shift per direction and animation: feet on the baseline; sideways the head keeps the place it has over the feet in the idle stance
            a = seq[0][..., 3] > 128; ys, xs = np.nonzero(a)
            bottom = max(int(np.nonzero((c[..., 3] > 128).any(1))[0].max()) for c in (seq if key_name in ("idle", "walk", "run") else seq[:1])) + 1
            if key_name == "idle":
                low = ys > ys.max() - 14; dx = CW // 2 - int(round(np.median(xs[low]))); lean[r] = head_x(seq[0]) + dx
            else:
                dx = int(round(lean[r] - np.median([head_x(c) for c in (seq if key_name in ("walk", "run") else seq[:1])])))
            U = np.zeros_like(a)
            if key_name in ("idle", "walk", "run"):
                for c in seq: U |= c[..., 3] > 128
                ux = np.nonzero(U)[1]; dx = min(max(dx, -int(ux.min())), CW - 1 - int(ux.max()))   # never clip the figure
            rows.append([ndimage.shift(c, (FEET - bottom, dx, 0), order=0) for c in seq])
        G[key_name] = rows
    # aura: large seated frames, scaled down to the standing figure's head size
    F = [key(f) for f in frames("cultivation-absorption-pressuring_aura.gif")]; cols = columns(F[0]); A = [cells(f, cols, F[0].shape[1] // 4) for f in F]
    def ribbon_span(c):   # outer edge to outer edge of the two side bows: the same object in the standing and the seated art
        al = c[..., 3] > 200; ys = np.nonzero(al)[0]; top = ys.min(); dark = al & (lum(c) < 70); dark[top + int((ys.max() - top) * .4):] = False
        xs = np.nonzero(ndimage.binary_opening(dark, iterations=1))[1]; return xs.max() - xs.min()
    raw = cells(key(frames("idle.gif")[1]), columns(key(frames("idle.gif")[0])), CW)[0]
    k = ribbon_span(raw) / ribbon_span(A[0][0])
    rows = []
    for r, (ci, mir) in enumerate(MAP["aura"]):
        seq = []
        for fr in A:
            im = Image.fromarray(fr[ci]).convert("RGBa").resize((round(fr[ci].shape[1] * k), round(fr[ci].shape[0] * k)), Image.LANCZOS).convert("RGBA")
            c = np.zeros((CH, CW, 4), np.uint8); box = Image.fromarray(fr[ci][..., 3] > 128).getbbox()
            cx, by = (box[0] + box[2]) / 2 * k, box[3] * k
            tmp = Image.new("RGBA", (CW, CH)); tmp.paste(im, (round(CW / 2 - cx), round(FEET - 6 - by)))
            c = np.asarray(tmp).copy()
            if ci == 0 or ci == 4: c = apply(c, *P[ci], stats=stats)
            c = despeck(defringe(c))
            seq.append(c[:, ::-1] if mir else c)
        rows.append(seq)
    G["aura"] = rows
    pick = lambda key_name, idx: [[G[key_name][r][i] for i in idx] for r in range(8)]
    idle = pick("idle", range(1, 21, 2))
    sheets = {"walk": [idle[r] + pick("walk", range(7, 22))[r] for r in range(8)],
              "run": [idle[r] + pick("run", range(18, 28))[r] for r in range(8)],
              "act": [pick("dash", range(11, 25, 2))[r] + pick("hit", [3, 4, 5, 6, 7, 9, 11, 13])[r] + G["aura"][r] for r in range(8)]}
    sheets["down"], down_clips = down_sheet(P, lean, stats)
    OUT.mkdir(parents=True, exist_ok=True)
    for name, rows in sheets.items():
        sheet = np.concatenate([np.concatenate(r, axis=1) for r in rows], axis=0)
        Image.fromarray(sheet).save(OUT / f"serv_{name}.webp", quality=92, method=6, exact=False)
        print(name, sheet.shape, (OUT / f"serv_{name}.webp").stat().st_size)
    meta = {"name": "DEV | Serventhia", "cw": CW, "ch": CH, "rows": ROWS, "feet": round(FEET / CH, 4), "charFrac": round((FEET - 6) / CH, 4), "hip": 0.76,
            "walk": {"idleFrames": 10, "walkFrames": 15, "rate": 22}, "run": {"idleFrames": 10, "walkFrames": 10, "rate": 20},
            "act": {"dash": [0, 7], "hit": [7, 8], "aura": [15, 8]},
            "down": {"cw": DW, "clips": down_clips, "rate": 10}}
    (OUT / "serv_gait.json").write_text(json.dumps(meta, indent=1) + "\n")
    s = np.array(stats); print("aura scale %.3f, ribbon matches %d, skipped %d, median err %.1f" % (k, len(s), (s > 45).sum(), np.median(s)))

main()
