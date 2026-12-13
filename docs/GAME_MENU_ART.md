# Game main menu: screen fit and art sharpness (Nia area)

Scope: the **game's** main menu (first screen after the Game Login Gate). The app menu / Homepage are not touched.
Code: `android/app/src/main/assets/game/src/index.js` (`fit()`, `framePieces()`), `src/game.css` (`.gmm*`), `src/art/mouth.js`.

## Screen contract (portrait)

Design base is **9:16** (720x1280, 1080x1920, 1440x2560, 2160x3840); the layout must also fit **9:19.5** and **9:20** without cutting anything.

* The paper card is 825x1586 art units. `k = min(W/825, H/1586)` scales it; the leftover space is absorbed by stretching only the plain bands of the paper frame (never the art):
  * 9:16 -> fit by height, the plain top/bottom border bands stretch **horizontally** (`--gx`, about 67 units at 360x640);
  * 9:19.5 / 9:20 -> fit by width, the plain left/right border bands stretch **vertically** (`--g`, about 200-250 units).
* The paper border always touches the screen edges (no navy letterbox, no wallpaper gap beside the border).
* Logo, the five plates, the player caption, the beast and the character stay fully inside the screen at every ratio (checked 360x640, 393x852, 412x915, 360x800 at 3x / 2.75x / 2.625x / 3x).
* The wallpaper is `cover`-cropped in the paper window (sides at 9:19.5-9:20, top/bottom at 9:16, anchor 50% 55%).

## Sharpness

Problem: the menu art was shipped 1x (wallpaper 643x1329, frame 941x1672, logo 651x291). On a 1080 px wide phone (DPR ~2.6) that is shown at 1.3x (frame, logo) to 1.7x (wallpaper), so GPU bilinear upscaling blurred the baked kanji and small text; the jaw canvas was also drawn at the art's own size and then stretched a second time.

Fix:
1. `tools/art/menu-src/*.webp` are the untouched 1x originals. `python3 tools/art/upscale-menu.py` writes the 2x runtime art into `game/game-art/menu/` (Lanczos-3 2x + luminance unsharp mask r=1.3 / amount 0.8, clamped to the 3x3 local min/max so it cannot halo; webp q90-92). Sizes: bg 1286x2658 (408 KB), frame 1882x3344 (422 KB), logo 1302x582 (240 KB).
2. Method choice was measured by down-scaling the originals 2x and rebuilding them (alpha composited, higher is better): bicubic PSNR 24.3 / 27.2 / 29.5 dB (logo / frame / wallpaper), Lanczos 24.7 / 27.5 / 29.9, **Lanczos + clamped USM 26.1 / 28.2 / 30.4**, with edge sharpness restored to ~1.0 of the original (bicubic 0.83-0.92).
3. `art/mouth.js` renders the jaw canvas at the wallpaper window's real device-pixel size (CSS size x menu scale x devicePixelRatio, never more than the texture can fill), does the `cover` crop in the shader and uses highp UV where the GPU has it (mediump UVs jitter on a 2658 px texture). Static `<img>` fallback is unchanged.

Measured on the real render (412x915 at DPR 2.625, Laplacian variance of the same crops, before -> after): logo 674 -> 1199, plates 549 -> 1016, frame text 1285 -> 2399, character / cloak +18-22%.

Memory note: the 2x frame decodes to about 25 MB once (shared by the 8 pieces), the wallpaper texture about 14 MB.

## Checks

`node tools/harness/menu-art.js android/app/src/main/assets` (also a CI step): art is at least 2x the originals, `coverPlan()` crop/size maths, jaw cycle.
`DSF=2.625 ONLY=412x915 node tools/harness/menu-shots.js <assets> <outdir>` renders the menu at a phone's real pixel density (omit `ONLY` for all sizes).
