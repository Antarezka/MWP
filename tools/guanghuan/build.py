#!/usr/bin/env python3
"""Guanghuan parts from the owner's GIFs (29 Dec 2026), corrected as written in their file names.
usage: python3 -I build.py <gif_dir> <out_dir>
Every pixel comes from the GIFs: the flat purple and the training dummy are removed, the parts are separated and recombined.
The gold ring is the Emperor ring re-projected so that it stands up and threads the rune circle (owner's guide picture)."""
import glob, json, sys
from pathlib import Path
import numpy as np
import cv2
from PIL import Image
from scipy import ndimage

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])

def load(name):
    f = [x for x in glob.glob(str(SRC / "*.gif")) if Path(x).name.split(" (")[0].replace(".gif", "").split()[-1].lower() == name.lower()][0]
    im = Image.open(f); out = []
    for k in range(im.n_frames):
        im.seek(k); out.append(np.asarray(im.convert("RGB"), np.float32))
    return out

def backdrop(f): return np.median(np.concatenate([f[0], f[-1], f[:, 0], f[:, -1]]), axis=0)

def unmix(f, b, floor=.07):
    """colour-to-alpha: the thinnest layer over backdrop b that gives back f exactly (keeps glows and soft edges)"""
    b = np.broadcast_to(b, f.shape).astype(np.float32)
    a = np.where(f > b, (f - b) / np.maximum(255 - b, 1), (b - f) / np.maximum(b, 1)).max(-1)
    col = np.clip((f - b) / np.maximum(a, 1e-3)[..., None] + b, 0, 255)
    return np.dstack([col, np.clip((a - floor) / (1 - floor), 0, 1) * 255])

def u8(a): return np.clip(a + .5, 0, 255).astype(np.uint8)
def lum(f): return f @ np.array([.3, .6, .1], np.float32)
def grow(m, n): return ndimage.binary_dilation(m, iterations=n)

YY, XX = np.mgrid[0:360, 0:640].astype(np.float32)
def erad(cx, cy, a, b): return np.sqrt(((XX - cx) / a) ** 2 + ((YY - cy) / b) ** 2)

def dummy_mask(F, top=108):
    """the training dummy: static brown / outline pixels under the halo"""
    S = np.stack(F); m = np.median(S, 0); still = np.abs(S - m).mean(-1).mean(0) < 14
    br = (m[..., 0] > m[..., 2] + 6) & (m[..., 1] > 30) & still
    br[:top] = False; br[:, :262] = False; br[:, 385:] = False; br[275:] = False
    br = ndimage.binary_closing(br, iterations=3); br = ndimage.binary_fill_holes(br)
    lab, n = ndimage.label(br)
    if n: br = lab == 1 + np.argmax(ndimage.sum(br, lab, range(1, n + 1)))
    return grow(br, 2)

