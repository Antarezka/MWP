#!/usr/bin/env python3
"""Slice one owner icon sheet (square bronze-framed cells) into circle-cropped 96x96 RGBA lossless WebP files.

usage: slice_sheet.py SHEET_IMAGE KEY OUT_DIR [--inset 0.095]
  KEY      short sheet key used in the file names:  <KEY>_<NN>.webp  (NN = row-major index, 00-based)
  --inset  frame thickness as a fraction of the cell width; the circle is inscribed in the art inside the frame
Cell grid is found from the sheet itself (rows/columns that differ from the dark background), so it works for
8x5 and 6x8 sheets. Prints a JSON line: {"key","cols","rows","count","size"}.
The original sheets are NOT kept in the repository (3-10 MB each); provenance is in README.md.
"""
import sys, json, argparse
import numpy as np
from PIL import Image, ImageDraw

def runs(mask):
    out, s = [], None
    for i, v in enumerate(mask):
        if v and s is None: s = i
        if not v and s is not None: out.append((s, i - 1)); s = None
    if s is not None: out.append((s, len(mask) - 1))
    return out

def merge(rs, gap=6, min_len=40):
    out = []
    for s, e in rs:
        if out and s - out[-1][1] <= gap: out[-1] = (out[-1][0], e)
        else: out.append((s, e))
    return [r for r in out if r[1] - r[0] > min_len]

def grid(a):
    bg = np.median(a[:6, :6].reshape(-1, 3), axis=0)
    diff = np.abs(a - bg).sum(2) > 40
    cols = merge(runs(diff.sum(0) > a.shape[0] * 0.08))
    rows = merge(runs(diff.sum(1) > a.shape[1] * 0.08))
    return cols, rows

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('sheet'); ap.add_argument('key'); ap.add_argument('out')
    ap.add_argument('--inset', type=float, default=0.095)
    ap.add_argument('--size', type=int, default=96)
    o = ap.parse_args()
    im = Image.open(o.sheet).convert('RGB')
    a = np.asarray(im).astype(int)
    cols, rows = grid(a)
    cw = float(np.median([e - s + 1 for s, e in cols])); ch = float(np.median([e - s + 1 for s, e in rows]))
    side = min(cw, ch)                       # one common square per sheet so every icon is cut at the same scale
    r = side * (0.5 - o.inset) * 0.99        # art radius inside the frame (1 % safety so no bronze leaks in)
    SS = 4; N = o.size
    mask = Image.new('L', (N * SS, N * SS), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, N * SS - 1, N * SS - 1], fill=255)
    mask = mask.resize((N, N), Image.LANCZOS)
    n = 0
    for ri, (y0, y1) in enumerate(rows):
        for ci, (x0, x1) in enumerate(cols):
            cx, cy = (x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2
            box = (round(cx - r), round(cy - r), round(cx + r), round(cy + r))
            tile = im.crop(box).resize((N, N), Image.LANCZOS).convert('RGBA')
            tile.putalpha(mask)
            tile.save(f'{o.out}/{o.key}_{n:02d}.webp', lossless=True, quality=100, method=4)
            n += 1
    print(json.dumps({'key': o.key, 'cols': len(cols), 'rows': len(rows), 'count': n, 'cell': [round(cw), round(ch)], 'radius_px': round(r, 1)}))

if __name__ == '__main__':
    main()
