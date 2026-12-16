#!/usr/bin/env python3
"""Clean the hero's two hand-made gait sheets (owner, 16 Dec 2026) and pack them for the game.

Input : walk sheet + run sheet, each 1728x2304 = 6 columns (frames) x 8 rows (S SE E NE N NW W SW), 288 px cells.
Output: game-art/gait/hero_walk.webp, hero_run.webp (cell 224 px, column 0 = idle pose, columns 1-6 = the 6 gait frames) + hero_gait.json (layout + the list of fixes).
Fixes (all measured, see the report printed at the end):
  1. wrong-direction frames: a right-facing row (SE/E/NE) must lean one way, a left-facing row (SW/W/NW) the other; a frame that leans the wrong way is replaced by the mirror of the same frame in the partner row
  2. anchor jitter: every frame is shifted so the head top (vertical) and the upper-body centre (horizontal) sit where the row's median is, and all rows of both sheets share one baseline
  3. idle pose: the most 'average' frame of each walk row becomes column 0 (still stance)
Usage: python3 fix_gaits.py <walk.png> <run.webp> <outdir>
"""
import sys, json
import numpy as np
from PIL import Image

SRC, OUT = 288, 224
ROWS = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"]
PARTNER = {1: 7, 2: 6, 3: 5, 5: 3, 6: 2, 7: 1}
RIGHT_FAMILY = {1, 2, 3}   # these rows must have their mass left of the cell centre (hair streams to the left), the left family the other way


def load(path):
    im = np.array(Image.open(path).convert("RGBA"))
    return [[im[r * SRC:(r + 1) * SRC, c * SRC:(c + 1) * SRC].copy() for c in range(6)] for r in range(8)]


def mask(a): return a[:, :, 3] > 40


def cx_of(a):
    ys, xs = np.where(mask(a)); return (xs.min() + xs.max()) / 2


def sil_diff(a, b):
    ma, mb = mask(a), mask(b); return (ma ^ mb).sum() / max(1, (ma | mb).sum())


def upper_centre(a):
    m = mask(a); ys, xs = np.where(m); y0, y1 = ys.min(), ys.max(); sel = ys < y0 + 0.5 * (y1 - y0)
    return xs[sel].mean(), y0


def shift(a, dx, dy):
    out = np.zeros_like(a); H, W = a.shape[:2]
    ys0, ys1 = max(0, dy), min(H, H + dy); xs0, xs1 = max(0, dx), min(W, W + dx)
    out[ys0:ys1, xs0:xs1] = a[ys0 - dy:ys1 - dy, xs0 - dx:xs1 - dx]; return out


def fix_directions(C, name, log):
    for r in sorted(PARTNER):
        want_left = r in RIGHT_FAMILY   # mass centre left of 144
        for i in range(6):
            c = cx_of(C[r][i]); ok = (c < 144) if want_left else (c > 144)
            if ok: continue
            p = C[PARTNER[r]][i]; pc = cx_of(p); pok = (pc > 144) if want_left else (pc < 144)
            if not pok: log.append(f"{name} row {ROWS[r]} frame {i}: wrong direction, partner frame also unusable - left as is"); continue
            C[r][i] = p[:, ::-1].copy(); log.append(f"{name} row {ROWS[r]} frame {i}: faced the wrong way (centre {c:.0f}) -> mirror of {ROWS[PARTNER[r]]} frame {i}")


def normalise(C, name, log):
    for r in range(8):
        info = [upper_centre(f) for f in C[r]]; mx = float(np.median([u[0] for u in info])); my = float(np.median([u[1] for u in info]))
        for i in range(6):
            dx = int(round(np.clip(mx - info[i][0], -6, 6))); dy = int(round(20 - info[i][1]))   # head top of every row -> y 20 (one baseline for both sheets)
            dy = int(np.clip(dy, -12, 12)); C[r][i] = shift(C[r][i], dx, dy)
        # horizontal: put the row's median upper-body centre on the cell centre
        mx2 = float(np.median([upper_centre(f)[0] for f in C[r]])); off = int(round(144 - mx2))
        if abs(off) > 0: C[r] = [shift(f, off, 0) for f in C[r]]


def build(C, idle_row_frames):
    cols = [idle_row_frames[r] for r in range(8)]
    sheet = Image.new("RGBA", (OUT * 7, OUT * 8))
    for r in range(8):
        for k, f in enumerate([idle_row_frames[r]] + C[r]):
            sheet.paste(Image.fromarray(f).resize((OUT, OUT), Image.LANCZOS), (k * OUT, r * OUT))
    return sheet


def medoid(frames):
    n = len(frames); s = [sum(sil_diff(frames[i], frames[j]) for j in range(n) if j != i) for i in range(n)]; return frames[int(np.argmin(s))]


def jumps(C):
    return [[round(sil_diff(C[r][i], C[r][(i + 1) % 6]), 2) for i in range(6)] for r in range(8)]


def main(walk, run, out):
    log = []; W, R = load(walk), load(run)
    before = {"walk": jumps(W), "run": jumps(R)}
    fix_directions(W, "walk", log); fix_directions(R, "run", log)
    normalise(W, "walk", log); normalise(R, "run", log)
    idle = [medoid(W[r]) for r in range(8)]
    import os; os.makedirs(out, exist_ok=True)
    for n, C in (("walk", W), ("run", R)):
        build(C, idle).save(os.path.join(out, f"hero_{n}.webp"), "WEBP", quality=92, method=6, lossless=False)
    ys = [np.where(mask(f))[0] for r in range(8) for f in W[r] + R[r]]; top = min(y.min() for y in ys) * OUT / SRC; bot = float(np.median([y.max() for y in ys])) * OUT / SRC
    meta = {"cell": OUT, "idleFrames": 1, "walkFrames": 6, "rows": ROWS, "feet": round(bot / OUT, 3), "charFrac": round((bot - top) / OUT, 3), "hip": 0.76,
            "look": "burgundy8", "fixes": log, "silhouetteJumpBefore": before, "silhouetteJumpAfter": {"walk": jumps(W), "run": jumps(R)}}
    json.dump(meta, open(os.path.join(out, "hero_gait.json"), "w"), indent=1)
    print("\n".join(log)); print("worst consecutive jump before:", max(max(r) for s in before.values() for r in s), " after:", max(max(r) for s in (meta["silhouetteJumpAfter"],) for k in s.values() for r in k))
    print("feet", meta["feet"], "charFrac", meta["charFrac"])


if __name__ == "__main__": main(*sys.argv[1:4])