META = {"layers": {}}
def save(name, frames, anchor, box):
    """frames: full 640x360 RGBA; box = (x0,y0,x1,y1) crop; anchor = the point the engine pins to the hero"""
    x0, y0, x1, y1 = box; w, h = x1 - x0, y1 - y0; n = len(frames); cols = min(n, 6); rows = -(-n // cols)
    sheet = np.zeros((rows * h, cols * w, 4), np.uint8)
    for i, f in enumerate(frames): sheet[(i // cols) * h:(i // cols + 1) * h, (i % cols) * w:(i % cols + 1) * w] = u8(f[y0:y1, x0:x1])
    Image.fromarray(sheet).save(OUT / f"{name}.webp", quality=92, method=6)
    META["layers"][name] = {"w": w, "h": h, "cols": cols, "n": n, "ox": round(anchor[0] - x0, 1), "oy": round(anchor[1] - y0, 1)}

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    G = {n: load(n) for n in ["Initiate", "Adept", "Elder", "Monarch", "King", "ancestor", "Emperor", "Sovereign", "Primordial", "phase"]}

    # Initiate and Adept: as delivered (their own animation), only the backdrop and dummy removed
    for name, anchor, key in [("Initiate", (319.5, 86), "initiate"), ("Adept", (319.5, 83), "adept")]:
        F = G[name]; D = dummy_mask(F); out = []
        for f in F:
            L = unmix(f, backdrop(f)); L[D] = 0; L[140:] = 0; out.append(L)
        save(key, out, anchor, (220, 36, 420, 140))

    # core = plain white ring (Initiate) + black orb (Adept)
    ring = unmix(G["Initiate"][0], backdrop(G["Initiate"][0])); ring[erad(319.5, 86, 66, 30) > 1] = 0
    ad = G["Adept"][0]; dark = (lum(ad) < 40) & (erad(319.5, 78, 26, 26) < 1)
    lab, n = ndimage.label(ndimage.binary_opening(dark, iterations=2)); orb = lab == 1 + np.argmax(ndimage.sum(dark, lab, range(1, n + 1)))
    oy, ox = ndimage.center_of_mass(orb); r = np.sqrt(orb.sum() / np.pi)
    disc = np.clip(r + .8 - np.hypot(XX - ox, YY - oy), 0, 1)[..., None]
    core = ring * (1 - disc) + np.dstack([ad, np.full(ad.shape[:2], 255.)]) * disc
    save("core", [core], (319.5, 86), (250, 56, 390, 116))

    # dark aura: the Monarch wisps only (owner: the Elder's own aura is wrong)
    F = G["Monarch"]; D = dummy_mask(F); out = []
    for f in F:
        b = backdrop(f); Lb = lum(b)
        a = np.clip((Lb - lum(f) - 9) / (Lb - 22), 0, 1)
        gold = (f[..., 0] > 120) & (f[..., 1] > 85) & (f[..., 2] < f[..., 1] * .8)
        a[D | grow(gold, 3) | (np.hypot(XX - 319.5, YY - 82) < r + 3)] = 0
        a[erad(319.5, 88, 95, 62) > 1] = 0
        out.append(np.dstack([np.full(f.shape, 1.) * (24, 9, 38), a * 255]))
    save("wisps", out, (319.5, 91), (222, 28, 418, 156))

    # light threads: King (also used by Monarch and Primordial), Emperor and Ancestor keep their own
    for name, key, cy in [("King", "threads_king", 90), ("Emperor", "threads_emperor", 102), ("ancestor", "threads_ancestor", 100)]:
        F = G[name]; D = dummy_mask(F, top=cy + 20); out = []
        for f in F:
            b = backdrop(f); R, Gc, Bl = f[..., 0], f[..., 1], f[..., 2]
            pink = (R - b[0] > 9) & (R - Gc > 24) & (Gc < R * .74) & (Bl > Gc * .9) & (Bl < R * 1.06)
            pink &= ~D
            L = unmix(f, b); L[~grow(pink, 1)] = 0; L[D] = 0; L[..., 3] = np.clip(L[..., 3] * 1.4, 0, 255); out.append(L)
        amount = np.array([(o[..., 3] > 60).sum() for o in out]); first = int(np.argmax(amount > .35 * amount.max()))
        save(key, out[first:], (319.5, cy), (100, 0, 540, 330))   # loop only the frames where the threads are out

    # crown: the whole Elder crown (front and back points) at the height the owner's picture shows it, between the orb and the halo.
    # Elder frame 11 is that pose; the points hidden behind the orb stay hidden because only gold and its outline are taken.
    f = G["Elder"][11]
    gold = (f[..., 0] > 80) & (f[..., 1] > 52) & (f[..., 2] < f[..., 1] * .9) & (f[..., 0] > f[..., 2] + 25); gold[104:] = False; gold[:, :270] = False; gold[:, 370:] = False
    lab, n = ndimage.label(grow(gold, 2)); sizes = ndimage.sum(gold, lab, range(1, n + 1))
    cm = np.isin(lab, 1 + np.nonzero(sizes > 12)[0]) & gold
    cm = cm | (grow(cm, 2) & (lum(f) < 50))
    crown = np.dstack([f, ndimage.gaussian_filter(cm.astype(np.float32), .55) * 255]); crown[~grow(cm, 1)] = 0
    def mid(white):   # height of the halo ring's widest rows = its centre line
        rows = {y: np.ptp(np.nonzero(white[y])[0]) for y in np.nonzero(white.any(1))[0]}; top = max(rows.values())
        return float(np.mean([y for y, v in rows.items() if v >= top - 2]))
    white = f.mean(-1) > 225; white[:60] = False; white[115:] = False; white[:, :230] = False; white[:, 410:] = False
    cring = (core[..., :3].mean(-1) > 225) & (core[..., 3] > 200)
    ys, xs = np.nonzero(cm); save("crown", [crown], (319.5, mid(white) - (mid(cring) - 86)), (int(xs.min()) - 3, int(ys.min()) - 3, int(xs.max()) + 4, int(ys.max()) + 4))

    # rune circuit rings, flattened back to a true circle so the engine can turn them
    for name, key, frame, cx, cy, a, b, inner in [("King", "rune_king", 29, 320, 90, 121, 40.5, .66)]:
        f = G[name][frame]; bg = backdrop(f); D = dummy_mask(G[name], top=cy + 22)
        R, Gc, Bl = f[..., 0], f[..., 1], f[..., 2]
        thick = ndimage.binary_opening(lum(f) < lum(bg) - 26, iterations=2)   # wisps (the ring's own dark lines are thinner)
        bad = D | grow(thick, 2) | grow((R - bg[0] > 14) & (R - Gc > 28) & (Bl < R * 1.05), 2) | grow((R > 110) & (Gc > 75) & (Bl < Gc * .8), 3)
        # the dummy's head (front) and the crown with its wisps (back) cover these two arcs: rebuilt from the clean sides of the same circle
        ang_ = np.arctan2((YY - cy) / (b / a), XX - cx); bad |= (np.abs(np.abs(ang_) - np.pi / 2) < np.radians(31))
        L = unmix(f, bg)
        A = int(round(a * 1.07)); n = 2 * A; k = b / a
        v, u = np.mgrid[0:n, 0:n].astype(np.float32); u -= A - .5; v -= A - .5
        def sample(ang):
            c, s = np.cos(ang), np.sin(ang); uu, vv = u * c - v * s, u * s + v * c
            mx, my = (cx + uu).astype(np.float32), (cy + vv * k).astype(np.float32)
            pm = L.copy(); pm[..., :3] *= pm[..., 3:] / 255
            return cv2.remap(pm.astype(np.float32), mx, my, cv2.INTER_LINEAR), cv2.remap(bad.astype(np.float32), mx, my, cv2.INTER_LINEAR) > .1
        tex, hole = sample(0.)
        for ang in (np.pi * .5, -np.pi * .5, 1.15, -1.15, np.pi, 2.2, -2.2, .6, -.6):
            if not hole.any(): break
            t2, h2 = sample(ang); fill = hole & ~h2; tex[fill] = t2[fill]; hole &= h2
        tex[hole] = 0
        rr = np.hypot(u, v) / a; tex *= (np.clip((rr - inner) / .03, 0, 1) * np.clip((1.065 - rr) / .02, 0, 1))[..., None]
        tex[..., :3] = np.where(tex[..., 3:] > 1, tex[..., :3] * 255 / np.maximum(tex[..., 3:], 1), 0)
        Image.fromarray(u8(tex)).save(OUT / f"{key}.webp", quality=93, method=6)
        META["layers"][key] = {"w": n, "h": n, "cols": 1, "n": 1, "a": a, "k": round(k, 3), "dy": 0}

    # standing ring: the Emperor ring, sampled around its ellipse and re-drawn upright on 36 positions of the orbit
    f = G["Emperor"][29]; box = (slice(66, 110), slice(398, 462))
    g = (f[..., 0] > 62) & (f[..., 1] > 40) & (f[..., 2] < f[..., 1] * .92) & (f[..., 0] > f[..., 2] + 12)
    gm = np.zeros(g.shape, bool); gm[box] = g[box]
    lab, n = ndimage.label(grow(gm, 2)); keep = lab == 1 + np.argmax(ndimage.sum(gm, lab, range(1, n + 1))); gm &= keep
    ys, xs = np.nonzero(gm)
    (ex, ey), (d1, d2), ang = cv2.fitEllipse(np.stack([xs, ys], 1).astype(np.float32))
    rgba = np.dstack([f, ((gm | (grow(gm, 1) & (lum(f) < 80))) * 255.)]).astype(np.float32)
    rgba[..., :3] *= rgba[..., 3:] / 255
    th = np.radians(ang); ra, rb = d1 / 2, d2 / 2
    T = np.linspace(0, 2 * np.pi, 1440, endpoint=False); S = np.arange(-3.5, 3.6, .25)
    px = ex + ra * np.cos(T) * np.cos(th) - rb * np.sin(T) * np.sin(th); py = ey + ra * np.cos(T) * np.sin(th) + rb * np.sin(T) * np.cos(th)
    nx, ny = px - ex, py - ey; L = np.hypot(nx, ny); nx, ny = nx / L, ny / L
    strip = cv2.remap(rgba, (px[None, :] + nx[None, :] * S[:, None]).astype(np.float32), (py[None, :] + ny[None, :] * S[:, None]).astype(np.float32), cv2.INTER_LINEAR)
    RAD, KY, CZ, YAW, Z, W, N = 19., .34, .94, np.radians(27), 4, 52, 36
    cells = [[], []]
    for i in range(N):
        phi = 2 * np.pi * i / N + YAW
        cx_, cy_ = RAD * np.cos(T) * np.cos(phi), RAD * np.cos(T) * np.sin(phi) * KY - RAD * np.sin(T) * CZ
        tx, ty = np.gradient(cx_), np.gradient(cy_); ln = np.hypot(tx, ty) + 1e-6; mx, my = -ty / ln, tx / ln
        flip = np.sign(mx * cx_ + my * cy_); flip[flip == 0] = 1; mx, my = mx * flip, my * flip
        degenerate = np.abs(np.cos(phi)) < .12
        if degenerate: mx, my = np.ones_like(mx), np.zeros_like(my)
        for half in (0, 1):
            sel = (np.sin(T) < .04) if half == 0 else (np.sin(T) > -.04)
            canvas = np.zeros((W * Z, W * Z, 4), np.float32)
            for j, s in enumerate(S):
                X = np.round((W / 2 + cx_[sel] + mx[sel] * s) * Z).astype(int); Y = np.round((W / 2 + cy_[sel] + my[sel] * s) * Z).astype(int)
                for ox_ in (0, 1):
                    for oy_ in (0, 1): canvas[Y + oy_, X + ox_] = strip[j, sel]
            small = cv2.resize(canvas, (W, W), interpolation=cv2.INTER_AREA)
            small[..., :3] = np.where(small[..., 3:] > 1, small[..., :3] * 255 / np.maximum(small[..., 3:], 1), 0)
            small[..., 3] = np.clip(small[..., 3] * 1.25, 0, 255)
            cells[half].append(small)
    sheet = np.concatenate([np.concatenate(cells[0], 1), np.concatenate(cells[1], 1)], 0)
    Image.fromarray(u8(sheet)).save(OUT / "ring.webp", quality=94, method=6)
    META["layers"]["ring"] = {"w": W, "h": W, "cols": N, "n": N, "ox": W / 2, "oy": W / 2, "band": .86}

    # ground effects under the feet (Sovereign golden cracks, Primordial cracks and rocks)
    p0 = G["phase"][0]; br0 = (p0[..., 0] > p0[..., 2] + 6) & (p0[..., 1] > 30) | (lum(p0) < 40); br0[:100] = False; br0[:, :270] = False; br0[:, 370:] = False
    clean = ndimage.binary_fill_holes(ndimage.binary_closing(br0, iterations=2))
    tys, txs = np.nonzero(clean); tb = (int(tys.min()), int(tys.max()) + 1, int(txs.min()), int(txs.max()) + 1)
    tpl = p0[tb[0]:tb[1], tb[2]:tb[3]]; tm = np.repeat(clean[tb[0]:tb[1], tb[2]:tb[3], None], 3, 2).astype(np.float32)
    for name, key in [("Sovereign", "ground_sovereign"), ("Primordial", "ground_primordial")]:
        F = G[name]; med = np.median(np.stack(F), 0).astype(np.float32)
        res = cv2.matchTemplate(med, tpl.astype(np.float32), cv2.TM_SQDIFF, mask=tm); _, _, loc, _ = cv2.minMaxLoc(res); dx, dy = loc[0] - tb[2], loc[1] - tb[0]
        D = grow(np.roll(np.roll(clean, dy, 0), dx, 1), 6) | grow(dummy_mask(F, top=130), 4); D[:130] = False
        foot = tb[1] + dy - 14; out = []
        for f in F:
            b_ = backdrop(f); L = unmix(f, b_, .1)
            warm = (f[..., 0] >= f[..., 2] - 12) & (lum(f) < 175) & (np.abs(f - b_).sum(-1) > 55)
            lab_, n_ = ndimage.label(ndimage.binary_fill_holes(ndimage.binary_opening(warm & ~grow(D, 2), iterations=2)))
            rock = np.zeros(D.shape, bool)
            for i_, sl in enumerate(ndimage.find_objects(lab_)):   # floating rocks: small compact blobs with open backdrop around them
                m_ = lab_[sl] == i_ + 1; h_, w_ = m_.shape; area = m_.sum()
                if 30 <= area <= 700 and max(h_, w_) <= 1.9 * min(h_, w_) and area > .55 * h_ * w_:
                    blob = lab_ == i_ + 1; rim = grow(blob, 5) & ~grow(blob, 3)
                    if (np.abs(f - b_).sum(-1)[rim] < 40).mean() > .5: rock |= grow(blob, 1)
            L[rock] = np.dstack([f, np.full(f.shape[:2], 255.)])[rock]
            L[D] = 0
            pm = L.copy(); pm[..., :3] *= pm[..., 3:] / 255; pm = u8(pm)
            hole = D.astype(np.uint8)
            pm = np.dstack([cv2.inpaint(pm[..., :3], hole, 5, cv2.INPAINT_TELEA), cv2.inpaint(pm[..., 3], hole, 5, cv2.INPAINT_TELEA)]).astype(np.float32)
            pm[..., :3] = np.where(pm[..., 3:] > 1, pm[..., :3] * 255 / np.maximum(pm[..., 3:], 1), 0)
            pm[:foot - 52] = 0; pm[:, :215] = 0; pm[:, 425:] = 0; pm[:foot - 18, 270 + dx:370 + dx] = 0
            pm[..., 3] *= np.clip((1.12 - erad(319.5 + dx, foot + 4, 100, 56)) / .3, 0, 1); out.append(pm)
        save(key, out, (319.5 + dx, foot), (215, foot - 52, 425, min(360, foot + 62)))

    # absorption circles: only during an absorption; back half behind the hero, front half over
    F = G["phase"]; f0 = F[0]; br = (f0[..., 0] > f0[..., 2] + 6) & (f0[..., 1] > 30) | (lum(f0) < 40); br[:100] = False; br[:, :270] = False; br[:, 370:] = False
    D = grow(ndimage.binary_fill_holes(ndimage.binary_closing(br, iterations=2)), 1)
    near = (((erad(320, 133, 150, 48) < 1) & (YY > 133)) | ((erad(320, 188, 112, 38) < 1) & (YY > 188)))
    front, back = [], []
    for f in F:
        L = unmix(f, backdrop(f), .09)
        over = unmix(f, f0, .2); L[D] = np.where((np.abs(f - f0).sum(-1) > 45)[..., None], over, 0)[D]
        a, b_ = L.copy(), L.copy(); a[~near] = 0; b_[near] = 0; front.append(a); back.append(b_)
    save("absorb_back", back, (320, 258), (150, 40, 490, 340)); save("absorb_front", front, (320, 258), (150, 40, 490, 340))

    META["dummy"] = {"height": 150, "head": 22}   # source dummy height, and halo centre above the head top
    (OUT / "guanghuan.json").write_text(json.dumps(META, indent=1) + "\n")
    print("ring ellipse", round(ex, 1), round(ey, 1), round(ra, 1), round(rb, 1), round(ang))
    for p in sorted(OUT.glob("*.webp")): print(p.name, Image.open(p).size, p.stat().st_size // 1024, "KB")

main()
