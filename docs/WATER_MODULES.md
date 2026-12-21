# Lake and waterfall water modules (owner, 19 Dec 2026): mandatory for every future lake and waterfall

The owner supplied two generated modules of his River Water Studio, preset **23 "Sumi-e Ink Wash Scroll"**, and ruled:
*"use them fully, without exception, for placing lakes and waterfalls in the future"* ("gunakan itu secara penuh tanpa terkecuali untuk pemasangan lake dan air terjun di masa mendatang").

| File (verbatim, do not edit) | Variant | `sceneMode` |
|---|---|---|
| `tools/art/ref/river23/river-23-sumi-e-ink-wash-scroll-lake-module.js` | `lake` | 1 |
| `tools/art/ref/river23/river-23-sumi-e-ink-wash-scroll-waterfall_ground-module.js` | `waterfall_ground` | 2 |
| `tools/art/ref/river23/Three.js_River_Water_Shader_Depth_Style_Studio_3.html` | the studio itself (river-edge water behaviour reference) | - |

Each module exports `RIVER_CONFIG`, `createRiverWaterUniforms`, `riverWaterVertexShader`, `riverWaterFragmentShader`, `skyBackdropFragmentShader`, `createDepthFlowDataTexture`, `createAboveWaterCanvasTexture`, `MAX_RIPPLES` (=16) and a 200x300 NearestFilter pixel grid.

## What differs from the river preset the game already uses (`src/art/water_preset.js`, from the same preset 23)

Everything else in the two modules (palette #cbd5e1 / #64748b / #1e293b / foam #ffffff, 7 toon bands, Bayer dither strength 1, depthScale 1.35, clarity 0.61, ripples, foam, eddies, leaf and Qi/curse settings, sky gradient #d6d0c0 to #f3efe4) is the same set of values.

| key | lake | waterfall_ground |
|---|---|---|
| `sceneMode` / `uSceneMode` | 1 | 2 (fall + mist bank + spray) |
| `flowSpeed` / `uFlowSpeed` | **0** (still water) | 1.85 |
| `streakIntensity` | 0.02 | 0.52 |
| `reflectionStrength` | 0.66 | 0.6 |
| `wakeLength` | 0.06 | 0.96 |
| `causticsIntensity` | 0.56 | 0.9 |
| `floatingLeafDensity` | 0.95 | 0.75 |
| `waterfallAndMist` (fall speed 1, mist density 0.86, spread 0.79, spray 0.72) | same | same |

## Rule for the first lake / waterfall zone

1. Take `RIVER_CONFIG`, the uniforms factory and the fragment/vertex shaders from the module of the variant, as they are; do not retune values or drop terms (the game's own additions - dry raised banks, wading hero, rain coupling, trail ribbon - are layered on top, never in place of a module term).
2. A lake uses `lake` (`uFlowSpeed` 0; no flow-driven effects); a waterfall's pool and fall use `waterfall_ground` (`uSceneMode` 2 sky/mist/fall terms included).
3. Water canon updates stay frozen until the owner approves the ~20 s review video.

Status: the modules are stored and read; **no lake or waterfall zone exists yet** (z3 river, dev_forest pond), so nothing has been wired. Not verified in the game.
