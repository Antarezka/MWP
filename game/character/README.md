# MWP Game — Character Asset Foundation

This directory contains the character asset system copied from the read-only source repository.

## Source provenance
- Source repository: `Antarezka/Merzkava-Pocket`
- Source branch: `rpg/wip-v15`
- Exact source commit: `95be6a12bdeedcd8e0bddfb985ab5665436cd952`
- Source asset root: `review-apk/web/public/game-art/`
- Source runtime modules: `review-apk/web/src/game/art/`
- Destination repository: `Antarezka/MWP`
- Destination branch: `rpg`

The source repository was not modified.

## Directory layout
- `assets/base/` — packed base-body images and manifest for the eight facing directions.
- `assets/models/` — full-body model sheets, per-model metadata, thumbnails, and optional drawn walk poses.
- `assets/parts/` — modular character layers, part metadata, and contact sheets.
- `runtime/` — source character compositing, recolouring, face, model, and animation modules.

## Character directions and gait support
The source uses eight direction labels: S, SE, E, NE, N, NW, W, SW.

The source includes 72 optional drawn walk-pose PNGs across 9 models:
- `blindfold`
- `elf`
- `hooded`
- `kitsune`
- `maiden`
- `miko_blue`
- `priestess`
- `ronin_mask`
- `samurai`

Those files are referenced by each model's `model.json` walk metadata. Models without drawn walk poses use the procedural walk-pose generator in `runtime/anim.js`. The animation module also supports idle breathing and builds directional sprite sheets; it does not fabricate separate source art where a model has no drawn walk pose.

## Runtime asset root
Both `CharKit` and `ModelKit` expect the asset root to be this directory's `assets` folder:

```js
const assetRoot = "/game/character/assets";
const charKit = await new CharKit(assetRoot).init();
const modelKit = new ModelKit(assetRoot);
```

The runtime modules are copied as source references and retain their original module logic. They have not yet been wired into MWP's Character Customization screen or live gameplay renderer.

## Transfer scope
- 366 original asset files copied without image recompression or renaming.
- 4 runtime source modules copied.
- Base body, all model directories, all modular part sets, metadata, contact sheets, and thumbnails are retained.
- This is an asset/foundation transfer only; screen integration, runtime wiring, and device/build validation remain separate tasks.
